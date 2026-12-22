# Modules

Each top-level folder of `src/` is a module, and an arrow points from the module that imports to the one imported. The layers run `main` → `app` → `features` → `ui` → `lib` → `data`. The stylesheets, the ambient type file `globals.d.ts` and `test/` (support code for tests only, which the app never imports) are left out on purpose.

```mermaid
%% import-graph.mjs --folders src --exclude globals.d,test,board-focus.css,endgames.css,phone.css,studio.css,styles.css,tokens.css,workspace.css,workspace-play.css,workspace-games.css,workspace-check.css,workspace-settings.css,workspace-build.css,workspace-train.css,workspace-tree.css,workspace-motion.css
flowchart LR
  main --> app
  main --> lib
  app --> features
  app --> ui
  app --> lib
  features --> ui
  features --> lib
  ui --> lib
  lib --> data
  %% linkStyle counts edges from 0: adding or removing an edge shifts every later index
  linkStyle 0,1 stroke:#e6194b,stroke-width:2px
  linkStyle 2,3,4 stroke:#3cb44b,stroke-width:2px
  linkStyle 5,6 stroke:#4363d8,stroke-width:2px
  linkStyle 7 stroke:#f58231,stroke-width:2px
  linkStyle 8 stroke:#911eb4,stroke-width:2px
  style main stroke:#e6194b,stroke-width:3px
  style app stroke:#3cb44b,stroke-width:3px
  style features stroke:#4363d8,stroke-width:3px
  style ui stroke:#f58231,stroke-width:3px
  style lib stroke:#911eb4,stroke-width:3px
```
