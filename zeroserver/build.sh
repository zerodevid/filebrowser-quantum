#!/usr/bin/env bash
# Build frontend + linux/amd64 backend into zeroserver/out/.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT="$ROOT/zeroserver/out"
VERSION="$(git -C "$ROOT" describe --tags --always)-zs"
COMMIT="$(git -C "$ROOT" rev-parse --short HEAD)"

echo "==> frontend"
cd "$ROOT/frontend"
[ -d node_modules ] && [ node_modules -nt package-lock.json ] || npm ci --no-audit --no-fund
npm run build >/dev/null

echo "==> backend ($VERSION, linux/amd64)"
cd "$ROOT/backend"
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -tags analytics \
  -ldflags="-w -s -X 'github.com/gtsteffaniak/filebrowser/backend/internal/version.Version=$VERSION' -X 'github.com/gtsteffaniak/filebrowser/backend/internal/version.CommitSHA=$COMMIT'" \
  -o "$OUT/filebrowser" .

rm -rf "$OUT/dist" && cp -r "$ROOT/backend/internal/web/dist" "$OUT/dist"
cp "$ROOT/zeroserver/Dockerfile" "$OUT/Dockerfile"
echo "==> built $VERSION -> $OUT"
