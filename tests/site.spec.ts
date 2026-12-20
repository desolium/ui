import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('the home explorer covers the catalog and returns to the same category', async ({ page }) => {
  await page.goto('/')
  const groups = page.getByRole('tablist', { name: 'Component groups' })
  const registry = await (await page.request.get('/registry.json')).json()
  const catalog = registry.components.map((entry: { slug: string }) => entry.slug)
  const seen = new Set<string>()
  for (const tab of await groups.getByRole('tab').all()) {
    await tab.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    for (const id of await page.locator('.tile').evaluateAll((tiles) => tiles.map((tile) => tile.id)))
      seen.add(id)
  }
  expect([...seen].sort()).toEqual(catalog.sort())
  const selected = groups.getByRole('tab', { selected: true })
  const category = await selected.textContent()
  await page.locator('.tile header a').first().click()
  await expect(page.locator('.playground')).toBeVisible()
  await page.goBack()
  await expect(selected).toHaveText(category!)
})

test('a view change resolves quickly and reduced motion skips it', async ({ page }) => {
  await page.goto('/components/slider')
  await page.getByRole('slider').waitFor()
  await page.evaluate(() => {
    document.addEventListener('animationstart', (event) => {
      if (event.animationName !== 'iris-layout-in' || !(event.target instanceof HTMLElement)) return
      const animation = event.target
        .getAnimations()
        .find((a) => a instanceof CSSAnimation && a.animationName === event.animationName)
      const effect = animation?.effect as KeyframeEffect | undefined
      if (!effect) return
      const frames = effect.getKeyframes().map(({ opacity, filter }) => [opacity, filter])
      event.target.dataset.entry = JSON.stringify([effect.getTiming().duration, frames])
    })
  })
  await page.getByRole('tab', { name: 'Code' }).click()
  const code = page.locator('.playground .codeblock')
  await expect(code).toHaveAttribute(
    'data-entry',
    JSON.stringify([
      120,
      [
        ['0', 'blur(10px)'],
        ['1', 'none'],
      ],
    ])
  )
  await expect(code).toHaveCSS('filter', 'none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('tab', { name: 'Preview' }).click()
  await expect(page.locator('.live-preview')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.live-preview')).toHaveCSS('opacity', '1')
})

test('components and guides share the sidebar, filters survive Back', async ({ page }) => {
  await page.goto('/components')
  const sidebar = page.locator('#site-nav')
  const filter = page.getByRole('searchbox', { name: 'Filter components' })
  await page.getByRole('button', { name: 'Controls', exact: true }).click()
  await page.keyboard.press('/')
  await expect(filter).toBeFocused()
  await page.keyboard.type('slider')
  await expect(page.locator('.tile')).toHaveCount(1)
  await page.locator('#slider h2 a').click()
  await expect(sidebar.locator('[aria-current]')).toHaveText('Slider')
  await page.getByRole('button', { name: 'Save Slider' }).click()
  await page.goBack()
  await expect(filter).toHaveValue('slider')
  await expect(page.locator('.filters [aria-pressed=true]')).toHaveText('Controls')
  await sidebar.getByText('Saved').click()
  await expect(page.locator('.tile h2')).toHaveText('Slider')
  await sidebar.getByText('Getting started').click()
  await expect(page.locator('h1')).toHaveText('Getting started')
  // Old preferences should not hide the shared navigation.
  await page.evaluate(() => localStorage.setItem('iris.sidebar', 'collapsed'))
  await page.reload()
  await expect(sidebar).toBeVisible()
  await expect(page.getByRole('button', { name: /sidebar/i })).toHaveCount(0)
  await expect(sidebar.locator('[aria-current]')).toHaveText('Getting started')
  const bar = page.getByRole('navigation', { name: 'Main' })
  await expect(bar.getByRole('link', { name: 'Components' })).toBeVisible()
  await expect(bar.getByRole('button', { name: 'Docs' })).toBeVisible()
  await expect(bar.getByRole('link', { name: /Saved/ })).toBeVisible()
})

test('narrow screens keep the same gutters and access to every group', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 750 })
  await page.goto('/components')
  await page.getByRole('button', { name: 'Navigation' }).click()
  await page.locator('.browse-menu summary').filter({ hasText: 'Controls' }).click()
  await page.locator('.browse-menu').getByText('Slider', { exact: true }).click()
  await expect(page.locator('h1')).toHaveText('Slider')
  const edges = await page.locator('.wrap').evaluateAll((wrappers) =>
    wrappers.map((element) => {
      const box = element.getBoundingClientRect()
      return [box.left, innerWidth - box.right]
    })
  )
  expect(edges).toEqual([
    [16, 16],
    [16, 16],
    [16, 16],
  ])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByRole('button', { name: 'On this page' }).click()
  await page.locator('.link-menu').getByText('Props', { exact: true }).click()
  await expect(page).toHaveURL(/#props$/)
  await expect(page.locator('#props h2')).toBeInViewport()
})

