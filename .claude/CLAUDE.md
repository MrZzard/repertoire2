# Repertoire 2

## Workflow for a change

`main` takes no direct pushes: every change comes in through a PR.

1. `git switch main; git pull`, then `git switch -c <branch>` for the change.
2. Commit, then `git push -u origin <branch>`.
3. Open the PR with `gh pr create --base main`.
4. Merge by squash once `main`'s ruleset passes (`gh api repos/MrZzard/repertoire2/rulesets` shows it): CI runs only on PRs, so the ruleset's `verify` check, on a branch up to date with `main`, is what keeps `main` green.

## Code

- Before writing, editing or reviewing code, tests or build config, read `CODING_STANDARDS.md` and follow it.

## Design and product

- Before changing UI, styles or user-facing copy, read `DESIGN.md` (the Warm Studio design system, as a compact map; the full version is `.impeccable/design-full.md`) and `PRODUCT.md` (who the app is for, its purpose and its tone), and follow them.

## License

- GPLv3: keep the license and existing copyright notices; the code can't be relicensed.
