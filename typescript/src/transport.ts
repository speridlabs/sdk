import { setTimeout as sleep } from 'node:timers/promises';
import { checkHeader, positiveDuration, protocolError, SperidError, timeoutError } from './errors.js';
import { baseUrl, operations } from './generated.js';
import type { ClientOptions } from './types.js';

type Operation = keyof typeof operations;
type Call = {
    readonly id?: string;
    readonly body?: unknown;
    readonly query?: Readonly<Record<string, string | number | undefined>>;
    readonly deadline?: number;
};

type Request = {
    readonly method: string;
    readonly headers?: Record<string, string>;
    readonly body?: string | Blob;
    readonly retry?: boolean;
    readonly deadline?: number | undefined;
    readonly redirect?: boolean;
};

export class Transport {
    readonly #key: string;
    readonly #base: string;
    readonly #timeout: number;

    public constructor(options: ClientOptions) {
        this.#key = checkHeader(options.apiKey ?? process.env['SPERIDLABS_API_KEY'], 'SPERIDLABS_API_KEY');
        this.#timeout = positiveDuration(options.timeoutMs ?? 120_000);
        const url = URL.parse(options.baseUrl ?? baseUrl);
        if (!url || !isHttp(url) || url.search || url.hash)
            throw new SperidError('configuration', 'Invalid API base URL.');
        this.#base = url.href.replace(/\/+$/, '');
    }

    public async json<T>(operation: Operation, call: Call, matches: (data: unknown) => data is T): Promise<T> {
        return this.#api(operation, call, async (response) => {
            const value: unknown = await response.json();
            if (!matches(value)) throw protocolError();
            return value;
        });
    }

    public async empty(operation: Operation, call: Call): Promise<void> {
        await this.#api(operation, call, async () => undefined);
    }

    public async access(id: string, token?: string): Promise<string> {
        return this.#api('accessResource', { id, query: { token } }, async (response) => {
            const target = response.headers.get('location');
            const url = target && URL.parse(target, response.url);
            if (response.status !== 302 || !url || !isHttp(url)) throw protocolError();
            return url.href;
        });
    }

    public async transfer<T>(url: string, request: Request, consume: (response: Response) => Promise<T>): Promise<T> {
        const destination = URL.parse(url);
        if (!destination || !isHttp(destination)) throw protocolError();
        return this.#send(url, request, consume);
    }

    async #api<T>(operation: Operation, call: Call, consume: (response: Response) => Promise<T>) {
        const [method, path] = operations[operation];
        const id = call.id;
        if (path.includes('{') && (!id || id === '.' || id === '..'))
            throw new SperidError('configuration', 'Invalid run or resource ID.');
        const url = new URL(this.#base + path.replace(/\{[^}]+\}/, () => encodeURIComponent(id ?? '')));
        for (const [name, value] of Object.entries(call.query ?? {}))
            if (value !== undefined) url.searchParams.set(name, String(value));
        const headers: Record<string, string> = { 'X-API-Key': this.#key };
        if (call.body !== undefined) headers['Content-Type'] = 'application/json';
        const request = {
            method,
            headers,
            ...(call.body !== undefined && { body: JSON.stringify(call.body) }),
            retry: method === 'GET',
            deadline: call.deadline,
            redirect: operation === 'accessResource',
        };
        return this.#send(url.href, request, consume);
    }

    async #send<T>(url: string, request: Request, consume: (response: Response) => Promise<T>): Promise<T> {
        const { retry, deadline = Infinity, redirect, ...init } = request;
        for (let attempt = 0; ; attempt++) {
            const remaining = deadline - performance.now();
            if (remaining <= 0) throw timeoutError();
            const signal = AbortSignal.timeout(Math.ceil(Math.min(this.#timeout, remaining)));
            try {
                const response = await fetch(url, { ...init, signal, redirect: 'manual', credentials: 'omit' });
                try {
                    if (!response.ok && !(redirect && response.status === 302))
                        throw new SperidError('http', `Request failed with HTTP ${response.status}.`, response.status);
                    return await consume(response);
                } finally {
                    if (!response.bodyUsed) await response.body?.cancel();
                }
            } catch (error) {
                if (error instanceof SyntaxError) throw protocolError();
                const failure =
                    error instanceof SperidError
                        ? error
                        : signal.aborted
                          ? timeoutError()
                          : new SperidError('network', 'Transfer interrupted or connection failed.');
                const transient =
                    ['timeout', 'network'].includes(failure.code) ||
                    [408, 429, 500, 502, 503, 504].includes(failure.status ?? 0);
                if (!retry || !transient || attempt === 2) throw failure;
                const delay = 100 * 2 ** attempt;
                if (performance.now() + delay >= deadline) throw timeoutError();
                await sleep(delay);
            }
        }
    }
}

const isHttp = (url: URL) => ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
