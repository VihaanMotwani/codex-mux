# Codex Mux

A native macOS GUI multiplexer for interactive Codex tasks.

Codex Mux gives each task a full Codex conversation view, then lets you arrange
those views like tmux: split the focused pane in either direction, nest splits,
resize them, zoom a pane, and save multiple named workspaces.

## Status

This is an early personal macOS build. It is unsigned and not notarized.
Distribution, auto-updates, Windows/Linux support, remote access, and mobile
clients are not part of the current build.

## What works

- Browse existing local Codex tasks and create new ones.
- Run multiple task views side by side from one local Codex app-server process.
- Recursively split panes right or down with no artificial pane limit.
- Drag dividers, close panes, zoom the focused pane, and move tasks between
  panes.
- Create, rename, switch, and remove named workspaces.
- Restore the complete workspace tree and task assignments after relaunch.
- Use the full inherited task experience: history, streaming, composer,
  attachments, stop/steer, approvals, tool calls, commands, and diffs.
- Bind the embedded bridge only to the loopback interface on an ephemeral port.

## Ownership rule

Codex Mux temporarily owns a task while that task is open in one of its panes.
Do not actively control that same task in Codex Desktop at the same time. Codex
Desktop can remain open for other tasks.

Within Codex Mux, one task can belong to only one pane. Opening it elsewhere
moves the task instead of creating two active controllers.

## Requirements

- macOS on Apple silicon
- Node.js 22 and pnpm
- Codex Desktop installed in `/Applications`, or a `codex` executable available
  on `PATH`
- An existing Codex sign-in/configuration

## Run from source

```bash
pnpm install
pnpm run build
pnpm run desktop
```

## Build the app bundle

```bash
pnpm run desktop:dir
```

The unsigned app is written to `release/mac-arm64/Codex Mux.app`.

Because the app is unsigned, macOS may require a control-click followed by
**Open** on first launch.

## Keyboard controls

| Action | Shortcut |
| --- | --- |
| Split focused pane right | `⌘D` |
| Split focused pane down | `⇧⌘D` |

Pane controls also expose split, zoom, and close actions directly.

## Architecture

```text
Codex Mux.app
├── native Electron shell
├── local-only HTTP/WebSocket bridge (127.0.0.1, ephemeral port)
├── one Codex app-server process
└── named recursive workspace tree
    ├── task pane
    └── split
        ├── task pane
        └── nested split …
```

The task pane reuses the mature Codex UI from the upstream project. The mux
shell owns layout and exclusive task-to-pane assignment; the task view owns the
conversation protocol and interaction controls.

## Development checks

```bash
./node_modules/.bin/vue-tsc --noEmit
./node_modules/.bin/vitest run
./node_modules/.bin/vite build
./node_modules/.bin/tsup
./node_modules/.bin/electron-builder --mac dir
```

The loopback server test must run outside environments that block local socket
binding.

## Upstream and license

Codex Mux is a fork of
[`friuns2/codex-mobile`](https://github.com/friuns2/codex-mobile) and retains its
MIT license and original copyright notice.