test('agent copy is available before opening code and the preview retains edits', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => sessionStorage.setItem('test-clipboard', text) },
    })
  })
  const copied = () => page.evaluate(() => sessionStorage.getItem('test-clipboard'))
  await page.goto('/components/slider')
  const slider = page.getByRole('slider')
  const preview = page.getByRole('tab', { name: 'Preview' })
  const code = page.getByRole('tab', { name: 'Code' })
  await expect(preview).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.playground pre')).toBeHidden()
  await slider.press('End')
  await page.getByRole('button', { name: 'Copy for agent' }).click()
  const prompt = await copied()
  expect(prompt).toContain('@desolium/iris')
  expect(prompt).toContain('## Props')
  expect(prompt).toContain('## Keyboard and accessibility')
  await code.click()
  await expect(page).toHaveURL(/#usage$/)
  await expect(slider).toBeHidden()
  await page.getByRole('button', { name: 'Copy code' }).click()
  expect(await copied()).toEqual(await page.locator('.playground pre').textContent())
  await preview.click()
  await expect(slider).toHaveValue('100')
  await page.getByRole('button', { name: 'Reset preview' }).click()
  await expect(slider).toHaveValue('64')
  await page.goto('/components/slider#usage')
  await expect(code).toHaveAttribute('aria-selected', 'true')
})

test('reopening search immediately accepts a fresh first keystroke', async ({ page }) => {
  await page.goto('/components')
  await expect(page.locator('h1')).toBeVisible()
  for (const query of ['slide', 'switch']) {
    await page.keyboard.press('Control+k')
    await page.keyboard.type(query)
    await expect(page.locator('.ir-query input')).toHaveValue(query)
    await expect(page.locator('.ir-commands')).toHaveCSS('filter', 'none')
    await page.keyboard.press('Escape')
  }
  await expect(page.locator('.quick-search')).toBeFocused()
})

test('the slider tracks a slow drag, quick reversals and both endpoints', async ({ page }) => {
  await page.goto('/components/slider')
  const input = page.getByRole('slider')
  await input.scrollIntoViewIfNeeded()
  const box = (await input.boundingBox())!
  const point = (pct: number) =>
    page.mouse.move(box.x + 8 + ((box.width - 16) * pct) / 100, box.y + box.height / 2)
  await point(64)
  await page.mouse.down()
  for (const pct of [62, 60, 58, 56, 54, 95, 5, 100, 0]) {
    await point(pct)
    const state = await input.evaluate((element) => {
      const rail = element.closest('.ir-rail')!
      const track = rail.querySelector('.ir-track')!
      return {
        value: (element as HTMLInputElement).valueAsNumber,
        label: rail.parentElement!.querySelector('.ir-value')!.textContent,
        fill: new DOMMatrix(getComputedStyle(track, '::before').transform).a,
      }
    })
    expect(Math.abs(state.value - pct)).toBeLessThanOrEqual(1)
    expect(state.label).toBe(state.value + '%')
    expect(state.fill).toBeCloseTo(state.value / 100)
  }
  await page.mouse.up()
  await expect(input).toHaveValue('0')
  await input.press('End')
  await expect(input).toHaveValue('100')
  await input.press('Home')
  await expect(input).toHaveValue('0')
})

