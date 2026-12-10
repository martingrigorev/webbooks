import { FolderPlus, KeyRound, Library, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { LanguageCode } from '../i18n.ts';
import { translations } from '../i18n.ts';
import type { PublicUser } from '../types.ts';
import { formatShortDate } from '../utils/format.ts';

interface UsersViewProps {
  authToken: string | null;
  currentUser: PublicUser;
  onUserCreated?: () => Promise<void>;
  lang: LanguageCode;
}

export function UsersView({ authToken, currentUser, onUserCreated, lang }: UsersViewProps) {
  const t = translations[lang];
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [requireChange, setRequireChange] = useState(true);
  const [sharesAdminLibrary, setSharesAdminLibrary] = useState(false);
  const [creating, setCreating] = useState(false);

  const buildHeaders = useCallback(
    (json = false): Record<string, string> => {
      const h: Record<string, string> = { 'X-Requested-With': 'BooksApp' };
      if (json) h['Content-Type'] = 'application/json';
      if (authToken) h.Authorization = `Bearer ${authToken}`;
      return h;
    },
    [authToken]
  );

  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/users', {
        credentials: 'include',
        headers: buildHeaders(false),
      });
      if (!res.ok) throw new Error('Failed to load users');
      const data = (await res.json()) as { users: PublicUser[] };
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch users');
    } finally {
      setLoading(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({
          username: username.trim(),
          displayName: displayName.trim() || username.trim(),
          role: 'user',
          password,
          mustChangePassword: requireChange,
          sharesAdminLibrary,
        }),
      });
      const data = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not create user');
        return;
      }
      setUsers((prev) => [...prev, data.user!]);
      setUsername('');
      setDisplayName('');
      setPassword('');
      setSharesAdminLibrary(false);
      if (onUserCreated) await onUserCreated();
    } finally {
      setCreating(false);
    }
  };

  const handleForceReset = async (user: PublicUser) => {
    const res = await fetch(`/api/users/${user.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildHeaders(true),
      body: JSON.stringify({ mustChangePassword: !user.mustChangePassword }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { user: PublicUser };
    setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user : u)));
  };

  const handleToggleLibraryShare = async (user: PublicUser) => {
    if (user.role === 'admin') return;
    const res = await fetch(`/api/users/${user.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildHeaders(true),
      body: JSON.stringify({ sharesAdminLibrary: !Boolean(user.sharesAdminLibrary) }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { user: PublicUser };
    setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user : u)));
    if (onUserCreated) await onUserCreated();
  };

  const handleDelete = async (userId: string) => {
    const res = await fetch(`/api/users/${userId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildHeaders(false),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      setError(err.error || 'Delete failed');
      return;
    }
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    if (onUserCreated) await onUserCreated();
  };

  const inputCls =
    'w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text)] placeholder:text-[var(--t-placeholder)]';

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl">
      <div>
        <h2 className="font-display text-xl font-semibold text-[var(--t-text)]">
          {t.users.title}
        </h2>
        <p className="text-xs text-[var(--t-text-muted)] mt-1">{t.users.subtitle}</p>
      </div>

      {/* Add User Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl bg-[var(--t-surface)] border border-[var(--t-border)] p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
              {t.users.username}
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="reader1"
              className={`${inputCls} font-mono`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
              {t.users.displayName}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Reader Name"
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
              {t.users.tempPassword}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.auth.minChars}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--t-text-muted)] mb-1">
              {t.users.role}
            </label>
            <div className="w-full h-9 px-3 rounded-lg bg-[var(--t-surface-alt)] border border-[var(--t-border)] text-sm text-[var(--t-text-secondary)] flex items-center">
              {t.auth.userBadge}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-[var(--t-text-muted)]">
          {t.users.readerOnlyNote}
        </p>

        {/* Library Sharing Choice when creating a Reader account */}
        <div className="space-y-2 pt-1">
          <div className="text-xs font-medium text-[var(--t-text-muted)]">
            {t.users.libraryMode}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSharesAdminLibrary(false)}
              aria-pressed={!sharesAdminLibrary}
              className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                !sharesAdminLibrary
                  ? 'bg-[var(--t-accent)] text-[var(--t-accent-ink)] border-[var(--t-accent)] shadow-xs'
                  : 'bg-[var(--t-surface-alt)] border-[var(--t-border)] text-[var(--t-text)] hover:border-[var(--t-border-hover)]'
              }`}
            >
              <FolderPlus className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-semibold">{t.users.emptyLibrary}</div>
                <div
                  className={`text-[11px] leading-snug ${
                    !sharesAdminLibrary ? 'opacity-85' : 'text-[var(--t-text-muted)]'
                  }`}
                >
                  {t.users.emptyLibraryDesc}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSharesAdminLibrary(true)}
              aria-pressed={sharesAdminLibrary}
              className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                sharesAdminLibrary
                  ? 'bg-[var(--t-accent)] text-[var(--t-accent-ink)] border-[var(--t-accent)] shadow-xs'
                  : 'bg-[var(--t-surface-alt)] border-[var(--t-border)] text-[var(--t-text)] hover:border-[var(--t-border-hover)]'
              }`}
            >
              <Library className="h-4 w-4 mt-0.5 shrink-0" />
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-semibold">{t.users.shareAdminLibrary}</div>
                <div
                  className={`text-[11px] leading-snug ${
                    sharesAdminLibrary ? 'opacity-85' : 'text-[var(--t-text-muted)]'
                  }`}
                >
                  {t.users.shareAdminDesc}
                </div>
              </div>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--t-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={requireChange}
              onChange={(e) => setRequireChange(e.target.checked)}
              className="rounded accent-[var(--t-accent)]"
            />
            {t.users.requireChange}
          </label>

          <button
            type="submit"
            disabled={creating}
            className="h-9 px-4 rounded-lg bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] text-[var(--t-accent-ink)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {t.users.createUser}
          </button>
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </form>

      {/* Users List */}
      <div className="overflow-x-auto rounded-xl border border-[var(--t-border)] bg-[var(--t-surface)]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--t-border)] text-[var(--t-text-muted)]">
              <th className="py-2.5 px-4">{t.users.username}</th>
              <th className="py-2.5 px-3">{t.users.displayName}</th>
              <th className="py-2.5 px-3">{t.users.role}</th>
              <th className="py-2.5 px-3">{t.users.libraryMode}</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 hidden sm:table-cell">Created</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--t-border-subtle)]">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[var(--t-text-muted)]">
                  Loading…
                </td>
              </tr>
            ) : (
              users.map((user) => {
                const isShared = user.role === 'admin' || Boolean(user.sharesAdminLibrary);
                return (
                  <tr key={user.id}>
                    <td className="py-3 px-4 font-mono font-medium text-[var(--t-text)]">
                      {user.username}
                    </td>
                    <td className="py-3 px-3 text-[var(--t-text-secondary)]">
                      {user.displayName}
                    </td>
                    <td className="py-3 px-3 text-[var(--t-text-muted)]">
                      {user.role === 'admin' ? t.auth.adminBadge : t.auth.userBadge}
                    </td>
                    <td className="py-3 px-3">
                      {user.role === 'admin' ? (
                        <span className="text-[var(--t-text-muted)]">{t.users.sharedBadge}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleToggleLibraryShare(user)}
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors ${
                            isShared
                              ? 'bg-[var(--t-surface-alt)] border-[var(--t-border)] text-[var(--t-text)]'
                              : 'border-[var(--t-border)] text-[var(--t-text-muted)] hover:text-[var(--t-text)]'
                          }`}
                        >
                          {isShared ? t.users.sharedBadge : t.users.personalBadge}
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={
                          user.mustChangePassword
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {user.mustChangePassword ? t.users.mustChangeLabel : t.users.activeLabel}
                      </span>
                    </td>
                    <td className="py-3 px-3 hidden sm:table-cell font-mono tabular-nums text-[var(--t-text-muted)]">
                      {formatShortDate(user.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleForceReset(user)}
                        title={t.users.forceReset}
                        className="inline-flex items-center gap-1 text-[var(--t-text-secondary)] hover:underline mr-3"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {t.users.forceReset}
                      </button>
                      {user.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => handleDelete(user.id)}
                          aria-label={`${t.users.delete} ${user.username}`}
                          className="p-1 text-[var(--t-text-muted)] hover:text-red-600 inline-flex items-center"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
