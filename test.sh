#!/bin/sh
set -eu

sdk=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
consumer=$(mktemp -d "${TMPDIR:-/tmp}/speridlabs-sdk.XXXXXXXX")
trap 'rm -rf "$consumer"' EXIT

compiler="$sdk/typescript/node_modules/.bin/tsc"
"$compiler" -p "$sdk/typescript" --outDir "$consumer/package/dist"
cp "$sdk/typescript/package.json" "$sdk/README.md" "$consumer/package/"

export npm_config_offline=true UV_LINK_MODE=copy
npm pack "$consumer/package" --ignore-scripts --pack-destination "$consumer" --silent
npm install --prefix "$consumer" --no-package-lock --ignore-scripts --no-audit --no-fund \
    "$consumer"/speridlabs-sdk-*.tgz
cp "$sdk/tests/consumer.mts" "$consumer/"
"$compiler" --module NodeNext --target ES2023 --strict --noEmit "$consumer/consumer.mts"

uv build "$sdk/python" --out-dir "$consumer" --quiet
uv venv --python '>=3.11' "$consumer/venv" --quiet
uv pip install --python "$consumer/venv/bin/python" "$consumer"/speridlabs_sdk-*.whl --quiet
CONSUMER="$consumer" node --test "$sdk/tests/consumers.test.mjs"

if [ "$#" -gt 1 ]; then
    (shift; CONSUMER="$consumer" "$@")
fi

if [ -n "${1:-}" ]; then
    mkdir -p "$1/npm" "$1/pypi"
    cp "$consumer"/*.tgz "$1/npm/"
    cp "$consumer"/*.whl "$consumer"/*.tar.gz "$1/pypi/"
fi
