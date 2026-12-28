# Coding standards

How code is written, changed and reviewed in this repo. The rules are numbered so a review can cite them ("rule 7").

Biome, TypeScript and the tests in `src/test/` already enforce many rules, and those are not repeated here. This file holds what needs judgement. A rule that a tool could check belongs in the tool instead.

## Existing code

The standards apply to all code, old code included.

- **Fix what your edit touches**: bring the function, component or hook you edit up to these standards in the same change.
- **Leave large restructures out**: splitting a long file or moving code between modules hides the real change in a big diff. File it as an issue, or as a comment on the open issue that already covers it (#84 covers the long pages).
- **File the other problems you notice**: search the open issues first, put problems with the same cause in one issue, and write and label it as the `dev:ticket-formats` skill says. `fix` and `build` let the unattended loop start on it, so a problem whose fix has several reasonable designs gets `refactor` and `human` instead. List the issues you opened in your reply or the PR.

## Design and structure

`docs/architecture/modules.md` shows the folders and which way imports go.

1. **Code lives where it is used.** A file only one screen uses stays in that screen's folder in `features/`. It moves to `ui/` or `lib/` when a second screen needs it.
2. **Import from the file itself.** An `index.ts` that re-exports a folder hides import circles and can pull a lazily loaded screen into the first download.
3. **Each rule or calculation has one home**: a plain function in `lib/`, or in a file beside its screen, rather than inside a component. Plain functions can be tested without rendering, and copies drift apart.
4. **Single responsibility**: a function, component, hook or file has one reason to change. Split one that has several: calculations become functions, behaviour over time becomes hooks, visible sections become components. Length alone is no reason to split: the message files are long and do one job.
5. **Comments say why**: the constraint, the browser quirk, the issue number behind a surprising line. Code that needs a comment to say what it does needs a better name.

## TypeScript and data

6. **Check outside data where it enters**: Lichess answers, PGN files, Drive files and stored values. Turn them into a known type there, so the rest of the code can trust its types. An `as` cast checks nothing and moves the failure somewhere harder to trace.
7. **Saved data survives.** A new version reads what every older version wrote. A failed read is never treated as "nothing stored", because the next save would then erase the player's work (#85).
8. **Every storage name starts with `repertoire2-`**: `localStorage` keys, IndexedDB databases and caches. Repertoire 1 runs on the same web address and shares the same storage.
9. **Every promise has an owner.** Await it, return it, or handle its failure, and show the player a failure that affects them. Write `void save()` only when the function handles its own errors.

## React

For current React behaviour, read [react.dev](https://react.dev).

10. **Effects connect to something outside React**: a timer, the board, an engine, the network. Calculate values from props and state during render, and respond to a click in its handler. An effect that subscribes, starts a timer or waits for a result cleans up, so a late answer can't change a screen the player has left.
11. **Use `useEffectEvent` when an effect needs the latest value but should not run again when it changes.** Leaving the value out of the dependency list gives the effect an old value.
12. **Select the smallest slice of a store**: `useApp((s) => s.view)`. A component renders again whenever what it selects changes.
13. **Memoize for a reason**: `useMemo` for a slow calculation, or for a value whose identity matters, such as an effect dependency. Inline handlers are fine, since no component here is wrapped in `memo()`.
14. **Start from native elements** (`button`, `dialog`, `select`): keyboard and screen reader support come with them. Text the player sees goes in `src/lib/i18n/messages/`, in every language.

## Tests

15. **Test behaviour through the public interface, with the smallest test that proves it.** Prefer a plain function test, then a rendered component, then Playwright. A bug fix comes with a test that fails without it. Expected values come from the requirement or a worked example, not from repeating the code's own calculation. Tag a test `medium` when it uses the disk or starts a process.
16. **Prefer real code, then a fake, then a mock.** Replace only the edges: network, engine, storage, sound, clock. A test that mocks the app's own modules keeps passing when they stop working together.
17. **In Playwright, find elements the way a player does**: `getByRole` with a name, then `getByLabel` or `getByText`. Use CSS selectors for the board and for layout measurements, which have no role.
18. **In Playwright, wait for what the player would see**: `await expect(locator).toBeVisible()`, which retries. A fixed wait is too short on a slow machine and wasted on a fast one. Each test starts from its own data and stays offline, through `start` or `offline` in `e2e/helpers.ts`.

## Working on the code

19. **Run `npm run check` before calling work done.** It leaves out the browser tests. When a change affects a screen, also run `npm run build` and then `npm run e2e`, because Playwright tests the built app rather than the source.
20. **Fix the cause of a failing check.** Suppressing a lint rule, loosening an assertion, skipping a test or adding a retry hides the problem. If the rule or test is itself wrong, say so and change it openly.
21. **Keep a change to one purpose.** Beyond it, change only what **Existing code** above asks for.
22. **Look up a library's current behaviour** in its docs or in `node_modules` when unsure. The versions here are recent, and remembered APIs may be out of date.
23. **Turn a repeated mistake into a check.** When a review finds the same mistake twice, prefer a Biome rule or a test in `src/test/` over another line in this file.
