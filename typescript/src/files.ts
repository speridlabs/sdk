import { createWriteStream, openAsBlob } from 'node:fs';
import { readdir, rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { basename, extname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

import { protocolError, SperidError } from './errors.js';
import { arrayOf, object } from './responses.js';
import { uploadContentTypes } from './generated.js';
import type { Transport } from './transport.js';
import type { Groups } from './types.js';

export class LocalFile {
    public constructor(public readonly path: string) {}
}

export const file = (path: string) => new LocalFile(path);

type FileList = readonly (string | LocalFile)[];
type Input = string | FileList | Readonly<Record<string, FileList>>;

export const resolveInputs = async (transport: Transport, inputs: Readonly<Record<string, Input>>) => {
    const resolveFiles = async (values: FileList) => {
        const ids: string[] = [];
        for (const value of values) {
            if (typeof value === 'string') ids.push(value);
            else if (value instanceof LocalFile) ids.push(await upload(transport, value.path));
            else throw new SperidError('configuration', 'Use file(path) or a completed resource ID.');
        }
        return ids;
    };
    const resolved = new Map<string, string | string[] | Groups>();
    for (const [name, value] of Object.entries(inputs)) {
        if (typeof value === 'string') resolved.set(name, value);
        else if (Array.isArray(value)) resolved.set(name, await resolveFiles(value));
        else {
            const groups = new Map<string, string[]>();
            for (const [folder, entries] of Object.entries(value)) groups.set(folder, await resolveFiles(entries));
            resolved.set(name, Object.fromEntries(groups));
        }
    }
    return Object.fromEntries(resolved);
};

export const upload = async (
    transport: Transport,
    path: string,
    contentType = uploadContentTypes[extname(path).toLowerCase()] ?? 'application/octet-stream',
) => {
    const file = await openAsBlob(path, { type: contentType });
    const body = { filename: basename(path), size: file.size, contentType };
    const plan = await transport.json('initMultipartUpload', { body }, isPlan);
    const id = plan.resourceId;
    if (plan.kind === 'single') {
        await put(transport, plan.uploadUrl, file);
        const result = await transport.json('confirmUpload', { body: { resourceIds: [id] } }, arrayOf(completed));
        if (result.length !== 1 || result[0]?.resourceId !== id) throw protocolError();
        return id;
    }

    const { uploadId, partSize, partCount } = plan;
    const parts: { partNumber: number; etag: string }[] = [];
    try {
        if (partSize <= 0 || partCount > 10_000 || partCount !== Math.ceil(file.size / partSize)) throw protocolError();
        for (let first = 1; first <= partCount; first += 100) {
            const partNumbers = Array.from(
                { length: Math.min(100, partCount - first + 1) },
                (_, index) => first + index,
            );
            const call = { id, body: { uploadId, partNumbers } };
            const urls = await transport.json('getMultipartPartUrls', call, arrayOf(isPart));
            const byNumber = new Map(urls.map(({ partNumber, url }) => [partNumber, url]));
            for (const partNumber of partNumbers) {
                const target = byNumber.get(partNumber);
                if (!target) throw protocolError();
                const start = (partNumber - 1) * partSize;
                const etag = await put(transport, target, file.slice(start, start + partSize));
                if (!etag) throw protocolError();
                parts.push({ partNumber, etag });
            }
        }
        const result = await transport.json('completeMultipartUpload', { id, body: { uploadId, parts } }, completed);
        if (result.resourceId !== id) throw protocolError();
        return id;
    } catch (error) {
        await Promise.allSettled([transport.empty('abortMultipartUpload', { id, body: { uploadId } })]);
        throw error;
    }
};

export const uploadFolder = async (transport: Transport, path: string): Promise<Groups> => {
    const groups = new Map<string, string[]>();
    const visit = async (folder: string, name: string) => {
        const entries = await readdir(folder, { withFileTypes: true });
        const files = entries
            .filter((item) => item.isFile())
            .map((item) => item.name)
            .sort();
        const ids: string[] = [];
        for (const filename of files) ids.push(await upload(transport, join(folder, filename)));
        if (ids.length) groups.set(name, ids);
        const children = entries
            .filter((item) => item.isDirectory())
            .map((item) => item.name)
            .sort();
        for (const child of children) await visit(join(folder, child), `${name}/${child}`);
    };
    await visit(path, basename(resolve(path)));
    return Object.fromEntries(groups);
};

export const download = async (transport: Transport, url: string, destination: string): Promise<void> => {
    const temporary = `${destination}.${randomUUID()}.part`;
    try {
        await transport.transfer(url, { method: 'GET' }, async (response) => {
            if (!response.body) throw protocolError();
            await pipeline(response.body, createWriteStream(temporary, { flags: 'wx' }));
        });
        await rename(temporary, destination);
    } catch (error) {
        await rm(temporary, { force: true });
        if (error instanceof SperidError) throw error;
        throw new SperidError('network', 'Could not save the downloaded file.');
    }
};

const put = (transport: Transport, url: string, body: Blob) =>
    transport.transfer(url, { method: 'PUT', retry: true, body }, async (response) => response.headers.get('etag'));

type Plan = { readonly resourceId: string } & (
    | { readonly kind: 'single'; readonly uploadUrl: string }
    | { readonly kind: 'multipart'; readonly uploadId: string; readonly partSize: number; readonly partCount: number }
);

const isPlan = (data: unknown): data is Plan =>
    object(data) &&
    typeof data['resourceId'] === 'string' &&
    ((data['kind'] === 'single' && typeof data['uploadUrl'] === 'string') ||
        (data['kind'] === 'multipart' &&
            typeof data['uploadId'] === 'string' &&
            Number.isSafeInteger(data['partCount']) &&
            Number.isSafeInteger(data['partSize'])));

const isPart = (data: unknown): data is { partNumber: number; url: string } =>
    object(data) && Number.isSafeInteger(data['partNumber']) && typeof data['url'] === 'string';

const completed = (data: unknown): data is { resourceId: string; status: 'completed' } =>
    object(data) && data['status'] === 'completed' && typeof data['resourceId'] === 'string';
