from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Literal, NewType, NotRequired, TypedDict

from .generated import RunRequest

ModelKey = NewType('ModelKey', str)
Visibility = Literal['private', 'shared', 'public']
RunStatus = Literal['idle', 'queued', 'running', 'done', 'failed', 'cancelled', 'blocked']
ParamValue = str | bool | float
Params = dict[str, ParamValue]
StoredParams = dict[str, ParamValue | None]
Groups = dict[str, list[str]]
Files = Sequence[Path | str]
ModelInputs = Mapping[str, str | Files | Mapping[str, Files]]
Json = str | int | float | bool | None | list['Json'] | dict[str, 'Json']


class ParamSchema(TypedDict):
    presets: dict[str, Params]
    properties: dict[str, Json]
    defaultPreset: NotRequired[str]


class Model(TypedDict):
    key: ModelKey
    status: str
    version: str
    displayName: str
    description: str
    inputSchema: dict[str, Json]
    paramsSchema: ParamSchema
    outputSchema: dict[str, Json]


class DiscoveredRequest(TypedDict):
    workflowKey: ModelKey
    inputs: dict[str, str | list[str] | Groups]
    params: NotRequired[Params]
    title: NotRequired[str]
    externalId: NotRequired[str]


Submission = RunRequest | DiscoveredRequest


class Estimate(TypedDict):
    workflowKey: str
    inputs: NotRequired[dict[str, str | list[str]]]
    params: NotRequired[Params]


class Cost(TypedDict):
    cost: float


class Created(TypedDict):
    id: str


class Resource(TypedDict):
    id: str
    name: str | None
    url: str | None
    status: Literal['pending', 'completed']
    size: NotRequired[int | None]
    createdAt: str


class Run(Created):
    workflowKey: str
    title: str
    status: RunStatus
    progress: float
    createdAt: str
    startedAt: str | None
    finishedAt: str | None
    outputResources: list[Resource]
    inputResources: NotRequired[list[Resource]]
    externalId: NotRequired[str | None]
    visibility: NotRequired[Visibility]
    shareToken: NotRequired[str | None]
    params: NotRequired[StoredParams]
    metrics: NotRequired[dict[str, object]]


class RunPage(TypedDict):
    items: list[Run]
    total: int
    limit: int
    offset: int


class Part(TypedDict):
    partNumber: int
    etag: str
