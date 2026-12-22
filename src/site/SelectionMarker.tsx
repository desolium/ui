import { useLayoutEffect, useRef } from 'react'

// Exact step of a critically damped spring. A new destination keeps the
// current velocity, even on a reversal between two display frames.
function spring() {
  let position = 0
  let velocity = 0
  let target = 0
  return {
    get position() {
      return position
    },
    get velocity() {
      return velocity
    },
    move(to: number) {
      target = to
    },
    settle() {
      position = target
      velocity = 0
    },
    step(seconds: number) {
      const rate = 33
      const offset = position - target
      const impulse = (velocity + rate * offset) * seconds
      const decay = Math.exp(-rate * seconds)
      position = target + (offset + impulse) * decay
      velocity = (velocity - rate * impulse) * decay
      return Math.abs(position - target) < 0.15 && Math.abs(velocity) < 5
    },
  }
}

// Follow the selected child of a variable-width strip. Measure only when
// the selection or layout changes. Animation frames only paint the marker.
export function SelectionMarker({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const update = useRef<() => void>(null)
  useLayoutEffect(() => {
    const marker = ref.current!
    const strip = marker.parentElement!
    const system = matchMedia('(prefers-reduced-motion: reduce)')
    const reduced = () => system.matches || !!strip.closest('[data-motion=reduced]')
    const x = spring(),
      y = spring(),
      width = spring()
    let frame = 0
    let last = 0
    let current: Element | null = null

    function draw() {
      const speed = Math.hypot(x.velocity, y.velocity)
      const w = width.position + Math.min(5, Math.abs(x.velocity) * 0.003)
      marker.style.width = w + 'px'
      marker.style.transform = `translate(${x.position - w / 2}px, ${y.position}px)`
      marker.style.filter = speed > 60 ? `blur(${Math.min(1.75, speed / 1050)}px)` : ''
    }
    function finish() {
      cancelAnimationFrame(frame)
      frame = 0
      x.settle()
      y.settle()
      width.settle()
      draw()
    }
    function tick(now: number) {
      const dt = Math.max(0, now - last) / 1000
      last = now
      const atX = x.step(dt)
      const atY = y.step(dt)
      const atWidth = width.step(dt)
      if ((atX && atY && atWidth) || reduced()) return finish()
      draw()
      frame = requestAnimationFrame(tick)
    }
    function align(animate: boolean) {
      const item = strip.querySelector(':scope > :is([aria-current],[aria-selected=true],[aria-pressed=true])')
      const box = item?.getBoundingClientRect()
      const parent = box?.width ? strip.getBoundingClientRect() : null
      marker.hidden = !box?.width
      if (!box?.width || !parent) {
        current = null
        return finish()
      }
      x.move(box.left - parent.left + box.width / 2)
      y.move(box.top - parent.top)
      width.move(box.width)
      marker.style.height = box.height + 'px'
      const previous = current
      current = item
      if (!animate || !previous || reduced()) return finish()
      if (!frame && item !== previous) {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    }

    update.current = () => align(true)
    align(false)
    // Font loading, a saved count or a narrow viewport can shift an item.
    const observer = new ResizeObserver(() => align(false))
    observer.observe(strip)
    for (const child of strip.children) if (child !== marker) observer.observe(child)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      update.current = null
    }
  }, [])
  useLayoutEffect(() => update.current?.(), [value])
  return <span className="selection-marker" ref={ref} aria-hidden />
}
