# Media viewer

Open an image from a row of thumbnails, zoom in, download it and move to the next.

## Usage

```tsx
import { MediaViewer } from '@desolium/iris'

const svg = (body: string) =>
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">${body}</svg>`
  )

const items = [
  {
    id: 'window',
    alt: 'Workspace application window',
    caption: 'Settings panel layout from build 284.',
    src: svg(
      '<rect width="960" height="600" fill="#e6e6ea"/>' +
        '<rect x="36" y="36" width="888" height="528" rx="14" fill="#f7f7f9" stroke="#c5c5cc" stroke-width="2"/>' +
        '<rect x="36" y="36" width="888" height="44" rx="14" fill="#dcdce1"/>' +
        '<rect x="36" y="66" width="888" height="14" fill="#dcdce1"/>' +
        '<circle cx="64" cy="58" r="6" fill="#a2a2ac"/><circle cx="86" cy="58" r="6" fill="#a2a2ac"/><circle cx="108" cy="58" r="6" fill="#a2a2ac"/>' +
        '<rect x="36" y="80" width="204" height="484" fill="#ededf1"/>' +
        '<rect x="58" y="108" width="144" height="16" rx="5" fill="#b7b7c0"/>' +
        '<rect x="58" y="142" width="160" height="28" rx="7" fill="#d4d4dc"/>' +
        '<rect x="58" y="182" width="128" height="14" rx="5" fill="#c6c6ce"/>' +
        '<rect x="58" y="210" width="140" height="14" rx="5" fill="#c6c6ce"/>' +
        '<rect x="276" y="110" width="210" height="22" rx="6" fill="#6b6b76"/>' +
        '<rect x="276" y="156" width="608" height="118" rx="10" fill="#ececf0" stroke="#d0d0d7" stroke-width="2"/>' +
        '<rect x="302" y="184" width="180" height="16" rx="5" fill="#8c8c96"/>' +
        '<rect x="302" y="214" width="340" height="12" rx="4" fill="#babac3"/>' +
        '<rect x="780" y="196" width="76" height="32" rx="8" fill="#52525b"/>' +
        '<rect x="276" y="298" width="292" height="228" rx="10" fill="#ececf0" stroke="#d0d0d7" stroke-width="2"/>' +
        '<rect x="592" y="298" width="292" height="228" rx="10" fill="#ececf0" stroke="#d0d0d7" stroke-width="2"/>' +
        '<rect x="302" y="330" width="140" height="14" rx="5" fill="#8c8c96"/>' +
        '<rect x="302" y="364" width="236" height="12" rx="4" fill="#c2c2cb"/>' +
        '<rect x="302" y="392" width="210" height="12" rx="4" fill="#c2c2cb"/>' +
        '<rect x="618" y="330" width="150" height="14" rx="5" fill="#8c8c96"/>' +
        '<rect x="618" y="364" width="224" height="12" rx="4" fill="#c2c2cb"/>' +
        '<rect x="618" y="392" width="180" height="12" rx="4" fill="#c2c2cb"/>'
    ),
  },
  {
    id: 'chart',
    alt: 'Weekly build duration chart',
    caption: 'Average build duration across the last seven runs.',
    src: svg(
      '<rect width="960" height="600" fill="#e6e6ea"/>' +
        '<rect x="48" y="48" width="864" height="504" rx="14" fill="#f7f7f9" stroke="#c5c5cc" stroke-width="2"/>' +
        '<rect x="92" y="92" width="220" height="20" rx="6" fill="#686873"/>' +
        '<rect x="92" y="124" width="140" height="12" rx="4" fill="#b4b4be"/>' +
        '<g stroke="#dcdce2" stroke-width="2">' +
        '<line x1="92" y1="200" x2="868" y2="200"/><line x1="92" y1="276" x2="868" y2="276"/>' +
        '<line x1="92" y1="352" x2="868" y2="352"/><line x1="92" y1="428" x2="868" y2="428"/>' +
        '<line x1="92" y1="496" x2="868" y2="496"/></g>' +
        '<rect x="132" y="320" width="68" height="176" rx="6" fill="#a2a2ac"/>' +
        '<rect x="236" y="264" width="68" height="232" rx="6" fill="#8b8b96"/>' +
        '<rect x="340" y="294" width="68" height="202" rx="6" fill="#a2a2ac"/>' +
        '<rect x="444" y="220" width="68" height="276" rx="6" fill="#5b5b66"/>' +
        '<rect x="548" y="252" width="68" height="244" rx="6" fill="#8b8b96"/>' +
        '<rect x="652" y="280" width="68" height="216" rx="6" fill="#a2a2ac"/>' +
        '<rect x="756" y="236" width="68" height="260" rx="6" fill="#73737e"/>' +
        '<polyline fill="none" stroke="#3f3f46" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" points="166,304 270,248 374,278 478,204 582,236 686,264 790,220"/>'
    ),
  },
  {
    id: 'document',
    alt: 'Release notes document page',
    caption: 'Summary sheet for the October release.',
    src: svg(
      '<rect width="960" height="600" fill="#e2e2e7"/>' +
        '<rect x="196" y="36" width="568" height="528" rx="10" fill="#f9f9fb" stroke="#c5c5cc" stroke-width="2"/>' +
        '<rect x="248" y="88" width="236" height="24" rx="6" fill="#55555f"/>' +
        '<rect x="248" y="128" width="144" height="12" rx="4" fill="#a6a6b0"/>' +
        '<line x1="248" y1="164" x2="712" y2="164" stroke="#dcdce2" stroke-width="2"/>' +
        '<rect x="248" y="190" width="464" height="14" rx="4" fill="#9a9aa5"/>' +
        '<rect x="248" y="218" width="430" height="14" rx="4" fill="#babac4"/>' +
        '<rect x="248" y="246" width="388" height="14" rx="4" fill="#babac4"/>' +
        '<rect x="248" y="292" width="464" height="88" rx="8" fill="#ededf2" stroke="#d4d4dc" stroke-width="2"/>' +
        '<rect x="274" y="318" width="200" height="14" rx="4" fill="#777782"/>' +
        '<rect x="274" y="346" width="356" height="12" rx="4" fill="#b4b4be"/>' +
        '<rect x="248" y="410" width="464" height="14" rx="4" fill="#9a9aa5"/>' +
        '<rect x="248" y="438" width="412" height="14" rx="4" fill="#babac4"/>' +
        '<rect x="248" y="466" width="290" height="14" rx="4" fill="#babac4"/>'
    ),
  },
]

