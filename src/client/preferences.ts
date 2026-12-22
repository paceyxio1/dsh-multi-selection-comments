/**
 * Enable-scope preferences persisted in the Host settings document.
 *
 * The Host entry id is the settings namespace. Every field is a volatile
 * boolean, so edits apply live without restarting the plugin.
 */

export const SETTINGS_NAMESPACE = 'multi-selection-comments'

export const SCOPE_KEYS = ['chat', 'sidebar', 'browser'] as const

export type ScopeKey = (typeof SCOPE_KEYS)[number]

export type ScopePreferences = Record<ScopeKey, boolean>

export const DEFAULT_SCOPE_PREFERENCES: Readonly<ScopePreferences> = {
  chat: true,
  sidebar: true,
  browser: true,
}

/** Minimal slice of the DSH 0.3 client config form used by this plugin. */
export interface ConfigFormSnapshotLike<T> {
  status: 'loading' | 'ready' | 'unavailable'
  value: T | undefined
  writable: boolean
}

/** Minimal slice of the shared Host-entry form provided by ctx.configForms. */
export interface ConfigFormLike<T> {
  getSnapshot(): ConfigFormSnapshotLike<T>
  subscribe(listener: () => void): () => void
  set(field: string, value: unknown): Promise<boolean>
}

/** Minimal slice of the DSH 0.3 `configForms` client service. */
export interface ConfigFormsLike {
  get<T>(entryId: string): ConfigFormLike<T>
  whileServed?(namespaces: readonly string[], register: (served: ReadonlySet<string>) => () => void): () => void
}

/** Coerce a stored section into complete, boolean-only scope preferences. */
export function normalizeScopePreferences(value: unknown): ScopePreferences {
  const record = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}
  const preferences: ScopePreferences = { ...DEFAULT_SCOPE_PREFERENCES }
  for (const key of SCOPE_KEYS) {
    const field = record[key]
    if (typeof field === 'boolean') preferences[key] = field
  }
  return preferences
}

/**
 * Effective preferences for the DOM surfaces. Until the Host answers with a
 * ready section (or when an older Host does not serve it) every scope stays
 * enabled so the plugin keeps its original behavior.
 */
export function scopePreferencesFromSnapshot(snapshot: ConfigFormSnapshotLike<unknown>): ScopePreferences {
  return snapshot.status === 'ready' ? normalizeScopePreferences(snapshot.value) : { ...DEFAULT_SCOPE_PREFERENCES }
}