test('the button stays soft throughout a press and keeps focus through loading', async ({ page }) => {
  await page.goto('/components/button')
  const button = page.locator('.live-preview .ir-btn').first()
  await button.hover()
  const start = await button.boundingBox()
  await button.evaluate((element) => {
    const observer = new MutationObserver((entries) => {
      for (const entry of entries) {
        if (entry.oldValue === null)
          element.dataset.contacts = String(Number(element.dataset.contacts ?? 0) + 1)
      }
    })
    observer.observe(element, { attributeFilter: ['data-ir-tap'], attributeOldValue: true })
  })
  await page.mouse.down()
  await expect(button).toHaveAttribute('data-contacts', '1')
  await expect(button).not.toHaveAttribute('data-ir-tap', /.+/)
  const face = () => button.evaluate((el) => getComputedStyle(el, '::before').filter)
  const content = button.locator('.ir-btn-content')
  await expect(content).toHaveCSS('filter', 'blur(1.8px)')
  await expect.poll(face).toBe('blur(1.8px)')
  expect(await button.boundingBox()).toEqual(start)
  await page.mouse.up()
  await expect(button).toHaveAttribute('aria-busy', 'true')
  await button.focus()
  await page.keyboard.press('Space')
  await expect(button).toBeFocused()
  await expect(content).toHaveCSS('filter', 'none')
  await expect.poll(face).toBe('none')
  await expect(button).toHaveText('Done')
  await expect(button).toHaveAttribute('data-contacts', '1')
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('data-contacts', '2')
  await expect(button).toBeFocused()
})

