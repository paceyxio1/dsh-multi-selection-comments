/**
 * Host half of the selection-comments plugin. It renders nothing: the entry
 * only declares live enable-scope fields that the browser half edits through
 * `configForms`.
 */
import z from '@deepseek-ai/schemastery'
import type { Context } from '@deepseek-ai/cordis'

export const name = 'multi-selection-comments'

/** Enable-scope switches read in the settings page of the browser half. */
export const Config = z.object({
  chat: z.boolean().default(true).volatile(),
  sidebar: z.boolean().default(true).volatile(),
  browser: z.boolean().default(true).volatile(),
})

/** Host-side settings presentation policy owned by the Host settings service. */
interface SettingsPolicyLike {
  configure(presentation: { auto?: boolean }, owner: unknown): () => void
}

export function apply(ctx: Context): void {
  // The browser half ships its own settings page; keep the auto-generated
  // schema form from duplicating the namespace on the Plugins page.
  ctx.inject(['settings'], (child) => {
    const settings = (child as unknown as { settings?: SettingsPolicyLike }).settings
    if (settings === undefined || typeof settings.configure !== 'function') return
    child.effect(() => settings.configure({ auto: false }, ctx.fiber), 'multi-selection-comments: settings presentation')
  })
}
