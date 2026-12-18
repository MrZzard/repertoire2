#!/usr/bin/env bash
# The Linux node_modules lives in a volume so it never mixes with the Windows one in the repo.
# .claude/dev.json and the plugins are read-only: Claude must not be able to raise its own cost cap
# or edit the rules it works by.
set -euo pipefail

# Git Bash would otherwise rewrite the container paths below into Windows paths.
export MSYS_NO_PATHCONV=1

: "${RALPH_GH_TOKEN:?Set RALPH_GH_TOKEN to a fine-grained GitHub token that covers this repo, see sandbox/README.md}"

repo=$(cd "$(dirname "$0")/.." && pwd -W)
# The loop's work folders and its stream logs (.work/loop, where a retro reads them) land in this repo's .work.
# .work is a junction into ~/agent-work, which Docker can't mount: mount the folder it points to, where
# core's work-link hook in the container looks for the store of a clone at /workspace.
mkdir -p "$repo/.work/loop"
work=$(cd "$(readlink -f "$repo/.work")" && pwd -W)
# ~/.claude/skills/dev and core are junctions, which Docker can't mount: mount the folders they point to.
# dev-loop looks for core beside dev, so both land under /opt.
dev_plugin=$(cd "$(readlink -f "$HOME/.claude/skills/dev")" && pwd -W)
core_plugin=$(cd "$(readlink -f "$HOME/.claude/skills/core")" && pwd -W)
image=repertoire2-sandbox
# dev-loop records each session's token usage in the files your local sessions share.
mkdir -p "$HOME/.claude/usage"
usage=$(cd "$HOME/.claude/usage" && pwd -W)
# The container's transcripts land beside this project's own, in the folder name Claude Code would give
# the repo (lowercase drive, each `:` and `/` turned into `-`) plus `-sandbox`, so a retro can read them.
repo_project=$(echo "${repo,}" | tr ':/' '--')
mkdir -p "$HOME/.claude/projects/$repo_project-sandbox"
transcripts=$(cd "$HOME/.claude/projects/$repo_project-sandbox" && pwd -W)

# The image's impeccable engine is the one your impeccable skill pins, checked against the skill's own checksum list.
# The skill itself is mounted read-only too, so a session can run /impeccable as a ticket asks. Its launcher is pointed
# at the image's engine (IMPECCABLE_BIN), so it never downloads one.
impeccable_scripts="$HOME/.claude/skills/impeccable/scripts"
[ -f "$impeccable_scripts/VERSION" ] || { echo "Install the impeccable skill in ~/.claude/skills/impeccable: the sandbox runs its design hook and its skill, see sandbox/README.md" >&2; exit 1; }
impeccable_skill=$(cd "$HOME/.claude/skills/impeccable" && pwd -W)
read -r impeccable_version _ < "$impeccable_scripts/VERSION"
impeccable_sha=$(awk -v v="$impeccable_version" '$1 == v && $2 == "impeccable-linux-x64" { print $3 }' "$impeccable_scripts/engine-checksums.txt")
[ -n "$impeccable_sha" ] || { echo "No checksum for impeccable engine $impeccable_version (linux-x64) in $impeccable_scripts/engine-checksums.txt" >&2; exit 1; }

docker build --quiet --tag "$image" \
  --build-arg IMPECCABLE_VERSION="$impeccable_version" --build-arg IMPECCABLE_SHA256="$impeccable_sha" \
  "$repo/sandbox" > /dev/null
# A build that changes the image moves the tag to the new one and leaves the old one untagged, about 1.7 GB each.
# Prune only those, by this image's label: the tagged image, other projects' images and the volumes stay.
docker image prune --force --filter label=sandbox=repertoire2 > /dev/null

# The container keeps Windows' time zone, so its log names and commit dates read as your local day, not UTC's.
time_zone=$(node -p "Intl.DateTimeFormat().resolvedOptions().timeZone")

git_name="dev_$(git config user.name)"
git_email=$(git config user.email)

# The workspace is a clone in its own volume, so the loop's branch switches and edits never meet your
# uncommitted changes, and nothing it writes sits where Windows runs it. It sees only what you push.
# .claude/dev.json is untracked, so the checkout never writes over its read-only mount.
exec docker run --rm -it --init \
  --mount type=volume,source=repertoire2-workspace,target=/workspace \
  --mount "type=bind,source=$repo/.claude/dev.json,target=/workspace/.claude/dev.json,readonly" \
  --mount "type=bind,source=$work,target=/home/node/agent-work/workspace" \
  --mount "type=bind,source=$dev_plugin,target=/opt/dev,readonly" \
  --mount "type=bind,source=$core_plugin,target=/opt/core,readonly" \
  --mount "type=bind,source=$impeccable_skill,target=/home/node/.claude/skills/impeccable,readonly" \
  --mount type=volume,source=repertoire2-node-modules,target=/workspace/node_modules \
  --mount type=volume,source=repertoire2-claude,target=/home/node/.claude \
  --mount "type=bind,source=$usage,target=/home/node/.claude/usage" \
  --mount "type=bind,source=$transcripts,target=/home/node/.claude/projects/-workspace" \
  -e REPOSITORY_URL="$(git -C "$repo" remote get-url origin)" \
  -e ENABLE_CLAUDEAI_MCP_SERVERS=false \
  -e IMPECCABLE_BIN=/usr/local/bin/impeccable \
  -e TZ="$time_zone" \
  -e ANTHROPIC_API_KEY \
  -e GH_TOKEN="$RALPH_GH_TOKEN" \
  -e GIT_AUTHOR_NAME="$git_name" -e GIT_COMMITTER_NAME="$git_name" \
  -e GIT_AUTHOR_EMAIL="$git_email" -e GIT_COMMITTER_EMAIL="$git_email" \
  "$image" "$@"