export function Example() {
  return <MediaViewer label="Release attachments" items={items} defaultIndex={0} />
}
```

## Props

| Prop | Type | Default | Behavior |
| --- | --- | --- | --- |
| `label` | `string` | Required | Accessible name for the thumbnail group and viewer dialog. |
| `items` | `readonly MediaViewerItem[]` | Required | List of `{ id, src, alt, caption?, thumbnail?, fileName? }` entries shown as thumbnails and in the full-size viewer. |
| `index` | `number` | — | Controlled zero-based index of the active image. |
| `defaultIndex` | `number` | `0` | Initial zero-based image index when uncontrolled. |
| `onIndexChange` | `(index: number) => void` | — | Called when the active image changes. |
| `open` | `boolean` | — | Controlled open state of the full-size viewer. |
| `defaultOpen` | `boolean` | `false` | Initial open state when uncontrolled. |
| `onOpenChange` | `(open: boolean) => void` | — | Called when the viewer opens or closes. |
| `download` | `boolean` | `true` | Shows the Download button. |
| `onDownload` | `(item: MediaViewerItem) => void` | — | Replaces the built-in download, for example to request a signed address. |

A download takes its name from `fileName`, then from the address, then from `alt`. Browsers open an image from another origin in a new tab instead of saving it, so serve such a file yourself through `onDownload`.

## Keyboard and accessibility

Each thumbnail is a native button with an accessible name derived from its `alt` text. Opening an image mounts a modal dialog built on Radix Dialog with a screen-reader title, description and live `"2 of 4"` counter. Inside the viewer, Left and Right arrows move to the previous or next image (reversed in right-to-left layouts, with navigation chevrons mirrored automatically), Home and End jump to the first or last image, `+` and `-` zoom in and out, `0` resets to fit, and Escape closes the dialog. When a navigation or zoom button disables at a boundary, focus moves to the opposite control instead of dropping. Closing the viewer returns focus to the thumbnail of the image that was last shown. If an image fails to load, the viewer and thumbnail display its `alt` text calmly in place of a broken icon.

## Motion

A misty radial backdrop with soft background blur separates the viewer from the page while keeping the image itself sharp in every frame. The viewer enters over 220 ms; on close, focus returns immediately while the backdrop fades over 140 ms. Wheel zoom, two-finger pinch zoom and drag panning while zoomed track the pointer directly with no transition and clamp within the image edges. A download swaps its icon for a check for a moment. Discrete button clicks, keyboard zoom shortcuts and double-click zoom toggle transition smoothly over `--iris-fast`, while reduced motion skips all fades and zoom transitions. Neighbouring images preload quietly while the viewer is open.

## Related

[Carousel](/components/carousel) · [Annotator](/components/annotator)
