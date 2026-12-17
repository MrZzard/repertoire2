#!/bin/sh
# Clone the repository into the workspace volume on its first run, then run the given command.
# git clone needs an empty folder, and the volume already holds its mount points (node_modules,
# .claude/dev.json), so the clone lands beside them and only its .git moves in. The move
# comes last, so a clone or checkout that fails leaves no .git behind and the next run tries again.
set -eu

work_store=/home/node/agent-work/workspace
# Linked here, not left to core's work-link hook: dev-loop creates .work/loop before its first session starts,
# which would make .work a real folder again, and the hook only warns about a real folder.
[ -e .work ] || ln -s "$work_store" .work

if [ ! -d .git ]; then
  rm -rf .clone
  git clone --quiet --no-checkout "$REPOSITORY_URL" .clone
  git --git-dir=.clone/.git --work-tree=. reset --quiet --hard
  # The .work link would otherwise show as uncommitted work and block a supervised session.
  echo '.work/' >> .clone/.git/info/exclude
  mv .clone/.git .git
  rmdir .clone
fi

# Files the sandbox itself puts in the clone: the mounted .claude/dev.json, and the impeccable hook's state. Untracked,
# they would block every session, since a track stops at uncommitted changes, and the .gitignore of whatever commit
# the clone has checked out may not list them. Checked on each run, so an older clone gets them too.
for own in '.claude/dev.json' '.impeccable/hook.cache.json' '.impeccable/hook.pending.json' '.impeccable/config.local.json'; do
  grep -qxF "$own" .git/info/exclude 2>/dev/null || echo "$own" >> .git/info/exclude
done

# The repository is a fork, so with a terminal attached gh asks which of the fork and its parent `{owner}/{repo}` means,
# and fails where nothing can answer it (dev-loop's `gh api 'repos/{owner}/{repo}/...'`). This is what
# `gh repo set-default` records for the fork itself, written without the network call.
git config remote.origin.gh-resolved base

# The Linux node_modules volume is installed here, not left to a session: a new volume starts empty, and one installed
# for an older lockfile is stale. The hash of the lockfile it was installed from, kept in the volume, says when to reinstall.
lock_hash=$(sha256sum package-lock.json | cut -d' ' -f1)
if [ "$(cat node_modules/.lock-hash 2>/dev/null)" != "$lock_hash" ]; then
  echo "Installing node_modules for this package-lock.json" >&2
  npm ci --no-audit --no-fund --no-update-notifier --loglevel=error
  echo "$lock_hash" > node_modules/.lock-hash
fi

exec "$@"
