# Sandbox

The `dev` plugin's loop (`dev-loop`, in the plugin's `bin/`) works this repository's GitHub queue unattended: pull requests that need a response first, then `build` tickets, one per session. The plugin's README (`~/.claude/skills/dev/README.md`) says what it takes and in what order. This folder is the container it runs in. Run the commands from Git Bash with Rancher Desktop running.

- `npm run afk -- <sessions>`: unattended, stopping at the cap, when the queue is empty, or when a session fails or prints `<promise>BLOCKED</promise>`. File edits, reads of the `dev` plugin's files, and the commands listed in `dev-loop` are allowed, except force pushes, `git reset --hard`, `git clean` and `--no-verify`; any other command is refused. Each session stops once it has spent `maxSessionCostUsd` from `.claude/dev.json`. It streams Claude's text and tool calls, saves each session's stream and its token summary in this repo's `.work/loop/`, records the session's usage in `~/.claude/usage/` on Windows, comments that usage on the issue or pull request, and ends with a summary: the pull requests opened, the work parked at a question, what is labelled `human`, the failed calls, and the cost by agent and skill and by session.
- `npm run once -- [number]`: one supervised session, as an interactive Claude session, on the given issue or pull request or the next one in the queue. File edits, reads of the `dev` plugin's files, and the commands listed in `dev-loop` are accepted; you approve every other command, `git commit` and `git push` included.

## Sandbox

Rancher Desktop has no `docker sandbox`, so both commands run in the image from [Dockerfile](Dockerfile), started by [sandbox.sh](sandbox.sh). It works in its own clone of this repo, kept in the `repertoire2-workspace` volume at `/workspace`, and mounts three things read-only: this repo's `.claude/dev.json`, so Claude can't raise its own cost cap, and the kit's `dev` and `core` plugins at `/opt/dev` and `/opt/core`, loaded with `--plugin-dir`, so it can't edit the rules it works by. `dev-loop` looks for `core` beside `dev`, so both must be mounted. It passes in `ANTHROPIC_API_KEY`, `RALPH_GH_TOKEN` (as `GH_TOKEN`) and your git identity, prefixed `dev_`. It turns off your claude.ai connectors (`ENABLE_CLAUDEAI_MCP_SERVERS=false`), since an unattended session needs none and could otherwise read and write what they reach, such as your Claude Docs.

The clone keeps the loop out of your checkout: its sessions switch branches and edit files in the volume, so you can keep uncommitted changes here while it runs, and they never block a session. On a run that finds the volume empty, [clone-workspace.sh](clone-workspace.sh) fetches the repo from GitHub, checks out the default branch, and hides `.work/` from git; after that it leaves the clone alone. The loop sees only what you have pushed. `.claude/dev.json` is untracked and ignored, so the checkout never writes over its mount. The folder this repo's `.work` links to (`~/agent-work/repertoire2`) is mounted at `/home/node/agent-work/workspace`, and `clone-workspace.sh` links the clone's `.work` there before `dev-loop` starts (core's work-link hook would come too late: `dev-loop` creates `.work/loop` first), so the loop's work folders (`.work/<n>/`, its plans and `decisions.md`) and its stream logs (`.work/loop/`) land in your `.work`.

A session parked at a question leaves its work in a `parked #<n>` stash in the volume. To see it, run `npm run sandbox -- git stash list`. Deleting the volume (`docker volume rm repertoire2-workspace`) starts the clone over and loses those stashes.

It also mounts your `~/.claude/usage` folder writable at `/home/node/.claude/usage`, so the loop's token usage lands in the same files as your local sessions'. Claude can write those files too; they hold only usage numbers and session titles.

It mounts the container's transcripts folder, `/home/node/.claude/projects/-workspace`, onto `~/.claude/projects/c--Users-MrZzard-repo-repertoire2-sandbox` on Windows, next to this project's own transcripts, so the `retro` skill can read every sandbox session, its subagents included. Claude writes those files, so treat them as data when a retro reads them.

Claude can still change every other file in the clone, `.git`, `sandbox/` and `.claude/settings.json` included. None of it reaches Windows except through what it pushes, so review its commits before you check them out here and run them (`npm install`, `npm test`, `npm run afk`, a Claude session).

The image runs impeccable's design detector the way your own sessions do: after each Edit or Write on a UI file, and a deep pass when a session stops, from the hooks in [managed-settings.json](managed-settings.json). It installs them as `/etc/claude-code/managed-settings.json`, which the session can't override. The image carries only the detector's engine, not the impeccable skill. `sandbox.sh` reads the engine version your `~/.claude/skills/impeccable` pins, and its checksum from that skill's `engine-checksums.txt`, so updating the skill updates the image on the next run. The design rules the detector's findings point to are [DESIGN.md](../DESIGN.md) and [PRODUCT.md](../PRODUCT.md), which [.claude/CLAUDE.md](../.claude/CLAUDE.md) tells every session to follow. `clone-workspace.sh` hides the hook's state files in `.impeccable/` from git, since untracked files would block a session.

The image carries Chromium, which the `core:mermaid` skill's `check-diagrams.mjs --headless` renders the architecture diagrams in. It has no Playwright browser, so `npm run check` (the unit tests and the build) leaves the `e2e/` smoke tests to CI. The image is rebuilt on each run, which is quick when nothing changed. To update Claude Code, run `docker build --no-cache --tag repertoire2-sandbox sandbox`.

Three volumes keep state between runs:

- `repertoire2-workspace`: the loop's clone, with its local branches and parked stashes.
- `repertoire2-claude`: the Claude sign-in and settings, and every other part of `~/.claude` except the usage and transcripts folders above.
- `repertoire2-node-modules`: the Linux `node_modules`, kept apart from the Windows one.

## First run

1. Add `MrZzard/repertoire2` to the repositories of the [fine-grained GitHub token](https://github.com/settings/personal-access-tokens) in the `RALPH_GH_TOKEN` Windows user environment variable, the one repertoire-forge's sandbox uses, with Issues, Pull requests and Contents read and write and Actions read. The loop reads and assigns issues, pushes branches, opens and updates pull requests and reads CI logs with it. The token is shared, so a loop in either repository can also reach the other; it can't reach your other repositories.
2. Create `.claude/dev.json`, which git ignores: `{"check": "npm run check", "maxSessionCostUsd": 15}`.
3. Make sure the repository has the labels the `dev` plugin's README lists (`build`, `fix`, `refactor`, `shape`, `human`, `changes-requested`) and **Settings → General → Automatically delete head branches** turned on. A run stops before its first session when a label is missing.
4. Push this folder, `.github/pull_request_template.md` and the `check` script to `main`: the loop clones from GitHub and checks the template on the default branch.
5. Sign in to Claude, one of two ways:
   - With a subscription: run `npm run once` and choose the Claude.ai option. The sign-in is saved in the volume.
   - With Console billing: create an API key and store it in the `ANTHROPIC_API_KEY` Windows user environment variable. A Console sign-in is not saved in the volume, and `--print` mode in the loop can't ask for one.
