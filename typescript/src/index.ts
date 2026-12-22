import { setTimeout as sleep } from 'node:timers/promises';

import type {
    ClientOptions,
    Estimate,
    ModelOptions,
    ReadOptions,
    Run,
    RunFilter,
    Submission,
    Visibility,
    WaitOptions,
} from './types.js';
import { positiveDuration, SperidError, timeoutError } from './errors.js';
import { Transport } from './transport.js';
import * as responses from './responses.js';
import * as files from './files.js';

export type * from './generated.js';
export type * from './types.js';
export { file } from './files.js';
export { SperidError };

export class Sperid {
    readonly #transport: Transport;

    public constructor(options: ClientOptions = {}) {
        this.#transport = new Transport(options);
    }

    public listModels() {
        return this.#transport.json('listWorkflows', {}, responses.models);
    }

    public upload(path: string, contentType?: string) {
        return files.upload(this.#transport, path, contentType);
    }

    public uploadFolder(path: string) {
        return files.uploadFolder(this.#transport, path);
    }

    public estimateCost(body: Estimate) {
        return this.#transport.json('computeCost', { body }, responses.cost);
    }

    public async runModel<Key extends Submission['workflowKey']>(workflowKey: Key, options: ModelOptions<Key>) {
        const inputs = await files.resolveInputs(this.#transport, options.inputs);
        const body = { ...options, workflowKey, inputs };
        return this.#transport.json('createMorfi', { body }, responses.created);
    }

    public createRun(body: Submission) {
        return this.#transport.json('createMorfi', { body }, responses.created);
    }

    public listRuns(query: RunFilter = {}) {
        return this.#transport.json('listMorfis', { query }, responses.page);
    }

    public getRun(id: string, { token }: ReadOptions = {}) {
        return this.#transport.json('getMorfi', { id, query: { token } }, responses.run);
    }

    public async waitRun(id: string, options: WaitOptions = {}): Promise<Run> {
        const deadline = performance.now() + positiveDuration(options.timeoutMs ?? 900_000);
        const interval = positiveDuration(options.pollIntervalMs ?? 2_000);
        const call = { id, deadline, query: { token: options.token } };
        while (performance.now() < deadline) {
            const run = await this.#transport.json('getMorfi', call, responses.run);
            if (['done', 'failed', 'cancelled', 'blocked'].includes(run.status)) return run;
            await sleep(Math.min(interval, deadline - performance.now()));
        }
        throw timeoutError();
    }

    public outputId(run: Run, name: string): string {
        const output = run.outputResources.find((file) => file.name === name && file.status === 'completed');
        if (run.status !== 'done' || !output) throw new SperidError('output', 'No completed output with this name.');
        return output.id;
    }

    public access(id: string, { token }: ReadOptions = {}) {
        return this.#transport.access(id, token);
    }

    public async download(id: string, destination: string, options: ReadOptions = {}): Promise<void> {
        await files.download(this.#transport, await this.access(id, options), destination);
    }

    public setVisibility(id: string, visibility: Visibility) {
        return this.#transport.json('setVisibility', { id, body: { visibility } }, responses.run);
    }

    public cancelRun(id: string) {
        return this.#transport.empty('cancelExecution', { id });
    }

    public deleteRun(id: string) {
        return this.#transport.empty('deleteMorfi', { id });
    }

    public deleteResource(id: string) {
        return this.#transport.empty('deleteResource', { id });
    }
}
