from typing import TypeGuard

from .types import Cost, Created, Json, Model, Run, RunPage


def empty(value: Json) -> TypeGuard[None]:
    return value is None


def link(value: Json) -> TypeGuard[str]:
    return isinstance(value, str)


def models(data: Json) -> TypeGuard[list[Model]]:
    return isinstance(data, list) and all(
        isinstance(item, dict)
        and all(isinstance(item.get(key), str) for key in ('key', 'status', 'displayName', 'description', 'version'))
        and all(isinstance(item.get(key), dict) for key in ('inputSchema', 'outputSchema'))
        and isinstance(schema := item.get('paramsSchema'), dict)
        and isinstance(schema.get('presets'), dict)
        and isinstance(schema.get('properties'), dict)
        for item in data
    )


def created(data: Json) -> TypeGuard[Created]:
    return isinstance(data, dict) and isinstance(data.get('id'), str) and bool(data['id'])


def cost(data: Json) -> TypeGuard[Cost]:
    return isinstance(data, dict) and isinstance(data.get('cost'), (float, int))


def resources(data: Json) -> bool:
    return isinstance(data, list) and all(
        isinstance(item, dict)
        and item.get('status') in ('pending', 'completed')
        and ((size := item.get('size')) is None or (type(size) is int and size >= 0))
        and isinstance(item.get('createdAt'), str)
        and all(key in item and isinstance(item[key], str | None) for key in ('name', 'url'))
        and created(item)
        for item in data
    )


def run(data: Json) -> TypeGuard[Run]:
    return (
        isinstance(data, dict)
        and data.get('status') in ('idle', 'queued', 'running', 'done', 'failed', 'cancelled', 'blocked')
        and all(isinstance(data.get(key), str) for key in ('workflowKey', 'title', 'createdAt'))
        and all(key in data and isinstance(data[key], str | None) for key in ('startedAt', 'finishedAt'))
        and isinstance(data.get('progress'), (int, float))
        and resources(data.get('outputResources'))
        and ('inputResources' not in data or resources(data['inputResources']))
        and created(data)
    )


def page(data: Json) -> TypeGuard[RunPage]:
    if not isinstance(data, dict):
        return False
    items = data.get('items')
    return (
        isinstance(items, list)
        and all(run(item) for item in items)
        and all(isinstance(data.get(key), int) for key in ('limit', 'total', 'offset'))
    )