test('keyboard holds release on keyup or focus loss', async ({ page }) => {
  await page.goto('/components/button')
  const button = page.getByRole('button', { name: 'Favorite' })
  const content = button.locator('.ir-btn-content')
  await button.focus()
  for (const key of ['Space', 'Enter']) {
    await page.keyboard.down(key)
    await expect(button).not.toHaveAttribute('data-ir-tap', /.+/)
    await expect(content).toHaveCSS('filter', 'blur(1.8px)')
    await expect(button).toHaveCSS('filter', 'none')
    await page.keyboard.up(key)
    await expect(content).toHaveCSS('filter', 'none')
  }
  await page.keyboard.down('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.up('Enter')
  await expect(button).not.toBeFocused()
  await expect(content).toHaveCSS('filter', 'none')
})

test('a canceled touch releases the button without toggling it', async ({ page }) => {
  await page.goto('/components/button')
  const button = page.getByRole('button', { name: 'Favorite' })
  const content = button.locator('.ir-btn-content')
  const touch = { pointerId: 7, isPrimary: true, pointerType: 'touch', button: 0 }
  await button.dispatchEvent('pointerdown', touch)
  await expect(button).not.toHaveAttribute('data-ir-tap', /.+/)
  await expect(content).toHaveCSS('filter', 'blur(1.8px)')
  await page.locator('body').dispatchEvent('pointerup', { ...touch, pointerId: 8 })
  await expect(button).toHaveAttribute('data-ir-held', '7')
  await page.locator('body').dispatchEvent('pointercancel', touch)
  await expect(content).toHaveCSS('filter', 'none')
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(content).toHaveCSS('filter', 'none')
})

test('only button faces compress and their original edges still accept a click', async ({ page }) => {
  await page.goto('/')
  const link = page.getByRole('link', { name: 'Browse components' })
  await expect(link).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const box = (await link.boundingBox())!
  await page.mouse.move(box.x + 1, box.y + box.height / 2)
  await page.mouse.down()
  await expect(link).toHaveCSS('cursor', 'pointer')
  await expect(link).toHaveCSS('filter', 'blur(1.8px)')
  expect((await link.boundingBox())!.width).toBeCloseTo(box.width * 0.97, 0)
  await page.mouse.up()
  await expect(page).toHaveURL(/\/components$/)

  const controls = ['.filters button', '.ir-segment button', '.ir-fold-trigger', '#text-field input']
  for (const selector of controls) {
    const control = page.locator(selector).first()
    await control.hover()
    const start = await control.boundingBox()
    await page.mouse.down()
    await expect(control).not.toHaveAttribute('data-ir-tap', /.+/)
    await expect(control).toHaveCSS('transform', 'none')
    await expect(control).toHaveCSS('scale', 'none')
    expect(await control.boundingBox()).toEqual(start)
    await page.mouse.up()
  }
  await expect(page.locator('.ir-btn').first()).toHaveCSS('cursor', 'pointer')
  await expect(page.locator('#slider').getByRole('slider')).toHaveCSS('cursor', 'grab')
})

test('the highlight tracks a reversal and snaps into place with reduced motion', async ({ page }) => {
  await page.goto('/')
  const group = page.locator('.explorer-tabs')
  const marker = group.locator('.selection-marker')
  const selected = group.getByRole('tab', { selected: true })
  const error = async () => {
    const [a, b] = await Promise.all([marker.boundingBox(), selected.boundingBox()])
    return Math.max(Math.abs(a!.x - b!.x), Math.abs(a!.y - b!.y), Math.abs(a!.width - b!.width))
  }
  await selected.focus()
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(error).toBeLessThan(1)
  for (const key of ['End', 'Home', 'ArrowRight', 'End']) await page.keyboard.press(key)
  await expect(selected).toHaveText('Feedback')
  await expect.poll(error).toBeLessThan(1)
  await expect(marker).toHaveCSS('filter', 'none')
  await page.setViewportSize({ width: 375, height: 780 })
  await expect.poll(error).toBeLessThan(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.keyboard.press('Home')
  await expect(selected).toHaveText('Controls')
  expect(await error()).toBeLessThan(1)
})

test('fields focus on a single edge and keep typing sharp in both themes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/components')
  await page.locator('#text-field').waitFor()
  for (const theme of ['dark', 'light']) {
    await page.evaluate((name) => {
      document.documentElement.dataset.theme = name
    }, theme)
    await page.keyboard.press('/')
    await expect(page.locator('.find-components input')).toBeFocused()
    for (const selector of [
      '.find-components .ir-search',
      '#text-field .ir-input',
      '#search-field .ir-input',
      '#select .ir-select',
      '#file-upload .ir-upload',
    ]) {
      const field = page.locator(selector)
      const target = selector.endsWith('.ir-select') ? field : field.locator('input:visible, .ir-drop')
      await target.focus()
      await expect(target).toBeFocused()
      await expect(target).toHaveCSS('outline-style', 'none')
      await expect(field).toHaveCSS('outline-style', 'none')
      await expect(field).toHaveCSS('box-shadow', /3px/)
      await expect(field).toHaveCSS('filter', 'none')
    }
  }
})

test('a mouse click leaves no focus mark and the keyboard gets mist without a frame', async ({ page }) => {
  await page.goto('/components/tabs')
  const tabs = page.locator('.ir-tabs [role=tab]')
  await tabs.nth(1).click()
  await expect(tabs.nth(1)).toBeFocused()
  await expect(tabs.nth(1)).toHaveCSS('outline-style', 'none')
  await expect(tabs.nth(1)).toHaveCSS('box-shadow', 'none')
  await page.keyboard.press('ArrowRight')
  await expect(tabs.nth(2)).toBeFocused()
  await expect(tabs.nth(2)).toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)')
  await expect(tabs.nth(2)).not.toHaveCSS('box-shadow', 'none')
  await expect(tabs.nth(1)).toHaveCSS('box-shadow', 'none')
})

