# Foundations

Iris uses near-black surfaces, restrained borders and a four-pixel spacing grid. Hierarchy comes from type, contrast and placement.

## Surface roles

Use the same variables in both themes. These values describe the base colors. An edge, shadow or translucent overlay may change the final rendered color.

| Role | CSS variable | Dark | Light |
| --- | --- | --- | --- |
| Page | `--iris-bg` | #030304 | #F6F6F7 |
| Application frame | `--iris-chrome` | #131316 | #F0F0F2 |
| Panel | `--iris-panel` | #09090A | #FDFDFD |
| Card and floating panel | `--iris-layer` | #0E0E10 | #FFFFFF |
| Raised control | `--iris-raised` | #18181B | #F8F8FA |
| Selected surface | `--iris-selected` | #222225 | #FFFFFF |
| Primary action | `--iris-primary` | #F2F2F3 | #1A1A1D |
| Primary text | `--iris-text` | #F5F5F6 | #151518 |
| Body text | `--iris-body` | #DEDEE1 | #242429 |
| Secondary text | `--iris-muted` | #A1A1A8 | #56565E |
| Quiet text | `--iris-dim` | #91919A | #62626B |

The frame around an application sits a step lighter than its panels, so a sidebar and the content beside it read as two places. Quiet text keeps a contrast of 4.5:1 on a panel, a card and a selected row. Use it for counts and timestamps, never below 12 px.

Every decorative gradient multiplies its strength by `--iris-sheen`. The default is 0.5. Set it to 0 on any container for flat surfaces or raise it toward 1 for a hero. Gradients that carry a value, such as a color picker or a progress track, ignore it.

Place related controls on one panel. A floating surface should separate from its parent with a single border and a short shadow. Use the neutral primary fill for the action that completes the task. Keep secondary actions on graphite in dark mode.

## Color and meaning

Reserve green, blue and red for status feedback. A badge always carries a short label and a distinct symbol.

| State | Symbol | Use |
| --- | --- | --- |
| Ready | Check in a circle | Successful or available |
| Building | Partial ring | Work in progress |
| Failed | Cross in a circle | Work stopped with an error |
| Queued | Clock | Waiting or paused |

Some records carry a state of their own, such as a priority or a card in review. Where a component accepts `tone`, you can color that mark. The default is monochrome.

| Tone | CSS variable | Typical use |
| --- | --- | --- |
| `info` | `--iris-running` | In progress, in review |
| `positive` | `--iris-ready` | Done, approved, healthy |
| `caution` | `--iris-caution` | High priority, due soon, almost full |
| `critical` | `--iris-failed` | Urgent, overdue, blocked |

A tone colors the icon or the mark. The words beside it keep their neutral color and say the same thing. Use it for the few items that need attention. A list where every row is colored points at nothing.

A failed build needs a reason and a recovery action near the task. Describe field errors in words next to the input. Keep focus, selection and navigation monochrome.

## Spacing

Space groups things before any line or box does. Use the same measurement for equivalent horizontal and vertical gaps. Add space between groups before adding a divider, and add a divider before adding a frame.

| Space | Use |
| --- | --- |
| 4 px | Label to its value, inset selection track, popover to its rows |
| 6 px | Icon to label inside a 32 px control |
| 8 px | Icon to label, adjacent actions, padding of a menu row |
| 12 px | Padding of a list row, a card on a board or a field, inset of a pane |
| 16 px | Grid gutters in both axes, padding of a card, popover or dialog row |
| 24 px | Panel padding on all four sides, separate field groups |
| 32 px | One section to the next |
| 64 px | Major sections on wide pages |

**Even paddings.** A surface has one inset on all sides. Left equals right and top equals bottom. Never shave a pixel to make something fit: choose the next step on the scale. A 1 px border counts toward the inset, which is why bordered fields declare 7 px or 11 px and land on 8 and 12.

**Two lines.** In a dense pane, frames start 12 px from the edge and content starts 24 px from it. A row or a field adds its own 12 px of padding, so the pane title, the search icon and every row icon share one vertical line.

**Inside less than outside.** The gap within a group is always smaller than the gap around it. When two gaps are equal, the eye cannot tell what belongs together.

**Leave room empty.** Give a wide screen wider margins, not wider fields. Let a short list end early. Choose a column count that divides the number of cards, so no card sits alone on the last row.

A row of equal panels shares one top baseline, one inset and one action baseline. On narrow screens collapse columns before shrinking control targets. Keep at least 16 px between content and the viewport edge.

```css
.settings-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  gap: 16px;
}
.settings-panel {
  display: grid;
  align-content: start;
  gap: 16px;
  padding: 24px;
  border: 1px solid var(--iris-edge);
  border-radius: var(--iris-surface);
  background: var(--iris-panel);
}
```

## Type

Use Geist or the platform sans serif for text. Use Geist Mono or a system monospace for identifiers and code. Readouts such as a percentage, a count or a date use `--iris-figures`, which is the monospace by default. Point it at `--iris-font` in an app where figures should blend into the text. Align numbers by their final digit.

| Role | Size / line height | Weight |
| --- | --- | --- |
| Page heading | 40 / 46 px | 540 |
| Section heading | 22 / 26 px | 550 |
| Panel heading | 16 / 22 px | 550 |
| Control | 14 / 20 px | 500 |
| Supporting text | 13 / 18 px | 430 |
| Numeric value | 12 / 16 px | 500 |

Use sentence case. Start action labels with verbs. Keep a setting's name stable while its value changes. Use units on values, including percentages and durations.

## Geometry and states

Use 40 px for fields and buttons in forms and 32 px in toolbars, headers and rows. `Button`, `Select`, `SearchField`, `SegmentedControl`, `WorkspaceSwitcher` and `Badge` take the same `size`, and controls on one row share it. Use a 9 px corner on controls, 13 px on floating panels and 16 px on preview frames. Round switches, status pills and circular playback controls fully.

- Rest uses a quiet 1 px border.
- Hover raises contrast locally. Avoid moving adjacent text.
- Keyboard focus brightens a control's own edge with `--iris-focus-edge` and surrounds it with `--iris-focus-halo`. Tabs, links and other bare text get a patch of `--iris-focus-mist` instead of a frame. Never draw a separate ring around a control.
- Anything that can be dragged sets `user-select: none`. Text inside its fields stays selectable.
- A press softens and compresses the button face, label or icon inside a fixed target.
- Use a pointer for clickable controls and links, a text cursor for typing and a grab cursor for sliders.
- Disabled controls keep their label and cannot activate. Explain a blocked task beside its action.

## Imagery

The moonlit ridge belongs to the home page. Use a real file preview only where the file is part of the task. Keep controls legible without artwork. Avoid live texture filters behind moving content.
