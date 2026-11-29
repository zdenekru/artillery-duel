#!/usr/bin/env bash
#
# Serve the game locally so Artillery Duel can be played/tested
# before pushing to GitHub Pages.
#
# Usage: bash tools/serve.sh [port]

set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-8000}"

echo "Game:        http://127.0.0.1:$PORT/"
echo "Debug mode:  http://127.0.0.1:$PORT/?debug=1"
echo "Logic tests: http://127.0.0.1:$PORT/tests/"
echo "Press Ctrl+C to stop."
exec python3 -m http.server "$PORT" --bind 127.0.0.1
