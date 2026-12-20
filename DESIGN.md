# Iris site design

Iris is a component library for creative tools. A visitor should be able to try a control, inspect its behavior and use it in a project. The home page introduces the kit. The library and documentation share a working space.

## Page structure

| Destination | What belongs here |
| --- | --- |
| Home | A short introduction, live controls and direct paths to browsing and installing the kit. |
| Components | A persistent left panel, category filters and a grid of working specimens under category headings. The title of each specimen links to its reference. Recent additions carry a New mark. |
| Saved | The same grid, limited to components bookmarked on this device. |
| Component detail | The same left panel, a live preview, an agent prompt, props, keyboard behavior and Markdown. Put the matching TypeScript behind the Code tab. |
| Guides | The same left panel, readable sections with stable links, short examples and room for tables. |
| AI agents | A copyable prompt, local install steps, the registry and direct Markdown links. |

Give each destination its own address. Reloading a filtered library or pasting a link to a section should reproduce the intended view. On phones, group the same links in the navigation menu and expand the current component's group.

## Composition

Align the header, content and footer to the same centered width, up to 1200 px. Leave equal space at both edges on every page. Keep the desktop sidebar inside these margins when moving between the library and a guide. Its categories can fold independently. Keep navigation, search, appearance and downloads available on every page.

A specimen has a single outline and one surface. Put its name in the upper left and a small opening arrow on the right. Keep Save and Copy for agent available to keyboard and touch users.

Use the canvas studies for the proportions of the controls. In a wide grid, use three columns and a 16 px gap in both directions. Drop a column when the widest control needs more room. Preserve the 40 px default target and line up neighboring titles and examples. Avoid extra framing inside an already outlined specimen.

On the home page, show what a component does with a working control. Keep the introduction short. Reserve the moonlit ridge for the home page and keep text clear of the brightest part of the mist.

## Interaction review

| Try this | Look for this |
| --- | --- |
| Open the library and leave it idle | Offscreen utility icons stay still. No ongoing animation remains on the gallery after it settles. |
| Open Navigation, return to the full library, then press Back | The URL, highlighted filter and visible controls agree. |
| Scroll down the library, open a component, then press Back | The same row returns to the same place on the screen. |
| Move from the library to a guide | The header stays in place, both outer margins stay even and the sidebar highlights the current page. |
| Open Code, then return to Preview | The incoming panel sharpens and fades in together over 120 ms. The control retains its value. |
| Hold a button, release it, then tap twice | The face and label stay soft until release. The target stays under the pointer and each tap gets a response. |
| Click a text field and tab to the next field | A single border gains contrast with a subtle halo. The caret and typed text stay sharp. |
| Start a build from the keyboard | A second activation cannot submit again. Focus stays useful through loading and completion. |
| Pick List, Board and Grid in quick succession | A single highlight follows the latest choice. Its edge resolves as it arrives. |
| Reverse direction between categories and resize the window | The highlight changes course smoothly and settles under the selected label. The label softens and compresses inside a fixed target. |
| Open a command menu and type a character immediately | The input accepts the first key and stays sharp as the results change. |
| Drag a slider and reverse direction | The thumb, value and fill stay together, including at both endpoints. |
| Trigger a toast, then type into a field | Closing the toast leaves the typing position intact. |
| Open an example's code and copy it | A fresh consumer app renders the demonstrated state using public imports. |
| Switch the theme or enable reduced motion | The layout stays in place. Every final state remains legible and usable. |

Check the production build at phone and desktop widths in Chromium and WebKit. Compare the live controls to the [original studies](canvas/index.html), then check the [motion rules](docs/guides/motion.md), [foundations](docs/guides/foundations.md) and [keyboard guide](docs/guides/accessibility.md).
