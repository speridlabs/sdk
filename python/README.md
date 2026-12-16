# Sperid for Python

Install from [GitHub](https://github.com/speridlabs/sdk) in a Python 3.11+ environment:

```sh
python -m pip install "git+https://github.com/speridlabs/sdk.git@main#subdirectory=python"
```

Run spatial AI models from Python 3.11 or later. Set `SPERIDLABS_API_KEY` in the server environment,
then discover models or estimate a run without spending credits:

```python
from speridlabs.sdk import Sperid

sdk = Sperid()
print(sdk.list_models())
print(sdk.estimate_cost({'workflowKey': 'iris360', 'inputs': {'photos': ['courtyard.jpg']}}))
```

To start a **paid** run, pass a local path or a completed resource ID. Store the returned ID.
Waiting does not submit another run, and the SDK never retries a paid submission automatically.

```python
from pathlib import Path

job = sdk.run_model('iris360', inputs={'photos': [Path('courtyard.jpg')]})
print(job['id'])
run = sdk.wait_run(job['id'])
if run['status'] == 'done':
    sdk.download(sdk.output_id(run, 'panorama.jpg'), 'panorama.jpg')
```

[Python guide](https://speridlabs.com/docs/sdk/python) · [Models](https://speridlabs.com/models)
