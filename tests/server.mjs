import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const listen = async (handle) => {
    const server = createServer(handle).listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { server, url: `http://127.0.0.1:${server.address().port}` };
};

const body = async (request) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    return Buffer.concat(chunks);
};

const json = (response, value) => {
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(value));
};

const expectedUploadTypes = {
    video: 'video/mp4',
    broken: 'video/mp4',
    redirect: 'image/jpg',
    photo: 'image/jpeg',
    other: 'image/jpeg',
    courtyard: 'image/jpeg',
    unknown: 'application/octet-stream',
};

export const serve = async (test) => {
    const attempts = [];
    const uploads = [];
    const aborted = [];
    const confirmed = [];
    const deleted = [];
    const cancelled = [];
    const leaks = [];
    let polls = 0;
    let downloads = 0;
    const storage = await listen(async (request, response) => {
        if (request.headers['x-api-key'] || request.headers['idempotency-key']) leaks.push(request.url);
        const path = new URL(request.url, storage.url).pathname;
        if (path === '/output') {
            downloads++;
            return response.end('binary-result');
        }
        if (request.method === 'PUT' && Object.hasOwn(expectedUploadTypes, path.slice(1))) {
            assert.equal(request.headers['content-type'], expectedUploadTypes[path.slice(1)], path);
        }
        if (path === '/redirect') return response.writeHead(307, { location: '/forbidden' }).end();
        if (path === '/forbidden') leaks.push(path);
        const bytes = await body(request);
        uploads.push({ path, size: bytes.length, first: bytes[0], last: bytes.at(-1) });
        if (path === '/video/1' && uploads.filter((part) => part.path === path).length === 1)
            return response.writeHead(503).end();
        if (!path.startsWith('/broken/')) response.setHeader('ETag', `"${path}"`);
        response.end();
    });

    const api = await listen(async (request, response) => {
        const url = new URL(request.url, api.url);
        const route = `${request.method} ${url.pathname.slice('/v1'.length).replace(/\/$/, '')}`;
        const key = request.headers['x-api-key'];
        if (key !== (route === 'GET /morfis/second' ? 'other-key' : 'test-key')) leaks.push(route);
        if (request.headers['idempotency-key']) leaks.push(route);
        const raw = (await body(request)).toString();
        const data = raw ? JSON.parse(raw) : undefined;
        const date = '2026-01-01T00:00:00Z';
        const output = { id: 'file', name: 'panorama.jpg', status: 'completed', url: null, createdAt: date };
        const run = {
            id: 'run',
            title: 'Test',
            createdAt: date,
            startedAt: date,
            finishedAt: date,
            workflowKey: 'iris360',
            status: 'done',
            progress: 100,
            outputResources: [{ ...output, size: 13 }],
        };
        const fileUrl = (path) => `${storage.url}/${path}?signature=private-signature`;
        switch (route) {
            case 'GET /workflows':
                return json(response, [
                    {
                        key: 'account-model',
                        status: 'active',
                        version: '1',
                        description: '',
                        displayName: 'Test',
                        inputSchema: {},
                        paramsSchema: { presets: {}, properties: {} },
                        outputSchema: { properties: {} },
                    },
                ]);
            case 'POST /resources/multipart': {
                const resourceId = data.filename.split('.')[0];
                assert.equal(data.contentType, expectedUploadTypes[resourceId], data.filename);
                if (resourceId === 'unknown') return response.writeHead(400).end();
                if (['video', 'broken'].includes(resourceId))
                    return json(response, {
                        resourceId,
                        kind: 'multipart',
                        uploadId: 'session',
                        partSize: 131072,
                        partCount: 2,
                    });
                return json(response, { kind: 'single', resourceId, uploadUrl: fileUrl(resourceId) });
            }
            case 'POST /resources/multipart/video/parts':
            case 'POST /resources/multipart/broken/parts': {
                const name = route.split('/')[3];
                assert.equal(data.uploadId, 'session');
                return json(
                    response,
                    data.partNumbers.reverse().map((partNumber) => ({
                        partNumber,
                        url: fileUrl(`${name}/${partNumber}`),
                    })),
                );
            }
            case 'POST /resources/multipart/video/complete':
                assert.deepEqual(data, {
                    uploadId: 'session',
                    parts: [
                        { partNumber: 1, etag: '"/video/1"' },
                        { partNumber: 2, etag: '"/video/2"' },
                    ],
                });
                return json(response, { resourceId: 'video', status: 'completed' });
            case 'POST /resources/multipart/broken/abort':
                aborted.push(data.uploadId);
                return response.writeHead(204).end();
            case 'POST /resources/confirm':
                confirmed.push(...data.resourceIds);
                return json(
                    response,
                    data.resourceIds.map((resourceId) => ({ resourceId, status: 'completed' })),
                );
            case 'POST /workflows/cost':
                assert.deepEqual(data, { workflowKey: 'iris360', inputs: { photos: ['courtyard.jpg'] } });
                return json(response, { cost: 11 });
            case 'POST /morfis':
                attempts.push(data);
                if (attempts.length === 1) return request.socket.destroy();
                if (data.title === 'denied') return response.writeHead(402).end('test-key private-signature');
                return json(response, { id: 'run' });
            case 'GET /morfis':
                assert.equal(url.searchParams.get('limit'), '2');
                assert.equal(url.searchParams.get('workflowKey'), 'iris360');
                return json(response, { items: [run], total: 1, limit: 2, offset: 0 });
            case 'GET /morfis/run':
                if (++polls === 1)
                    return json(response, { ...run, status: 'running', outputResources: [{ ...output, size: null }] });
                return json(response, run);
            case 'GET /morfis/invalid-size':
                return json(response, { ...run, outputResources: [{ ...output, size: true }] });
            case 'GET /morfis/pending':
                return json(response, { ...run, status: 'queued' });
            case 'GET /morfis/refused':
                return json(response, { ...run, status: 'blocked' });
            case 'GET /morfis/slow':
                response.writeHead(200, { 'content-type': 'application/json' });
                response.write(' ');
                const drip = setInterval(() => response.write(' '), 10);
                const finish = setTimeout(() => response.end(JSON.stringify(run)), 250);
                response.on('close', () => {
                    clearInterval(drip);
                    clearTimeout(finish);
                });
                return;
            case 'GET /morfis/redirect':
                return response.writeHead(302, { location: fileUrl('forbidden') }).end();
            case 'GET /morfis/second':
                return json(response, { ...run, status: 'failed', outputResources: [output] });
            case 'GET /resources/access/file':
                assert.equal(url.searchParams.get('token'), 'a+b');
                return response.writeHead(302, { location: fileUrl('output') }).end();
            case 'PATCH /morfis/run/visibility':
                return json(response, { ...run, visibility: data.visibility, shareToken: 'token' });
            case 'POST /morfis/queued/cancel':
                cancelled.push('queued');
                return response.writeHead(204).end();
            case 'DELETE /resources/file':
            case 'DELETE /morfis/run':
                deleted.push(route);
                return response.writeHead(204).end();
            default:
                return response.writeHead(404).end();
        }
    });
    test.after(() =>
        [api, storage].forEach(({ server }) => {
            server.closeAllConnections();
            server.close();
        }),
    );
    return {
        url: `${api.url}/v1`,
        verify: () => {
            assert.deepEqual(leaks, []);
            assert.deepEqual(confirmed, ['photo', 'other', 'courtyard', 'courtyard']);
            assert.deepEqual(aborted, ['session']);
            assert.deepEqual(
                uploads.filter(({ path }) => path.startsWith('/video/')),
                [
                    { path: '/video/1', size: 131072, first: 65, last: 65 },
                    { path: '/video/1', size: 131072, first: 65, last: 65 },
                    { path: '/video/2', size: 1, first: 66, last: 66 },
                ],
            );
            assert.equal(downloads, 1);
            assert.equal(polls, 2);
            assert.equal(attempts.length, 5);
            assert.deepEqual(attempts[0].inputs, { prompt: 'Courtyard' });
            assert.deepEqual(attempts[1], {
                workflowKey: 'iris360',
                inputs: { photos: ['courtyard', 'photo'], prompt: 'Sunrise' },
                params: { preset: 'Pro' },
            });
            assert.deepEqual(attempts[2], { workflowKey: 'account-model', inputs: { image: ['file'] } });
            assert.deepEqual(attempts[3].inputs, { images: { group: ['courtyard', 'other'] } });
            assert.equal(attempts[4].title, 'denied');
            assert.deepEqual(cancelled, ['queued']);
            assert.deepEqual(deleted, ['DELETE /morfis/run', 'DELETE /resources/file']);
        },
    };
};
