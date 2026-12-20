# Working on Iris

## Find the source

Read [the project overview](README.md) and the relevant component's file in [docs/components](docs/components/). Use [the catalog](src/catalog.ts) to map a display name to an export and slug. Check the public types under [src/kit](src/kit/) when integrating an example. The [agent guide](docs/guides/agents.md) describes the machine-readable references for consumers.

## Keep the site coherent

Read [the site design](DESIGN.md) before changing navigation or page layouts. Home and examples have separate destinations. Components, component details and guides share a collapsible left panel. Keep the original single-surface grid for the live controls. Preserve search and category state when navigating back.

## Preserve the interaction model

Use the [foundation tokens](docs/guides/foundations.md) for both themes. Keep equivalent gaps equal along both axes. Keep components monochrome by default. Color belongs to labeled status badges and to marks where the app passes an optional `tone`. Use the moonlit ridge only in the home page composition. Keep ordinary controls usable without images.

Follow [the motion guide](docs/guides/motion.md). Direct manipulation tracks the pointer immediately. Keep dense surfaces still at rest, use subtle movement in focused previews and reserve a single orbit for a milestone. Respect the device preference and the in-app motion setting.

## Maintain a component

1. Update its implementation, public types and export under [src/kit](src/kit/).
2. Check the live example against the public API. Keep example data and simulated work inside the showcase. Verify that the copied code reproduces its associated example.
3. Edit the matching Markdown. Use one H1, an introductory paragraph and the sections Usage, Props, Keyboard and accessibility, Motion and Related. Give every code sample its imports.
4. When adding a component, register its name, slug, symbol, group and demo. Check the catalog page, raw Markdown and registry after building.

## Verify changes

Run `npm run check` and `npm run build`. Review the affected paths in a production preview. Check light and dark modes, keyboard focus, reduced motion and a narrow viewport. For a continuous input, test a slow drag, a fast reversal and both endpoints. Check that the next interaction starts immediately.

## Git commit attribution

Never add a `Co-authored-by` trailer crediting an AI tool or model. Check for automatically inserted AI trailers before committing and verify the recorded message afterward.
