import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import type { SessionId } from '@deepseek-ai/dsh-api-remotes/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { currentSessionId } from './current-session.ts'
import { isChinese } from './locale.ts'
import { installBrowserAnnotator } from './browser-annotator.ts'
import {
  DEFAULT_SCOPE_PREFERENCES,
  SETTINGS_NAMESPACE,
  scopePreferencesFromSnapshot,
  type ConfigFormsLike,
  type ScopeKey,
  type ScopePreferences,
} from './preferences.ts'
import { ScopeSettingsSection } from './settings-section.tsx'
import {
  commentCountLabel,
  composeSubmission,
  ensureEmptyDraftSentinel,
  EMPTY_DRAFT_SENTINEL,
  parseSubmission,
  START_MARKER,
  stripEmptyDraftSentinel,
  type ParsedSubmission,
  type SelectionComment,
} from './comment-format.ts'

export const name = 'multi-selection-comments'
export const inject = ['sessions', 'slots']

const POPUP_CLASS = 'dsh-multi-selection-comments-popup'
const STYLE_ID = 'dsh-plugin-multi-selection-comments/style'
// Sidebar surfaces that render quotable file text: the right Sidebar's document
// previews (text/diff, markdown, code, html, image), its per-turn change review
// (the unified/split diff), and the workspace file tree.
const SIDEBAR_TEXT_SELECTOR = [
  '[data-document-preview]',
  '[data-textpreview-body]',
  '[data-document-markdown]',
  '[data-code-preview]',
  '[data-html-preview]',
  '[data-image-preview]',
  '[data-files-body]',
  '[data-changes-review]',
  '[data-review-view]',
  '[data-diff-line]',
].join(',')

interface PendingState {
  bySession: Record<string, SelectionComment[]>
}

const pendingStore = createSnapshotStore<PendingState>({ bySession: {} })

/** Effective enable-scope preferences; replaced whenever the Host form publishes. */
let activeScopePreferences: ScopePreferences = { ...DEFAULT_SCOPE_PREFERENCES }

function scopeEnabled(scope: ScopeKey): boolean {
  return activeScopePreferences[scope]
}

function reportSentFallback(reason: string): void {
  // The keyed sent-bubble override does not win the seat in current DSH builds;
  // the DOM fallback is the designed rendering path. Keep a console trace for
  // future diagnosis, but never nag the user about a working repair.
  console.info('[multi-selection-comments]', reason)
}

function sessionKey(sessionId: SessionId): string {
  return String(sessionId)
}

function addPendingComment(sessionId: SessionId, selectedText: string, userComment: string, source?: string): void {
  const trimmedSource = source?.trim()
  const comment: SelectionComment = {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    selectedText: selectedText.trim(),
    userComment: userComment.trim(),
    ...(trimmedSource ? { source: trimmedSource } : {}),
  }
  pendingStore.update((state) => {
    const key = sessionKey(sessionId)
    state.bySession[key] = [...(state.bySession[key] ?? []), comment]
  })
}

function removePendingComment(sessionId: SessionId, id: string): void {
  pendingStore.update((state) => {
    const key = sessionKey(sessionId)
    state.bySession[key] = (state.bySession[key] ?? []).filter((comment) => comment.id !== id)
  })
}

function clearPendingComments(sessionId: SessionId): void {
  pendingStore.update((state) => {
    delete state.bySession[sessionKey(sessionId)]
  })
}

function CommentIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
      <path d="M8 9h8M8 13h5" />
    </svg>
  )
}

type UserNodeProps = ChatNodeViewProps<'user' | 'steering'>
type ExactUserNodeProps = ChatNodeViewProps<'user'>
type ExactSteeringNodeProps = ChatNodeViewProps<'steering'>
type ImageAttachment = Parameters<ExactUserNodeProps['loadImage']>[0]

interface DisplayBlock {
  type: string
  text?: string
  attachment?: ImageAttachment
  [key: string]: unknown
}

function MessageImages({ attachments, loadImage }: { attachments: readonly ImageAttachment[]; loadImage: ExactUserNodeProps['loadImage'] }) {
  const [sources, setSources] = useState<string[]>([])
  useEffect(() => {
    let active = true
    void Promise.all(attachments.map((attachment) => loadImage(attachment).catch(() => ''))).then((next) => {
      if (active) setSources(next)
    })
    return () => { active = false }
  }, [attachments, loadImage])
  if (sources.length === 0) return null
  return (
    <div className="dqt-sent-images">
      {sources.map((source, index) => source ? <img key={index} src={source} alt="" /> : null)}
    </div>
  )
}

