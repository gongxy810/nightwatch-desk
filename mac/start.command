#!/bin/zsh
cd "$(dirname "$0")" || exit 1
[ -d node_modules ] || npm ci
exec npm start