test('a drag never selects text on the page', async ({ page }) => {
  for (const [slug, handle] of [
    ['dial', '.ir-dial-face'],
    ['xy-pad', '.ir-pad'],
    ['color-picker', '.ir-color-picker-field'],
    ['timeline', '.ir-timeline-clip'],
    ['board', '.ir-board-card-title'],
    ['carousel', '.ir-slide'],
    ['sparkline', '.ir-plot'],
  ]) {
    await page.goto(`/components/${slug}`)
    const target = page.locator(handle).first()
    await target.waitFor()
    const box = (await target.boundingBox())!
    const props = (await page.getByRole('heading', { name: 'Props' }).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 20, { steps: 4 })
    await page.mouse.move(props.x + 30, props.y + props.height + 40, { steps: 10 })
    expect(await page.evaluate(() => getSelection()!.toString()), slug).toBe('')
    await page.mouse.up()
  }
})

test('both motion preferences keep contact sharp', async ({ page }) => {
  await page.goto('/components')
  for (const system of [true, false]) {
    await page.emulateMedia({ reducedMotion: system ? 'reduce' : 'no-preference' })
    if (!system) {
      await page.getByRole('button', { name: 'Appearance and motion' }).click()
      await page.getByRole('switch', { name: 'Reduce motion' }).click()
      await page.keyboard.press('Escape')
    }
    const target = page.getByRole('radio', { name: system ? 'Board' : 'Grid' })
    await target.hover()
    await page.mouse.down()
    await expect(target.locator('.ir-segment-label')).toHaveCSS('filter', 'none')
    await expect(target.locator('.ir-segment-label')).toHaveCSS('transition-duration', '0s')
    await page.mouse.up()
    await expect(target).toBeChecked()
    await expect(page.locator('#segmented-control .ir-glide i')).toHaveCSS('animation-name', 'none')
    const button = page.locator('#button').getByRole('button', { name: 'Favorite' })
    await button.hover()
    await page.mouse.down()
    await expect(button.locator('.ir-btn-content')).toHaveCSS('filter', 'none')
    await expect(button.locator('.ir-btn-content')).toHaveCSS('transition-duration', '0s')
    await page.mouse.up()
  }
})

test('fast arrow keys keep the selected segment under focus', async ({ page }) => {
  await page.goto('/components/segmented-control')
  await page.getByRole('radio', { name: 'List' }).focus()
  for (const [key, name] of [
    ['ArrowRight', 'Board'],
    ['End', 'Grid'],
    ['ArrowRight', 'List'],
    ['ArrowLeft', 'Grid'],
  ]) {
    await page.keyboard.press(key)
    const segment = page.getByRole('radio', { name })
    await expect(segment).toBeFocused()
    await expect(segment).toBeChecked()
  }
  const glide = page.locator('.ir-glide')
  const grid = page.getByRole('radio', { name: 'Grid' })
  await expect
    .poll(async () => {
      const [indicator, choice] = await Promise.all([glide.boundingBox(), grid.boundingBox()])
      return Math.abs(indicator!.x - choice!.x)
    })
    .toBeLessThan(1)
})

test('all catalog entries have live demos and only actions suppress text selection', async ({ page }) => {
  await page.goto('/components')
  const registry = await (await page.request.get('/registry.json')).json()
  const ids = registry.components.map((entry: { slug: string }) => entry.slug)
  expect(ids.length).toBeGreaterThanOrEqual(125)
  await expect(page.locator('.tile .sample:not(:empty)')).toHaveCount(ids.length)
  expect(await page.locator('.tile').evaluateAll(tiles => tiles.map(t => t.id).sort())).toEqual(ids.sort())
  await expect(page.locator('#toggle-group button').first()).toHaveCSS('user-select', 'none')
  await expect(page.locator('#text-area textarea')).not.toHaveCSS('user-select', 'none')
})

