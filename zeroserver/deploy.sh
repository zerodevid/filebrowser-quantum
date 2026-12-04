#!/usr/bin/env bash
# Build locally, ship to zeroserver, rebuild the thin image and restart.
#   ./zeroserver/deploy.sh             build + deploy current branch
#   ./zeroserver/deploy.sh --rollback  go back to the previous deployed image
#   ./zeroserver/deploy.sh --official  go back to the official gtstef/filebrowser:stable
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
HOST=${ZS_HOST:-zeroserver}
DIR=${ZS_DIR:-filebrowser-quantum}   # relative to the remote home dir

switch_image() {
  ssh "$HOST" "cd $DIR && sed -i 's#^\(\s*image:\).*#\1 $1#' docker-compose.yml && docker compose up -d"
}

health() {
  for _ in $(seq 1 20); do
    if ssh "$HOST" "curl -fsS -o /dev/null 127.0.0.1:8080/health"; then
      ssh "$HOST" "docker exec filebrowser-quantum ./filebrowser version | grep -i version"
      echo "==> healthy"; return 0
    fi
    sleep 2
  done
  echo "!! health check failed; logs:"; ssh "$HOST" "docker logs --tail 30 filebrowser-quantum"; return 1
}

case "${1:-}" in
  --rollback) switch_image filebrowser-quantum:previous; health; exit ;;
  --official) switch_image gtstef/filebrowser:stable; health; exit ;;
esac

"$ROOT/zeroserver/build.sh"
echo "==> upload"
rsync -az --delete "$ROOT/zeroserver/out/" "$HOST:$DIR/build/"
echo "==> image"
ssh "$HOST" "cd $DIR && (docker image inspect filebrowser-quantum:custom >/dev/null 2>&1 && docker tag filebrowser-quantum:custom filebrowser-quantum:previous || true) && docker build -q -t filebrowser-quantum:custom build && docker image prune -f >/dev/null && docker builder prune -f >/dev/null"
switch_image filebrowser-quantum:custom
health
