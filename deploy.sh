#!/usr/bin/env bash
# One-command deploy to GitHub Pages under your own account: ./deploy.sh [owner] [repo-name]
# Needs the GitHub CLI (gh), logged in. Creates a public copy of this repo, turns on Pages and starts the first build.
set -euo pipefail
SRC="lcosent/taskmarket-pulse"
OWNER="${1:-$(gh api user -q .login)}"
NAME="${2:-taskmarket-pulse}"

if ! gh repo view "$OWNER/$NAME" >/dev/null 2>&1; then
  gh repo create "$OWNER/$NAME" --public --template "$SRC" --description "Live dashboard of Taskmarket market data"
  for _ in $(seq 1 30); do gh api "repos/$OWNER/$NAME/contents/package.json" >/dev/null 2>&1 && break; sleep 2; done
fi
gh api -X POST "repos/$OWNER/$NAME/pages" -f build_type=workflow >/dev/null 2>&1 || true
gh workflow run deploy.yml -R "$OWNER/$NAME"
echo "Building. The site will be at: $(gh api "repos/$OWNER/$NAME/pages" -q .html_url 2>/dev/null || echo "https://$OWNER.github.io/$NAME/")"
echo "Watch the first run: gh run watch -R $OWNER/$NAME"
