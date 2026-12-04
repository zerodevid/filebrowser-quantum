#!/usr/bin/env bash
# Merge a newer upstream release into the zeroserver branch.
#   ./zeroserver/sync-upstream.sh            latest *-stable tag
#   ./zeroserver/sync-upstream.sh v2.2.0-beta
set -euo pipefail
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean"; exit 1; }
git fetch upstream --tags --quiet
TAG=${1:-$(git tag -l 'v*-stable' --sort=-v:refname | head -1)}
echo "current: $(git describe --tags)   target: $TAG"
if git merge-base --is-ancestor "$TAG" HEAD; then echo "already up to date"; exit 0; fi
git merge --no-edit -m "Merge upstream $TAG" "$TAG"
echo "merged $TAG; run ./zeroserver/deploy.sh to ship it"
