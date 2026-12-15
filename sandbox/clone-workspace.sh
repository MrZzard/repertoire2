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

# The impeccable hook keeps its state in these files, which the owner's .gitignore doesn't list. Untracked, they would
# block every session, since a track stops at uncommitted changes. Checked on each run, so an older clone gets them too.
for state in '.impeccable/hook.cache.json' '.impeccable/hook.pending.json' '.impeccable/config.local.json'; do
  grep -qxF "$state" .git/info/exclude 2>/dev/null || echo "$state" >> .git/info/exclude
done

exec "$@"
