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
