# Getting started

Add Iris to a React project, load its styles once, and build a first working control.

## Install the kit

Use React 19 and React DOM 19. [Download the Iris package](/iris.tgz) from this site and put the archive next to your application's package.json. Install the local archive with your package manager.

```sh
npm install ./iris.tgz
```

The archive contains the compiled components and TypeScript declarations. Keep the archive with the application if the lockfile refers to this path. Import components from `@desolium/iris`. If you copy an example that imports icons from `lucide-react`, add that package to your app's dependencies too.

## Load the styles

Import the stylesheet in the root entry of the application. In a framework with server components, put stateful examples in a client component.

```tsx
import '@desolium/iris/styles.css'
```

The kit uses the host's system fonts when Geist and Geist Mono are unavailable. To match the showcase, install the optional font packages.

```sh
npm install @fontsource-variable/geist @fontsource-variable/geist-mono
```

```tsx
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
```

## Connect two controls

Keep the source of truth in the parent when a setting changes another control. Here, turning off preview audio immediately disables the volume slider.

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

Use `defaultChecked` or `defaultValue` when the initial state is the only thing the parent needs to provide. Keep a controlled value and its change handler together.

## Choose a theme

Set `data-theme` on the document element. This gives elements rendered in a portal, including dialogs and menus, the same theme as the application. The default is dark.

```tsx
function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme
}
```

Set the page background and text on the application shell. Keep the same layout when switching themes.

```css
body {
  margin: 0;
  background: var(--iris-bg);
  color: var(--iris-text);
  font-family: var(--iris-font);
}
```

## Next steps

Start with the [component library](/components). Consult [Foundations](/docs/foundations) for measurements, [Motion](/docs/motion) for feedback timing, and [Accessibility](/docs/accessibility) before shipping. The [agent guide](/agents) covers working directly from Markdown and the registry.
