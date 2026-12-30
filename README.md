# Sperid SDKs

[Sperid](https://speridlabs.com) turns text and reference photos into spatial media. Use the
[Python](python/) or [TypeScript](typescript/) client to discover models, estimate a run, upload files
and download results from your own server. Both clients have **zero runtime dependencies**.

![The Sperid Create page with a gallery of example panoramas](assets/sperid.webp)

[Model guides](https://speridlabs.com/models) · [HTTP API](https://speridlabs.com/docs/http) · [API reference](https://speridlabs.com/docs/api)

## Install from GitHub

The SDKs are available here as source, not on npm or PyPI. For a reproducible build, pin a reviewed
commit instead of tracking `main`.

### Python 3.11+

Install into your project's virtual environment:

```sh
python -m pip install "git+https://github.com/speridlabs/sdk.git@main#subdirectory=python"
```

The distribution is `speridlabs-sdk`; import it as `speridlabs.sdk`.

### TypeScript · Node.js 24+

From the root of your Node.js project, build and install the local ES module:

```sh
git clone --depth 1 https://github.com/speridlabs/sdk.git sperid-sdk
npm ci --prefix sperid-sdk/typescript --ignore-scripts
npm run build --prefix sperid-sdk/typescript
npm install ./sperid-sdk/typescript
```

## Connect your account

Create a key in **Build → API** and set `SPERIDLABS_API_KEY` in the server environment. An Enterprise
membership or an individual grant is required. The clients do not use a browser login. For a service
with multiple accounts, create a separate client per key with `Sperid(api_key=key)` or
`new Sperid({ apiKey: key })`. Never put a key in browser code, a URL, a prompt or source control.

Start with discovery. It uploads nothing and spends no credits.

```python
from speridlabs.sdk import Sperid

sdk = Sperid()
for model in sdk.list_models():
    print(model['key'], model['displayName'])
    print('Inputs:', model['inputSchema'])
    print('Settings:', model['paramsSchema'])
    print('Outputs:', model['outputSchema']['properties'])
```

```ts
import { Sperid } from '@speridlabs/sdk';

const sdk = new Sperid();
for (const model of await sdk.listModels()) {
    console.log(model.key, model.displayName);
    console.log('Inputs:', model.inputSchema);
    console.log('Settings:', model.paramsSchema);
    console.log('Outputs:', model.outputSchema.properties);
}
```

Discovery reports the models visible to the caller, not a list of granted permissions. A public
model can appear even when a key has expired. A successful authenticated estimate checks access
without starting a run. Each operation is authorized by the server.

## Create a panorama

Save a photo as `courtyard.jpg`. The estimate uses filenames, not uploaded bytes. Include the same
input counts and settings as the run: estimates do not validate files or reserve credits.
**Each submission spends Tokens3D.** Run one example, not both, for a single generation.
To check the price without spending credits, stop after printing the estimate. Save the returned
run ID before waiting so that you can resume after a restart.

### TypeScript

```ts
import { Sperid, file } from '@speridlabs/sdk';

const sdk = new Sperid();
const params = { preset: 'Pro' } as const;
const quote = await sdk.estimateCost({ workflowKey: 'iris360', inputs: { photos: ['courtyard.jpg'] }, params });
console.log(quote.cost);

const { id } = await sdk.runModel('iris360', { inputs: { photos: [file('courtyard.jpg')] }, params });
console.log(id);
const run = await sdk.waitRun(id);
if (run.status === 'done') await sdk.download(sdk.outputId(run, 'panorama.jpg'), 'panorama.jpg');
```

### Python

```python
from pathlib import Path
from speridlabs.sdk import Sperid

sdk = Sperid()
quote = sdk.estimate_cost({
    'workflowKey': 'iris360', 'inputs': {'photos': ['courtyard.jpg']}, 'params': {'preset': 'Pro'},
})
print(quote['cost'])

job = sdk.run_model('iris360', inputs={'photos': [Path('courtyard.jpg')]}, params={'preset': 'Pro'})
print(job['id'])
run = sdk.wait_run(job['id'])
if run['status'] == 'done':
    sdk.download(sdk.output_id(run, 'panorama.jpg'), 'panorama.jpg')
```

## Files and runs

- `listModels()` / `list_models()` returns the models available to your account. Use the returned key
  for account-specific models. Generated types only name public models. The server enforces permissions,
  file limits and supported combinations. See the [model guides](https://speridlabs.com/models).
- Pass `file(path)` / `Path(path)` in a file list to upload automatically. Strings in those lists are
  completed resource IDs, not local paths. For a text-only run, supply `inputs: { prompt: 'A mountain lake' }`.
  To reuse a completed panorama, pass the ID of its `panorama.jpg` output, not `preview.jpg`, in the
  `panorama` list with the Pro preset.
- `upload(path)` streams a file using the server's single or multipart upload plan. The SDK infers the
  media type of supported photos, videos and ZIP files from the extension. Pass a second argument to
  set the media type explicitly, for example `upload('photo.jpg', 'image/jpeg')`.
- `uploadFolder` /
  `upload_folder` groups files by directory and skips symlinks; only point it at intended inputs.
  Flatten nested group names before passing them to a model that accepts folders. `createRun` /
  `create_run` accepts an API request with completed IDs and does not upload anything.
- Set `externalId` / `external_id` (up to 128 characters) to keep your own ID on a run. It comes back with
  the run and does not prevent duplicates.
- `getRun` / `get_run` checks progress once. `waitRun` / `wait_run` polls every two seconds for up to
  15 minutes and returns on `done`, `failed`, `cancelled` or `blocked`: a blocked run asked for
  content we do not allow, and is not refunded. A timeout stops waiting, not execution.
  Resume with the saved ID. Override the wait using `{ timeoutMs, pollIntervalMs }` or
  `timeout=…, poll_interval=…` (seconds).
  Output resources include `size` in bytes when known; it can be `null` for pending or older resources.
- `listRuns({ workflowKey: 'iris360' })` / `list_runs(workflow_key='iris360')` returns that model's
  runs newest first. Combine the model filter with `status`, `q` (title), `limit` and `offset`.
- `setVisibility` / `set_visibility` accepts `private`, `shared` or `public`. Treat `shareToken` and
  temporary URLs from `access` as secrets. `download` streams to a temporary file before replacing the
  destination. Storage requests never include your API key.
- `cancelRun` / `cancel_run` refunds queued work only. `deleteRun` / `delete_run` can terminate a running job
  without refund. `deleteResource` / `delete_resource` removes an owned file.

## Errors and retries

Paid submissions are **never automatically retried**. If the connection drops after submitting, check
`listRuns({ limit: 10 })` / `list_runs(limit=10)` or your Library before sending another request.
API reads and signed PUTs retry transient failures at most twice. Each attempt defaults to 120 seconds.
Inspect `SperidError.code` and `SperidError.status` (for example, HTTP 402 for insufficient credits, or 429
after 20 runs started in a minute).

## Test the packages

From the directory containing this README, with Node.js 24+, Python 3.11+ and uv installed:

```sh
npm ci --prefix typescript --ignore-scripts
sh test.sh ./dist
```

This builds and installs an npm tarball and Python wheel into clean consumers, checks the TypeScript
declarations and exercises both clients against loopback API and storage servers. No real key is needed.
Install the tested builds with `npm install ./dist/npm/*.tgz` or `uv pip install ./dist/pypi/*.whl`.
This repository is a one-way mirror. Please report problems in [Issues](https://github.com/speridlabs/sdk/issues)
with your runtime version and a minimal reproduction. Omit keys, private files, signed URLs and share tokens.