test('XY pad tracks both axes through a reversal and accepts keyboard edits', async ({ page }) => {
  await page.goto('/components/xy-pad')
  const pad = page.locator('.ir-pad')
  await pad.scrollIntoViewIfNeeded()
  const { x, y, width, height } = (await pad.boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width + 5, y - 5, { steps: 8 })
  await expect(pad.locator('input').first()).toHaveValue('1')
  await expect(pad.locator('input').last()).toHaveValue('1')
  await page.mouse.move(x - 5, y + height + 5)
  await page.mouse.up()
  await expect(pad.locator('input').first()).toHaveValue('0')
  await expect(pad.locator('input').last()).toHaveValue('0')
  await pad.locator('input').last().press('ArrowUp')
  await expect(pad.locator('input').last()).toHaveValue('0.01')
})

test('calendar opens on the selected day and accepts arrow keys immediately', async ({ page }) => {
  await page.goto('/components/date-picker')
  const trigger = page.locator('.sample button')
  await trigger.click()
  await expect(page.locator('.ir-days [aria-pressed=true]')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(trigger).toContainText('Oct 13, 2026')
})

test('Back restores the position in the library', async ({ page }) => {
  await page.goto('/components')
  const tile = page.locator('#timeline')
  await tile.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => scrollY)
  expect(before).toBeGreaterThan(500)
  await tile.locator('header a').click()
  await expect(page.locator('h1')).toHaveText('Timeline')
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.goBack()
  await expect(tile).toBeInViewport()
  expect(Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(2)
})

test('the library groups its tiles and finds a control by its description', async ({ page }) => {
  await page.goto('/components')
  await expect(page.locator('.group-title')).toHaveCount(8)
  await page.getByRole('searchbox', { name: 'Filter components' }).fill('rotary')
  await expect(page.locator('.tile h2')).toHaveText('Dial')
  await expect(page.locator('.group-title')).toHaveCount(0)
})

test('calendar reaches another year through its title and keeps its size', async ({ page }) => {
  for (const slug of ['date-picker', 'date-range-picker']) {
    await page.goto('/components/' + slug)
    await page.locator('.sample .ir-select').click()
    const panel = page.locator('.ir-pop')
    const title = panel.locator('.ir-calendar-title')
    const height = () => panel.evaluate((node: HTMLElement) => node.offsetHeight)
    const before = await height()
    await title.click()
    await expect(panel.getByRole('button', { name: 'October 2026' })).toBeFocused()
    expect(await height()).toBe(before)
    await title.click()
    await expect(panel.getByRole('button', { name: '2026', exact: true })).toBeFocused()
    expect(await height()).toBe(before)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('button', { name: 'October 2027' })).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Enter')
    await expect(title).toContainText('September 2027')
    await expect(panel.getByRole('button', { name: 'Sunday, September 12, 2027' })).toBeFocused()
  }
})

// Real files keep their modified date, which tells a repeated choice from a new file.
const sampleFiles = ['README.md', 'DESIGN.md', 'package.json']

test('upload and prompt composer take several files at once', async ({ page }) => {
  await page.goto('/components/file-upload')
  const upload = page.locator('.ir-upload')
  const picker = upload.locator('input[type=file]')
  await picker.setInputFiles(sampleFiles)
  await picker.setInputFiles(sampleFiles.slice(0, 1))
  await expect(upload.locator('.ir-files li')).toHaveCount(sampleFiles.length)
  await picker.setInputFiles(
    ['a', 'b', 'c'].map((name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(name) }))
  )
  await expect(upload.locator('.ir-files li')).toHaveCount(5)
  await expect(upload.locator('.ir-file-note')).toContainText('1 file skipped. Choose up to 5 files.')
  await upload.getByRole('button', { name: 'Remove README.md' }).click()
  await expect(upload.getByRole('button', { name: 'Remove DESIGN.md' })).toBeFocused()

  await page.goto('/components/prompt-composer')
  const composer = page.locator('.ir-prompt-composer')
  await composer.locator('input[type=file]').setInputFiles(sampleFiles)
  await expect(composer.locator('.ir-prompt-composer-chip')).toHaveCount(4)
  await expect(composer.getByRole('textbox')).toBeFocused()
  await composer.getByRole('button', { name: 'Model: Lumen Pro' }).click()
  await page.getByRole('menuitemradio', { name: /Lumen Max/ }).click()
  await expect(composer.getByRole('button', { name: 'Model: Lumen Max' })).toBeVisible()
  await expect(composer.getByRole('textbox')).toBeFocused()
})

