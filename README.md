# Iris UI Kit

Iris pairs a React and TypeScript component library with an interactive reference site. It includes 125 components, dark and light themes, keyboard behavior and a reduced-motion mode.

## Run the showcase

Use Node.js and npm from the project root. For an optimized local preview, run these commands in order.

```sh
npm ci
npm run build
npm run live
```

Open [Iris on this computer](http://127.0.0.1:5173/). The preview serves the built site. To edit with instant updates, run `npm run dev` and open [the development site](http://127.0.0.1:5174/). Changes to a component, its styles or its Markdown example appear without a reload. Use a production build when evaluating animation and input latency.

## Use Iris in another app

A successful build produces `dist/iris.tgz`. Copy the archive to the consuming app, then follow [Getting started](docs/guides/getting-started.md) for installation, stylesheet setup and a controlled example. The examples use the named exports of `@desolium/iris`.

## Design guides

[Site design and review checklist](DESIGN.md) covers the home page and the shared navigation for guides, live components and bookmarks. Try a component in Preview, use Copy for agent to get its full reference or open Code for the TypeScript source. Use ⌘K or Ctrl+K to search across the site and / to filter the grid.

| Guide | Use it for |
| --- | --- |
| [Foundations](docs/guides/foundations.md) | Color roles, spacing, typography, states and geometry |
| [Motion](docs/guides/motion.md) | Still, Drift and Orbit, timing, drag behavior and reduced motion |
| [Accessibility](docs/guides/accessibility.md) | Keyboard paths, focus, announcements and review |
| [For AI agents](docs/guides/agents.md) | Source Markdown, structured lookup and integration prompts |

## Component reference

| Group | Components |
| --- | --- |
| Controls | [Button](docs/components/button.md), [Segmented control](docs/components/segmented-control.md), [Switch](docs/components/switch.md), [Slider](docs/components/slider.md), [Checkbox](docs/components/checkbox.md), [Radio group](docs/components/radio-group.md), [Toggle group](docs/components/toggle-group.md), [Number stepper](docs/components/number-stepper.md), [Rating](docs/components/rating.md), [Hold button](docs/components/hold-button.md), [Scrub field](docs/components/scrub-field.md), [Choice cards](docs/components/choice-cards.md), [Chip group](docs/components/chip-group.md), [Swatch picker](docs/components/swatch-picker.md), [Zoom control](docs/components/zoom-control.md) |
| Inputs | [Text field](docs/components/text-field.md), [Search field](docs/components/search-field.md), [Select](docs/components/select.md), [File upload](docs/components/file-upload.md), [Password field](docs/components/password-field.md), [Text area](docs/components/text-area.md), [PIN input](docs/components/pin-input.md), [Tag input](docs/components/tag-input.md), [Combobox](docs/components/combobox.md), [Date picker](docs/components/date-picker.md), [Time field](docs/components/time-field.md), [Shortcut recorder](docs/components/shortcut-recorder.md), [Inline edit](docs/components/inline-edit.md), [Multi select](docs/components/multi-select.md), [Prompt composer](docs/components/prompt-composer.md), [Date range picker](docs/components/date-range-picker.md), [Markdown editor](docs/components/markdown-editor.md), [Unit field](docs/components/unit-field.md), [Duration field](docs/components/duration-field.md), [Key value editor](docs/components/key-value-editor.md), [Mention input](docs/components/mention-input.md), [Find replace](docs/components/find-replace.md) |
| Navigation | [Tabs](docs/components/tabs.md), [Breadcrumbs](docs/components/breadcrumbs.md), [Command menu](docs/components/command-menu.md), [Accordion](docs/components/accordion.md), [Pagination](docs/components/pagination.md), [Steps](docs/components/steps.md), [Tree view](docs/components/tree-view.md), [Toolbar](docs/components/toolbar.md), [Carousel](docs/components/carousel.md), [Menubar](docs/components/menubar.md), [Dock](docs/components/dock.md), [Table of contents](docs/components/table-of-contents.md), [Path bar](docs/components/path-bar.md), [Tab bar](docs/components/tab-bar.md), [Rail nav](docs/components/rail-nav.md) |
| Overlays | [Dropdown menu](docs/components/dropdown-menu.md), [Tooltip](docs/components/tooltip.md), [Popover](docs/components/popover.md), [Dialog](docs/components/dialog.md), [Drawer](docs/components/drawer.md), [Alert dialog](docs/components/alert-dialog.md), [Context menu](docs/components/context-menu.md), [Hover card](docs/components/hover-card.md), [Split button](docs/components/split-button.md), [Selection bar](docs/components/selection-bar.md), [Tour](docs/components/tour.md), [Media viewer](docs/components/media-viewer.md), [Sheet](docs/components/sheet.md), [Floating panel](docs/components/floating-panel.md) |
| Workspace | [Sidebar](docs/components/sidebar.md), [Split view](docs/components/split-view.md), [Item list](docs/components/item-list.md), [Workspace switcher](docs/components/workspace-switcher.md), [Filter bar](docs/components/filter-bar.md), [Person picker](docs/components/person-picker.md), [Property list](docs/components/property-list.md), [Activity feed](docs/components/activity-feed.md), [Comment thread](docs/components/comment-thread.md), [Board](docs/components/board.md), [Event calendar](docs/components/event-calendar.md), [Settings list](docs/components/settings-list.md), [File tree](docs/components/file-tree.md), [History stack](docs/components/history-stack.md) |
| Studio | [Dial](docs/components/dial.md), [XY pad](docs/components/xy-pad.md), [Range slider](docs/components/range-slider.md), [Waveform](docs/components/waveform.md), [Alignment grid](docs/components/alignment-grid.md), [Easing editor](docs/components/easing-editor.md), [Aspect ratio](docs/components/aspect-ratio.md), [Comparison](docs/components/comparison.md), [Layer list](docs/components/layer-list.md), [Color picker](docs/components/color-picker.md), [Gradient editor](docs/components/gradient-editor.md), [Transport](docs/components/transport.md), [Timeline](docs/components/timeline.md), [Annotator](docs/components/annotator.md), [Histogram](docs/components/histogram.md), [Curve editor](docs/components/curve-editor.md), [Transform box](docs/components/transform-box.md) |
| Data | [Sparkline](docs/components/sparkline.md), [Bar chart](docs/components/bar-chart.md), [Donut chart](docs/components/donut-chart.md), [Heatmap](docs/components/heatmap.md), [Data table](docs/components/data-table.md), [Avatar group](docs/components/avatar-group.md), [Area chart](docs/components/area-chart.md), [Stat card](docs/components/stat-card.md), [Code block](docs/components/code-block.md), [Diff view](docs/components/diff-view.md), [Log viewer](docs/components/log-viewer.md), [Uptime bar](docs/components/uptime-bar.md), [Scatter plot](docs/components/scatter-plot.md), [JSON viewer](docs/components/json-viewer.md), [Gauge](docs/components/gauge.md) |
| Feedback | [Badge](docs/components/badge.md), [Progress](docs/components/progress.md), [Toast](docs/components/toast.md), [Callout](docs/components/callout.md), [Skeleton](docs/components/skeleton.md), [Copy field](docs/components/copy-field.md), [Empty state](docs/components/empty-state.md), [Notification list](docs/components/notification-list.md), [Meter](docs/components/meter.md), [Banner](docs/components/banner.md), [Task progress](docs/components/task-progress.md), [Checklist](docs/components/checklist.md), [Countdown](docs/components/countdown.md) |

## Work on the project

- The [kit entry point](src/kit/index.ts) exposes the component API. [Theme variables](src/kit/theme.css) define the palette, geometry and motion.
- The [catalog](src/catalog.ts) associates each component with a name, symbol, group and path. The [site](src/site/) hosts live previews alongside their documentation.
- Edit the Markdown in [docs](docs/). Keep the example, prop table, keyboard instructions and motion notes aligned with the exported implementation.
- Run `npm run check` and `npm run build` before handing off changes. Follow the [accessibility pass](docs/guides/accessibility.md#acceptance-pass) and drag a live slider in the production preview.
- After building, run `npm run test:site` to check navigation, press feedback, motion preferences and dragging in Chromium and WebKit. Install the browsers once with `npx playwright install chromium webkit`. Run `node scripts/test-package.mjs` to test the archive and example code in a fresh consumer project.

## Original studies

Open the [canvas archive](canvas/index.html) to compare the original dark, light, motion and guideline boards. The motion board deliberately loops its examples for comparison. Current component behavior is documented in the guides above.
