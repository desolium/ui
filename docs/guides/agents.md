# For AI agents

Use the Iris registry to find a component, read its Markdown and install the same React package that powers this site.

## Copy a starting prompt

On any component page, **Copy for agent** copies the package instructions and the component's Markdown, including its example, props and keyboard behavior. The same action is available on a preview card. Open **Code** to copy just the TypeScript or the import.

This example assumes the preview and the coding agent run on the same machine. For a different host, change the base URL before sending the prompt.

```text
Build an audio export panel with Iris for React 19.
The Iris preview is at http://127.0.0.1:5173.
Start with /registry.json and /docs/guides/getting-started.md.
Resolve every path against the preview URL.

If Iris is missing, download /iris.tgz as iris.tgz in this
project and run npm install ./iris.tgz. Import the styles once
from @desolium/iris/styles.css. Use named component imports
from @desolium/iris.

Read /docs/guides/foundations.md and /docs/guides/motion.md.
Use the registry's markdown paths for Slider, Select, Button,
Progress and Toast. Keep the slider responsive during export.
Use real progress from the host and announce completion once.
If the export API is missing, expose a typed callback for it.

Check keyboard control, light and dark themes and reduced motion.
Report the files changed and the checks you ran.
```

For an agent working offline, provide the application with the [package archive](/iris.tgz), the [registry](/registry.json) and the relevant Markdown files. A loopback address points to the agent's own computer.

## Install Iris

In a React 19 project with React DOM 19, download the local build next to your application's package.json. Keep the archive in place if the lockfile refers to it.

```sh
base=http://127.0.0.1:5173
curl -fsS "$base/iris.tgz" -o iris.tgz
npm install ./iris.tgz
```

Import `@desolium/iris/styles.css` once in the app entry. The [installation guide](/docs/getting-started) shows how to connect two controls and switch themes.

## Find the right file

| Resource | Use it to |
| --- | --- |
| [Index](/llms.txt) | Discover the guides and components. |
| [Registry](/registry.json) | Match a name or category to a component export and Markdown path. |
| [Button Markdown](/docs/components/button.md) | Read one usage example, props table, keyboard path and motion rule. |
| [Foundations](/docs/guides/foundations.md) | Look up colors, type, geometry and spacing. |
| [Motion](/docs/guides/motion.md) | Find the timing for label changes, selection and overlays. |
| [Complete reference](/llms-full.txt) | Read every component and guide together. |

```sh
base=http://127.0.0.1:5173
curl -fsS "$base/registry.json"
curl -fsS "$base/docs/components/progress.md"
```

## Verify the integration

1. Match the named import and accepted values to the installed TypeScript declarations.
2. Supply real labels, callbacks and application state. Keep simulated work in demos.
3. Preserve equal gaps on both axes. Blur the incoming label during a swap while keeping continuous values sharp.
4. Tab through the task, change a choice, interrupt a transition and reverse a slider drag.
5. Repeat with reduced motion and the other theme. Report any integration work that still needs data or application callbacks.
