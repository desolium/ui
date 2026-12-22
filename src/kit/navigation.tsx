import { pressFeedback } from './press'
import { moveChoice, softenSelection, useChoice } from './choice'
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import * as TabBase from 'radix-ui/tabs'
import * as Fold from 'radix-ui/accordion'
import ChevronRight from 'lucide-react/icons/chevron-right'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface BreadcrumbItem {
  label: string
  href?: string
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}

export interface BreadcrumbsProps {
  items: readonly BreadcrumbItem[]
  label?: string
}

export function Breadcrumbs({ items, label = 'Breadcrumbs' }: BreadcrumbsProps) {
  if (!items.length) return null
  return (
    <nav className="iris ir-crumbs" aria-label={label}>
      <ol>
        {items.map((item, i) => {
          const current = i === items.length - 1
          return (
            <li key={item.label + i}>
              {i > 0 && <ChevronRight size={14} aria-hidden />}
              {!current && item.href ? (
                <a {...pressFeedback} href={item.href} title={item.label} onClick={item.onClick}>
                  <span>{item.label}</span>
                </a>
              ) : (
                <span title={item.label} aria-current={current ? 'page' : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export interface TabItem {
  value: string
  label: string
  content: ReactNode
  disabled?: boolean
}

interface PanelProps {
  items: readonly TabItem[]
  value?: string
  defaultValue?: string
  onValueChange?: (key: string) => void
}

export interface TabsProps extends PanelProps {
  label: string
  /** Hug the labels and align them to the start. A narrow parent scrolls them. */
  fit?: boolean
  /** Content before the tabs on the same row, such as a page title. */
  leading?: ReactNode
  /** Content after the tabs on the same row, such as filters for every panel. */
  trailing?: ReactNode
}

export function Tabs({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  fit,
  leading,
  trailing,
}: TabsProps) {
  const { current, index, change } = useChoice(items, value, defaultValue, onValueChange)
  const listRef = useRef<HTMLDivElement>(null)
  const itemsKey = items.map((item) => item.value).join('\0')

  // Labels of different widths need a measured line. Equal columns do not.
  // Keep all geometry reads before style writes, and reuse the ResizeObserver across tab changes.
  useBeforePaint(() => {
    const list = listRef.current
    if (!fit || !list) return
    const tab = list.querySelector<HTMLElement>('[role=tab][aria-selected=true]')
    if (!tab) return
    const x = tab.offsetLeft
    const w = tab.offsetWidth
    let scrollLeft: number | null = null
    if (list.scrollWidth > list.clientWidth) {
      const listRect = list.getBoundingClientRect()
      const tabRect = tab.getBoundingClientRect()
      scrollLeft = list.scrollLeft + (tabRect.left - listRect.left) - (list.clientWidth - tabRect.width) / 2
    }
    list.style.setProperty('--ir-tab-x', `${x}px`)
    list.style.setProperty('--ir-tab-w', `${w}`)
    if (scrollLeft !== null) list.scrollTo({ left: scrollLeft })
  }, [fit, index, itemsKey])

  useBeforePaint(() => {
    const list = listRef.current
    if (!fit || !list || typeof ResizeObserver === 'undefined') return
    let rafId = 0
    const place = () => {
      rafId = 0
      const tab = list.querySelector<HTMLElement>('[role=tab][aria-selected=true]')
      if (!tab) return
      const x = tab.offsetLeft
      const w = tab.offsetWidth
      list.style.setProperty('--ir-tab-x', `${x}px`)
      list.style.setProperty('--ir-tab-w', `${w}`)
    }
    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(place)
    }
    const watch = new ResizeObserver(schedule)
    watch.observe(list)
    list.querySelectorAll('[role=tab]').forEach((node) => watch.observe(node))
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      watch.disconnect()
    }
  }, [fit, itemsKey])

  if (!items.length) return null
  const list = (
    <TabBase.List
      ref={listRef}
      className="ir-tablist"
      aria-label={label}
      onKeyDownCapture={moveChoice}
      style={{ '--n': items.length, '--at': index } as CSSProperties}
    >
      {items.map((item) => (
        <TabBase.Trigger
          {...pressFeedback}
          key={item.value}
          className="ir-tab"
          value={item.value}
          disabled={item.disabled}
          onMouseDown={(event) => {
            // Automatic activation already selects on focus. Avoid a second change from mousedown.
            const tab = event.currentTarget
            if (
              item.disabled ||
              event.button !== 0 ||
              event.ctrlKey ||
              tab === tab.ownerDocument.activeElement
            )
              return
            event.preventDefault()
            tab.focus()
          }}
          onClick={(event) => {
            // Assistive technology can send a click without mousedown.
            if (!event.detail) event.currentTarget.focus()
          }}
        >
          <span>{item.label}</span>
        </TabBase.Trigger>
      ))}
      {index >= 0 && (
        <span className="ir-tab-line" aria-hidden onTransitionRun={softenSelection}>
          <span />
        </span>
      )}
    </TabBase.List>
  )
  return (
    <TabBase.Root
      className="iris ir-tabs"
      data-fit={fit || undefined}
      value={current ?? ''}
      onValueChange={change}
    >
      {leading || trailing ? (
        <div className="ir-tabs-bar">
          {leading && <div className="ir-tabs-leading">{leading}</div>}
          {list}
          {trailing && <div className="ir-tabs-trailing">{trailing}</div>}
        </div>
      ) : (
        list
      )}
      {items.map((item) => (
        <TabBase.Content key={item.value} value={item.value}>
          {item.content}
        </TabBase.Content>
      ))}
    </TabBase.Root>
  )
}

export interface AccordionProps extends PanelProps {
  collapsible?: boolean
  disabled?: boolean
}

export function Accordion({ items, collapsible = true, disabled, ...props }: AccordionProps) {
  if (!items.length) return null
  return (
    <Fold.Root
      type="single"
      className="iris ir-accordion"
      collapsible={collapsible}
      disabled={disabled}
      {...props}
    >
      {items.map((item) => (
        <Fold.Item key={item.value} value={item.value} disabled={item.disabled}>
          <Fold.Header>
            <Fold.Trigger {...pressFeedback} className="ir-fold-trigger">
              <span>{item.label}</span>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M6.5 12h11" />
                <path d="M12 6.5v11" />
              </svg>
            </Fold.Trigger>
          </Fold.Header>
          <div className="ir-fold">
            <Fold.Content>
              <div>{item.content}</div>
            </Fold.Content>
          </div>
        </Fold.Item>
      ))}
    </Fold.Root>
  )
}