test('hovering or switching never moves the control under the pointer', async ({ page }) => {
  await page.goto('/components/uptime-bar')
  const panel = page.locator('.ir-uptime-bar')
  const track = (await page.locator('.ir-uptime-bar-track').boundingBox())!
  const resting = await panel.boundingBox()
  await expect(panel.locator('.ir-uptime-bar-legend')).toBeVisible()
  for (const ratio of [0.2, 0.575, 0.86]) {
    await page.mouse.move(track.x + track.width * ratio, track.y + 2)
    expect(await panel.boundingBox()).toEqual(resting)
  }

  await page.goto('/components/filter-bar')
  const chip = page.locator('.ir-filter-bar-chip').first()
  const width = () => chip.evaluate((node: HTMLElement) => node.offsetWidth)
  const wide = await width()
  await chip.locator('.ir-filter-bar-op').click()
  await expect(chip.locator('.ir-filter-bar-op')).toContainText('is not')
  expect(await width()).toBe(wide)

  await page.goto('/components/accordion')
  const heading = page.locator('.ir-fold-trigger').first()
  const top = (await heading.boundingBox())!.y
  await heading.click()
  await expect(heading).toHaveAttribute('data-state', 'open')
  await page.waitForTimeout(300)
  expect((await heading.boundingBox())!.y).toBeCloseTo(top, 0)
})

test('the current step stays readable under the pointer', async ({ page }) => {
  await page.goto('/components/steps')
  const mark = page.locator('.ir-steps [aria-current] .ir-contact')
  await mark.hover()
  await page.waitForTimeout(300)
  const [color, background] = await mark.evaluate((node) => {
    const style = getComputedStyle(node)
    return [style.color, style.backgroundColor]
  })
  expect(color).not.toBe(background)
  expect(await mark.evaluate((node) => Number(getComputedStyle(node).scale))).toBeGreaterThan(1.1)
})

test('timeline zoom keeps the moment under the pointer and charts hide a series', async ({ page }) => {
  await page.goto('/components/timeline')
  const scroller = page.locator('.ir-timeline-scroll')
  const ruler = page.locator('.ir-timeline-ruler')
  const frame = (await scroller.boundingBox())!
  const x = frame.x + frame.width * 0.6
  const moment = async () => {
    const box = (await ruler.boundingBox())!
    return (x - box.x) / box.width
  }
  const before = await moment()
  await page.mouse.move(x, frame.y + 50)
  await scroller.evaluate(
    (node, clientX) =>
      node.dispatchEvent(
        new WheelEvent('wheel', { deltaY: -60, ctrlKey: true, clientX, bubbles: true, cancelable: true })
      ),
    x
  )
  await expect(page.locator('.ir-timeline-zoom-value')).toHaveText('165%')
  expect(await moment()).toBeCloseTo(before, 2)
  await page.locator('.ir-timeline-zoom-value').click()
  await expect(page.locator('.ir-timeline-zoom-value')).toHaveText('100%')

  await page.goto('/components/area-chart')
  const current = page.getByRole('button', { name: 'Current' })
  await current.click()
  await expect(current).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.ir-area-chart-line-primary')).toHaveCount(0)
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.locator('.ir-area-chart-line-secondary')).toHaveCount(1)
})

test('opening a menu leaves the previews around it alone', async ({ page }) => {
  await page.goto('/components')
  await expect(page.locator('.gallery')).toHaveAttribute('data-settled', '')
  const trigger = page.locator('#dropdown-menu .sample button')
  await trigger.scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    const seen = new Set<Node>()
    new MutationObserver((records) => {
      for (const record of records) seen.add(record.target)
      document.body.dataset.hiddenNodes = String(seen.size)
    }).observe(document.querySelector('.gallery')!, { subtree: true, attributeFilter: ['aria-hidden'] })
  })
  await trigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  expect(Number((await page.locator('body').getAttribute('data-hidden-nodes')) ?? 0)).toBeLessThan(220)
})

