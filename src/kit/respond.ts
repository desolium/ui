// One-shot answers to something a person just did, such as typing past a
// limit or dragging against an end. They never delay input, never loop and
// leave no style behind. State must still be readable without them.
const ease = 'cubic-bezier(.16,.88,.22,1)'
const mist = '0 0 0 3px rgb(var(--iris-mono-rgb)/.07), 0 0 30px 5px rgb(var(--iris-mono-rgb)/.2)'

const answers = {
  // The value was refused: a short sideways shiver.
  refuse: () => ({
    frames: [0, -3, 3, -2, 1, 0].map((x) => ({ translate: x + 'px 0' })),
    duration: 220,
  }),
  // The end of a range: lean toward the wall, then settle back.
  edgeX: (direction: number) => ({
    frames: [{ translate: '0 0' }, { translate: 3 * direction + 'px 0', offset: 0.3 }, { translate: '0 0' }],
    duration: 180,
  }),
  edgeY: (direction: number) => ({
    frames: [{ translate: '0 0' }, { translate: '0 ' + 3 * direction + 'px', offset: 0.3 }, { translate: '0 0' }],
    duration: 180,
  }),
  // A small part changed: a counter, a check, a star.
  pop: () => ({
    frames: [{ scale: '1' }, { scale: '1.16', offset: 0.35 }, { scale: '.98', offset: 0.72 }, { scale: '1' }],
    duration: 200,
  }),
  // Light gathers around a surface and clears.
  glow: () => ({ frames: [{}, { boxShadow: mist, offset: 0.25 }, {}], duration: 320 }),
}
export type Answer = keyof typeof answers

const running = new WeakMap<Element, Map<Answer, Animation>>()
let reducedQuery: MediaQueryList | null | undefined

function isReduced(target: Element) {
  if (target.closest('[data-motion=reduced]')) return true
  if (reducedQuery === undefined) {
    reducedQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
  }
  return reducedQuery?.matches ?? false
}

export function respond(target: Element | null | undefined, answer: Answer, direction: 1 | -1 = 1) {
  if (!target || typeof target.animate !== 'function') return
  if (isReduced(target)) return
  const active = running.get(target) ?? new Map<Answer, Animation>()
  running.set(target, active)
  // A held key repeats every 30 ms. Let an answer be seen before it restarts.
  const previous = active.get(answer)
  if (previous?.playState === 'running' && Number(previous.currentTime) < 110) return
  previous?.cancel()
  const { frames, duration } = answers[answer](direction)
  const animation = target.animate(frames, { duration, easing: ease })
  active.set(answer, animation)
  const cleanup = () => {
    if (active.get(answer) === animation) active.delete(answer)
  }
  animation.addEventListener('finish', cleanup, { once: true })
  animation.addEventListener('cancel', cleanup, { once: true })
}
