# File upload

Choose or drop one file or several, and check their type and size.

## Usage

```tsx
import { FileUpload } from '@desolium/iris'

export function Example() {
  return <FileUpload label="Choose files" multiple maxFiles={5} maxBytes={10 * 1024 * 1024} />
}
```

Leave out `multiple` to hold a single file that the next choice replaces. The picker keeps files locally. Implement transfer, validation on the receiving service and retry in your application.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Short accessible name for the control. |
| `accept` | `string` | — | Comma-separated extensions, media types or wildcards. |
| `maxBytes` | `number` | — | Maximum accepted size in bytes. |
| `multiple` | `boolean` | `false` | Collects several files in a list. Each new choice adds to it. |
| `maxFiles` | `number` | — | Largest number of files with `multiple`. |
| `onFilesChange` | `(files: File[]) => void` | — | Receives the full list after every change. |
| `onFileChange` | `(file: File \| null) => void` | — | Without `multiple`, receives the file or `null` when removed. |
| `disabled` | `boolean` | `false` | Blocks interaction and drops. |

## Keyboard and accessibility

Enter or Space opens the system file picker. Dropping non-file content is ignored. Without `multiple`, dropping several files reports an error and keeps the current file. With it, valid files join the list, the status line says how many were skipped and why, and the same file never appears twice. Removing a row moves focus to the next one. Once a file is chosen, the button keeps `label` in its accessible name alongside the file name, the remove button names the file and returns focus to the picker, and the status line announces guidance or errors.

## Motion

Hover or focus spreads the stack of sheets and strengthens the border; dragging a file over the zone switches the border to solid with a soft halo, opens and lifts the stack further and pops the sheets once on entry. Pressing draws the sheets together and softens them while the drop zone stays fixed in size. Accepting a file gathers a soft mist glow around the zone as the extension and file name sharpen over 120 ms, while a wrong type, an oversized file or one file too many refuses with a short sideways shiver. Reduced motion removes the sheet movement, pop, glow, shiver and resolve animation while keeping the solid drag state and status message.

## Related

[Text field](/components/text-field) · [Progress](/components/progress) · [Toast](/components/toast)
