import type { LocalFile } from './files.js';
import type { RunRequest } from './generated.js';

export type ClientOptions = {
    readonly apiKey?: string;
    readonly baseUrl?: string;
    readonly timeoutMs?: number;
};

export type Visibility = 'private' | 'shared' | 'public';
export type RunStatus = 'idle' | 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | 'blocked';
type ParamValue = string | number | boolean;
export type Params = Readonly<Record<string, ParamValue>>;
export type StoredParams = Readonly<Record<string, ParamValue | null>>;
export type Groups = Readonly<Record<string, readonly string[]>>;
export type ModelKey = string & { readonly discoveredModel: unique symbol };

export type Model = {
    readonly key: ModelKey;
    readonly status: string;
    readonly version: string;
    readonly displayName: string;
    readonly description: string;
    readonly inputSchema: Readonly<Record<string, unknown>>;
    readonly paramsSchema: {
        readonly presets: Readonly<Record<string, Params>>;
        readonly properties: Readonly<Record<string, unknown>>;
        readonly defaultPreset?: string;
    };
    readonly outputSchema: {
        readonly properties: Readonly<
            Record<string, { description?: string; when?: { param: string; equals: boolean } }>
        >;
    };
};

export type Submission =
    | RunRequest
    | {
          readonly workflowKey: ModelKey;
          readonly title?: string;
          readonly externalId?: string;
          readonly inputs: Readonly<Record<string, string | readonly string[] | Groups>>;
          readonly params?: Params;
      };

export type Estimate = {
    readonly workflowKey: string;
    readonly inputs?: Readonly<Record<string, string | readonly string[]>>;
    readonly params?: Params;
};

type WithFiles<T> = T extends readonly string[]
    ? readonly (string | LocalFile)[]
    : T extends object
      ? { readonly [K in keyof T]: WithFiles<T[K]> }
      : T;

type RequestFor<Key> = Extract<Submission, { workflowKey: Key }>;

export type ModelOptions<Key extends Submission['workflowKey']> = {
    readonly inputs: WithFiles<RequestFor<Key>['inputs']>;
    readonly params?: RequestFor<Key>['params'];
    readonly title?: string;
    readonly externalId?: string;
};

export type Resource = {
    readonly id: string;
    readonly name: string | null;
    readonly status: 'pending' | 'completed';
    readonly size?: number | null;
    readonly url: string | null;
    readonly createdAt: string;
};

export type Run = {
    readonly id: string;
    readonly workflowKey: string;
    readonly title: string;
    readonly status: RunStatus;
    readonly progress: number;
    readonly createdAt: string;
    readonly startedAt: string | null;
    readonly finishedAt: string | null;
    readonly inputResources?: readonly Resource[];
    readonly outputResources: readonly Resource[];
    readonly externalId?: string | null;
    readonly visibility?: Visibility;
    readonly shareToken?: string | null;
    readonly params?: StoredParams;
    readonly metrics?: Readonly<Record<string, unknown>>;
};

export type RunPage = {
    readonly items: readonly Run[];
    readonly total: number;
    readonly limit: number;
    readonly offset: number;
};

export type RunFilter = {
    readonly limit?: number;
    readonly offset?: number;
    readonly status?: RunStatus;
    readonly workflowKey?: string;
    readonly q?: string;
    readonly from?: string;
    readonly to?: string;
};

export type ReadOptions = { readonly token?: string };
export type WaitOptions = ReadOptions & { readonly timeoutMs?: number; readonly pollIntervalMs?: number };
