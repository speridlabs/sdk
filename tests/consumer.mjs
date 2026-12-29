import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { file, Sperid, SperidError } from '@speridlabs/sdk';

const baseUrl = process.argv[2];
if (!baseUrl?.startsWith('http://127.0.0.1:')) throw new Error('Expected a local test server.');
const client = new Sperid({ baseUrl });
const reject = (call, code, status) =>
    assert.rejects(call, (error) => {
        assert.ok(error instanceof SperidError);
        assert.equal(error.code, code);
        assert.equal(error.status, status);
        assert.doesNotMatch(`${error.stack}${JSON.stringify(error)}`, /test-key|private-signature/);
        return true;
    });

const [model] = await client.listModels();
await reject(client.runModel('iris360', { inputs: { photos: [{ path: 'courtyard.jpg' }] } }), 'configuration');
assert.equal(await client.upload('video.mp4'), 'video');
await reject(client.upload('broken.mp4'), 'protocol');
await reject(client.upload('redirect.jpg', 'image/jpg'), 'http', 307);
await reject(client.upload('unknown.unsupported'), 'http', 400);
assert.deepEqual(await client.uploadFolder('scene'), { scene: ['photo'], 'scene/back': ['other'] });
const request = { workflowKey: 'iris360', inputs: { prompt: 'Courtyard' }, params: { preset: 'Pro' } };
const estimate = await client.estimateCost({ workflowKey: 'iris360', inputs: { photos: ['courtyard.jpg'] } });
assert.equal(estimate.cost, 11);
await reject(client.createRun(request), 'network');
const { id } = await client.runModel('iris360', {
    inputs: { photos: [file('courtyard.jpg'), 'photo'], prompt: 'Sunrise' },
    params: { preset: 'Pro' },
});
await reject(client.waitRun('pending', { timeoutMs: 50 }), 'timeout');
const run = await client.waitRun(id, { pollIntervalMs: 5 });
assert.equal(run.outputResources[0].size, 13);
await reject(client.getRun('invalid-size'), 'protocol');
const output = client.outputId(run, 'panorama.jpg');
assert.equal(output, 'file');
await client.runModel(model.key, { inputs: { image: [output] } });
await client.runModel(model.key, { inputs: { images: { group: [file('courtyard.jpg'), 'other'] } } });
await reject(client.createRun({ ...request, title: 'denied' }), 'http', 402);
assert.equal((await client.listRuns({ limit: 2, workflowKey: 'iris360' })).items[0].id, id);
const other = new Sperid({ baseUrl, apiKey: 'other-key' });
assert.equal((await other.waitRun('second')).status, 'failed');
assert.equal((await client.waitRun('refused')).status, 'blocked');
await reject(client.getRun('redirect'), 'http', 302);
await reject(new Sperid({ baseUrl, timeoutMs: 50 }).getRun('slow'), 'timeout');
assert.match(await client.access(output, { token: 'a+b' }), /\/output\?/);
await client.download(output, 'download.jpg', { token: 'a+b' });
assert.equal(await readFile('download.jpg', 'utf8'), 'binary-result');
assert.equal((await client.setVisibility(id, 'shared')).shareToken, 'token');
await client.cancelRun('queued');
await client.deleteRun(id);
await client.deleteResource(output);
