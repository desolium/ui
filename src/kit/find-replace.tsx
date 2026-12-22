import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import CaseSensitive from 'lucide-react/icons/case-sensitive'
import ChevronDown from 'lucide-react/icons/chevron-down'
import ChevronRight from 'lucide-react/icons/chevron-right'
import ChevronUp from 'lucide-react/icons/chevron-up'
import CircleAlert from 'lucide-react/icons/circle-alert'
import Regex from 'lucide-react/icons/regex'
import Replace from 'lucide-react/icons/replace'
import ReplaceAll from 'lucide-react/icons/replace-all'
import Search from 'lucide-react/icons/search'
import WholeWord from 'lucide-react/icons/whole-word'
import X from 'lucide-react/icons/x'
import { pressFeedback } from './press'
import { respond } from './respond'
import { clamp, useValue, type ControlSize } from './shared'

export interface FindReplaceOptions {
  caseSensitive: boolean
  wholeWord: boolean
  regex: boolean
}

export interface FindReplaceProps {
  label?: string
  query?: string
  defaultQuery?: string
  onQueryChange?: (query: string) => void
  replacement?: string
  defaultReplacement?: string
  onReplacementChange?: (replacement: string) => void
  options?: FindReplaceOptions
  defaultOptions?: Partial<FindReplaceOptions>
  onOptionsChange?: (options: FindReplaceOptions) => void
  matchCount?: number
  currentMatch?: number
  onNext?: () => void
  onPrevious?: () => void
  onReplace?: (replacement: string) => void
  onReplaceAll?: (replacement: string) => void
  onClose?: () => void
  replaceOpen?: boolean
  defaultReplaceOpen?: boolean
  onReplaceOpenChange?: (open: boolean) => void
  allowReplace?: boolean
  queryPlaceholder?: string
  replacePlaceholder?: string
  error?: string
  size?: ControlSize
  disabled?: boolean
  className?: string
}

function validateRegex(pattern: string): string | undefined {
  if (!pattern) return undefined
  try {
    new RegExp(pattern)
    return undefined
  } catch (err) {
    if (err instanceof SyntaxError) {
      const cleaned = err.message.replace(/^Invalid regular expression:\s*\/.*?\/:\s*/i, '')
      return cleaned ? `Invalid regular expression: ${cleaned}` : 'Invalid regular expression.'
    }
    return 'Invalid regular expression.'
  }
}