function SentAnnotations({ comments }: { comments: readonly SelectionComment[] }) {
  const [visible, setVisible] = useState(false)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const chinese = isChinese()
  const show = useCallback(() => {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
    setVisible(true)
  }, [])
  const hideSoon = useCallback(() => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      setVisible(false)
    }, 250)
  }, [])
  // A remount under a resting pointer fires a synthetic mouseleave whose
  // relatedTarget is still inside this subtree — that must not hide the card.
  const onLeave = useCallback((event: ReactMouseEvent) => {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
    hideSoon()
  }, [hideSoon])
  // Hover-state keep-alive: pointerover anywhere inside the root re-asserts
  // visibility, so hover-driven row re-renders cannot close the card.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const keep = () => show()
    root.addEventListener(HOVER_KEEP_EVENT, keep)
    return () => root.removeEventListener(HOVER_KEEP_EVENT, keep)
  }, [show])
  useEffect(() => () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current)
  }, [])
  return (
    <div ref={rootRef} className="dqt-sent-annotations dqt-hover-bridge" onMouseEnter={show} onMouseLeave={onLeave}>
      {visible ? (
        <div className="dqt-sent-card">
          {comments.map((comment, index) => (
            <div className="dqt-sent-card-row" key={comment.id}>
              <span className="dqt-detail-index">{index + 1}.</span>
              <div>
                {comment.source ? (
                  <>
                    <div className="dqt-detail-label">{chinese ? '来源：' : 'Source:'}</div>
                    <div className="dqt-detail-text dqt-detail-source">{comment.source}</div>
                  </>
                ) : null}
                <div className="dqt-detail-label">{chinese ? '所选文本：' : 'Selected text:'}</div>
                <div className="dqt-detail-text">{comment.selectedText}</div>
                <div className="dqt-detail-label dqt-comment-label">{chinese ? '你的要求：' : 'User comment:'}</div>
                <div className="dqt-detail-text">{comment.userComment}</div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <span className="dqt-sent-chip" tabIndex={0} onFocus={show} onBlur={hideSoon}>
        <CommentIcon />
        <span>{chinese ? `${comments.length} 条选中内容` : `${comments.length} annotation${comments.length === 1 ? '' : 's'}`}</span>
      </span>
    </div>
  )
}
/** Render sent envelopes as presentation metadata instead of exposing XML. */
function SentMessageContent({ content, loadImage }: { content: readonly DisplayBlock[]; loadImage: ExactUserNodeProps['loadImage'] }) {
  // A crash in this renderer would abdicate the keyed chat.node seat back to the
  // built-in renderer, which prints the raw XML envelope, so every step is guarded.
  const blocks = Array.isArray(content) ? content : []
  const rawText = blocks
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text ?? '')
    .join('')
  let parsed: ParsedSubmission | null = null
  try {
    parsed = parseSubmission(rawText)
  } catch (error) {
    console.error('[multi-selection-comments] failed to parse a sent envelope:', error)
  }
  const shownText = parsed?.body ?? rawText
  const attachments = blocks.filter((block): block is DisplayBlock & { attachment: ImageAttachment } => block.type === 'image' && block.attachment !== undefined).map((block) => block.attachment)
  const rest = blocks.filter((block) => block.type !== 'text' && block.type !== 'image')
  return (
    <div className="dqt-sent-user-row">
      <div className="dqt-sent-user-stack">
        {parsed ? <SentAnnotations comments={parsed.comments} /> : null}
        {attachments.length > 0 ? <MessageImages attachments={attachments} loadImage={loadImage} /> : null}
        {shownText || rest.length > 0 ? (
          <div className="dqt-sent-user-bubble">
            {shownText ? <span>{shownText}</span> : null}
            {rest.map((block, index) => <pre className="dqt-sent-extra" key={index}>{JSON.stringify(block, null, 2)}</pre>)}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function SentUserMessageView({ node, loadImage }: ExactUserNodeProps) {
  return <SentMessageContent content={(node?.data?.content as readonly DisplayBlock[] | undefined) ?? []} loadImage={loadImage} />
}

function SentSteeringMessageView({ node, loadImage }: ExactSteeringNodeProps) {
  return <SentMessageContent content={(node?.data?.content as readonly DisplayBlock[] | undefined) ?? []} loadImage={loadImage} />
}

const FLOW_KIND_SELECTOR = '[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]'
const ENVELOPE_EXCLUDE_SELECTOR = '.dsh-multi-selection-comments-popup, .dqt-sent-user-row, .dqt-sent-annotations, .dqt-details'

function sentIconNode(): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('width', '17')
  svg.setAttribute('height', '17')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.8')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  for (const d of ['M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z', 'M8 9h8M8 13h5']) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    svg.appendChild(path)
  }
  return svg
}

/** DOM twin of SentAnnotations for envelopes the keyed slot renderer leaked. */
const SENT_CARD_LAYER_CLASS = 'dqt-sent-card-layer'
const HOVER_KEEP_EVENT = 'dqt-hover-keep'
const HOVER_ROOT_SELECTOR = '.dqt-pending-annotations, .dqt-sent-annotations'
let sentCardLayer: HTMLDivElement | null = null
const sentCardLayerCleanups: Array<() => void> = []
let sentCardHideTimer: ReturnType<typeof setTimeout> | undefined

function cancelSentCardHide(): void {
  if (sentCardHideTimer !== undefined) {
    clearTimeout(sentCardHideTimer)
    sentCardHideTimer = undefined
  }
}

function hideSentCardSoon(): void {
  cancelSentCardHide()
  // Shared grace timer for the chip→card trip (the 8px positioning gap) and
  // for scrollbar drags that briefly slip off the card.
  sentCardHideTimer = setTimeout(() => {
    sentCardHideTimer = undefined
    if (sentCardLayer) sentCardLayer.style.display = 'none'
  }, 250)
}

function hideSentCardNow(): void {
  cancelSentCardHide()
  if (sentCardLayer) sentCardLayer.style.display = 'none'
}

function sentCardLayerEl(): HTMLDivElement {
  if (sentCardLayer) return sentCardLayer
  const layer = document.createElement('div')
  layer.className = SENT_CARD_LAYER_CLASS
  layer.setAttribute('role', 'dialog')
  // The layer lives under document.body on purpose: message rows are React-
  // managed and hover-driven re-renders there used to rip the card out from
  // under the pointer. A body-level fixed layer is out of React's reach.
  layer.addEventListener('mouseenter', cancelSentCardHide)
  layer.addEventListener('mouseleave', hideSentCardSoon)
  const onScroll = (event: Event) => {
    if (event.target === layer) return
    hideSentCardNow()
  }
  const onOutside = (event: PointerEvent) => {
    if (!(event.target instanceof Element)) return
    if (sentCardLayer?.style.display === 'none') return
    if (event.target.closest(`.${SENT_CARD_LAYER_CLASS}, .dqt-sent-chip`)) return
    hideSentCardNow()
  }
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', hideSentCardNow)
  document.addEventListener('pointerdown', onOutside, true)
  // Self-healing: the layer must never stay open while the pointer is nowhere
  // near the chip or the card (a removed chip wrap can swallow its mouseleave).
  const onMove = (event: MouseEvent) => {
    if (layer.style.display === 'none') return
    if (event.target instanceof Element && event.target.closest(`.${SENT_CARD_LAYER_CLASS}, .dqt-sent-chip`)) return
    hideSentCardSoon()
  }
  document.addEventListener('mousemove', onMove, true)
  sentCardLayerCleanups.push(() => {
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', hideSentCardNow)
    document.removeEventListener('pointerdown', onOutside, true)
    document.removeEventListener('mousemove', onMove, true)
    layer.remove()
  })
  document.body.appendChild(layer)
  sentCardLayer = layer
  return layer
}

function fillSentCardRows(card: HTMLElement, comments: readonly SelectionComment[], chinese: boolean): void {
  card.textContent = ''
  comments.forEach((comment, index) => {
    const row = document.createElement('div')
    row.className = 'dqt-sent-card-row'
    const order = document.createElement('span')
    order.className = 'dqt-detail-index'
    order.textContent = `${index + 1}.`
    const body = document.createElement('div')
    if (comment.source) {
      const sourceLabel = document.createElement('div')
      sourceLabel.className = 'dqt-detail-label'
      sourceLabel.textContent = chinese ? '来源：' : 'Source:'
      const sourceText = document.createElement('div')
      sourceText.className = 'dqt-detail-text dqt-detail-source'
      sourceText.textContent = comment.source
      body.append(sourceLabel, sourceText)
    }
    const textLabel = document.createElement('div')
    textLabel.className = 'dqt-detail-label'
    textLabel.textContent = chinese ? '所选文本：' : 'Selected text:'
    const textValue = document.createElement('div')
    textValue.className = 'dqt-detail-text'
    textValue.textContent = comment.selectedText
    const commentLabel = document.createElement('div')
    commentLabel.className = 'dqt-detail-label dqt-comment-label'
    commentLabel.textContent = chinese ? '你的要求：' : 'User comment:'
    const commentValue = document.createElement('div')
    commentValue.className = 'dqt-detail-text'
    commentValue.textContent = comment.userComment
    body.append(textLabel, textValue, commentLabel, commentValue)
    row.append(order, body)
    card.appendChild(row)
  })
}

function showSentCardLayer(comments: readonly SelectionComment[], anchor: Element, chinese: boolean): void {
  cancelSentCardHide()
  const card = sentCardLayerEl()
  fillSentCardRows(card, comments, chinese)
  card.style.visibility = 'hidden'
  card.style.display = 'block'
  // Fixed positioning computed from the chip's live rect, clamped to the
  // viewport; flipped below the chip when there is no headroom above.
  const rect = anchor.getBoundingClientRect()
  const width = card.offsetWidth
  const height = card.offsetHeight
  let left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))
  let top = rect.top - height - 8
  if (top < 8) top = Math.min(rect.bottom + 8, window.innerHeight - height - 8)
  card.style.left = `${Math.round(left)}px`
  card.style.top = `${Math.round(Math.max(8, top))}px`
  card.style.visibility = 'visible'
}

function buildSentChipFallback(comments: readonly SelectionComment[]): HTMLElement {
  const chinese = isChinese()
  const wrap = document.createElement('div')
  wrap.className = 'dqt-sent-annotations dqt-hover-bridge'
  wrap.style.display = 'flex'
  wrap.style.justifyContent = 'flex-end'
  wrap.style.width = '100%'
  const open = () => showSentCardLayer(comments, wrap, chinese)
  const chip = document.createElement('span')
  chip.className = 'dqt-sent-chip'
  chip.tabIndex = 0
  chip.append(sentIconNode(), Object.assign(document.createElement('span'), { textContent: commentCountLabel(comments.length, chinese) }))
  chip.addEventListener('mouseenter', open)
  chip.addEventListener('mouseleave', hideSentCardSoon)
  chip.addEventListener('focus', open)
  chip.addEventListener('blur', hideSentCardSoon)
  wrap.appendChild(chip)
  return wrap
}

/**
 * Last-resort renderer for sent envelopes. The keyed `conversation.chat.node`
 * override is supposed to shadow the built-in user renderer, but when it loses
 * the seat the built-in bubble prints the raw XML. This sweep rewrites any
 * leaked envelope text inside sent rows into the same chip presentation,
 * independently of slot election. It is a no-op while the override renders,
 * and it also repairs envelopes that were sent before this fix.
 */
function installSentEnvelopeFallback(): () => void {
  if (typeof document === 'undefined') return () => {}
  let frame = 0
  const sweep = () => {
    frame = 0
    // Only sent rows can leak the envelope; walking those few containers keeps
    // the sweep cheap even while assistant messages stream text mutations.
    for (const flow of document.querySelectorAll(FLOW_KIND_SELECTOR)) {
      const walker = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT)
      const targets: Text[] = []
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        if (!node.data.includes(START_MARKER)) continue
        if (node.parentElement?.closest(ENVELOPE_EXCLUDE_SELECTOR)) continue
        targets.push(node)
      }
      let repaired = false
      for (const node of targets) {
        let parsed: ParsedSubmission | null = null
        try {
          parsed = parseSubmission(node.data)
        } catch {
          parsed = null
        }
        if (!parsed) continue
        node.data = parsed.body
        if (parsed.comments.length > 0 && !flow.querySelector('.dqt-sent-annotations')) {
          flow.insertBefore(buildSentChipFallback(parsed.comments), flow.firstChild)
        }
        repaired = true
      }
      if (repaired) {
        reportSentFallback('发送卡片的 keyed 槽位未生效，已由 DOM 兜底把 XML 信封改写为胶囊（sent envelope repaired by the DOM fallback）')
      }
    }
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(sweep)
  }
  const observer = new MutationObserver(schedule)
  observer.observe(document.body, { childList: true, characterData: true, subtree: true })
  schedule()
  return () => {
    if (frame) cancelAnimationFrame(frame)
    observer.disconnect()
    hideSentCardNow()
    while (sentCardLayerCleanups.length) sentCardLayerCleanups.pop()?.()
  }
}

type PendingCommentsDockProps = PropsRuntime<'conversation.input.dock'>

function PendingCommentsDock({ sessionId, inputActions, useInput }: PendingCommentsDockProps) {
  const state = useSyncExternalStore(pendingStore.subscribe, pendingStore.getSnapshot)
  const comments = state.bySession[sessionKey(sessionId)] ?? []
  const input = useInput((snapshot) => snapshot)
  const [detailsVisible, setDetailsVisible] = useState(false)
  const commentsRef = useRef(comments)
  const inputRef = useRef(input)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Guards the one-shot compose: Enter and the Send button both funnel into
  // prepareSubmission, and the pending list only clears on the next render.
  const preparedRef = useRef(false)
  const showDetails = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setDetailsVisible(true)
  }, [])
  const hideDetailsSoon = useCallback(() => {
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current)
    // Long enough to survive diagonal paths and scrollbar drags that briefly
    // slip off the card; the hover bridge keeps the straight path gap-free.
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null
      setDetailsVisible(false)
    }, 250)
  }, [])
  const chinese = isChinese()
  const dockRootRef = useRef<HTMLDivElement | null>(null)
  commentsRef.current = comments
  inputRef.current = input

  // Every hook below runs on EVERY render — the empty-composer early return
  // near the bottom of this component used to sit in front of two of them, and
  // the first pending comment then crashed the dock ("rendered more hooks than
  // during the previous render") and abdicated the whole seat.
  // Hover-state keep-alive: pointerover anywhere inside the root re-asserts
  // visibility, so hover-driven row re-renders cannot close the card.
  useEffect(() => {
    const root = dockRootRef.current
    if (!root) return
    const keep = () => showDetails()
    root.addEventListener(HOVER_KEEP_EVENT, keep)
    return () => root.removeEventListener(HOVER_KEEP_EVENT, keep)
  }, [showDetails])

  useEffect(() => {
    if (comments.length === 0) setDetailsVisible(false)
  }, [comments.length])

  useEffect(() => () => {
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current)
  }, [])

  // DSH disables its native Send control when draft.trim() is empty. Keep one
  // invisible UI-only character while selections are pending, then remove it
  // as soon as the pending list is cleared.
  useEffect(() => {
    if (input.phase !== 'plain') return
    const hasSentinel = input.draft.includes(EMPTY_DRAFT_SENTINEL)
    if (comments.length > 0 && input.draft.trim() === '' && !hasSentinel) {
      inputActions.setDraft(ensureEmptyDraftSentinel(input.draft))
    } else if (comments.length === 0 && hasSentinel && !input.draft.includes(START_MARKER)) {
      // Never strip the sentinel out of an envelope that was just composed for
      // this submission; only a genuinely empty composer gets cleaned up.
      inputActions.setDraft(stripEmptyDraftSentinel(input.draft))
    }
  }, [comments.length, input.draft, input.phase, inputActions])

  // The compose is one-shot until the envelope leaves the draft again.
  useEffect(() => {
    if (!input.draft.includes(START_MARKER)) preparedRef.current = false
  }, [input.draft])

  const prepareSubmission = useCallback((): boolean => {
    if (preparedRef.current) return false
    const currentComments = commentsRef.current
    const currentInput = inputRef.current
    if (currentComments.length === 0 || currentInput.phase !== 'plain') return false
    const visibleDraft = stripEmptyDraftSentinel(currentInput.draft)
    preparedRef.current = true
    inputActions.setDraft(composeSubmission(visibleDraft, currentComments))
    clearPendingComments(sessionId)
    return true
  }, [inputActions, sessionId])

  // Kept for hosts whose Send control does route through this public action.
  // On DSH 0.2 nothing calls it — the capture listeners below do the work — and
  // the one-shot guard keeps the overlap harmless.
  useEffect(() => {
    const originalSubmit = inputActions.submit
    const wrappedSubmit = () => {
      if (prepareSubmission()) queueMicrotask(originalSubmit)
      else originalSubmit()
    }
    inputActions.submit = wrappedSubmit
    return () => {
      if (inputActions.submit === wrappedSubmit) inputActions.submit = originalSubmit
    }
  }, [inputActions, prepareSubmission])

  // DSH 0.2's composer is a Lexical contenteditable, and both Enter and the
  // primary Send button route through the package-internal keyboard facade
  // (`keyboard.submit(mode, source)`) — never through inputActions.submit, and
  // the facade is deliberately not reachable across a plugin boundary. So the
  // hidden context is prepared during the capture phase, which runs before
  // either caller reads the draft.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.repeat) return
      const target = event.target
      if (!(target instanceof Element) || !target.closest('[data-composer-card]')) return
      if (target.closest(`.${POPUP_CLASS}`)) return
      prepareSubmission()
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const button = target.closest('button')
      if (button === null || button.closest('[data-composer-card]') === null) return
      // The Send control is the composer's only class ending in _primary.
      if (!Array.from(button.classList).some((name) => name.endsWith('_primary'))) return
      prepareSubmission()
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('click', onClick, true)
    }
  }, [prepareSubmission])

  // A pending entry queued under another session id (selection captured before
  // a session switch) renders nowhere — surface that instead of swallowing it.
  const foreignPending = Object.entries(state.bySession)
    .filter(([key, list]) => key !== sessionKey(sessionId) && (list?.length ?? 0) > 0)

  if (comments.length === 0) return null

  return (
    <div ref={dockRootRef} className="dqt-dock">
      {comments.length === 0 && foreignPending.length > 0 ? (
        <div className="dqt-diag" title={foreignPending.map(([key, list]) => `${key}: ${list.length}`).join('\n')}>
          {chinese
            ? `⚠ 有 ${foreignPending.reduce((sum, [, list]) => sum + (list?.length ?? 0), 0)} 条划词内容挂在了其他会话下，未在当前输入框显示`
            : `⚠ ${foreignPending.reduce((sum, [, list]) => sum + (list?.length ?? 0), 0)} pending selection(s) belong to other sessions`}
        </div>
      ) : null}
      <div className="dqt-pending-annotations dqt-hover-bridge" onMouseEnter={showDetails} onMouseLeave={(event) => { if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return; hideDetailsSoon() }} onFocus={showDetails} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hideDetailsSoon() }}>
      {detailsVisible ? (
        <div className="dqt-details" role="dialog" aria-label={chinese ? '待发送的选中内容' : 'Pending comments'} onMouseEnter={showDetails} onMouseLeave={hideDetailsSoon}>
          {comments.map((comment, index) => (
            <div className="dqt-detail-row" key={comment.id}>
              <span className="dqt-detail-index">{index + 1}.</span>
              <div className="dqt-detail-body">
                {comment.source ? (
                  <>
                    <div className="dqt-detail-label">{chinese ? '来源：' : 'Source:'}</div>
                    <div className="dqt-detail-text dqt-detail-source">{comment.source}</div>
                  </>
                ) : null}
                <div className="dqt-detail-label">{chinese ? '所选文本：' : 'Selected text:'}</div>
                <div className="dqt-detail-text">{comment.selectedText}</div>
                <div className="dqt-detail-label dqt-comment-label">{chinese ? '你的要求：' : 'User comment:'}</div>
                <div className="dqt-detail-text">{comment.userComment}</div>
              </div>
              <button type="button" className="dqt-remove-one" onClick={() => removePendingComment(sessionId, comment.id)} aria-label={chinese ? '删除这条选中内容' : 'Remove comment'}>×</button>
            </div>
          ))}
        </div>
      ) : null}
      <div className="dqt-chip">
        <span className="dqt-chip-main" tabIndex={0}>
          <CommentIcon />
          <span>{commentCountLabel(comments.length, chinese)}</span>
        </span>
        <button type="button" className="dqt-chip-clear" onClick={() => clearPendingComments(sessionId)} aria-label={chinese ? '清空选中内容' : 'Clear comments'}>×</button>
      </div>
      </div>
    </div>
  )
}