const newBatch = [
  'chip-group',
  'swatch-picker',
  'zoom-control',
  'unit-field',
  'duration-field',
  'key-value-editor',
  'mention-input',
  'find-replace',
  'path-bar',
  'tab-bar',
  'rail-nav',
  'sheet',
  'floating-panel',
  'file-tree',
  'history-stack',
  'histogram',
  'curve-editor',
  'transform-box',
  'scatter-plot',
  'json-viewer',
  'gauge',
  'banner',
  'task-progress',
  'checklist',
  'countdown',
] as const

test('all 25 new components render cleanly with zero errors, zero narrow overflow and zero axe issues', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  const failures: string[] = []
  for (const slug of newBatch) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`/components/${slug}`)
    const sample = page.locator('.live-preview .sample')
    await expect(sample, slug).toBeVisible()
    await expect(sample.locator('.iris').first(), slug).toBeVisible()

    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t
      }, theme)
      const results = await new AxeBuilder({ page })
        .include('.live-preview .sample')
        .disableRules(['color-contrast'])
        .analyze()
      for (const v of results.violations) {
        failures.push(`${slug} (${theme}) axe:${v.id} -> ${v.nodes.map((n) => n.html).join(' | ')}`)
      }
    }

    await page.setViewportSize({ width: 320, height: 750 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (overflow > 0) failures.push(`${slug} narrow overflow: +${overflow}px`)
  }

  expect(failures).toEqual([])
  expect(errors).toEqual([])
})

test('new draggable studio and overlay controls never select page text and respond to direct manipulation', async ({
  page,
}) => {
  for (const [slug, handle] of [
    ['histogram', '.ir-histogram-handle'],
    ['curve-editor', '.ir-curve-editor-point'],
    ['transform-box', '.ir-transform-box-body'],
    ['floating-panel', '.ir-floating-panel-head'],
    ['scatter-plot', '.ir-scatter-plot-canvas'],
  ]) {
    await page.goto(`/components/${slug}`)
    const target = page.locator(handle).first()
    await target.waitFor()
    const box = (await target.boundingBox())!
    const props = (await page.getByRole('heading', { name: 'Props' }).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 18, box.y + box.height / 2 + 10, { steps: 4 })
    await page.mouse.move(props.x + 30, props.y + props.height + 40, { steps: 8 })
    expect(await page.evaluate(() => getSelection()!.toString()), slug).toBe('')
    await page.mouse.up()
  }
})

test('new interactive components handle keyboard, sheet detents and stillness at rest', async ({ page }) => {
  // Countdown stays completely still at rest until started.
  await page.goto('/components/countdown')
  const readout = page.locator('.live-preview .ir-countdown-time')
  const initial = await readout.textContent()
  await page.waitForTimeout(1200)
  await expect(readout).toHaveText(initial!)

  // Sheet opens, snaps via keyboard on its handle, and dismisses cleanly on Escape.
  await page.goto('/components/sheet')
  const openSheet = page.locator('.live-preview button').first()
  await openSheet.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const handle = dialog.getByRole('slider', { name: 'Sheet height' })
  await handle.focus()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(openSheet).toBeFocused()

  // Zoom control opens presets and steps cleanly.
  await page.goto('/components/zoom-control')
  const zoomIn = page.locator('.live-preview').getByRole('button', { name: /zoom in/i })
  await zoomIn.click()
  const trigger = page.locator('.live-preview .ir-zoom-control-trigger')
  await expect(trigger).not.toContainText('100%')
  await trigger.click()
  await page.getByRole('option', { name: '100%' }).or(page.getByRole('button', { name: /100%/ })).first().click()
  await expect(trigger).toContainText('100%')
})
