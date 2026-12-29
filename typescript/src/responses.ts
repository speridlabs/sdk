import type { Model, Resource, Run, RunPage } from './types.js';

export const object = (value: unknown): value is Readonly<Record<string, unknown>> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

export const arrayOf =
    <T>(matches: (item: unknown) => item is T) =>
    (data: unknown): data is readonly T[] =>
        Array.isArray(data) && data.every(matches);

const text = (value: unknown): value is string => typeof value === 'string';
const nullableText = (value: unknown) => value === null || text(value);
const nullableSize = (value: unknown) =>
    value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);

export const models = arrayOf(
    (data): data is Model =>
        object(data) &&
        text(data['key']) &&
        text(data['status']) &&
        text(data['version']) &&
        text(data['displayName']) &&
        text(data['description']) &&
        object(data['inputSchema']) &&
        object(data['paramsSchema']) &&
        object(data['paramsSchema']['presets']) &&
        object(data['paramsSchema']['properties']) &&
        object(data['outputSchema']) &&
        object(data['outputSchema']['properties']),
);

export const created = (data: unknown): data is { readonly id: string } =>
    object(data) && text(data['id']) && data['id'].length > 0;

export const cost = (data: unknown): data is { readonly cost: number } =>
    object(data) && typeof data['cost'] === 'number';

const resources = arrayOf(
    (data): data is Resource =>
        object(data) &&
        nullableText(data['name']) &&
        nullableText(data['url']) &&
        (!('size' in data) || nullableSize(data['size'])) &&
        text(data['createdAt']) &&
        (data['status'] === 'pending' || data['status'] === 'completed') &&
        created(data),
);

export const run = (data: unknown): data is Run =>
    object(data) &&
    text(data['workflowKey']) &&
    text(data['title']) &&
    text(data['status']) &&
    ['idle', 'queued', 'running', 'done', 'failed', 'cancelled', 'blocked'].includes(data['status']) &&
    typeof data['progress'] === 'number' &&
    text(data['createdAt']) &&
    nullableText(data['startedAt']) &&
    nullableText(data['finishedAt']) &&
    resources(data['outputResources']) &&
    (!('inputResources' in data) || resources(data['inputResources'])) &&
    created(data);

export const page = (data: unknown): data is RunPage =>
    object(data) &&
    arrayOf(run)(data['items']) &&
    typeof data['total'] === 'number' &&
    typeof data['limit'] === 'number' &&
    typeof data['offset'] === 'number';
