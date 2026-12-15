<!--
dev-loop squash-merges a pull request on an <issue>-<slug> branch once CI is green, using the fenced block under "Squash commit" as the commit message. It skips drafts and pull requests labelled human.

Label this pull request human (gh pr edit <pr> --add-label human) when the change is hard to undo once merged: deleted or migrated data, a changed file format or public interface, anything a revert would not repair. Those wait for a person to review and merge.
-->

<!-- What changes and why, how you checked it, and what could break. -->

## Decisions made without you

<!-- Unattended runs only: each entry of decisions.md in the work folder, one line each, so each stays readable after an unreviewed merge. Delete this section otherwise. -->

## Squash commit

<!--
The message dev-loop merges with, and often the only account of the change anyone reads, since most loop pull requests merge unreviewed. The loop takes the fenced block's contents as they stand: its first line as the subject, the rest as the body. Fill in this shape:

<type>: <what the change does> (#<issue>)

<one to three lines: what changed, and why it was needed>

Decided without you:
- <each entry of decisions.md, one line>

Blast radius:
- Direct: <count> (<modules>)
- Ripple: <count> (<modules>)

Closes #<issue> (<issue title>)

- Subject: the type is feat, fix, refactor, test, docs or build, the one the branch's commits use. The issue number is the ticket's, not the pull request's. Under 72 characters.
- Decided without you: only in unattended runs with entries in decisions.md; otherwise leave the block out.
- Blast radius: the two counts and modules from the last line of reach.mjs --summary (dev:create-pr's "What could break" says how to run it). With no reach map, give the modules the change reaches on the Direct line and drop the Ripple line.
-->

```text
```
