#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

PORT="${PORT:-3000}"
DIST_DIR="$PROJECT_DIR/dist"
WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"

mkdir -p "$DIST_DIR" "$WEB_DIR"

# Per-command timing is retained for build and server setup diagnostics.
/usr/bin/time -p npm install --no-audit --no-fund

# This project is a static browser app. Copy the deployable source into the project-owned dist directory.
/usr/bin/time -p bash -c 'rm -rf dist/* && cp index.html style.css game.js dist/ && test -f dist/index.html'

/usr/bin/time -p python3 - <<'PY'
import json, os
project = '/home/runner/work/PlayGround/PlayGround'
directory = project + '/dist'
web_dir = os.environ.get('OPENCODE_WEB_DIR', '/home/runner/work/_temp/omgithub-web')
os.makedirs(web_dir, exist_ok=True)
with open(web_dir + '/deployment-output.json', 'w', encoding='utf-8') as f:
    json.dump({'project': project, 'directory': directory}, f)
PY

cd "$DIST_DIR"
exec /usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0
