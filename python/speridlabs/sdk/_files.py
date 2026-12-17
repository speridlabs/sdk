from collections.abc import Iterator, Mapping
from contextlib import suppress
from http.client import HTTPResponse
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import BinaryIO, Literal, TypedDict, TypeGuard

from ._responses import empty
from ._transport import Request, Transport
from .errors import SperidError, protocol_error
from .generated import UPLOAD_CONTENT_TYPES
from .types import Files, Groups, Json, ModelInputs, Part


def resolve_inputs(transport: Transport, inputs: ModelInputs) -> dict[str, str | list[str] | Groups]:
    def ids(values: Files) -> list[str]:
        return [upload(transport, value) if isinstance(value, Path) else value for value in values]

    resolved: dict[str, str | list[str] | Groups] = {}
    for name, value in inputs.items():
        match value:
            case str():
                resolved[name] = value
            case Mapping():
                resolved[name] = {folder: ids(entries) for folder, entries in value.items()}
            case _:
                resolved[name] = ids(value)
    return resolved


class Single(TypedDict):
    kind: Literal['single']
    resourceId: str
    uploadUrl: str


class Multipart(TypedDict):
    kind: Literal['multipart']
    resourceId: str
    uploadId: str
    partCount: int
    partSize: int


class PartUrl(TypedDict):
    url: str
    partNumber: int


class Completed(TypedDict):
    status: Literal['completed']
    resourceId: str


def _plan(data: Json) -> TypeGuard[Single | Multipart]:
    match data:
        case {'kind': 'single', 'resourceId': str(), 'uploadUrl': str()}:
            return True
        case {'kind': 'multipart', 'resourceId': str(), 'uploadId': str(), 'partCount': int(), 'partSize': int()}:
            return True
        case _:
            return False


def _part_urls(data: Json) -> TypeGuard[list[PartUrl]]:
    return isinstance(data, list) and all(
        isinstance(item, dict) and isinstance(item.get('url'), str) and isinstance(item.get('partNumber'), int)
        for item in data
    )


def _completed(data: Json) -> TypeGuard[Completed]:
    return isinstance(data, dict) and data.get('status') == 'completed' and isinstance(data.get('resourceId'), str)


def _confirmed(data: Json) -> TypeGuard[list[Completed]]:
    return isinstance(data, list) and len(data) == 1 and _completed(data[0])


def _put(
    transport: Transport, url: str, file: BinaryIO, *, offset: int, length: int, content_type: str | None = None
) -> str | None:
    def chunks() -> Iterator[bytes]:
        file.seek(offset)
        remaining = length
        while remaining:
            chunk = file.read(min(64 * 1024, remaining))
            if not chunk:
                raise SperidError('protocol', 'The upload file changed while being read.')
            remaining -= len(chunk)
            yield chunk

    headers = {'Content-Length': str(length)}
    if content_type:
        headers['Content-Type'] = content_type
    request = Request('PUT', url, headers, body=chunks, retry=True)
    return transport.send(request, lambda response: response.getheader('ETag'))


def upload(transport: Transport, path: Path, content_type: str | None = None) -> str:
    if content_type is None:
        content_type = UPLOAD_CONTENT_TYPES.get(path.suffix.lower(), 'application/octet-stream')
    with path.open('rb') as file:
        size = path.stat().st_size
        body = {'filename': path.name, 'contentType': content_type, 'size': size}
        plan = transport.api('initMultipartUpload', _plan, body=body)
        resource_id = plan['resourceId']
        if plan['kind'] == 'single':
            _put(transport, plan['uploadUrl'], file, offset=0, length=size, content_type=content_type)
            result = transport.api('confirmUpload', _confirmed, body={'resourceIds': [resource_id]})
            if result[0]['resourceId'] != resource_id:
                raise protocol_error()
            return resource_id

        upload_id = plan['uploadId']
        count, part_size = plan['partCount'], plan['partSize']
        parts: list[Part] = []
        try:
            if part_size <= 0 or count > 10_000 or count != (size + part_size - 1) // part_size:
                raise protocol_error()
            for first in range(1, count + 1, 100):
                numbers = list(range(first, min(first + 100, count + 1)))
                urls = transport.api(
                    'getMultipartPartUrls',
                    _part_urls,
                    identifier=resource_id,
                    body={'uploadId': upload_id, 'partNumbers': numbers},
                )
                by_number = {item['partNumber']: item['url'] for item in urls}
                for number in numbers:
                    target = by_number.get(number)
                    if not target:
                        raise protocol_error()
                    start = (number - 1) * part_size
                    etag = _put(transport, target, file, offset=start, length=min(part_size, size - start))
                    if not etag:
                        raise protocol_error()
                    parts.append({'partNumber': number, 'etag': etag})
            completed = transport.api(
                'completeMultipartUpload',
                _completed,
                identifier=resource_id,
                body={'uploadId': upload_id, 'parts': parts},
            )
            if completed['resourceId'] != resource_id:
                raise protocol_error()
            return resource_id
        except (SperidError, OSError, KeyboardInterrupt):
            with suppress(SperidError):
                transport.api(
                    'abortMultipartUpload', empty, identifier=resource_id, body={'uploadId': upload_id}
                )
            raise


def upload_folder(transport: Transport, path: Path) -> Groups:
    groups: Groups = {}

    def visit(folder: Path, name: str) -> None:
        entries = sorted(item for item in folder.iterdir() if not item.is_symlink())
        ids = [upload(transport, item) for item in entries if item.is_file()]
        if ids:
            groups[name] = ids
        for child in entries:
            if child.is_dir():
                visit(child, f'{name}/{child.name}')

    visit(path, path.resolve().name)
    return groups


def download(transport: Transport, url: str, destination: Path) -> None:
    with TemporaryDirectory(dir=destination.parent) as folder:
        temporary = Path(folder) / 'download'

        def save(response: HTTPResponse) -> None:
            with temporary.open('wb') as file:
                while chunk := response.read(64 * 1024):
                    file.write(chunk)
                if response.length:
                    raise SperidError('network', 'The download ended early.')

        transport.send(Request('GET', url), save)
        temporary.replace(destination)
