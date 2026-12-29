# Customer contract SHA-256: 274b61ebe55c6aa7a984c12677c042aef48c5abe7b7b331b164ab167faeee2fd
from typing import Final, Literal, NotRequired, TypedDict

BASE_URL: Final = 'https://api.speridlabs.com'

Operation = Literal[
    'listMorfis',
    'createMorfi',
    'getMorfi',
    'deleteMorfi',
    'cancelExecution',
    'setVisibility',
    'accessResource',
    'confirmUpload',
    'initMultipartUpload',
    'abortMultipartUpload',
    'completeMultipartUpload',
    'getMultipartPartUrls',
    'requestPresignedUpload',
    'deleteResource',
    'listWorkflows',
    'computeCost',
]

OPERATIONS: Final[dict[Operation, tuple[str, str]]] = {
    'listMorfis': ('GET', '/morfis/'),
    'createMorfi': ('POST', '/morfis/'),
    'getMorfi': ('GET', '/morfis/{id}'),
    'deleteMorfi': ('DELETE', '/morfis/{id}'),
    'cancelExecution': ('POST', '/morfis/{id}/cancel'),
    'setVisibility': ('PATCH', '/morfis/{id}/visibility'),
    'accessResource': ('GET', '/resources/access/{id}'),
    'confirmUpload': ('POST', '/resources/confirm'),
    'initMultipartUpload': ('POST', '/resources/multipart'),
    'abortMultipartUpload': ('POST', '/resources/multipart/{resourceId}/abort'),
    'completeMultipartUpload': ('POST', '/resources/multipart/{resourceId}/complete'),
    'getMultipartPartUrls': ('POST', '/resources/multipart/{resourceId}/parts'),
    'requestPresignedUpload': ('POST', '/resources/presign'),
    'deleteResource': ('DELETE', '/resources/{resourceId}'),
    'listWorkflows': ('GET', '/workflows/'),
    'computeCost': ('POST', '/workflows/cost'),
}

UPLOAD_CONTENT_TYPES: Final[dict[str, str]] = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.mkv': 'video/x-matroska',
    '.3gp': 'video/3gpp',
    '.3g2': 'video/3gpp2',
    '.ogv': 'video/ogg',
    '.mpg': 'video/mpeg',
    '.mpeg': 'video/mpeg',
    '.zip': 'application/zip',
}

Iris360Inputs1 = TypedDict('Iris360Inputs1', {
    'photos': list[str],
    'panorama': NotRequired[list[str]],
    'prompt': NotRequired[str],
})

Iris360Inputs2 = TypedDict('Iris360Inputs2', {
    'photos': NotRequired[list[str]],
    'panorama': list[str],
    'prompt': NotRequired[str],
})

Iris360Inputs3 = TypedDict('Iris360Inputs3', {
    'photos': NotRequired[list[str]],
    'panorama': NotRequired[list[str]],
    'prompt': str,
})

Iris360Inputs = Iris360Inputs1 | Iris360Inputs2 | Iris360Inputs3

Iris360Params = TypedDict('Iris360Params', {
    'preset': NotRequired[Literal['Pro', 'Dev', 'Fast']],
    'model': NotRequired[Literal['pro', 'dev', 'fast']],
    'width': NotRequired[Literal[2048, 3200, 4096, 8192]],
    'enhance': NotRequired[bool],
    'seed': NotRequired[int],
})

Iris360Output = Literal['panorama.jpg', 'preview.jpg']

Iris360Outputs = TypedDict('Iris360Outputs', {
    'panorama.jpg': str,
    'preview.jpg': str,
})

Iris360Request = TypedDict('Iris360Request', {
    'workflowKey': Literal['iris360'],
    'inputs': Iris360Inputs,
    'params': NotRequired[Iris360Params],
    'title': NotRequired[str],
    'externalId': NotRequired[str],
})

MundusInputs1 = TypedDict('MundusInputs1', {
    'photos': list[str],
    'panorama': NotRequired[list[str]],
    'prompt': NotRequired[str],
})

MundusInputs2 = TypedDict('MundusInputs2', {
    'photos': NotRequired[list[str]],
    'panorama': list[str],
    'prompt': NotRequired[str],
})

MundusInputs3 = TypedDict('MundusInputs3', {
    'photos': NotRequired[list[str]],
    'panorama': NotRequired[list[str]],
    'prompt': str,
})

MundusInputs = MundusInputs1 | MundusInputs2 | MundusInputs3

MundusParams = TypedDict('MundusParams', {
    'preset': NotRequired[Literal['Fast', 'Dev', 'Pro']],
    'model': NotRequired[Literal['fast', 'dev', 'pro']],
    'width': NotRequired[Literal[4096, 8192]],
})

MundusOutput = Literal['model.sog', 'model.ply', 'panorama.jpg', 'preview.jpg', 'depth_preview.png']

MundusOutputs = TypedDict('MundusOutputs', {
    'model.sog': str,
    'model.ply': str,
    'panorama.jpg': str,
    'preview.jpg': str,
    'depth_preview.png': str,
})

MundusRequest = TypedDict('MundusRequest', {
    'workflowKey': Literal['mundus'],
    'inputs': MundusInputs,
    'params': NotRequired[MundusParams],
    'title': NotRequired[str],
    'externalId': NotRequired[str],
})

RunRequest = Iris360Request | MundusRequest

PublicModelKey = Literal['iris360', 'mundus']
