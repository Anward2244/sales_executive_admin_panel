import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FiShield,
  FiSearch,
  FiRefreshCcw,
  FiUsers,
  FiAlertCircle,
  FiExternalLink,
  FiX,
  FiLayers,
  FiCheckCircle
} from 'react-icons/fi';
import { getUsersApi, getPermissionsCatalogApi, getUserByIdApi } from '@/api/axios';
import PageHeader from '@/components/ui/PageHeader';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { StatusBadge } from '@/components/ui';
import UserPermissionsEditor from '@/components/users/UserPermissionsEditor';
import { SkeletonPulse } from '@/components/ui/Skeleton';

const extractUsersList = (response) => {
  const resData = response?.data;
  if (!resData) return [];
  if (Array.isArray(resData.data)) return resData.data;
  if (Array.isArray(resData)) return resData;
  if (Array.isArray(resData.users)) return resData.users;
  if (resData.data && Array.isArray(resData.data.users)) return resData.data.users;
  return [];
};

const getUserFullName = (u) => {
  if (!u) return '';
  const parts = [u.firstName, u.lastName].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : u.name || u.email || 'User';
};

const formatRoleName = (role) => (role ? String(role).replace(/_/g, ' ') : 'N/A');

const UserPermissions = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialUserId = searchParams.get('userId') || '';

  const [users, setUsers] = useState([]);
  const [catalog, setCatalog] = useState({ permissions: [], roleDefaults: {} });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(initialUserId);
  const [showRoleMatrixModal, setShowRoleMatrixModal] = useState(false);

  const loadData = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    setError('');
    try {
      const [usersRes, catalogRes] = await Promise.all([
        getUsersApi(),
        getPermissionsCatalogApi()
      ]);

      const userList = extractUsersList(usersRes);
      const catData = catalogRes?.data?.data || catalogRes?.data || { permissions: [], roleDefaults: {} };
      setUsers(userList);
      setCatalog({
        permissions: Array.isArray(catData.permissions) ? catData.permissions : [],
        roleDefaults: catData.roleDefaults && typeof catData.roleDefaults === 'object' ? catData.roleDefaults : {}
      });

      setSelectedUserId((prev) => {
        if (prev && userList.some((u) => u._id === prev)) return prev;
        return userList[0]?._id || '';
      });
    } catch (err) {
      console.error('Failed to load user permissions page:', err);
      setError(err.response?.data?.message || err.message || 'Failed to load permissions catalog or users.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    Promise.all([getUsersApi(), getPermissionsCatalogApi()])
      .then(([usersRes, catalogRes]) => {
        if (!isMounted) return;
        const userList = extractUsersList(usersRes);
        const catData = catalogRes?.data?.data || catalogRes?.data || { permissions: [], roleDefaults: {} };
        setUsers(userList);
        setCatalog({
          permissions: Array.isArray(catData.permissions) ? catData.permissions : [],
          roleDefaults: catData.roleDefaults && typeof catData.roleDefaults === 'object' ? catData.roleDefaults : {}
        });
        setSelectedUserId((prev) => {
          if (prev && userList.some((u) => u._id === prev)) return prev;
          return userList[0]?._id || '';
        });
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load user permissions:', err);
        setError(err.response?.data?.message || err.message || 'Failed to load permissions catalog or users.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const roleOptions = useMemo(() => {
    const roles = Array.from(
      new Set([
        ...Object.keys(catalog.roleDefaults || {}),
        ...users.map((u) => u.role).filter(Boolean)
      ])
    );
    return [
      { value: '', label: 'All Roles' },
      ...roles.map((r) => ({ value: r, label: formatRoleName(r) }))
    ];
  }, [catalog.roleDefaults, users]);

  const filteredUsers = useMemo(() => {
    const term = searchQuery.toLowerCase().trim();
    return users.filter((u) => {
      if (roleFilter && String(u.role || '').toUpperCase() !== roleFilter.toUpperCase()) {
        return false;
      }
      if (!term) return true;
      const hay = `${getUserFullName(u)} ${u.email || ''} ${u.phone || ''} ${u.role || ''} ${u.employeeCode || ''}`.toLowerCase();
      return hay.includes(term);
    });
  }, [users, roleFilter, searchQuery]);

  const selectedUser = useMemo(
    () => users.find((u) => u._id === selectedUserId) || filteredUsers[0] || null,
    [users, filteredUsers, selectedUserId]
  );

  // Sync fresh user details (in case /users list omits permissions array on some backends)
  const handleSelectUser = async (userItem) => {
    if (!userItem?._id) return;
    setSelectedUserId(userItem._id);
    setSearchParams({ userId: userItem._id }, { replace: true });

    if (!Array.isArray(userItem.permissions)) {
      try {
        const res = await getUserByIdApi(userItem._id);
        const fetched = res.data?.data || res.data;
        if (fetched && fetched._id) {
          setUsers((prev) => prev.map((u) => (u._id === fetched._id ? { ...u, ...fetched } : u)));
        }
      } catch {
        // Fallback silently to roleDefaults if GET /users/:id fails
      }
    }
  };

  const handlePermissionsSaved = (userId, updatedPermissions, updatedUserObj) => {
    setUsers((prev) =>
      prev.map((u) =>
        u._id === userId
          ? {
              ...u,
              ...(updatedUserObj && typeof updatedUserObj === 'object' ? updatedUserObj : {}),
              permissions: updatedPermissions
            }
          : u
      )
    );
  };

  const getUserPermCount = (u) => {
    if (Array.isArray(u.permissions)) return u.permissions.length;
    const roleKey = String(u.role || '').toUpperCase();
    return Array.isArray(catalog.roleDefaults?.[roleKey]) ? catalog.roleDefaults[roleKey].length : 0;
  };

  const roleDefaultEntries = useMemo(
    () => Object.entries(catalog.roleDefaults || {}),
    [catalog.roleDefaults]
  );

  return (
    <div className="space-y-4 w-full pb-12">
      <PageHeader
        title="User Permissions"
        subtitle="Configure granular feature permissions per user from the permissions catalog."
        badge="RBAC Catalog"
        badgeIcon={FiShield}
        actions={
          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            <div className="relative flex-1 sm:w-64">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user, email, role..."
                className="w-full pl-8 pr-8 py-2 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-slate-900 dark:text-white placeholder-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <FiX size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowRoleMatrixModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-xs font-bold cursor-pointer transition-colors"
            >
              <FiLayers size={13} />
              <span>Role Defaults</span>
            </button>

            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing || loading}
              className="p-2 bg-white/80 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl border border-slate-200/80 dark:border-white/10 cursor-pointer disabled:opacity-50"
              title="Refresh Users & Permissions Catalog"
            >
              <FiRefreshCcw className={`text-sm ${refreshing || loading ? 'animate-spin text-indigo-500' : ''}`} />
            </button>
          </div>
        }
      />

      {/* Summary & Role Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-white/50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1 rounded-full bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 font-semibold text-slate-600 dark:text-slate-300">
            Users: <strong className="text-slate-900 dark:text-white">{filteredUsers.length}</strong>
          </span>
          <span className="px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 font-semibold text-indigo-700 dark:text-indigo-300">
            Catalog Permissions: <strong>{catalog.permissions.length}</strong>
          </span>
          <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 font-semibold text-emerald-700 dark:text-emerald-300">
            Roles: <strong>{roleDefaultEntries.length}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="min-w-[160px]">
            <CustomDropdown
              value={roleFilter}
              onChange={(val) => setRoleFilter(val)}
              options={roleOptions}
              triggerLabel={roleFilter ? formatRoleName(roleFilter) : 'All Roles'}
              statusColor="!px-3 !py-1.5 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-black/20 font-bold text-slate-700 dark:text-slate-200"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate('/users')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <FiUsers size={13} />
            <span>All Users</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-200 flex items-center justify-between gap-3 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <FiAlertCircle className="text-base shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Users Selector List */}
        <div className="lg:col-span-4 bg-white/60 dark:bg-slate-900/60 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Select User
            </span>
            <span className="text-[11px] font-mono text-slate-400">{filteredUsers.length} total</span>
          </div>

          <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-200/60 dark:divide-white/5 custom-scrollbar">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <SkeletonPulse key={i} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No matching users found.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = selectedUser?._id === u._id;
                const fullName = getUserFullName(u);
                const initial = (fullName[0] || 'U').toUpperCase();
                const permCount = getUserPermCount(u);

                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => handleSelectUser(u)}
                    className={`w-full text-left p-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-500/10 dark:bg-indigo-500/20 border-l-4 border-l-indigo-600'
                        : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {initial}
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-900 ${
                            u.isActive !== false ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{fullName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={u.role} size="xs" showIcon={false} />
                      <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {permCount} perms
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Permissions Editor */}
        <div className="lg:col-span-8 space-y-4">
          {selectedUser && (
            <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 shadow-md flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {(getUserFullName(selectedUser)[0] || 'U').toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {getUserFullName(selectedUser)}
                    </h3>
                    <StatusBadge status={selectedUser.role} size="xs" />
                    <StatusBadge status={selectedUser.isActive !== false ? 'ACTIVE' : 'INACTIVE'} size="xs" dot />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedUser.email}
                    {selectedUser.employeeCode ? ` • ${selectedUser.employeeCode}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/users/${selectedUser._id}`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <span>Open User Profile</span>
                <FiExternalLink size={12} />
              </button>
            </div>
          )}

          <UserPermissionsEditor
            user={selectedUser}
            catalog={catalog}
            loadingCatalog={loading}
            onSaved={handlePermissionsSaved}
          />
        </div>
      </div>

      {/* Role Defaults Matrix Modal */}
      {showRoleMatrixModal &&
        createPortal(
          <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-md"
              onClick={() => setShowRoleMatrixModal(false)}
            />
            <div className="relative bg-white/95 dark:bg-slate-950/95 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[85vh] overflow-hidden flex flex-col z-10">
              <div className="p-5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-gradient-to-r from-indigo-600/85 to-blue-600/85">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-white/20 text-white">
                    <FiLayers size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Role Default Permissions Matrix</h3>
                    <p className="text-[11px] text-indigo-100 font-mono">GET /users/permissions-catalog</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRoleMatrixModal(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="overflow-auto custom-scrollbar flex-1 p-4">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200 dark:border-white/10">
                    <tr>
                      <th className="p-3 font-bold text-slate-700 dark:text-slate-200">Permission</th>
                      {roleDefaultEntries.map(([rKey]) => (
                        <th key={rKey} className="p-3 text-center font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {formatRoleName(rKey)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                    {catalog.permissions.map((perm) => (
                      <tr key={perm.key} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="p-3">
                          <p className="font-bold text-slate-900 dark:text-white">{perm.label}</p>
                          <p className="text-[10px] font-mono text-slate-400">{perm.key} • {perm.group}</p>
                        </td>
                        {roleDefaultEntries.map(([rKey, perms]) => (
                          <td key={rKey} className="p-3 text-center">
                            {Array.isArray(perms) && perms.includes(perm.key) ? (
                              <FiCheckCircle className="inline text-emerald-500 text-base" />
                            ) : (
                              <span className="text-slate-300 dark:text-slate-600">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default UserPermissions;
