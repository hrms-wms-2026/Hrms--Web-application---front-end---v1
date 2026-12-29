import { USER_SCOPED_STORAGE_KEYS, clearUserScopedStorage } from './user-scoped-storage';

describe('clearUserScopedStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('removes every user-scoped key and keeps device preferences', () => {
    for (const key of USER_SCOPED_STORAGE_KEYS) localStorage.setItem(key, 'user data');
    localStorage.setItem('crownus.color.mode', 'dark');

    clearUserScopedStorage();

    for (const key of USER_SCOPED_STORAGE_KEYS) expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem('crownus.color.mode')).toBe('dark');
  });

  it('covers the Quick Search recents and the selected legal entity', () => {
    expect(USER_SCOPED_STORAGE_KEYS).toEqual(
      expect.arrayContaining(['crownus.quick_search_recent', 'crownus.selected_legal_entity_id']),
    );
  });

  it('does not throw when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(() => clearUserScopedStorage()).not.toThrow();
  });
});
