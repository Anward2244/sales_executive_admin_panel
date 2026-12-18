import { useState, useMemo } from 'react';
import {
  FiShield,
  FiSearch,
  FiCheck,
  FiRotateCcw,
  FiLoader,
  FiAlertCircle,
  FiCheckSquare,
  FiSquare,
  FiX
} from 'react-icons/fi';
import { updateUserPermissionsApi } from '@/api/axios';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';

const getInitialUserPermissions = (user, roleDefaults = {}) => {
  if (!user) return [];
  if (Array.isArray(user.permissions)) {
    return Array.from(new Set(user.permissions));
  }
  const roleKey = String(user.role || '').toUpperCase();
  if (Array.isArray(roleDefaults[roleKey])) {
    return Array.from(new Set(roleDefaults[roleKey]));
  }
  return [];
};

const arraysEqualAsSets = (a = [], b = []) => {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
};

const UserPermissionsEditorInner = ({ user, catalog, onSaved }) => {
  const { toast } = useToast();
  const { user: currentUser, updateUser } = useAuth() || {};
  const catalogPermissions = useMemo(() => catalog?.permissions || [], [catalog]);
  const roleDefaults = useMemo(() => catalog?.roleDefaults || {}, [catalog]);

  const roleKey = String(user?.role || '').toUpperCase();
  const roleDefaultPerms = useMemo(() => roleDefaults[roleKey] || [], [roleDefaults, roleKey]);
  const savedPerms = useMemo(() => getInitialUserPermissions(user, roleDefaults), [user, roleDefaults]);

  const [draftPermissions, setDraftPermissions] = useState(() => savedPerms);
  const [permSearch, setPermSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const draftSet = useMemo(() => new Set(draftPermissions), [draftPermissions]);
  const hasUnsavedChanges = useMemo(
    () => !arraysEqualAsSets(draftPermissions, savedPerms),
    [draftPermissions, savedPerms]
  );
  const matchesRoleDefault = useMemo(
    () => arraysEqualAsSets(draftPermissions, roleDefaultPerms),
    [draftPermissions, roleDefaultPerms]
  );

  // Group permissions by catalog group
  const groupedPermissions = useMemo(() => {
    const term = permSearch.toLowerCase().trim();
    const map = new Map();

    catalogPermissions.forEach((perm) => {
      if (term) {
        const hay = `${perm.key || ''} ${perm.label || ''} ${perm.group || ''} ${perm.description || ''}`.toLowerCase();
        if (!hay.includes(term)) return;
      }
      const groupName = perm.group || 'General';
      if (!map.has(groupName)) {
        map.set(groupName, []);
      }
      map.get(groupName).push(perm);
    });

    return Array.from(map.entries());
  }, [catalogPermissions, permSearch]);

  const togglePermission = (key) => {
    setSaveError('');
    setDraftPermissions((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const toggleGroupPermissions = (permsInGroup) => {
    setSaveError('');
    const groupKeys = permsInGroup.map((p) => p.key);
    const allChecked = groupKeys.every((k) => draftSet.has(k));
    setDraftPermissions((prev) => {
      if (allChecked) {
        return prev.filter((k) => !groupKeys.includes(k));
      }
      const next = new Set(prev);
      groupKeys.forEach((k) => next.add(k));
      return Array.from(next);
    });
  };

  const handleApplyRoleDefault = () => {
    setSaveError('');
    setDraftPermissions(Array.from(new Set(roleDefaultPerms)));
  };

  const handleSelectAll = () => {
    setSaveError('');
    setDraftPermissions(catalogPermissions.map((p) => p.key));
  };

  const handleClearAll = () => {
    setSaveError('');
    setDraftPermissions([]);
  };

  const handleReset = () => {
    setSaveError('');
    setDraftPermissions(savedPerms);
  };

  const handleSave = async () => {
    if (!user?._id) return;
    setSaving(true);
    setSaveError('');
    try {
      const response = await updateUserPermissionsApi(user._id, draftPermissions);
      const updatedUser = response.data?.data || response.data || {};
      const finalPermissions = Array.isArray(updatedUser.permissions)
        ? updatedUser.permissions
        : draftPermissions;

      toast?.success(response.data?.message || 'User permissions updated successfully!');
      const currentUserId = String(currentUser?._id || currentUser?.id || '');
      if (currentUserId && currentUserId === String(user._id)) {
        updateUser?.({ permissions: finalPermissions });
      }
      onSaved?.(user._id, finalPermissions, updatedUser);
    } catch (err) {
      console.error('Update user permissions error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to update user permissions.';
      setSaveError(msg);
      toast?.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.name || user?.email || 'User';

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
              <FiShield size={16} />
            </span>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                Access Permissions • {userName}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  {draftPermissions.length} / {catalogPermissions.length} enabled
                </span>
                <span>•</span>
                <span className={matchesRoleDefault ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                  {matchesRoleDefault ? `Matches ${roleKey || 'Role'} default` : `Customized from ${roleKey || 'Role'} default`}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {Array.isArray(roleDefaults[roleKey]) && (
              <button
                type="button"
                onClick={handleApplyRoleDefault}
                disabled={saving || matchesRoleDefault}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                title={`Reset to default permissions for ${roleKey}`}
              >
                Apply {roleKey.replace(/_/g, ' ')} Default ({roleDefaultPerms.length})
              </button>
            )}
            <button
              type="button"
              onClick={handleSelectAll}
              disabled={saving || draftPermissions.length === catalogPermissions.length}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 transition-colors cursor-pointer disabled:opacity-45"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              disabled={saving || draftPermissions.length === 0}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 transition-colors cursor-pointer disabled:opacity-45"
            >
              Clear All
            </button>
          </div>
        </div>

        {/* Search Filter */}
        <div className="relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
          <input
            type="text"
            value={permSearch}
            onChange={(e) => setPermSearch(e.target.value)}
            placeholder="Filter permissions by name, key, or group..."
            className="w-full pl-8 pr-8 py-2 bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          {permSearch && (
            <button
              type="button"
              onClick={() => setPermSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <FiX size={13} />
            </button>
          )}
        </div>
      </div>

      {saveError && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-2">
          <FiAlertCircle className="shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Permission Groups */}
      {groupedPermissions.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
          No permissions matched "{permSearch}".
        </div>
      ) : (
        <div className="space-y-3">
          {groupedPermissions.map(([groupName, perms]) => {
            const enabledInGroup = perms.filter((p) => draftSet.has(p.key)).length;
            const allGroupChecked = perms.length > 0 && enabledInGroup === perms.length;

            return (
              <div
                key={groupName}
                className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-slate-900/50 overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-slate-100/80 dark:bg-white/[0.04] border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                      {groupName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                      {enabledInGroup} / {perms.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGroupPermissions(perms)}
                    disabled={saving}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {allGroupChecked ? <FiSquare size={12} /> : <FiCheckSquare size={12} />}
                    <span>{allGroupChecked ? 'Uncheck Group' : 'Select Group'}</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-200/60 dark:divide-white/5">
                  {perms.map((perm) => {
                    const isChecked = draftSet.has(perm.key);
                    const isDefaultForRole = roleDefaultPerms.includes(perm.key);

                    return (
                      <label
                        key={perm.key}
                        className={`flex items-start gap-3 p-3.5 cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-indigo-500/[0.04] dark:bg-indigo-500/[0.08]'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => togglePermission(perm.key)}
                          disabled={saving}
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {perm.label}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              {perm.key}
                            </span>
                            {isDefaultForRole && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[9px] font-bold uppercase">
                                Role Default
                              </span>
                            )}
                          </div>
                          {perm.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                              {perm.description}
                            </p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Save Action Footer */}
      <div className="sticky bottom-0 z-10 p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-white/10 shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs">
          {hasUnsavedChanges ? (
            <span className="font-bold text-amber-600 dark:text-amber-400">
              Unsaved permission changes ready to apply
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              Permissions are up to date
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              <FiRotateCcw size={12} />
              <span>Discard</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !hasUnsavedChanges}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {saving ? <FiLoader className="animate-spin text-xs" /> : <FiCheck size={13} />}
            <span>{saving ? 'Saving...' : 'Save Permissions'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const UserPermissionsEditor = ({ user, catalog, loadingCatalog, onSaved }) => {
  if (loadingCatalog) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-500/5 rounded-2xl border border-indigo-500/20">
        <FiLoader className="animate-spin text-base" />
        <span>Loading permissions catalog...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="p-10 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
        Select a user to inspect and update permissions.
      </div>
    );
  }

  if (!catalog || !Array.isArray(catalog.permissions) || catalog.permissions.length === 0) {
    return (
      <div className="p-8 text-center rounded-2xl border border-rose-200 dark:border-rose-500/20 bg-rose-500/5 text-xs text-rose-600 dark:text-rose-400">
        Permissions catalog is unavailable. Please refresh and try again.
      </div>
    );
  }

  const permsSignature = Array.isArray(user.permissions) ? user.permissions.join(',') : 'default';

  return (
    <UserPermissionsEditorInner
      key={`${user._id}:${user.role || ''}:${permsSignature}`}
      user={user}
      catalog={catalog}
      onSaved={onSaved}
    />
  );
};

export default UserPermissionsEditor;
