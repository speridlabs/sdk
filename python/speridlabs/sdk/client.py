import time
from pathlib import Path

from ._files import download, resolve_inputs, upload, upload_folder
from ._responses import cost, created, empty, link, models, page, run
from ._transport import Transport
from .errors import SperidError, check_duration, timeout_error
from .generated import BASE_URL, PublicModelKey
from .types import (
    Cost, Created, DiscoveredRequest, Estimate, Groups, Model, ModelInputs, ModelKey,
    Params, Run, RunPage, RunStatus, Submission, Visibility,
)


class Sperid:
    def __init__(self, *, api_key: str | None = None, base_url: str = BASE_URL, timeout: float = 120) -> None:
        self._transport = Transport(api_key, base_url, timeout)

    def list_models(self) -> list[Model]:
        return self._transport.api('listWorkflows', models)

    def upload(self, path: str | Path, content_type: str | None = None) -> str:
        return upload(self._transport, Path(path), content_type)

    def upload_folder(self, path: str | Path) -> Groups:
        return upload_folder(self._transport, Path(path))

    def estimate_cost(self, request: Estimate) -> Cost:
        return self._transport.api('computeCost', cost, body=request)

    def run_model(
        self,
        key: PublicModelKey | ModelKey,
        *,
        inputs: ModelInputs,
        params: Params | None = None,
        title: str | None = None,
        external_id: str | None = None,
    ) -> Created:
        """Upload local paths, preserve completed resource IDs and submit once without waiting."""
        request: DiscoveredRequest = {'workflowKey': ModelKey(key), 'inputs': resolve_inputs(self._transport, inputs)}
        if params is not None:
            request['params'] = params
        if title is not None:
            request['title'] = title
        if external_id is not None:
            request['externalId'] = external_id
        return self.create_run(request)

    def create_run(self, request: Submission) -> Created:
        return self._transport.api('createMorfi', created, body=request)

    def list_runs(
        self,
        *,
        limit: int | None = None,
        offset: int | None = None,
        status: RunStatus | None = None,
        workflow_key: str | None = None,
        q: str | None = None,
        from_date: str | None = None,
        to_date: str | None = None,
    ) -> RunPage:
        query = {
            'limit': limit, 'offset': offset, 'status': status, 'workflowKey': workflow_key,
            'q': q, 'from': from_date, 'to': to_date,
        }
        return self._transport.api('listMorfis', page, query=query)

    def get_run(self, run_id: str, *, token: str | None = None) -> Run:
        return self._transport.api('getMorfi', run, identifier=run_id, query={'token': token})

    def wait_run(self, run_id: str, *, timeout: float = 900, poll_interval: float = 2, token: str | None = None) -> Run:
        deadline = time.monotonic() + check_duration(timeout)
        interval = check_duration(poll_interval)
        while time.monotonic() < deadline:
            current = self._transport.api(
                'getMorfi',
                run,
                identifier=run_id,
                query={'token': token},
                deadline=deadline,
            )
            if current['status'] in ('done', 'failed', 'cancelled', 'blocked'):
                return current
            time.sleep(max(0, min(interval, deadline - time.monotonic())))
        raise timeout_error()

    @staticmethod
    def output_id(run: Run, name: str) -> str:
        if run['status'] == 'done':
            for item in run['outputResources']:
                if item['status'] == 'completed' and item['name'] == name:
                    return item['id']
        raise SperidError('output', 'No completed output with this name.')

    def access(self, resource_id: str, *, token: str | None = None) -> str:
        return self._transport.api('accessResource', link, identifier=resource_id, query={'token': token})

    def download(self, resource_id: str, destination: str | Path, *, token: str | None = None) -> None:
        download(self._transport, self.access(resource_id, token=token), Path(destination))

    def set_visibility(self, run_id: str, visibility: Visibility) -> Run:
        return self._transport.api(
            'setVisibility',
            run,
            identifier=run_id,
            body={'visibility': visibility},
        )

    def cancel_run(self, run_id: str) -> None:
        self._transport.api('cancelExecution', empty, identifier=run_id)

    def delete_run(self, run_id: str) -> None:
        self._transport.api('deleteMorfi', empty, identifier=run_id)

    def delete_resource(self, resource_id: str) -> None:
        self._transport.api('deleteResource', empty, identifier=resource_id)
