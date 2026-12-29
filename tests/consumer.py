import sys
from collections.abc import Generator
from contextlib import contextmanager
from importlib.resources import files
from pathlib import Path
from typing import assert_type

from speridlabs.sdk import Estimate, Sperid, SperidError
from speridlabs.sdk.generated import RunRequest


@contextmanager
def reject(code: str, status: int | None = None) -> Generator[None, None, None]:
    try:
        yield
    except SperidError as error:
        assert error.code == code and error.status == status, repr(error)
        assert 'test-key' not in repr(error) and 'private-signature' not in repr(error)
    else:
        raise AssertionError('Expected a SperidError')


assert files('speridlabs.sdk').joinpath('py.typed').is_file()
base_url = sys.argv[1]
if not base_url.startswith('http://127.0.0.1:'):
    raise AssertionError('Expected a local test server.')
client = Sperid(base_url=base_url)
model = client.list_models()[0]
assert client.upload('video.mp4') == 'video'
with reject('protocol'):
    client.upload('broken.mp4')
with reject('http', 307):
    client.upload('redirect.jpg', 'image/jpg')
with reject('http', 400):
    client.upload('unknown.unsupported')
assert client.upload_folder(Path('scene')) == {'scene': ['photo'], 'scene/back': ['other']}
request: RunRequest = {'workflowKey': 'iris360', 'inputs': {'prompt': 'Courtyard'}, 'params': {'preset': 'Pro'}}
estimate: Estimate = {'workflowKey': 'iris360', 'inputs': {'photos': ['courtyard.jpg']}}
assert_type(estimate.get('params'), dict[str, str | bool | float] | None)
assert client.estimate_cost(estimate)['cost'] == 11
with reject('network'):
    client.create_run(request)
run_id = client.run_model(
    'iris360',
    inputs={'photos': [Path('courtyard.jpg'), 'photo'], 'prompt': 'Sunrise'},
    params={'preset': 'Pro'},
)['id']
with reject('timeout'):
    client.wait_run('pending', timeout=0.05)
run = client.wait_run(run_id, poll_interval=0.005)
assert_type(run.get('params'), dict[str, str | bool | float | None] | None)
assert assert_type(run['outputResources'][0].get('size'), int | None) == 13
with reject('protocol'):
    client.get_run('invalid-size')
file = client.output_id(run, 'panorama.jpg')
assert file == 'file'
client.run_model(model['key'], inputs={'image': [file]})
client.run_model(model['key'], inputs={'images': {'group': [Path('courtyard.jpg'), 'other']}})
with reject('http', 402):
    client.create_run({**request, 'title': 'denied'})
assert client.list_runs(limit=2, workflow_key='iris360')['items'][0]['id'] == run_id
other = Sperid(base_url=base_url, api_key='other-key')
assert other.wait_run('second')['status'] == 'failed'
assert client.wait_run('refused')['status'] == 'blocked'
with reject('http', 302):
    client.get_run('redirect')
with reject('timeout'):
    Sperid(base_url=base_url, timeout=0.05).get_run('slow')
assert '/output?' in client.access(file, token='a+b')
client.download(file, 'download.jpg', token='a+b')
assert Path('download.jpg').read_bytes() == b'binary-result'
assert client.set_visibility(run_id, 'shared').get('shareToken') == 'token'
client.cancel_run('queued')
client.delete_run(run_id)
client.delete_resource(file)
