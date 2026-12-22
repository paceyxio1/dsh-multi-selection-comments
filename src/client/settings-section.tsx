/**
 * Settings page for the enable scopes: one switch per surface where selection
 * comments can start. The switch state comes from the Host settings document
 * through the framework-bound `useScopePreferences` hook; each change is one
 * `configForms` write and applies immediately.
 */
import { useState } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { isChinese } from './locale.ts'
import {
  normalizeScopePreferences,
  type ConfigFormSnapshotLike,
  type ScopeKey,
  type ScopePreferences,
} from './preferences.ts'

/** Injected face: the Host form as an observable plus the writer. */
export interface ScopePreferencesInjected {
  hooks: {
    scopePreferences: {
      getSnapshot(): ConfigFormSnapshotLike<Partial<ScopePreferences>>
      subscribe(listener: () => void): () => void
    }
  }
  setScope: (scope: ScopeKey, enabled: boolean) => Promise<boolean>
}

type ScopeSettingsSectionProps = PropsRuntime<'settings.section'> & InjectFace<ScopePreferencesInjected>

const SETTINGS_STYLE = `
.dqt-scope-settings{display:flex;flex-direction:column;gap:12px;box-sizing:border-box;width:100%;min-width:0;padding:8px 0;color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-sans,system-ui,sans-serif)}
.dqt-scope-title{margin:0;font-size:18px;line-height:28px;font-weight:500}
.dqt-scope-intro{margin:0 0 6px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dqt-scope-card{min-width:0;padding:0 16px;border:0.5px solid var(--dsw-alias-settings-card-stroke,#e3e5e8);border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-alias-settings-card-fill,transparent)}
.dqt-scope-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2,#e5e5e5)}
.dqt-scope-row:last-child{border-bottom:none}
.dqt-scope-row-text{min-width:0}
.dqt-scope-row-title{font-size:14px;line-height:20px}
.dqt-scope-row-description{margin-top:4px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dqt-scope-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;background:var(--dsw-alias-border-l3,#c9cbcf);cursor:pointer}
.dqt-scope-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#4d6bfe)}
.dqt-scope-switch:disabled{cursor:default;opacity:.5}
.dqt-scope-switch:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#6b8cff);outline-offset:2px}
.dqt-scope-thumb{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);transition:transform 120ms ease}
.dqt-scope-switch[aria-checked="false"] .dqt-scope-thumb{background:var(--dsw-alias-switch-thumb,#fff)}
.dqt-scope-switch[aria-checked="true"] .dqt-scope-thumb{transform:translateX(16px)}
.dqt-scope-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dqt-scope-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-danger,#d93025)}
`

const ROW_ORDER: readonly ScopeKey[] = ['chat', 'sidebar', 'browser']

const ROW_COPY: Record<ScopeKey, { zh: { title: string; description: string }; en: { title: string; description: string } }> = {
  chat: {
    zh: { title: '对话消息', description: '在 AI 回复中选择文字，为选中的内容添加评论' },
    en: { title: 'Chat messages', description: 'Select text in assistant replies to add a comment on it' },
  },
  sidebar: {
    zh: { title: '侧栏文件', description: '在侧栏的文件预览、变更审阅和文件树中选择文字' },
    en: { title: 'Sidebar files', description: 'Select text in sidebar file previews, change reviews, and the file tree' },
  },
  browser: {
    zh: { title: '侧栏浏览器', description: '在侧栏打开的网页上显示标注按钮，选取页面元素或文字' },
    en: { title: 'Sidebar browser', description: 'Show the annotate button on pages opened in the sidebar to pick elements or text' },
  },
}

/**
 * Render the enable-scope settings page.
 * @param props - framework-bound form hook, scope writer and slot runtime share.
 * @returns the settings page element tree.
 */
export function ScopeSettingsSection({ useScopePreferences, setScope }: ScopeSettingsSectionProps) {
  const snapshot = useScopePreferences((value) => value)
  const [busy, setBusy] = useState<ScopeKey | null>(null)
  const [failed, setFailed] = useState(false)
  const chinese = isChinese()
  const preferences = snapshot.status === 'ready' ? normalizeScopePreferences(snapshot.value) : undefined
  const locked = busy !== null || snapshot.status !== 'ready' || !snapshot.writable
  const change = (scope: ScopeKey, enabled: boolean) => {
    if (locked) return
    setFailed(false)
    setBusy(scope)
    void setScope(scope, enabled).then((accepted) => {
      if (!accepted) setFailed(true)
    }, () => {
      setFailed(true)
    }).finally(() => {
      setBusy(null)
    })
  }
  return (
    <div className="dqt-scope-settings">
      <style>{SETTINGS_STYLE}</style>
      <h2 className="dqt-scope-title">{chinese ? '划词评论' : 'Selection comments'}</h2>
      <p className="dqt-scope-intro">
        {chinese
          ? '选择在哪些区域启用划词评论。关闭某个区域后，在该处选中文字不再弹出标注框；已发送消息里的引用胶囊仍会保留。'
          : 'Choose where selection comments are available. When a scope is off, selecting text there no longer opens the comment box; chips in already-sent messages stay visible.'}
      </p>
      <div className="dqt-scope-card">
        {ROW_ORDER.map((scope) => {
          const copy = ROW_COPY[scope][chinese ? 'zh' : 'en']
          const checked = preferences !== undefined ? preferences[scope] : true
          return (
            <div className="dqt-scope-row" key={scope}>
              <div className="dqt-scope-row-text">
                <div className="dqt-scope-row-title">{copy.title}</div>
                <div className="dqt-scope-row-description">{copy.description}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={copy.title}
                disabled={locked}
                className="dqt-scope-switch"
                onClick={() => { change(scope, !checked) }}
              >
                <span className="dqt-scope-thumb" />
              </button>
            </div>
          )
        })}
      </div>
      {failed ? (
        <div className="dqt-scope-error" role="alert">
          {chinese ? '保存失败，请重试。' : 'Could not save the change. Please try again.'}
        </div>
      ) : null}
      {snapshot.status === 'loading' ? (
        <div className="dqt-scope-note" role="status">{chinese ? '正在读取设置…' : 'Loading settings…'}</div>
      ) : null}
      {snapshot.status === 'unavailable' ? (
        <div className="dqt-scope-note" role="status">
          {chinese ? '当前环境未提供此设置，所有区域保持启用。' : 'This deployment does not serve these settings; every scope stays enabled.'}
        </div>
      ) : null}
      {snapshot.status === 'ready' && !snapshot.writable ? (
        <div className="dqt-scope-note" role="status">
          {chinese ? '当前配置为只读，无法修改。' : 'These settings are read-only in this profile.'}
        </div>
      ) : null}
    </div>
  )
}
