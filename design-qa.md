# Codex Desktop visual polish — design QA

## Comparison setup

- Source: `/Users/vihaan/Documents/Codex/2026-07-31/is/work/codex-mux-polish/official-codex-app-reference.png`
- Implementation: `/Users/vihaan/Documents/Codex/2026-07-31/is/work/codex-mux-polish/implementation-final.png`
- Combined comparison: `/Users/vihaan/Documents/Codex/2026-07-31/is/work/codex-mux-polish/compare-final.png`
- Packaged native capture: `/Users/vihaan/Documents/Codex/2026-07-31/is/work/codex-mux-polish/native-final.jpg`
- Viewport: `1280 × 720`, 1x browser capture, dark appearance
- Implementation state: one active task pane and one new-task pane
- Source-state note: the official OpenAI documentation capture includes page
  chrome around its Codex app mock. Fidelity was evaluated against the visible
  app mock's surfaces, type, tabs, pane dividers, controls, and composer rather
  than unrelated documentation content.

## Full-view comparison

The implementation now maps the source's `#181818`-family surfaces, low-contrast
white dividers, system font, compact 13px control hierarchy, rounded active tabs,
and softly rounded composer. The multiplexer-specific task rail and recursive
pane headers remain visible because they are the product's core extension rather
than source-screen content to remove.

## Focused regions

| Region | Result | Evidence |
| --- | --- | --- |
| Sidebar and task rail | Passed | Neutral layered surface, compact rows, quiet group labels, restrained selected state, and consistent line icons. |
| Workspace bar | Passed | 48px header, subtle divider, rounded active tab, and muted shortcuts match the source hierarchy. |
| Pane chrome | Passed | 46px headers, low-contrast borders, consistent split/zoom/close controls, and no neon focus ring. |
| Conversation surface | Passed | Near-black canvas, readable system typography, muted user bubble, and source-aligned text density. |
| New-task state | Passed | Centered hierarchy, restrained secondary copy, neutral pill controls, and no unrelated inherited header. |
| Composer | Passed | `rgba(33,33,33,.96)` surface, 20px radius, subtle border, quiet controls, and clear disabled state. |

## Functionality and accessibility

- New task, task filtering, split-down, zoom, restore, and close controls were
  exercised in the live browser preview.
- Interactive elements retain semantic button/search roles, accessible labels,
  visible hover/focus states, and disabled states.
- No raster UI layer, CSS illustration, inline replacement icon, or placeholder
  asset was introduced. Existing app art and Tabler icon components are reused.
- A fresh preview load reported no console errors.
- The freshly packaged arm64 app launched at its default native window size,
  restored the existing workspace state, and loaded real local tasks.
- Native minimum-size and relaunch checks remain covered by the manual test plan.

## Comparison history

1. Pass 1 removed the lime operator-console palette, monospaced shell typography,
   sharp tabs, bright focus ring, and mismatched inline icons.
2. Final pass aligned embedded conversation, new-task, dropdown, message, and
   composer tokens with the official dark surface system.

## Findings

No open P0, P1, or P2 fidelity findings. The source contains a single-task app
mock while the implementation intentionally shows the product's two-pane mux
state; this is a content/state difference, not a visual-system mismatch.

## Performance audit

- The change adds no polling, network requests, reactive watchers, event
  listeners, filesystem work, or additional task iframes. Runtime work is
  limited to existing Vue template rendering plus two small local icon
  components and one existing packaged icon URL.
- The production build reports a `514.18 kB` main JavaScript chunk
  (`159.02 kB` gzip) and `412.88 kB` main stylesheet (`43.10 kB` gzip).
- The existing Vite warning for the main chunk exceeding 500 kB remains; this
  visual-only PR does not add a new module-loading path or change code splitting.
- No standalone Playwright profiler was run because the selected Product Design
  workflow required browser verification through the in-app Browser. Live
  interaction and console checks were performed there instead.

## Final result

Passed.