function installStyle(): () => void {
  if (document.getElementById(STYLE_ID)) return () => {}
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.${POPUP_CLASS}{position:fixed;z-index:2147483000;width:330px;box-sizing:border-box;padding:12px;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:16px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 10px 32px rgba(0,0,0,.18));color:var(--dsw-alias-label-primary,#222);font:14px/20px var(--dsw-font-sans,system-ui,sans-serif)}
.${POPUP_CLASS} .dqt-popup-label{color:var(--dsw-alias-label-tertiary,#929292);font-weight:600}.dqt-popup-selection{max-height:76px;margin:3px 0 10px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}.dqt-popup-input{box-sizing:border-box;width:100%;min-height:66px;resize:vertical;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:10px;background:var(--dsw-specific-input-major,#fff);color:var(--dsw-alias-label-primary,#222);padding:8px 10px;font:inherit;outline:none}.dqt-popup-input:focus{border-color:var(--dsw-alias-state-business-primary,#6b8cff)}.dqt-popup-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}.dqt-popup-actions button{border:0;border-radius:9px;padding:7px 12px;font:inherit;cursor:pointer}.dqt-popup-cancel{background:transparent;color:var(--dsw-alias-label-secondary,#666)}.dqt-popup-add{background:var(--dsw-alias-button-info-fill,#171717);color:#fff}.dqt-popup-add:disabled{opacity:.4;cursor:default}
.dqt-dock{position:relative;box-sizing:border-box;width:calc(100% - var(--dsh-composer-side-clearance,16px) - var(--dsh-composer-side-clearance,16px));max-width:var(--dsh-composer-card-max-width,780px);margin:0 auto;padding:0 16px}.dqt-diag{margin:0 0 4px;font:500 12px/17px var(--dsw-font-sans,system-ui,sans-serif);color:#c0392b;cursor:help;overflow-wrap:anywhere}.dqt-pending-annotations{position:relative;display:inline-flex}.dqt-hover-bridge::after{content:'';position:absolute;left:-6px;right:-6px;top:-10px;height:12px;pointer-events:none}.dqt-hover-bridge:hover::after{pointer-events:auto}.dqt-chip{display:inline-flex;align-items:center;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:17px;background:var(--dsw-specific-input-major,#fff);box-shadow:0 1px 4px rgba(0,0,0,.06);overflow:hidden;color:var(--dsw-alias-label-primary,#222)}.dqt-chip button{border:0;background:transparent;color:inherit;cursor:pointer}.dqt-chip-main{display:flex;align-items:center;gap:7px;padding:6px 4px 6px 10px;cursor:default;font:600 14px/20px var(--dsw-font-sans,system-ui,sans-serif)}.dqt-chip-clear{display:grid;place-items:center;width:28px;height:28px;margin:2px;border-radius:50%;font-size:22px;line-height:1}.dqt-chip button:hover,.dqt-chip-main:hover,.dqt-chip-main:focus{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));outline:none}.dqt-details{position:absolute;z-index:100;left:16px;bottom:calc(100% + 8px);width:min(380px,calc(100vw - 40px));max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:15px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 10px 32px rgba(0,0,0,.16))}.dqt-detail-row{display:grid;grid-template-columns:22px minmax(0,1fr) 24px;gap:3px;padding:13px 9px 13px 14px}.dqt-detail-row+.dqt-detail-row{border-top:1px solid var(--dsw-alias-border-l1,#eee)}.dqt-detail-index,.dqt-detail-label{color:var(--dsw-alias-label-tertiary,#999)}.dqt-detail-index{font-size:15px}.dqt-detail-label{font-size:13px;font-weight:600}.dqt-detail-text{margin-top:1px;color:var(--dsw-alias-label-primary,#222);font-size:14px;line-height:21px;white-space:pre-wrap;overflow-wrap:anywhere}.dqt-comment-label{margin-top:8px}.dqt-remove-one{border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary,#999);cursor:pointer;font-size:18px}.dqt-remove-one:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.dqt-sent-user-row{display:flex;flex-direction:column;align-items:flex-end;gap:6px}.dqt-sent-user-stack{display:flex;flex-direction:column;align-items:flex-end;gap:8px;min-width:0;max-width:min(620px,92%)}.dqt-sent-user-bubble{box-sizing:border-box;max-width:min(525px,100%);padding:10px 16px;border-radius:22px;background:var(--dsw-specific-bubble,#f3f3f3);color:var(--dsw-alias-label-primary,#222);font-size:16px;line-height:24px;white-space:pre-wrap;overflow-wrap:anywhere}.dqt-sent-annotations{position:relative;display:inline-flex;align-self:flex-end}.dqt-sent-chip{display:flex;align-items:center;gap:7px;padding:7px 12px;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:999px;background:var(--dsw-specific-input-major,#fff);box-shadow:0 1px 4px rgba(0,0,0,.05);color:var(--dsw-alias-label-primary,#222);cursor:default;font:600 14px/20px var(--dsw-font-sans,system-ui,sans-serif)}.dqt-sent-chip:hover,.dqt-sent-chip:focus{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06));outline:none}.dqt-sent-card-layer{position:fixed;z-index:2147483000;display:none;box-sizing:border-box;width:min(380px,calc(100vw - 40px));max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:15px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 10px 32px rgba(0,0,0,.16))}.dqt-sent-card{position:absolute;z-index:100;right:0;bottom:calc(100% + 8px);width:min(380px,calc(100vw - 40px));max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:15px;background:#fff;background:rgb(from var(--dsw-specific-menu,#fff) r g b / 1);box-shadow:var(--dsw-shadow-lv3,0 8px 24px rgba(0,0,0,.12))}.dqt-sent-card-row{display:grid;grid-template-columns:22px minmax(0,1fr);gap:3px;padding:13px 14px}.dqt-sent-card-row+.dqt-sent-card-row{border-top:1px solid var(--dsw-alias-border-l1,#eee)}.dqt-sent-images{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}.dqt-sent-images img{display:block;max-width:260px;max-height:220px;border-radius:12px;object-fit:contain}.dqt-sent-extra{max-width:100%;overflow:auto;font-size:12px;white-space:pre-wrap}
.dqt-detail-source{margin-bottom:8px;color:var(--dsw-alias-label-secondary,#666);font-size:13px}
.dqt-popup-source{max-height:52px;margin:3px 0 8px;color:var(--dsw-alias-label-secondary,#666);font-size:13px}
`
  document.head.append(style)
  return () => style.remove()
}

/** The file a sidebar preview shows, so the model knows what a quote came from. */
function sidebarSource(element: Element): string | undefined {
  // A change-review tab names the file its diff belongs to.
  const reviewFile = element.closest('[data-changes-review]')?.querySelector<HTMLElement>('[data-review-file]')
  const reviewPath = reviewFile?.getAttribute('data-review-file')?.trim() || reviewFile?.getAttribute('title')?.trim()
  if (reviewPath) return reviewPath
  // The preview header renders PathLabel, which carries the full path in title.
  const label = element.closest('[data-document-preview]')?.querySelector<HTMLElement>('[data-textpreview-path]')
  const full = label?.getAttribute('title')?.trim()
  if (full) return full
  const shown = label?.textContent?.trim()
  if (shown) return shown
  // Workspace file tree rows name the file they stand for.
  const entry = element.closest<HTMLElement>('[data-files-path]')?.dataset.filesPath?.trim()
  return entry || undefined
}

interface SelectionContext {
  text: string
  rect: DOMRect
  /** Which enable-scope controls whether the comment box appears here. */
  scope: ScopeKey
  source?: string
}

function selectionContext(selection: Selection): SelectionContext | null {
  if (selection.isCollapsed || selection.rangeCount === 0) return null
  const text = selection.toString().trim()
  if (!text) return null
  const range = selection.getRangeAt(0)
  const anchor = range.commonAncestorContainer
  const element = anchor instanceof Element ? anchor : anchor.parentElement
  if (!element) return null
  if (element.closest(`.${POPUP_CLASS}, input, textarea, [contenteditable="true"]`)) return null

  const inConversation = Boolean(element.closest('[data-conversation-scroll]'))
  let scope: ScopeKey
  let source: string | undefined
  if (inConversation) {
    // Only assistant answers are quotable: Think blocks, tool output and user
    // messages stay inert.
    const row = element.closest<HTMLElement>('[data-chat-flow-kind]')
    if (!row || row.dataset.chatFlowKind !== 'assistant-step') return null
    if ([...row.querySelectorAll<HTMLElement>('[data-variant="think"]')].some((think) => range.intersectsNode(think))) return null
    scope = 'chat'
  } else if (element.closest(SIDEBAR_TEXT_SELECTOR)) {
    // Sidebar file previews get the same comment affordance, tagged with the
    // file they show so the model can tell which document is being discussed.
    source = sidebarSource(element)
    scope = 'sidebar'
  } else {
    return null
  }

  const rect = range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return null
  return source ? { text, rect, scope, source } : { text, rect, scope }
}

interface SelectionActionHandle {
  /** Remove listeners, popup and styles owned by the selection action. */
  dispose(): void
  /** Re-check the open popup against the current enable scopes. */
  refresh(): void
}

function installSelectionAction(ctx: ClientContext, enabled: (scope: ScopeKey) => boolean): SelectionActionHandle {
  if (typeof document === 'undefined') return { dispose: () => {}, refresh: () => {} }
  const removeStyle = installStyle()
  let popup: HTMLDivElement | null = null
  let popupScope: ScopeKey | null = null
  let frame = 0

  const dismiss = () => {
    popup?.remove()
    popup = null
    popupScope = null
  }

  const show = (text: string, rect: DOMRect, scope: ScopeKey, source?: string) => {
    dismiss()
    const sessionId = currentSessionId(ctx) as SessionId | undefined
    if (!sessionId) return
    popupScope = scope
    const chinese = isChinese()
    popup = document.createElement('div')
    popup.className = POPUP_CLASS
    popup.setAttribute('role', 'dialog')

    const sourceNodes: HTMLElement[] = []
    if (source) {
      const sourceLabel = document.createElement('div')
      sourceLabel.className = 'dqt-popup-label'
      sourceLabel.textContent = chinese ? '来源：' : 'Source:'
      const sourceText = document.createElement('div')
      sourceText.className = 'dqt-popup-selection dqt-popup-source'
      sourceText.textContent = source
      sourceNodes.push(sourceLabel, sourceText)
    }

    const selectedLabel = document.createElement('div')
    selectedLabel.className = 'dqt-popup-label'
    selectedLabel.textContent = chinese ? '所选文本：' : 'Selected text:'
    const selected = document.createElement('div')
    selected.className = 'dqt-popup-selection'
    selected.textContent = text
    const commentLabel = document.createElement('div')
    commentLabel.className = 'dqt-popup-label'
    commentLabel.textContent = chinese ? '你的要求（可选）：' : 'User comment (optional):'
    const input = document.createElement('textarea')
    input.className = 'dqt-popup-input'
    input.placeholder = chinese ? '输入对ai的后续要求' : 'Comment on this selection'
    const actions = document.createElement('div')
    actions.className = 'dqt-popup-actions'
    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'dqt-popup-cancel'
    cancel.textContent = chinese ? '取消' : 'Cancel'
    const add = document.createElement('button')
    add.type = 'button'
    add.className = 'dqt-popup-add'
    add.textContent = chinese ? '添加到对话' : 'Add to conversation'
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') dismiss()
      if (event.key !== 'Enter' || event.isComposing) return
      if (event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopPropagation()
      add.click()
    })
    cancel.addEventListener('click', dismiss)
    add.addEventListener('click', () => {
      // The scope this popup was opened for may have been switched off from
      // Settings while the popup stayed open; never add then.
      if (!enabled(scope)) {
        dismiss()
        return
      }
      // Re-resolve at click time: the composer's session may have changed
      // between the selection and the click, and the pending chip renders for
      // the composer's current session only.
      const target = (currentSessionId(ctx) as SessionId | undefined) ?? sessionId
      if (!target) return
      addPendingComment(target, text, input.value, source)
      window.getSelection()?.removeAllRanges()
      dismiss()
    })
    actions.append(cancel, add)
    popup.append(...sourceNodes, selectedLabel, selected, commentLabel, input, actions)
    document.body.append(popup)
    popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 338))}px`
    popup.style.top = `${Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - popup.offsetHeight - 8))}px`
  }

  const update = () => {
    frame = 0
    const selection = window.getSelection()
    const context = selection ? selectionContext(selection) : null
    // A scope switched off in Settings stays silent: no comment box is shown
    // there until it is switched on again.
    if (context && enabled(context.scope)) show(context.text, context.rect, context.scope, context.source)
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }
  const onPointerUp = (event: PointerEvent) => {
    if (popup && event.target instanceof Node && popup.contains(event.target)) return
    schedule()
  }
  const outside = (event: PointerEvent) => {
    if (popup && event.target instanceof Node && popup.contains(event.target)) return
    if (popup) dismiss()
  }

  document.addEventListener('pointerup', onPointerUp)
  document.addEventListener('pointerdown', outside, true)
  return {
    dispose: () => {
      if (frame) cancelAnimationFrame(frame)
      document.removeEventListener('pointerup', onPointerUp)
      document.removeEventListener('pointerdown', outside, true)
      dismiss()
      removeStyle()
    },
    refresh: () => {
      if (popup !== null && popupScope !== null && !enabled(popupScope)) dismiss()
    },
  }
}

export function apply(ctx: ClientContext): void {
  let refreshSelection: (() => void) | undefined
  let refreshBrowser: (() => void) | undefined
  ctx.effect(() => {
    const handle = installSelectionAction(ctx, scopeEnabled)
    refreshSelection = handle.refresh
    return () => {
      refreshSelection = undefined
      handle.dispose()
    }
  }, 'multi-selection-comments: selection comments')
  // Sidebar browser pages join the same pending list, so a page annotation and a
  // transcript quote are sent as one envelope.
  ctx.effect(() => {
    const handle = installBrowserAnnotator(
      () => currentSessionId(ctx) as SessionId | undefined,
      (sessionId, selectedText, userComment, source) => {
        addPendingComment(sessionId as SessionId, selectedText, userComment, source)
      },
      () => scopeEnabled('browser'),
    )
    refreshBrowser = handle.refresh
    return () => {
      refreshBrowser = undefined
      handle.dispose()
    }
  }, 'multi-selection-comments: sidebar browser annotator')

  // Enable scopes live in the Host settings document under the entry id
  // `multi-selection-comments`. They arrive through ctx.configForms; when a
  // deployment does not provide that service every scope stays enabled, as
  // before. Writes come from the settings page registered below.
  ctx.inject(['configForms'], (prefsCtx) => {
    const forms = (prefsCtx as unknown as { configForms?: ConfigFormsLike }).configForms
    if (forms === undefined || typeof forms.get !== 'function') return
    const form = forms.get<Partial<ScopePreferences>>(SETTINGS_NAMESPACE)
    const syncPreferences = () => {
      activeScopePreferences = scopePreferencesFromSnapshot(form.getSnapshot())
      refreshSelection?.()
      refreshBrowser?.()
    }
    prefsCtx.effect(() => {
      syncPreferences()
      const unsubscribe = form.subscribe(syncPreferences)
      return () => {
        unsubscribe()
        activeScopePreferences = { ...DEFAULT_SCOPE_PREFERENCES }
      }
    }, 'multi-selection-comments: scope preferences')
    const whileServed = forms.whileServed
    if (typeof whileServed === 'function') {
      prefsCtx.effect(() => whileServed.call(forms, [SETTINGS_NAMESPACE], () =>
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register({
            name: 'settings.section',
            id: 'multi-selection-comments',
            order: 60,
            label: () => (isChinese() ? '划词评论' : 'Selection comments'),
            inject: () => ({
              hooks: { scopePreferences: form },
              setScope: (scope: ScopeKey, enabled: boolean) => form.set(scope, enabled),
            }),
          }, ScopeSettingsSection))),
      'multi-selection-comments: settings section')
    }
  })

  ctx.slots.inject('conversation.input.dock', () =>
    ctx.slots.register(
      {
        name: 'conversation.input.dock',
        id: 'multi-selection-comments-dock',
        order: 19,
      },
      PendingCommentsDock,
    ),
  )
  ctx.slots.inject('conversation.chat.node', () =>
    ctx.slots.register(
        {
          name: 'conversation.chat.node',
          key: 'user',
          // Keyed seats elect the *lowest* priority ("lowest renders"); the
          // built-in renderer sits at the default 0. `locale` is required by
          // the slot contract: ChatNodeViewProps expects the conversation `t`.
          priority: -100,
          locale: 'conversation',
      },
      SentUserMessageView,
    ),
  )
  ctx.slots.inject('conversation.chat.node', () =>
    ctx.slots.register(
        {
          name: 'conversation.chat.node',
          key: 'steering',
          // Steering messages use the same envelope and the same keyed-slot
          // override rule.
          priority: -100,
          locale: 'conversation',
      },
      SentSteeringMessageView,
    ),
  )
  // Repair path + supervision: when a sent envelope still leaks as raw XML the
  // sweep rewrites it, and entry crashes (which abdicate our seat onto the
  // built-in renderer) are surfaced in the dock instead of dying in the console.
  ctx.effect(() => installSentEnvelopeFallback(), 'multi-selection-comments: sent envelope fallback')
  // Hover keep-alive: every pointerover whose target sits inside a hover root
  // re-asserts that root's card visibility. Hover-driven row re-renders, scroll
  // shifts and remount retargeting can all fire a spurious mouseleave — the
  // keep event cancels the pending hide before it lands.
  ctx.effect(() => {
    if (typeof document === 'undefined') return () => {}
    const onPointerOver = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const root = target.closest(HOVER_ROOT_SELECTOR)
      if (root) root.dispatchEvent(new CustomEvent(HOVER_KEEP_EVENT))
    }
    document.addEventListener('pointerover', onPointerOver, true)
    return () => document.removeEventListener('pointerover', onPointerOver, true)
  }, 'multi-selection-comments: hover keep-alive')
  const slotsWithSupervision = ctx.slots as ClientContext['slots'] & {
    onEntryError?: (fn: (key: string, entry: { component?: unknown } | undefined, error: unknown, info: { abdicated: boolean }) => void) => () => void
  }
  ctx.effect(() => {
    if (typeof slotsWithSupervision.onEntryError !== 'function') return () => {}
    const ours = new Set<unknown>([SentUserMessageView, SentSteeringMessageView])
    return slotsWithSupervision.onEntryError((key, entry, error) => {
      if (key !== 'conversation.chat.node') return
      if (!entry || !ours.has(entry.component)) return
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
      reportSentFallback(`划词发送卡片的 keyed 渲染器崩溃并退位：${detail}`)
    })
  }, 'multi-selection-comments: chat node supervision')
}

export {
  commentCountLabel,
  composeSubmission,
  ensureEmptyDraftSentinel,
  parseSubmission,
  stripEmptyDraftSentinel,
} from './comment-format.ts'
