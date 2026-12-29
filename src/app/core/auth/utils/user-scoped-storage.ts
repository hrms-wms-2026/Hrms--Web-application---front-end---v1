/**
 * localStorage keys that hold data about the signed-in user or their workspace. They must not outlive the
 * session: on a shared computer the next person would see them. Logout removes them.
 *
 * Device preferences (theme, colour mode, sidebar state, column layout) are not listed: they belong to the
 * browser, not the user. When you add a user-specific key, add it here (scripts/check-storage.mjs flags new
 * storage usage for review, and e2e/storage-security.spec.ts checks logout).
 */
export const USER_SCOPED_STORAGE_KEYS: readonly string[] = [
  /** Quick Search recent picks, which include people's ids (QuickSearchService). */
  'crownus.quick_search_recent',
  /** Selected legal entity of the workspace (LegalEntityStore, SELECTED_LEGAL_ENTITY_STORAGE_KEY). */
  'crownus.selected_legal_entity_id',
];

/** Removes every user-scoped key. Storage being unavailable (private mode, blocked) is ignored. */
export function clearUserScopedStorage(): void {
  for (const key of USER_SCOPED_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage unavailable: nothing was stored, nothing to clear.
    }
  }
}
