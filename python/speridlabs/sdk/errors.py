import math
import re
from typing import Literal

ErrorCode = Literal['http', 'timeout', 'network', 'protocol', 'configuration', 'output']


class SperidError(Exception):
    code: ErrorCode
    status: int | None

    def __init__(self, code: ErrorCode, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


def protocol_error() -> SperidError:
    return SperidError('protocol', 'Unexpected response from the API or file storage.')


def timeout_error() -> SperidError:
    return SperidError('timeout', 'The request or wait deadline expired.')


def check_duration(seconds: float) -> float:
    if not math.isfinite(seconds) or not 0 < seconds <= 2_147_483:
        raise SperidError('configuration', 'Expected a positive timeout or interval in seconds.')
    return seconds


def check_header(value: str | None, name: str) -> str:
    if not value or not re.fullmatch(r'[\x21-\x7e]{1,255}', value):
        raise SperidError('configuration', f'Missing or invalid {name}.')
    return value