export function FindReplace({
  label = 'Find and replace',
  query: controlledQuery,
  defaultQuery = '',
  onQueryChange,
  replacement: controlledReplacement,
  defaultReplacement = '',
  onReplacementChange,
  options: controlledOptions,
  defaultOptions,
  onOptionsChange,
  matchCount,
  currentMatch,
  onNext,
  onPrevious,
  onReplace,
  onReplaceAll,
  onClose,
  replaceOpen: controlledReplaceOpen,
  defaultReplaceOpen = false,
  onReplaceOpenChange,
  allowReplace = true,
  queryPlaceholder = 'Find…',
  replacePlaceholder = 'Replace…',
  error,
  size = 'small',
  disabled,
  className = '',
}: FindReplaceProps) {
  const baseId = useId()
  const queryId = baseId + '-query'
  const replaceId = baseId + '-replace'
  const replaceRowId = baseId + '-replace-row'
  const errorId = baseId + '-error'

  const [query, setQuery] = useValue(
    { value: controlledQuery, defaultValue: defaultQuery, onValueChange: onQueryChange },
    ''
  )
  const [replacement, setReplacement] = useValue(
    { value: controlledReplacement, defaultValue: defaultReplacement, onValueChange: onReplacementChange },
    ''
  )
  const [localOptions, setLocalOptions] = useState<FindReplaceOptions>(() => ({
    caseSensitive: defaultOptions?.caseSensitive ?? false,
    wholeWord: defaultOptions?.wholeWord ?? false,
    regex: defaultOptions?.regex ?? false,
  }))
  const activeOptions = controlledOptions ?? localOptions

  const [replaceOpen, setReplaceOpen] = useValue(
    { value: controlledReplaceOpen, defaultValue: defaultReplaceOpen, onValueChange: onReplaceOpenChange },
    false
  )
  const [status, setStatus] = useState('')

  const queryBoxRef = useRef<HTMLDivElement>(null)
  const replaceBoxRef = useRef<HTMLDivElement>(null)
  const queryInputRef = useRef<HTMLInputElement>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const composingRef = useRef(false)
  const lastStatusRef = useRef('')

  const regexError = useMemo(
    () => (activeOptions.regex ? validateRegex(query) : undefined),
    [activeOptions.regex, query]
  )
  const activeError = error || regexError
  const prevErrorRef = useRef<string | undefined>(activeError)

  function announce(message: string) {
    const next = message === lastStatusRef.current ? message + '\u200b' : message
    lastStatusRef.current = next
    setStatus(next)
  }

  useEffect(() => {
    const hadError = !!prevErrorRef.current
    prevErrorRef.current = activeError
    if (!hadError && activeError && !disabled) {
      respond(queryBoxRef.current, 'refuse')
    }
  }, [activeError, disabled])

  function toggleOption(key: keyof FindReplaceOptions) {
    if (disabled) return
    const next: FindReplaceOptions = {
      ...activeOptions,
      [key]: !activeOptions[key],
    }
    if (controlledOptions === undefined) setLocalOptions(next)
    onOptionsChange?.(next)
  }

  const safeMatchCount =
    matchCount !== undefined && Number.isFinite(matchCount)
      ? Math.max(0, Math.floor(matchCount))
      : undefined
  const hasQuery = query.length > 0
  const hasMatches = safeMatchCount === undefined ? hasQuery : safeMatchCount > 0
  const noResults = hasQuery && !activeError && safeMatchCount === 0
  const canNavigate = !disabled && hasQuery && !activeError && hasMatches
  const canReplace = !disabled && hasQuery && !activeError && hasMatches

  const readoutText = useMemo(() => {
    if (!hasQuery || activeError || safeMatchCount === undefined) return ''
    if (safeMatchCount <= 0) return 'No results'
    const active =
      currentMatch !== undefined && Number.isFinite(currentMatch)
        ? clamp(Math.floor(currentMatch), 1, safeMatchCount)
        : 1
    return `${active} of ${safeMatchCount}`
  }, [hasQuery, activeError, safeMatchCount, currentMatch])

  function triggerNext() {
    if (disabled) return
    if (!canNavigate) {
      respond(queryBoxRef.current, 'refuse')
      if (noResults) announce('No matches found.')
      return
    }
    onNext?.()
  }

  function triggerPrevious() {
    if (disabled) return
    if (!canNavigate) {
      respond(queryBoxRef.current, 'refuse')
      if (noResults) announce('No matches found.')
      return
    }
    onPrevious?.()
  }

  function triggerReplace() {
    if (disabled) return
    if (!canReplace) {
      respond(queryBoxRef.current, 'refuse')
      if (noResults) announce('No matches found.')
      return
    }
    onReplace?.(replacement)
    respond(replaceBoxRef.current, 'glow')
    announce('Replaced match.')
  }

  function triggerReplaceAll() {
    if (disabled) return
    if (!canReplace) {
      respond(queryBoxRef.current, 'refuse')
      if (noResults) announce('No matches found.')
      return
    }
    onReplaceAll?.(replacement)
    respond(replaceBoxRef.current, 'glow')
    announce(
      safeMatchCount !== undefined
        ? `Replaced ${safeMatchCount} ${safeMatchCount === 1 ? 'match' : 'matches'}.`
        : 'Replaced all matches.'
    )
  }

  function handleQueryKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled || composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (event.shiftKey) triggerPrevious()
      else triggerNext()
      return
    }
    if (event.key === 'Escape') {
      if (onClose) {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      } else if (hasQuery) {
        event.preventDefault()
        event.stopPropagation()
        setQuery('')
        announce('Find query cleared.')
      }
    }
  }

  function handleReplaceKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled || composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (event.metaKey || event.ctrlKey || event.shiftKey) triggerReplaceAll()
      else triggerReplace()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (onClose) onClose()
      else queryInputRef.current?.focus()
    }
  }

  const iconSize = size === 'small' ? 14 : 15

  return (
    <div
      className={'iris ir-find-replace' + (className ? ' ' + className : '')}
      role="search"
      aria-label={label}
      data-size={size}
      data-disabled={disabled || undefined}
      data-replace-open={(allowReplace && replaceOpen) || undefined}
    >
      <div className="ir-find-replace-row ir-find-replace-find-row">
        {allowReplace && (
          <button
            {...pressFeedback}
            type="button"
            className="ir-find-replace-btn ir-find-replace-expand"
            aria-label={replaceOpen ? 'Hide replace' : 'Show replace'}
            aria-expanded={replaceOpen}
            aria-controls={replaceRowId}
            disabled={disabled}
            onClick={() => setReplaceOpen(!replaceOpen)}
          >
            <span className="ir-contact">
              <ChevronRight size={iconSize} className="ir-find-replace-chevron" aria-hidden />
            </span>
          </button>
        )}

        <div
          ref={queryBoxRef}
          className="ir-find-replace-field ir-find-replace-query"
          data-error={!!activeError || undefined}
          data-empty-results={noResults || undefined}
          data-disabled={disabled || undefined}
          onClick={(event) => {
            if (disabled) return
            if (event.target instanceof Element && event.target.closest('button, input')) return
            queryInputRef.current?.focus()
          }}
        >
          <Search size={iconSize} className="ir-find-replace-search-icon" aria-hidden />
          <input
            ref={queryInputRef}
            id={queryId}
            type="text"
            aria-label="Find"
            aria-invalid={!!activeError || undefined}
            aria-describedby={activeError ? errorId : undefined}
            placeholder={queryPlaceholder}
            value={query}
            disabled={disabled}
            autoComplete="off"
            spellCheck={false}
            onCompositionStart={() => {
              composingRef.current = true
            }}
            onCompositionEnd={() => {
              composingRef.current = false
            }}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={handleQueryKeyDown}
          />
          {readoutText && (
            <span
              className="ir-find-replace-readout"
              data-empty={noResults || undefined}
              aria-live="polite"
              aria-atomic="true"
            >
              {readoutText}
            </span>
          )}
        </div>

        <div className="ir-find-replace-controls">
          <div className="ir-find-replace-flags" role="group" aria-label="Search options">
            <button
              {...pressFeedback}
              type="button"
              className="ir-find-replace-btn ir-find-replace-flag"
              aria-label="Match case"
              aria-pressed={activeOptions.caseSensitive}
              title="Match case"
              disabled={disabled}
              onClick={() => toggleOption('caseSensitive')}
            >
              <span className="ir-contact">
                <CaseSensitive size={iconSize + 1} aria-hidden />
              </span>
            </button>
            <button
              {...pressFeedback}
              type="button"
              className="ir-find-replace-btn ir-find-replace-flag"
              aria-label="Match whole word"
              aria-pressed={activeOptions.wholeWord}
              title="Match whole word"
              disabled={disabled}
              onClick={() => toggleOption('wholeWord')}
            >
              <span className="ir-contact">
                <WholeWord size={iconSize + 1} aria-hidden />
              </span>
            </button>
            <button
              {...pressFeedback}
              type="button"
              className="ir-find-replace-btn ir-find-replace-flag"
              aria-label="Use regular expression"
              aria-pressed={activeOptions.regex}
              title="Use regular expression"
              disabled={disabled}
              onClick={() => toggleOption('regex')}
            >
              <span className="ir-contact">
                <Regex size={iconSize + 1} aria-hidden />
              </span>
            </button>
          </div>

          <div className="ir-find-replace-nav" role="group" aria-label="Match navigation">
            <button
              {...pressFeedback}
              type="button"
              className="ir-find-replace-btn"
              aria-label="Previous match"
              title="Previous match (Shift+Enter)"
              disabled={!canNavigate}
              onClick={triggerPrevious}
            >
              <span className="ir-contact">
                <ChevronUp size={iconSize + 1} aria-hidden />
              </span>
            </button>
            <button
              {...pressFeedback}
              type="button"
              className="ir-find-replace-btn"
              aria-label="Next match"
              title="Next match (Enter)"
              disabled={!canNavigate}
              onClick={triggerNext}
            >
              <span className="ir-contact">
                <ChevronDown size={iconSize + 1} aria-hidden />
              </span>
            </button>
          </div>
        </div>

        {onClose && (
          <button
            {...pressFeedback}
            type="button"
            className="ir-find-replace-btn ir-find-replace-close"
            aria-label="Close find bar"
            title="Close (Esc)"
            disabled={disabled}
            onClick={onClose}
          >
            <span className="ir-contact">
              <X size={iconSize + 1} aria-hidden />
            </span>
          </button>
        )}
      </div>

      {allowReplace && replaceOpen && (
        <div id={replaceRowId} className="ir-find-replace-row ir-find-replace-replace-row">
          <div
            ref={replaceBoxRef}
            className="ir-find-replace-field ir-find-replace-replace-input"
            data-disabled={disabled || undefined}
            onClick={(event) => {
              if (disabled) return
              if (event.target instanceof Element && event.target.closest('input')) return
              replaceInputRef.current?.focus()
            }}
          >
            <input
              ref={replaceInputRef}
              id={replaceId}
              type="text"
              aria-label="Replace"
              placeholder={replacePlaceholder}
              value={replacement}
              disabled={disabled}
              autoComplete="off"
              spellCheck={false}
              onCompositionStart={() => {
                composingRef.current = true
              }}
              onCompositionEnd={() => {
                composingRef.current = false
              }}
              onChange={(event) => setReplacement(event.currentTarget.value)}
              onKeyDown={handleReplaceKeyDown}
            />
          </div>

          <div className="ir-find-replace-actions">
            <button
              {...pressFeedback}
              type="button"
              className="ir-find-replace-action"
              aria-label="Replace current match"
              disabled={!canReplace}
              onClick={triggerReplace}
            >
              <span className="ir-contact">
                <Replace size={iconSize} aria-hidden />
                <span>Replace</span>
              </span>
            </button>
            <button
              {...pressFeedback}
              type="button"
              className="ir-find-replace-action"
              aria-label="Replace all matches"
              disabled={!canReplace}
              onClick={triggerReplaceAll}
            >
              <span className="ir-contact">
                <ReplaceAll size={iconSize} aria-hidden />
                <span>Replace all</span>
              </span>
            </button>
          </div>
        </div>
      )}

      {activeError && (
        <div id={errorId} className="ir-find-replace-error" role="alert">
          <CircleAlert size={14} aria-hidden />
          <span>{activeError}</span>
        </div>
      )}

      <span className="ir-sr" role="status" aria-atomic="true">
        {status}
      </span>
    </div>
  )
}
