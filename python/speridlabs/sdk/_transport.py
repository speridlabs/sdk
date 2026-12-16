import json
import os
import time
from collections.abc import Callable, Generator, Iterable, Mapping
from contextlib import closing, contextmanager, suppress
from dataclasses import dataclass, field
from http.client import HTTPConnection, HTTPException, HTTPResponse, HTTPSConnection
from socket import SHUT_RDWR
from threading import Timer
from typing import TypeGuard, TypeVar
from urllib.parse import SplitResult, quote, urlencode, urljoin, urlsplit

from .errors import SperidError, check_duration, check_header, protocol_error, timeout_error
from .generated import OPERATIONS, Operation
from .types import Estimate, Json, Part, Submission

Result = TypeVar('Result')
Payload = Estimate | Submission | Mapping[str, str | int | list[int] | list[str] | list[Part]]


@dataclass(frozen=True, slots=True)
class Request:
    method: str
    url: str = field(repr=False)
    headers: Mapping[str, str] = field(default_factory=dict[str, str], repr=False)
    body: bytes | Callable[[], Iterable[bytes]] | None = field(default=None, repr=False)
    retry: bool = False
    redirect: bool = False
    deadline: float = float('inf')


def http_url(value: str) -> SplitResult:
    try:
        parsed = urlsplit(value)
        if parsed.scheme in ('http', 'https') and parsed.hostname and parsed.username is None and not parsed.fragment:
            return parsed
    except ValueError:
        raise protocol_error() from None
    raise protocol_error()


@contextmanager
def bounded_connection(client: HTTPConnection, seconds: float) -> Generator[None, None, None]:
    """Also cap total transfer time when individual reads never hit the socket timeout."""
    end = time.monotonic() + seconds
    client.connect()
    connection = client.sock
    if connection is None:
        raise ConnectionError

    def interrupt() -> None:
        with suppress(OSError):
            connection.shutdown(SHUT_RDWR)

    timer = Timer(max(0, end - time.monotonic()), interrupt)
    timer.daemon = True
    timer.start()
    try:
        yield
    finally:
        timer.cancel()
        if time.monotonic() >= end:
            raise TimeoutError from None


class Transport:
    def __init__(self, api_key: str | None, base_url: str, timeout: float) -> None:
        self._key = check_header(os.getenv('SPERIDLABS_API_KEY') if api_key is None else api_key, 'SPERIDLABS_API_KEY')
        self._timeout = check_duration(timeout)
        self._base = base_url.rstrip('/')
        if http_url(self._base).query:
            raise SperidError('configuration', 'Invalid API base URL.')

    def api(
        self,
        operation: Operation,
        matches: Callable[[Json], TypeGuard[Result]],
        *,
        identifier: str = '',
        body: Payload | None = None,
        query: Mapping[str, str | int | None] | None = None,
        deadline: float = float('inf'),
    ) -> Result:
        method, path = OPERATIONS[operation]
        if '{' in path and identifier in ('', '.', '..'):
            raise SperidError('configuration', 'Invalid run or resource ID.')
        encoded = quote(identifier, safe='')
        url = self._base + path.format(id=encoded, resourceId=encoded)
        params = urlencode({name: value for name, value in (query or {}).items() if value is not None})
        if params:
            url += '?' + params
        headers = {'X-API-Key': self._key}
        if body is not None:
            headers['Content-Type'] = 'application/json'
        request = Request(
            method,
            url,
            headers,
            body=json.dumps(body, allow_nan=False).encode() if body is not None else None,
            retry=method == 'GET',
            redirect=operation == 'accessResource',
            deadline=deadline,
        )

        def decode(response: HTTPResponse) -> Result:
            data: Json
            if request.redirect:
                target = response.getheader('Location')
                if response.status != 302 or not target:
                    raise protocol_error()
                data = http_url(urljoin(url, target)).geturl()
            elif response.status == 204:
                data = None
            else:
                data = json.loads(response.read())
            if not matches(data):
                raise protocol_error()
            return data

        return self.send(request, decode)

    def send(self, request: Request, consume: Callable[[HTTPResponse], Result]) -> Result:
        target = http_url(request.url)
        connection = HTTPSConnection if target.scheme == 'https' else HTTPConnection
        path = (target.path or '/') + (f'?{target.query}' if target.query else '')
        attempt = 0
        while True:
            remaining = min(self._timeout, request.deadline - time.monotonic())
            if remaining <= 0:
                raise timeout_error()
            try:
                with (
                    closing(connection(target.netloc, timeout=remaining)) as client,
                    bounded_connection(client, remaining),
                ):
                    body = request.body() if callable(request.body) else request.body
                    client.request(request.method, path, body, request.headers)
                    with client.getresponse() as response:
                        status = response.status
                        if 200 <= status < 300 or (request.redirect and status == 302):
                            return consume(response)
                        failure = SperidError('http', f'Request failed with HTTP {status}.', status)
            except TimeoutError:
                failure = timeout_error()
            except (OSError, HTTPException):
                failure = SperidError('network', 'Transfer interrupted or connection failed.')
            except ValueError:
                raise protocol_error() from None

            transient = failure.code in ('network', 'timeout') or failure.status in (408, 429, 500, 502, 503, 504)
            if not request.retry or not transient or attempt == 2:
                raise failure
            delay = 0.1 * 2**attempt
            if time.monotonic() + delay >= request.deadline:
                raise timeout_error()
            time.sleep(delay)
            attempt += 1
