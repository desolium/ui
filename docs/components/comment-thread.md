# Comment thread

Read and post plain-text notes on an item, edit or delete your own replies in place and handle pending or failed submissions.

## Usage

```tsx
import { useRef, useState } from 'react'
import { CommentThread, type CommentThreadItem } from '@desolium/iris'

const initialComments: CommentThreadItem[] = [
  {
    id: 'c1',
    author: 'Hannah Lin',
    time: '12m',
    body: 'Checked the export on Windows. Fonts match the spec.',
  },
  {
    id: 'c2',
    author: 'Sam Patel',
    time: '4m',
    body: 'Updated the fallback metrics and pushed the fix.',
    own: true,
  },
]

export function Example() {
  const [comments, setComments] = useState<CommentThreadItem[]>(initialComments)
  const nextId = useRef(3)

  function handleSubmit(body: string) {
    const id = 'c' + nextId.current++
    setComments((list) => [
      ...list,
      { id, author: 'Sam Patel', time: 'now', body, own: true },
    ])
  }

  function handleEdit(id: string, body: string) {
    setComments((list) =>
      list.map((item) => (item.id === id ? { ...item, body, edited: true } : item))
    )
  }

  function handleDelete(id: string) {
    setComments((list) => list.filter((item) => item.id !== id))
  }

  return (
    <CommentThread
      label="Release notes discussion"
      comments={comments}
      onSubmit={handleSubmit}
      onEdit={handleEdit}
      onDelete={handleDelete}
      placeholder="Add a note…"
    />
  )
}
```

Pass `comments` from your application state so new, pending, failed, edited and deleted notes stay synchronized with the rest of the workspace. When `onSubmit` returns a promise, the composer keeps the draft until the promise resolves and reveals an inline retry control if it rejects. Comment bodies render strictly as plain text with preserved line breaks and wrapped long links.

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the thread region and comment list. |
| `comments` | `readonly CommentThreadItem[]` | Required | Ordered list of comments (`id`, `author`, `time`, `body`, `edited?`, `own?`, `pending?`, `failed?`). |
| `onSubmit` | `(body: string) => void \| Promise<unknown>` | Required | Called with the trimmed draft on send. Async rejections preserve the draft and show Retry. |
| `onEdit` | `(id: string, body: string) => void \| Promise<unknown>` | — | Enables inline editing on own comments and receives the saved text. |
| `onDelete` | `(id: string) => void \| Promise<unknown>` | — | Enables in-place delete confirmation on own comments and runs after confirmation. |
| `placeholder` | `string` | `'Add a comment…'` | Prompt text shown inside the empty composer field. |
| `disabled` | `boolean` | `false` | Disables the composer, editing and deletion across the thread. |

## Keyboard and accessibility

Comments render in an ordered list inside a named section landmark, with decorative initials badges paired beside each visible author name and timestamp. Own comments keep their Edit and Delete buttons in the tab order at all times, revealing them on hover, keyboard focus and touch devices. In the composer and inline edit fields, press Enter for a new line and Cmd+Enter or Ctrl+Enter to submit; IME composition is respected and empty or whitespace-only drafts cannot be sent. After sending, only the thread's internal scroll area moves to show the new note while focus stays in the composer. Pressing Escape cancels editing or in-place delete confirmation and returns focus to the triggering button. After a comment is deleted, focus moves to the next comment in the list or to the composer when the last comment is removed. Status changes are announced through a polite live region.

## Motion

The thread stays still at rest. Hovering or focusing a comment washes the row with a soft monochrome glow, and focusing the composer or edit field highlights its single border with a misty halo while keeping typed text and the caret sharp. Action and send buttons soften and compress their icon or label inside fixed targets on press. Inline confirmations, error messages and the send icon swap resolve gently over 120 ms, and sending scrolls smoothly inside the thread container only. With reduced motion active via the system preference or `data-motion="reduced"`, transitions, press soften, spinner animation and smooth scrolling are disabled.

## Related

[Activity feed](/components/activity-feed) · [Markdown editor](/components/markdown-editor) · [Prompt composer](/components/prompt-composer)
