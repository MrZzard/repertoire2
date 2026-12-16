# Repertoire 2: MrZzard's fork

This repository is MrZzard's fork of a GPLv3 project owned by `zeddyfree-art`. The fork is its own line of work: changes are made and merged in the fork only. It stays linked on GitHub so the owner's updates can still be pulled in.

## Remotes

- `origin` = https://github.com/MrZzard/repertoire2 (the fork): push branches and open PRs here.
- `upstream` = https://github.com/zeddyfree-art/repertoire2 (the original): fetch the owner's changes from it, and nothing else. Pushes, PRs and issues all go to `origin`.
- Local `main` tracks `origin/main`. gh's default repo is `MrZzard/repertoire2`.
- The sandbox's clone (see `sandbox/README.md`) has only `origin`, so unattended sessions work from the fork's `main` and leave bringing in the owner's work to MrZzard.

## Bring in the owner's latest work

1. `git switch main; git pull` to get the fork's `main`.
2. `git fetch upstream; git merge upstream/main`, then resolve any conflicts with the fork's own changes.
3. `git push origin main`.

## Workflow for a change

1. Update `main` as above when the owner's latest work is wanted.
2. `git switch -c <branch>` for the change.
3. Commit, then `git push -u origin <branch>`.
4. `gh pr create --repo MrZzard/repertoire2 --base main` opens the PR inside the fork. Always pass `--repo`: in a fork, gh otherwise offers the original repo as the PR target.

## Design and product

- Before changing UI, styles or user-facing copy, read `DESIGN.md` (the Warm Studio design system, as a compact map; the full version is `.impeccable/design-full.md`) and `PRODUCT.md` (who the app is for, its purpose and its tone), and follow them.

## Rules

- Prefer the cleanest code over staying close to the owner's files: the fork may restructure shared files freely, and the owner's later changes are ported by hand when they conflict.
- GPLv3: keep the license and existing copyright notices; the code can't be relicensed.
