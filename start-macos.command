#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' 'Install a compatible Node.js 22 or newer runtime, then reopen this launcher.' >&2
  exit 1
fi
exec node app.mjs "$@"
