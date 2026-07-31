# Codex Mux recursive workspaces

## Scope

Verify the native macOS multiplexer shell, recursive pane layout, task ownership,
and persistence while retaining the complete interactive Codex task view.

## Automated checks

1. Run `./node_modules/.bin/vitest run src/mux/workspace.test.ts src/mux/state.test.ts`.
2. Confirm split, close, resize, zoom, workspace restore, and exclusive task
   ownership tests pass.
3. Run `./node_modules/.bin/vitest run src/electron/server.test.ts` outside a
   restricted network sandbox.
4. Confirm the server binds to `127.0.0.1`, chooses an ephemeral port, and
   disposes the bridge during shutdown.

## Native workflow

1. Launch the packaged `Codex Mux.app`.
2. Confirm the task rail loads existing local Codex tasks.
3. Open a task and confirm its full history and composer render.
4. Split right, then split the focused pane down.
5. Drag both dividers and confirm all panes remain usable.
6. Open different tasks in two panes and confirm both can stream independently.
7. Confirm the same task moves to the newly selected pane instead of appearing
   twice.
8. Use zoom, close pane, create/rename/delete a workspace, then relaunch the app.
9. Confirm the workspace tree, ratios, zoom state, and task assignments restore.
10. Trigger a command or approval and confirm the task pane exposes stop, steer,
    approval, tool call, command, attachment, and diff controls as applicable.

## Ownership boundary

Do not actively control the same task in Codex Desktop and Codex Mux at the same
time. Codex Mux owns any task opened in one of its panes until it is moved or
closed there.

## Codex Desktop visual polish

### Setup

1. Use a macOS system set to dark appearance.
2. Launch the packaged app at its default `1500 × 940` window size.
3. Keep at least one existing task and one new-task pane visible.

### Checks

1. Confirm the sidebar, workspace bar, pane headers, task surfaces, and composer
   use restrained near-black layers with subtle neutral borders and no neon
   accent treatment.
2. Confirm the app uses the macOS system font, compact task rows, consistent
   Tabler line icons, rounded workspace tabs, and a rounded dark composer.
3. Hover and keyboard-focus New task, search, refresh, workspace, and pane
   controls; confirm each state remains visible without shifting layout.
4. Filter the task rail and confirm unrelated tasks disappear and return when
   the query is cleared.
5. Split, zoom, restore, and close panes; confirm their headers and embedded task
   views remain aligned at the default size and the `1000 × 680` minimum size.
6. Confirm focused, running, waiting, selected, disabled, and empty-task states
   remain distinguishable without relying on a bright global accent.
7. Relaunch the packaged app and confirm the polished shell does not change
   workspace persistence or task ownership.

### Cleanup

Close any temporary panes or workspaces created during the check. Do not submit a
message from a task that is also being controlled in Codex Desktop.
