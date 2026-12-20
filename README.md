<div align="center">
  <br />
  <a href="https://iris.desolium.studio">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/logo-light.svg" />
      <img src=".github/assets/logo-dark.svg" alt="Iris" width="44" height="44" />
    </picture>
  </a>
  <h1>Iris</h1>
  <p>
    125 React 19 components for creative tools.<br />
    Plain CSS tokens, dark and light themes, keyboard navigation and machine-readable docs.
  </p>
  <p>
    <a href="https://iris.desolium.studio"><strong>iris.desolium.studio</strong></a>
    &nbsp;·&nbsp;
    <a href="https://iris.desolium.studio/components">Components</a>
    &nbsp;·&nbsp;
    <a href="https://iris.desolium.studio/docs/getting-started">Get started</a>
    &nbsp;·&nbsp;
    <a href="https://iris.desolium.studio/agents">For agents</a>
    &nbsp;·&nbsp;
    <a href="https://iris.desolium.studio/iris.tgz">Download iris.tgz</a>
  </p>
  <br />
</div>

<a href="https://iris.desolium.studio">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/hero-light.png" />
    <img src=".github/assets/hero-dark.png" alt="Iris home page showing the moonlit ridge, headline and design guides" width="100%" />
  </picture>
</a>

<br />

| | |
| --- | --- |
| **125 components** | Controls, inputs, navigation, overlays, workspace panels, studio instruments, data views and feedback. |
| **Plain CSS** | Zero styling runtime. Override `--iris-*` tokens directly and switch themes with `data-theme`. |
| **Quiet motion** | Direct pointer tracking on continuous controls, still grids at rest and full reduced-motion support. |
| **Agent-ready** | Verified TypeScript examples, prop tables, keyboard notes, `/registry.json`, `/llms.txt` and `iris.tgz`. |

## Dark and light themes

Set `data-theme="dark"` or `data-theme="light"` on `<html>`. Portals, popovers, dialogs and menus inherit the same surface scale and contrast tokens automatically.

<table>
  <tr>
    <td width="50%">
      <a href="https://iris.desolium.studio/components?group=Studio">
        <img src=".github/assets/studio-dark.png" alt="Studio components in dark mode: Dial, XY pad, Range slider, Waveform, Alignment grid and Easing editor" width="100%" />
      </a>
    </td>
    <td width="50%">
      <a href="https://iris.desolium.studio/components?group=Studio">
        <img src=".github/assets/studio-light.png" alt="Studio components in light mode: Dial, XY pad, Range slider, Waveform, Alignment grid and Easing editor" width="100%" />
      </a>
    </td>
  </tr>
  <tr>
    <td align="center"><sub>Dark · Studio controls</sub></td>
    <td align="center"><sub>Light · Studio controls</sub></td>
  </tr>
</table>

## Data views and interactive reference

Every component page combines a live specimen, its TypeScript source, a prop table, keyboard behavior and a one-click **Copy for agent** prompt.

<a href="https://iris.desolium.studio/components?group=Data">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/data-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/data-light.png" />
    <img src=".github/assets/data-dark.png" alt="Data components: Sparkline, Bar chart, Donut chart, Heatmap, Data table and Avatar group" width="100%" />
  </picture>
</a>

<br />

<a href="https://iris.desolium.studio/components/curve-editor">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/detail-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/detail-light.png" />
    <img src=".github/assets/detail-dark.png" alt="Curve editor reference page with live preview, code tab and Copy for agent action" width="100%" />
  </picture>
</a>

## Install

Requires React 19 and React DOM 19. Download the packaged archive next to your `package.json` and install it with your package manager:

```sh
curl -fsS https://iris.desolium.studio/iris.tgz -o iris.tgz
npm install ./iris.tgz
```

Import the stylesheet once at your app entry point:

```tsx
import '@desolium/iris/styles.css'
```

Use named exports from `@desolium/iris`:

```tsx
import { useState } from 'react'
import { Slider, Switch } from '@desolium/iris'

export function PlaybackSettings() {
  const [enabled, setEnabled] = useState(true)
  const [volume, setVolume] = useState(42)

  return (
    <section aria-label="Playback" style={{ display: 'grid', gap: 16, maxWidth: 320 }}>
      <Switch label="Preview audio" checked={enabled} onCheckedChange={setEnabled} />
      <Slider
        label="Output"
        unit="%"
        disabled={!enabled}
        value={volume}
        onValueChange={setVolume}
      />
    </section>
  )
}
```

