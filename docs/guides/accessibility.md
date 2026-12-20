# Accessibility

Design each interaction around its accessible name, current state and next keyboard action.

## Names and roles

- Give icon buttons an explicit accessible name. A tooltip may explain the action.
- Use a persistent label on every input. Associate a useful correction with invalid fields.
- Give a group one name and each choice a distinct label.
- Keep the text of a status visible. Pair the words with a symbol so color is optional.
- Use a link for a destination and a button for an action.

## Keyboard paths

| Control | Expected behavior |
| --- | --- |
| Button | Enter or Space activates. |
| Checkbox and switch | Space toggles. |
| Segmented control | Left and Right change the chosen value. |
| Slider | Arrows adjust by one step. Home and End reach the limits. |
| Tabs | Arrows move among tabs. Tab reaches the active panel. |
| Search | Escape clears a nonempty editable query. |
| Select or action menu | Arrows move. Enter confirms. Escape closes. |
| Command menu | Typing filters. Arrows choose. Enter runs. Escape cancels. |
| Dialog | Focus stays inside until dismissal and returns to the opener. |

Keep a visible route to every action on a touch screen. A keyboard shortcut is an additional entry point.

## Focus and announcements

Keyboard focus brightens the edge a control already has and adds a misty halo. Bare text such as a tab or a link gets a soft patch of mist with no frame. A mouse click leaves neither mark, and forced colors show a system outline. The mist is quiet by design. Raise `--iris-focus-mist` and `--iris-focus-edge` when your audience needs a stronger mark. Check for clipped focus at panel boundaries. If a control disappears after activation, move focus to the next meaningful control or heading.

Announce task completion once. Announce a reached limit once per collision, not on every key. Avoid announcing every percentage update. Keep important errors and their recovery action available after any transient notification closes.

## Layout and contrast

Check both themes at narrow widths, with long labels and at 200% zoom. Let prose wrap. Keep scrolling code and wide tables within their own regions. Aim for a contrast ratio of at least 4.5 to 1 for ordinary text and 3 to 1 for essential control boundaries. The focus edge meets that ratio too, while the mist behind bare text stays below it. A decorative hairline cannot be the only signal that a control exists.

## Acceptance pass

1. Tab from the header through a working example. Check the reading order and visible focus.
2. Open a menu, choose an option and dismiss it with Escape. Confirm the opener is reachable again.
3. Turn on reduced motion. Drag the slider, start a task and interrupt it. Check the final values.
4. With a screen reader, verify the label and state of a switch, the units of a slider and the outcome of a dialog.
5. Repeat with a touch viewport, light mode and a long translated string.
