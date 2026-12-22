import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const source = readFileSync(join(process.cwd(), 'src/client/comment-format.ts'), 'utf8')
const clientSource = readFileSync(join(process.cwd(), 'src/client/index.tsx'), 'utf8')
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const module = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)

const sessionSource = readFileSync(join(process.cwd(), 'src/client/current-session.ts'), 'utf8')
const sessionJs = ts.transpileModule(sessionSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const { currentSessionId } = await import(`data:text/javascript;base64,${Buffer.from(sessionJs).toString('base64')}`)
const legacy = { reflect: { get: () => undefined }, sessions: { list: { getSnapshot: () => ({ current: 'old-session' }) } } }
assert.equal(currentSessionId(legacy), 'old-session')
let selected = 'new-session'
const modern = new Proxy({ ...legacy, reflect: { get: (name) => {
  assert.equal(name, 'uiSession')
  return { adapter: { current: { getSnapshot: () => ({ key: selected }) } } }
} } }, { get(target, key) {
  if (key === 'uiSession') throw new Error('cannot get property "uiSession" without inject')
  return Reflect.get(target, key)
} })
assert.equal(currentSessionId(modern), 'new-session')
selected = 'switched-session'
assert.equal(currentSessionId(modern), 'switched-session')
selected = undefined
assert.equal(currentSessionId(modern), undefined)
assert.equal(currentSessionId({ reflect: legacy.reflect, sessions: { list: { getSnapshot: () => ({}) } } }), undefined)

const comments = [
  { id: '1', selectedText: '包含独立的 []', userComment: '要求1' },
  { id: '2', selectedText: '安装脚本', userComment: '要求2' },
]
const composed = module.composeSubmission('这是主对话', comments)
assert.match(composed, /<selection_comments>/)
assert.match(composed, /<selected_text>包含独立的 \[\]<\/selected_text>/)
assert.match(composed, /<user_comment>要求2<\/user_comment>/)
assert.ok(composed.endsWith('这是主对话'))
assert.equal(module.composeSubmission('main', []), 'main')
assert.match(module.composeSubmission('', [{ id: 'x', selectedText: '<tag>', userComment: 'a & b' }]), /&lt;tag&gt;[\s\S]*a &amp; b/)
assert.equal(module.commentCountLabel(1, true), '1 条选中内容')
assert.equal(module.commentCountLabel(1, false), '1 comment')
assert.equal(module.commentCountLabel(2, false), '2 comments')
assert.deepEqual(module.parseSubmission(composed), {
  comments: [
    { id: 'sent-1', selectedText: '包含独立的 []', userComment: '要求1' },
    { id: 'sent-2', selectedText: '安装脚本', userComment: '要求2' },
  ],
  body: '这是主对话',
})
assert.equal(module.parseSubmission('普通消息'), null)
const escaped = module.composeSubmission('body', [{ id: 'x', selectedText: '<tag>', userComment: 'a & b' }])
assert.equal(module.parseSubmission(escaped).comments[0].selectedText, '<tag>')
assert.equal(module.parseSubmission(escaped).comments[0].userComment, 'a & b')
const activatedEmptyDraft = module.ensureEmptyDraftSentinel('')
assert.equal(module.EMPTY_DRAFT_SENTINEL.length, 1)
assert.notEqual(activatedEmptyDraft.trim(), '')
assert.equal(module.stripEmptyDraftSentinel(activatedEmptyDraft), '')
assert.equal(module.stripEmptyDraftSentinel(module.ensureEmptyDraftSentinel('正文')), '正文')
assert.equal(module.ensureEmptyDraftSentinel(activatedEmptyDraft), activatedEmptyDraft)
const commentOnlySubmission = module.composeSubmission(module.stripEmptyDraftSentinel(activatedEmptyDraft), comments)
assert.equal(commentOnlySubmission.includes(module.EMPTY_DRAFT_SENTINEL), false)
assert.equal(module.parseSubmission(commentOnlySubmission).body, '')
const optionalRequirement = module.composeSubmission('', [{ id: 'optional', selectedText: '只引用这段', userComment: '' }])
assert.match(optionalRequirement, /<user_comment><\/user_comment>/)
assert.deepEqual(module.parseSubmission(optionalRequirement).comments[0], {
  id: 'sent-1',
  selectedText: '只引用这段',
  userComment: '',
})

// Sidebar quotes carry the file they came from; transcript quotes stay unchanged.
const sourced = module.composeSubmission('', [
  { id: 'src', selectedText: 'const a = 1', userComment: '这里为什么改', source: '~/proj/src/a.ts' },
])
assert.match(sourced, /<source>~\/proj\/src\/a\.ts<\/source>/)
assert.deepEqual(module.parseSubmission(sourced).comments[0], {
  id: 'sent-1',
  selectedText: 'const a = 1',
  userComment: '这里为什么改',
  source: '~/proj/src/a.ts',
})
assert.doesNotMatch(module.composeSubmission('', comments), /<source>/)
assert.equal(Object.hasOwn(module.parseSubmission(composed).comments[0], 'source'), false)
assert.equal(module.parseSubmission(module.composeSubmission('', [
  { id: 'x', selectedText: 'a & b', userComment: '', source: 'C:\\a&b\\c.ts' },
])).comments[0].source, 'C:\\a&b\\c.ts')

// The sidebar gate must cover the right Sidebar's previews, change review and file tree.
assert.match(clientSource, /const SIDEBAR_TEXT_SELECTOR = \[/)
for (const marker of [
  'data-document-preview',
  'data-textpreview-body',
  'data-document-markdown',
  'data-code-preview',
  'data-html-preview',
  'data-image-preview',
  'data-files-body',
  'data-changes-review',
  'data-review-view',
  'data-diff-line',
]) {
  assert.ok(clientSource.includes(`'[${marker}]'`), `sidebar selector is missing ${marker}`)
}
assert.match(clientSource, /data-textpreview-path/)
assert.match(clientSource, /data-files-path/)
assert.match(clientSource, /data-review-file/)
assert.match(clientSource, /addPendingComment\(target, text, input\.value, source\)/)
assert.match(clientSource, /\(currentSessionId\(ctx\) as SessionId \| undefined\) \?\? sessionId/)
assert.match(clientSource, /show\(context\.text, context\.rect, context\.scope, context\.source\)/)
assert.match(clientSource, /\.dqt-popup-source\{/)
assert.match(clientSource, /\.dqt-detail-source\{/)

// DSH 0.2's composer is a Lexical contenteditable, and both Enter and the
// primary Send button route through the package-internal keyboard facade
// rather than inputActions.submit. The compose therefore has to be
// intercepted in the capture phase, and the old textarea assumption is gone.
assert.match(clientSource, /document\.addEventListener\('keydown', onKeyDown, true\)/)
assert.match(clientSource, /document\.addEventListener\('click', onClick, true\)/)
assert.match(clientSource, /document\.removeEventListener\('click', onClick, true\)/)
assert.match(clientSource, /Array\.from\(button\.classList\)\.some\(\(name\) => name\.endsWith\('_primary'\)\)/)
assert.match(clientSource, /target\.closest\('\[data-composer-card\]'\)/)
assert.doesNotMatch(clientSource, /instanceof HTMLTextAreaElement/)
// The compose is one-shot, and the sentinel sweep must never eat an envelope.
assert.match(clientSource, /if \(preparedRef\.current\) return false/)
assert.match(clientSource, /preparedRef\.current = true/)
assert.match(clientSource, /hasSentinel && !input\.draft\.includes\(START_MARKER\)/)
assert.equal(module.START_MARKER, '<selection_comments>')
assert.match(module.composeSubmission('', [{ id: 'a', selectedText: 'x', userComment: 'y' }]),
  new RegExp(`^${module.START_MARKER}`))

// Every menu-filled surface must force an opaque background. DSH resolves
// --dsw-specific-menu to --dsw-menu-surface-fill (#f8f9fa94, ~58% opaque) and
// pairs that translucent fill with a backdrop blur these panels do not have,
// so inheriting it raw makes the text behind them bleed through.
const opaqueMenuFill = /background:#fff;background:rgb\(from var\(--dsw-specific-menu,#fff\) r g b \/ 1\)/g
assert.equal((clientSource.match(opaqueMenuFill) ?? []).length, 4,
  'the popup, the pending details panel, the sent card and the body-level fallback layer must all force an opaque background')
assert.match(clientSource, /\.dqt-details\{[^}]*background:#fff;background:rgb\(/)
assert.match(clientSource, /\.dqt-sent-card\{[^}]*background:#fff;background:rgb\(/)
assert.doesNotMatch(clientSource, /border-radius:15px;background:var\(--dsw-specific-menu/)

assert.match(clientSource, /key: 'user',[\s\S]*?priority: -100/)
assert.match(clientSource, /key: 'steering',[\s\S]*?priority: -100/)
// A crashed keyed renderer abdicates the seat back to the built-in one, which
// prints the raw XML envelope — the renderer must be crash-proof and a DOM
// fallback must repair any envelope that still leaks into a sent row.
assert.match(clientSource, /const blocks = Array\.isArray\(content\) \? content : \[\]/)
assert.match(clientSource, /node\?\.data\?\.content/)
assert.match(clientSource, /function installSentEnvelopeFallback/)
assert.match(clientSource, /ctx\.effect\(\(\) => installSentEnvelopeFallback\(\)/)
assert.match(clientSource, /\[data-chat-flow-kind="user"\], \[data-chat-flow-kind="steering"\]/)
assert.match(clientSource, /onEntryError/)
assert.match(clientSource, /dqt-hover-bridge" onMouseEnter/)
assert.match(clientSource, /dqt-pending-annotations dqt-hover-bridge" onMouseEnter/)
assert.doesNotMatch(clientSource, /className="dqt-sent-chip"[^>]*onClick/)
assert.match(clientSource, /\.dqt-sent-card\{position:absolute/)
assert.doesNotMatch(clientSource, /className="dqt-chip-main"[^>]*onClick/)
assert.match(clientSource, /\.dqt-pending-annotations\{position:relative/)
assert.match(clientSource, /const hideDetailsSoon = useCallback/)
// React hooks rules: the empty-composer early return must sit AFTER every hook
// in the dock, or the first pending comment crashes the dock ("rendered more
// hooks") and abdicates the seat — the chip then never appears.
assert.match(clientSource, /const dockRootRef = useRef<HTMLDivElement \| null>\(null\)[\s\S]*?if \(comments\.length === 0\) return null/)
assert.doesNotMatch(clientSource, /if \(comments\.length === 0\) return null[\s\S]*?useRef\(/)
// Hover details must survive the trip from the chip up to the card: an invisible
// bridge strip closes the 8px positioning gap, and the hide delay tolerates
// diagonal paths and scrollbar drags that briefly slip off the card.
assert.match(clientSource, /setTimeout\(\(\) => \{[\s\S]*?\}, 250\)/)
assert.match(clientSource, /\.dqt-hover-bridge::after\{content:'';position:absolute;left:-6px;right:-6px;top:-10px;height:12px;pointer-events:none\}/)
assert.match(clientSource, /\.dqt-hover-bridge:hover::after\{pointer-events:auto\}/)
// The fallback card must live under document.body (message rows are React-
// managed and hover-driven re-renders used to rip the card out from under the
// pointer), share a grace timer across the chip and the card, and re-assert
// visibility through the pointerover keep-alive.
assert.match(clientSource, /\.dqt-sent-card-layer\{position:fixed;z-index:2147483000/)
assert.match(clientSource, /function showSentCardLayer/)
assert.match(clientSource, /document\.body\.appendChild\(layer\)/)
assert.match(clientSource, /chip\.addEventListener\('mouseleave', hideSentCardSoon\)/)
assert.match(clientSource, /layer\.addEventListener\('mouseenter', cancelSentCardHide\)/)
assert.match(clientSource, /relatedTarget instanceof Node && event\.currentTarget\.contains\(event\.relatedTarget\)/)
assert.match(clientSource, /addEventListener\('pointerover', onPointerOver, true\)/)
assert.match(clientSource, /root\.dispatchEvent\(new CustomEvent\(HOVER_KEEP_EVENT\)\)/)
assert.match(clientSource, /dqt-pending-annotations dqt-hover-bridge/)
assert.match(clientSource, /dqt-sent-annotations dqt-hover-bridge/)
assert.match(clientSource, /'dqt-sent-annotations dqt-hover-bridge'/)
assert.match(clientSource, /dqt-details"[^>]*onMouseEnter=\{showDetails\}/)

// Sidebar browser annotation. The guest script is embedded with String.raw, so
// the test also guards the two characters that would end the template early.
const browserSource = readFileSync(join(process.cwd(), 'src/client/browser-annotator.ts'), 'utf8')
assert.match(browserSource, /export const BROWSER_ANNOTATION_MARKER = '__DSH_ANNOT__'/)
assert.match(browserSource, /const ANNOTATOR_SOURCE = String\.raw`/)
assert.match(browserSource, /const FRAME_SELECTOR = '\[data-sidebar-browser-frame\]'/)
assert.match(browserSource, /const ADDRESS_SELECTOR = '\[class\*="_addressBox"\]'/)
assert.match(browserSource, /executeJavaScript/)
assert.match(browserSource, /addEventListener\('console-message', onConsole\)/)
assert.match(browserSource, /addEventListener\('dom-ready'/)
assert.match(browserSource, /new MutationObserver\(schedule\)/)
assert.match(browserSource, /insertAdjacentElement\('afterend', button\)/)
// The injected picker must cover both element picking and text selection.
assert.match(browserSource, /function elementPayload/)
assert.match(browserSource, /function textPayload/)
assert.match(browserSource, /function selectorFor/)
assert.match(browserSource, /function outline/)
assert.match(browserSource, /adoptedStyleSheets/)
// The chrome button is an icon (a chat bubble), not a word: the English label
// was too wide for the address-bar row.
assert.match(browserSource, /const ANNOTATE_ICON = \[/)
assert.match(browserSource, /state\.button\.innerHTML = ANNOTATE_ICON/)
assert.doesNotMatch(browserSource, /state\.button\.textContent = label/)
assert.match(browserSource, /\.\$\{BUTTON_CLASS\}\[aria-pressed="true"\]/)
const guestStart = 'const ANNOTATOR_SOURCE = String.raw`'
const guestBody = browserSource.slice(
  browserSource.indexOf(guestStart) + guestStart.length,
  browserSource.indexOf('})();`'),
)
assert.ok(guestBody.length > 1000, 'the injected guest script must be embedded in full')
assert.ok(!guestBody.includes('\u0060'), 'the guest script must not contain a backtick')
assert.ok(!guestBody.includes('${'), 'the guest script must not contain a template placeholder')

// Shared locale helper, and the dock wiring that feeds page annotations into
// the same pending list as transcript quotes.
const localeSource = readFileSync(join(process.cwd(), 'src/client/locale.ts'), 'utf8')
assert.match(localeSource, /export function isChinese\(\): boolean/)
assert.match(localeSource, /document\.documentElement\.lang/)
assert.match(clientSource, /import \{ isChinese \} from '\.\/locale\.ts'/)
assert.doesNotMatch(clientSource, /function isChinese\(\): boolean \{/)
assert.match(clientSource, /installBrowserAnnotator\(/)
assert.match(clientSource, /addPendingComment\(sessionId as SessionId, selectedText, userComment, source\)/)

// Enable-scope settings: Host Config carries three live booleans, the browser
// half reads them through ctx.configForms, gates both selection surfaces, and
// registers its own settings page under `settings.section`.
const preferencesSource = readFileSync(join(process.cwd(), 'src/client/preferences.ts'), 'utf8')
const preferencesJs = ts.transpileModule(preferencesSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const preferences = await import(`data:text/javascript;base64,${Buffer.from(preferencesJs).toString('base64')}`)
assert.equal(preferences.SETTINGS_NAMESPACE, 'multi-selection-comments')
assert.deepEqual([...preferences.SCOPE_KEYS], ['chat', 'sidebar', 'browser'])
assert.deepEqual(preferences.DEFAULT_SCOPE_PREFERENCES, { chat: true, sidebar: true, browser: true })
assert.deepEqual(preferences.normalizeScopePreferences({ chat: false, extra: 'ignored' }), { chat: false, sidebar: true, browser: true })
assert.deepEqual(preferences.normalizeScopePreferences(null), { chat: true, sidebar: true, browser: true })
assert.deepEqual(preferences.normalizeScopePreferences({ chat: 'yes', sidebar: 0, browser: false }), { chat: true, sidebar: true, browser: false })
assert.deepEqual(preferences.scopePreferencesFromSnapshot({ status: 'loading', value: { chat: false }, writable: true }), { chat: true, sidebar: true, browser: true })
assert.deepEqual(preferences.scopePreferencesFromSnapshot({ status: 'unavailable', value: { chat: false }, writable: true }), { chat: true, sidebar: true, browser: true })
assert.deepEqual(preferences.scopePreferencesFromSnapshot({ status: 'ready', value: { chat: false, browser: false }, writable: true }), { chat: false, sidebar: true, browser: false })

// Host half: validate the real Config schema built from the installed
// schemastery so a missing `.volatile()` or default cannot slip through.
const serverSource = readFileSync(join(process.cwd(), 'src/server/index.ts'), 'utf8')
const { createRequire } = await import('node:module')
const requireFromTest = createRequire(import.meta.url)
const serverJs = ts.transpileModule(serverSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText
const serverModule = { exports: {} }
new Function('require', 'module', 'exports', serverJs)(requireFromTest, serverModule, serverModule.exports)
const { Config } = serverModule.exports
const configJson = Config.toJSON()
const configText = JSON.stringify(configJson)
assert.match(configText, /"volatile":true/)
const rootRef = configJson.refs[String(configJson.uid)]
for (const fieldName of ['chat', 'sidebar', 'browser']) {
  const ref = configJson.refs[String(rootRef.dict[fieldName])]
  assert.equal(ref.type, 'boolean', `${fieldName} must be a boolean`)
  assert.equal(ref.meta.default, true, `${fieldName} must default to enabled`)
  assert.equal(ref.meta.volatile, true, `${fieldName} must be live-editable`)
}
const resolvedDefaults = Config({})
assert.equal(resolvedDefaults.chat.get(), true)
assert.equal(resolvedDefaults.sidebar.get(), true)
assert.equal(resolvedDefaults.browser.get(), true)
assert.equal(Config({ chat: false, browser: false }).chat.get(), false)
assert.equal(Config({ chat: false, browser: false }).sidebar.get(), true)
assert.match(serverSource, /export const Config = z\.object\(/)
assert.match(serverSource, /ctx\.inject\(\['settings'\]/)
assert.match(serverSource, /settings\.configure\(\{ auto: false \}, ctx\.fiber\)/)

assert.match(clientSource, /ctx\.inject\(\['configForms'\]/)
assert.match(clientSource, /SETTINGS_NAMESPACE/)
assert.match(clientSource, /scopePreferencesFromSnapshot\(form\.getSnapshot\(\)\)/)
assert.match(clientSource, /form\.subscribe\(syncPreferences\)/)
assert.match(clientSource, /activeScopePreferences = \{ \.\.\.DEFAULT_SCOPE_PREFERENCES \}/)
assert.match(clientSource, /scopeEnabled\('browser'\)/)
assert.match(clientSource, /if \(context && enabled\(context\.scope\)\) show\(context\.text, context\.rect, context\.scope, context\.source\)/)
assert.match(clientSource, /if \(popup !== null && popupScope !== null && !enabled\(popupScope\)\) dismiss\(\)/)
assert.match(clientSource, /name: 'settings\.section'/)
assert.match(clientSource, /id: 'multi-selection-comments'/)
assert.match(clientSource, /hooks: \{ scopePreferences: form \}/)
assert.match(clientSource, /setScope: \(scope: ScopeKey, enabled: boolean\) => form\.set\(scope, enabled\)/)
// Scope gating only suppresses where a comment can start; sent-message chips
// stay unconditional so already-sent envelopes never leak as raw XML again.
assert.match(clientSource, /ctx\.effect\(\(\) => installSentEnvelopeFallback\(\)/)

const settingsSource = readFileSync(join(process.cwd(), 'src/client/settings-section.tsx'), 'utf8')
assert.match(settingsSource, /export function ScopeSettingsSection/)
assert.match(settingsSource, /role="switch"/)
assert.match(settingsSource, /aria-checked=\{checked\}/)
assert.match(settingsSource, /disabled=\{locked\}/)
assert.match(settingsSource, /setScope\(scope, enabled\)\.then/)
assert.match(settingsSource, /role="alert"/)
for (const title of ['对话消息', '侧栏文件', '侧栏浏览器']) {
  assert.ok(settingsSource.includes(title), `settings copy is missing ${title}`)
}
assert.match(settingsSource, /\.dqt-scope-switch\[aria-checked="true"\]/)
assert.match(settingsSource, /var\(--dsw-alias-brand-primary/)
assert.match(settingsSource, /type ConfigFormSnapshotLike/)

// Browser annotator: the toolbar button follows the scope live and the guest
// picker is turned off when the scope goes away.
assert.match(browserSource, /isEnabled: \(\) => boolean = \(\) => true/)
assert.match(browserSource, /if \(!isEnabled\(\)\) return/)
assert.match(browserSource, /if \(state\.enabled\) \{\s*\n\s*state\.enabled = false/)
assert.match(browserSource, /state\.button\.remove\(\)/)
assert.match(browserSource, /refresh: scan/)
assert.match(browserSource, /dispose: \(\) => \{/)
assert.doesNotMatch(browserSource, /^\s*return \(\) => \{\s*\n\s*disposed = true/m)
console.log('selection comment formatting tests passed')