See [Getting started](docs/guides/getting-started.md) for theme switching, optional Geist fonts and controlled state patterns.

## For AI agents

Point any coding agent at `https://iris.desolium.studio` (or a local preview) to read structured docs and install the exact same package:

| Endpoint | Purpose |
| --- | --- |
| [`/llms.txt`](https://iris.desolium.studio/llms.txt) | Index of all guides and 125 components |
| [`/registry.json`](https://iris.desolium.studio/registry.json) | Machine-readable exports, categories and Markdown paths |
| [`/llms-full.txt`](https://iris.desolium.studio/llms-full.txt) | Complete reference in a single file |
| [`/docs/components/<slug>.md`](docs/components/button.md) | Single component usage example, props, keyboard and motion notes |
| [`/iris.tgz`](https://iris.desolium.studio/iris.tgz) | Compiled library, CSS and TypeScript declarations |

Read the [agent guide](docs/guides/agents.md) for a ready-to-paste starting prompt.

## Components (125)

| Group | Count | Components |
| --- | ---: | --- |
| **Controls** | 15 | [Button](docs/components/button.md), [Segmented control](docs/components/segmented-control.md), [Switch](docs/components/switch.md), [Slider](docs/components/slider.md), [Checkbox](docs/components/checkbox.md), [Radio group](docs/components/radio-group.md), [Toggle group](docs/components/toggle-group.md), [Number stepper](docs/components/number-stepper.md), [Rating](docs/components/rating.md), [Hold button](docs/components/hold-button.md), [Scrub field](docs/components/scrub-field.md), [Choice cards](docs/components/choice-cards.md), [Chip group](docs/components/chip-group.md), [Swatch picker](docs/components/swatch-picker.md), [Zoom control](docs/components/zoom-control.md) |
| **Inputs** | 22 | [Text field](docs/components/text-field.md), [Search field](docs/components/search-field.md), [Select](docs/components/select.md), [File upload](docs/components/file-upload.md), [Password field](docs/components/password-field.md), [Text area](docs/components/text-area.md), [PIN input](docs/components/pin-input.md), [Tag input](docs/components/tag-input.md), [Combobox](docs/components/combobox.md), [Date picker](docs/components/date-picker.md), [Time field](docs/components/time-field.md), [Shortcut recorder](docs/components/shortcut-recorder.md), [Inline edit](docs/components/inline-edit.md), [Multi select](docs/components/multi-select.md), [Prompt composer](docs/components/prompt-composer.md), [Date range picker](docs/components/date-range-picker.md), [Markdown editor](docs/components/markdown-editor.md), [Unit field](docs/components/unit-field.md), [Duration field](docs/components/duration-field.md), [Key value editor](docs/components/key-value-editor.md), [Mention input](docs/components/mention-input.md), [Find replace](docs/components/find-replace.md) |
| **Navigation** | 15 | [Tabs](docs/components/tabs.md), [Breadcrumbs](docs/components/breadcrumbs.md), [Command menu](docs/components/command-menu.md), [Accordion](docs/components/accordion.md), [Pagination](docs/components/pagination.md), [Steps](docs/components/steps.md), [Tree view](docs/components/tree-view.md), [Toolbar](docs/components/toolbar.md), [Carousel](docs/components/carousel.md), [Menubar](docs/components/menubar.md), [Dock](docs/components/dock.md), [Table of contents](docs/components/table-of-contents.md), [Path bar](docs/components/path-bar.md), [Tab bar](docs/components/tab-bar.md), [Rail nav](docs/components/rail-nav.md) |
| **Overlays** | 14 | [Dropdown menu](docs/components/dropdown-menu.md), [Tooltip](docs/components/tooltip.md), [Popover](docs/components/popover.md), [Dialog](docs/components/dialog.md), [Drawer](docs/components/drawer.md), [Alert dialog](docs/components/alert-dialog.md), [Context menu](docs/components/context-menu.md), [Hover card](docs/components/hover-card.md), [Split button](docs/components/split-button.md), [Selection bar](docs/components/selection-bar.md), [Tour](docs/components/tour.md), [Media viewer](docs/components/media-viewer.md), [Sheet](docs/components/sheet.md), [Floating panel](docs/components/floating-panel.md) |
| **Workspace** | 14 | [Sidebar](docs/components/sidebar.md), [Split view](docs/components/split-view.md), [Item list](docs/components/item-list.md), [Workspace switcher](docs/components/workspace-switcher.md), [Filter bar](docs/components/filter-bar.md), [Person picker](docs/components/person-picker.md), [Property list](docs/components/property-list.md), [Activity feed](docs/components/activity-feed.md), [Comment thread](docs/components/comment-thread.md), [Board](docs/components/board.md), [Event calendar](docs/components/event-calendar.md), [Settings list](docs/components/settings-list.md), [File tree](docs/components/file-tree.md), [History stack](docs/components/history-stack.md) |
| **Studio** | 17 | [Dial](docs/components/dial.md), [XY pad](docs/components/xy-pad.md), [Range slider](docs/components/range-slider.md), [Waveform](docs/components/waveform.md), [Alignment grid](docs/components/alignment-grid.md), [Easing editor](docs/components/easing-editor.md), [Aspect ratio](docs/components/aspect-ratio.md), [Comparison](docs/components/comparison.md), [Layer list](docs/components/layer-list.md), [Color picker](docs/components/color-picker.md), [Gradient editor](docs/components/gradient-editor.md), [Transport](docs/components/transport.md), [Timeline](docs/components/timeline.md), [Annotator](docs/components/annotator.md), [Histogram](docs/components/histogram.md), [Curve editor](docs/components/curve-editor.md), [Transform box](docs/components/transform-box.md) |
| **Data** | 15 | [Sparkline](docs/components/sparkline.md), [Bar chart](docs/components/bar-chart.md), [Donut chart](docs/components/donut-chart.md), [Heatmap](docs/components/heatmap.md), [Data table](docs/components/data-table.md), [Avatar group](docs/components/avatar-group.md), [Area chart](docs/components/area-chart.md), [Stat card](docs/components/stat-card.md), [Code block](docs/components/code-block.md), [Diff view](docs/components/diff-view.md), [Log viewer](docs/components/log-viewer.md), [Uptime bar](docs/components/uptime-bar.md), [Scatter plot](docs/components/scatter-plot.md), [JSON viewer](docs/components/json-viewer.md), [Gauge](docs/components/gauge.md) |
| **Feedback** | 13 | [Badge](docs/components/badge.md), [Progress](docs/components/progress.md), [Toast](docs/components/toast.md), [Callout](docs/components/callout.md), [Skeleton](docs/components/skeleton.md), [Copy field](docs/components/copy-field.md), [Empty state](docs/components/empty-state.md), [Notification list](docs/components/notification-list.md), [Meter](docs/components/meter.md), [Banner](docs/components/banner.md), [Task progress](docs/components/task-progress.md), [Checklist](docs/components/checklist.md), [Countdown](docs/components/countdown.md) |

## Design guides

| Guide | Covers |
| --- | --- |
| [Foundations](docs/guides/foundations.md) | Surface roles, spacing grid, typography, states and geometry |
| [Motion](docs/guides/motion.md) | Still, Drift and Orbit behaviors, timing, drag tracking and reduced motion |
| [Accessibility](docs/guides/accessibility.md) | Keyboard paths, focus halo, live announcements and review pass |
| [For AI agents](docs/guides/agents.md) | Source Markdown, registry lookup and integration workflow |
| [Site design](DESIGN.md) | Layout composition, showcase grid and interaction review checklist |

## Development

```sh
npm ci
npm run dev       # Development server at http://127.0.0.1:5174
npm run build     # Type check, package build (dist/iris.tgz) and site build
npm run live      # Production preview at http://127.0.0.1:5173
```

Verification:

```sh
npm run check                  # TypeScript check
node scripts/test-package.mjs  # Fresh consumer install, SSR, strict TS and all 125 examples
npm run test:site              # Playwright suite in Chromium and WebKit
```

Original static design boards live in [canvas/index.html](canvas/index.html).
