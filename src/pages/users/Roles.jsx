import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FiKey,
  FiPlus,
  FiSearch,
  FiRefreshCw,
  FiEdit2,
  FiTrash2,
  FiShield,
  FiUsers,
  FiCheckCircle,
  FiXCircle,
  FiX,
  FiCheck,
  FiLock,
  FiLoader,
  FiCheckSquare,
  FiSquare,
  FiEye,
  FiAlertCircle
} from 'react-icons/fi';
import {
  getRolesApi,
  getRoleByIdApi,
  createRoleApi,
  updateRoleApi,
  deleteRoleApi,
  getPermissionsCatalogApi
} from '@/api/axios';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmationContext';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';

const COLOR_PRESETS = [
  '#6366F1',
  '#3B82F6',
  '#14B8A6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#64748B'
];

const toRoleKey = (value) =>
  String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');

const formatPermissionLabel = (key) =>
  String(key || '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

const extractRoles = (response) => {
  const body = response?.data || {};
  const data = body.data ?? body;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.roles)) return data.roles;
  return [];
};

const emptyForm = {
  name: '',
  displayName: '',
  description: '',
  color: '#10B981',
  defaultPermissions: [],
  isActive: true,
  syncExistingUsers: false
};

export default function Roles() {
  const { toast } = useToast();
  const { confirm } = useConfirm();

  const [roles, setRoles] = useState([]);
  const [catalogPermissions, setCatalogPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Detail modal state (GET /roles/:id)
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedRoleDetail, setSelectedRoleDetail] = useState(null);

  // Create / Edit modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [permSearch, setPermSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Deleting id
  const [deletingId, setDeletingId] = useState(null);

  const fetchData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const [rolesRes, catalogRes] = await Promise.all([
          getRolesApi(),
          getPermissionsCatalogApi().catch(() => null)
        ]);
        const roleList = extractRoles(rolesRes);
        setRoles(roleList);

        const catData = catalogRes?.data?.data || catalogRes?.data || {};
        if (Array.isArray(catData.permissions) && catData.permissions.length > 0) {
          setCatalogPermissions(catData.permissions);
        } else {
          // Fallback: derive permission list from roles response
          const keySet = new Set();
          roleList.forEach((r) =>
            (r.defaultPermissions || []).forEach((p) => keySet.add(p))
          );
          setCatalogPermissions(
            Array.from(keySet).map((key) => ({
              key,
              label: formatPermissionLabel(key),
              group: 'Permissions',
              description: ''
            }))
          );
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load roles');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const counts = useMemo(() => {
    const active = roles.filter((r) => r.isActive !== false).length;
    const inactive = roles.length - active;
    const system = roles.filter((r) => r.isSystem).length;
    const totalUsers = roles.reduce((sum, r) => sum + Number(r.userCount || 0), 0);
    return { total: roles.length, active, inactive, system, totalUsers };
  }, [roles]);

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roles.filter((role) => {
      const isActive = role.isActive !== false;
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'inactive' && isActive) return false;
      if (!q) return true;
      return (
        String(role.displayName || '').toLowerCase().includes(q) ||
        String(role.name || '').toLowerCase().includes(q) ||
        String(role.description || '').toLowerCase().includes(q)
      );
    });
  }, [roles, searchQuery, statusFilter]);

  const groupedPermissions = useMemo(() => {
    const term = permSearch.trim().toLowerCase();
    const map = new Map();
    catalogPermissions.forEach((perm) => {
      if (term) {
        const hay = `${perm.key || ''} ${perm.label || ''} ${perm.group || ''} ${perm.description || ''}`.toLowerCase();
        if (!hay.includes(term)) return;
      }
      const groupName = perm.group || 'General';
      if (!map.has(groupName)) map.set(groupName, []);
      map.get(groupName).push(perm);
    });
    return Array.from(map.entries());
  }, [catalogPermissions, permSearch]);

  const selectedPermSet = useMemo(
    () => new Set(formData.defaultPermissions),
    [formData.defaultPermissions]
  );

  const openViewModal = async (role) => {
    setDetailModalOpen(true);
    setSelectedRoleDetail(role);
    setDetailLoading(true);
    try {
      const res = await getRoleByIdApi(role._id);
      const data = res?.data?.data || res?.data;
      if (data) setSelectedRoleDetail(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load role details');
    } finally {
      setDetailLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingRole(null);
    setFormData({ ...emptyForm });
    setPermSearch('');
    setFormError('');
    setFormModalOpen(true);
  };

  const openEditModal = async (role) => {
    setEditingRole(role);
    setFormData({
      name: role.name || '',
      displayName: role.displayName || '',
      description: role.description || '',
      color: role.color || '#6366F1',
      defaultPermissions: Array.isArray(role.defaultPermissions)
        ? [...role.defaultPermissions]
        : [],
      isActive: role.isActive !== false,
      syncExistingUsers: false
    });
    setPermSearch('');
    setFormError('');
    setFormModalOpen(true);

    // Sync latest from GET /roles/:id
    try {
      const res = await getRoleByIdApi(role._id);
      const fresh = res?.data?.data || res?.data;
      if (fresh) {
        setEditingRole(fresh);
        setFormData({
          name: fresh.name || '',
          displayName: fresh.displayName || '',
          description: fresh.description || '',
          color: fresh.color || '#6366F1',
          defaultPermissions: Array.isArray(fresh.defaultPermissions)
            ? [...fresh.defaultPermissions]
            : [],
          isActive: fresh.isActive !== false,
          syncExistingUsers: false
        });
      }
    } catch {
      // Keep pre-filled role data
    }
  };

  const togglePermission = (key) => {
    setFormData((prev) => ({
      ...prev,
      defaultPermissions: prev.defaultPermissions.includes(key)
        ? prev.defaultPermissions.filter((k) => k !== key)
        : [...prev.defaultPermissions, key]
    }));
  };

  const toggleGroupPermissions = (perms) => {
    const keys = perms.map((p) => p.key);
    const allChecked = keys.every((k) => selectedPermSet.has(k));
    setFormData((prev) => {
      if (allChecked) {
        return {
          ...prev,
          defaultPermissions: prev.defaultPermissions.filter((k) => !keys.includes(k))
        };
      }
      const next = new Set(prev.defaultPermissions);
      keys.forEach((k) => next.add(k));
      return { ...prev, defaultPermissions: Array.from(next) };
    });
  };

  const handleSelectAllPerms = () => {
    setFormData((prev) => ({
      ...prev,
      defaultPermissions: catalogPermissions.map((p) => p.key)
    }));
  };

  const handleClearAllPerms = () => {
    setFormData((prev) => ({ ...prev, defaultPermissions: [] }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const displayName = formData.displayName.trim();
    if (!displayName) {
      setFormError('Display name is required.');
      return;
    }

    setSaving(true);
    try {
      if (editingRole) {
        const payload = {
          displayName,
          description: formData.description.trim(),
          color: formData.color || '#6366F1',
          defaultPermissions: formData.defaultPermissions,
          isActive: Boolean(formData.isActive),
          syncExistingUsers: Boolean(formData.syncExistingUsers)
        };
        await updateRoleApi(editingRole._id, payload);
        toast.success(
          formData.syncExistingUsers
            ? `Role "${displayName}" updated & synced to existing users`
            : `Role "${displayName}" updated`
        );
      } else {
        const roleName = toRoleKey(formData.name || displayName);
        if (!roleName) {
          setFormError('Role key (name) is required.');
          setSaving(false);
          return;
        }
        const payload = {
          name: roleName,
          displayName,
          description: formData.description.trim(),
          color: formData.color || '#10B981',
          defaultPermissions: formData.defaultPermissions
        };
        await createRoleApi(payload);
        toast.success(`Role "${displayName}" created`);
      }

      setFormModalOpen(false);
      await fetchData({ silent: true });
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save role.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (role) => {
    if (role.isSystem) {
      toast.warning('System roles cannot be deleted.');
      return;
    }
    const ok = await confirm(
      `Delete role "${role.displayName || role.name}"? This action cannot be undone.`
    );
    if (!ok) return;

    setDeletingId(role._id);
    try {
      await deleteRoleApi(role._id);
      toast.success(`Role "${role.displayName || role.name}" deleted`);
      if (detailModalOpen && selectedRoleDetail?._id === role._id) {
        setDetailModalOpen(false);
      }
      await fetchData({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete role');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Roles & Access"
        icon={FiKey}
        badgeText={`${counts.total} Roles`}
        description="Create custom roles, configure default permissions, and optionally sync changes to existing users."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => fetchData({ silent: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
            >
              <FiPlus className="w-4 h-4" />
              Create Role
            </button>
          </div>
        }
      />

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Roles
            </span>
            <FiKey className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {counts.total}
          </p>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Roles
            </span>
            <FiCheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {counts.active}
          </p>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              System Roles
            </span>
            <FiLock className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {counts.system}
          </p>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Assigned Users
            </span>
            <FiUsers className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {counts.totalUsers}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search roles by name or description..."
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <SegmentedTabs
          tabs={[
            { id: 'all', label: 'All', count: counts.total },
            { id: 'active', label: 'Active', count: counts.active },
            { id: 'inactive', label: 'Inactive', count: counts.inactive }
          ]}
          activeTab={statusFilter}
          onChange={setStatusFilter}
        />
      </div>

      {/* Roles Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20 gap-2 text-slate-400">
          <FiLoader className="w-5 h-5 animate-spin text-blue-500" />
          <span className="text-sm font-medium">Loading roles...</span>
        </div>
      ) : filteredRoles.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60">
          <FiKey className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
            No roles found
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Try adjusting your search or filter, or create a new role.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredRoles.map((role) => {
            const roleColor = role.color || '#6366F1';
            const isActive = role.isActive !== false;
            const permsCount = Array.isArray(role.defaultPermissions)
              ? role.defaultPermissions.length
              : 0;
            const userCount = Number(role.userCount || 0);
            const activeUserCount =
              role.activeUserCount !== undefined ? Number(role.activeUserCount) : null;

            return (
              <div
                key={role._id}
                className="group relative flex flex-col rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/75 backdrop-blur-sm shadow-sm hover:shadow-md transition-all overflow-hidden"
              >
                <div className="h-1.5 w-full" style={{ backgroundColor: roleColor }} />

                <div className="p-4 sm:p-5 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-sm shrink-0"
                        style={{ backgroundColor: roleColor }}
                      >
                        <FiShield className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                          {role.displayName || role.name}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {role.name}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          isActive
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
                        }`}
                      >
                        {isActive ? (
                          <FiCheckCircle className="w-2.5 h-2.5" />
                        ) : (
                          <FiXCircle className="w-2.5 h-2.5" />
                        )}
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                      {role.isSystem && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20">
                          <FiLock className="w-2.5 h-2.5" />
                          System
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-3 leading-relaxed line-clamp-2 min-h-[2.5rem]">
                    {role.description || 'No description provided for this role.'}
                  </p>

                  {/* Metrics */}
                  <div className="grid grid-cols-2 gap-2.5 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
                        <FiUsers className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                          {userCount}
                          {activeUserCount !== null && (
                            <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 ml-1">
                              ({activeUserCount} active)
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-400">Users</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
                        <FiKey className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                          {permsCount}
                        </p>
                        <p className="text-[10px] text-slate-400">Permissions</p>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => openViewModal(role)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <FiEye className="w-3.5 h-3.5" />
                      View
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(role)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-700 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 transition-colors cursor-pointer"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(role)}
                        disabled={role.isSystem || deletingId === role._id}
                        title={
                          role.isSystem
                            ? 'System roles cannot be deleted'
                            : 'Delete role'
                        }
                        className="inline-flex items-center justify-center p-1.5 rounded-lg text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        {deletingId === role._id ? (
                          <FiLoader className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FiTrash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Role Detail Modal (GET /roles/:id) */}
      {detailModalOpen &&
        selectedRoleDetail &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] dark:bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setDetailModalOpen(false)}
          >
            <div
              className="w-full max-w-2xl max-h-[85vh] flex flex-col backdrop-blur-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/40 dark:bg-slate-900/50 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 backdrop-blur-md"
                style={{
                  background: `linear-gradient(135deg, ${selectedRoleDetail.color || '#6366F1'}dd, #4338cad9)`
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md shrink-0">
                    <FiShield size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base sm:text-lg font-bold text-white truncate">
                        {selectedRoleDetail.displayName || selectedRoleDetail.name}
                      </h2>
                      {selectedRoleDetail.isSystem && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white border border-white/25">
                          <FiLock className="w-2.5 h-2.5" />
                          System
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-white/80 mt-0.5 truncate">
                      {selectedRoleDetail.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {detailLoading && (
                  <div className="flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
                    <FiLoader className="w-3.5 h-3.5 animate-spin" />
                    Refreshing role details...
                  </div>
                )}

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedRoleDetail.description || 'No description provided.'}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Status
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-100 mt-0.5 block">
                      {selectedRoleDetail.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Assigned Users
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-100 mt-0.5 block">
                      {selectedRoleDetail.userCount ?? 0}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 col-span-2 sm:col-span-1">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Last Updated
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 mt-0.5 block">
                      {selectedRoleDetail.updatedAt
                        ? formatDateTimeDDMMYYYY(selectedRoleDetail.updatedAt)
                        : '-'}
                    </span>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                    Default Permissions ({(selectedRoleDetail.defaultPermissions || []).length})
                  </h4>
                  {(selectedRoleDetail.defaultPermissions || []).length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      No default permissions assigned.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedRoleDetail.defaultPermissions.map((perm) => (
                        <span
                          key={perm}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                        >
                          <FiCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                          {perm}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const role = selectedRoleDetail;
                    setDetailModalOpen(false);
                    openEditModal(role);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <FiEdit2 className="w-3.5 h-3.5" />
                  Edit Role
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Create / Edit Role Modal */}
      {formModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] dark:bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => !saving && setFormModalOpen(false)}
          >
            <form
              onSubmit={handleSubmit}
              className="w-full max-w-3xl max-h-[90vh] flex flex-col backdrop-blur-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/40 dark:bg-slate-900/50 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-indigo-600/85 via-blue-600/75 to-purple-600/80 backdrop-blur-md">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md shrink-0">
                    <FiKey size={20} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-white truncate">
                      {editingRole ? `Edit Role: ${editingRole.displayName || editingRole.name}` : 'Create New Role'}
                    </h2>
                    <p className="text-[11px] text-indigo-100 mt-0.5 truncate">
                      {editingRole
                        ? 'Update role details and default permissions.'
                        : 'Define a unique role key, color, description, and default permissions.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setFormModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {formError && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-400 text-xs font-medium">
                    <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Display Name *
                    </label>
                    <input
                      type="text"
                      value={formData.displayName}
                      onChange={(e) => {
                        const displayName = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          displayName,
                          name: editingRole ? prev.name : toRoleKey(displayName)
                        }));
                      }}
                      placeholder="e.g. Accounts Team"
                      required
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Role Key (name) *
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, name: toRoleKey(e.target.value) }))
                      }
                      disabled={Boolean(editingRole)}
                      placeholder="e.g. ACCOUNTS_TEAM"
                      required
                      className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, description: e.target.value }))
                    }
                    placeholder="Handles billing, invoice reconciliation, and financial reports"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                  />
                </div>

                {/* Color Picker */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Role Color
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, color: preset }))}
                        className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                          formData.color?.toUpperCase() === preset.toUpperCase()
                            ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: preset }}
                        title={preset}
                      />
                    ))}
                    <input
                      type="text"
                      value={formData.color}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, color: e.target.value }))
                      }
                      className="w-24 px-2.5 py-1 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      placeholder="#10B981"
                    />
                  </div>
                </div>

                {/* Edit-only options */}
                {editingRole && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formData.isActive}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, isActive: e.target.checked }))
                        }
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                      />
                      <div>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                          Role Active
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Allow assigning this role to users
                        </span>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formData.syncExistingUsers}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            syncExistingUsers: e.target.checked
                          }))
                        }
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                      />
                      <div>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                          Sync Existing Users
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Overwrite permissions for current users in this role
                        </span>
                      </div>
                    </label>
                  </div>
                )}

                {/* Default Permissions Picker */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Default Permissions ({formData.defaultPermissions.length} selected)
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Select which permissions this role grants by default.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSelectAllPerms}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={handleClearAllPerms}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={permSearch}
                      onChange={(e) => setPermSearch(e.target.value)}
                      placeholder="Filter permissions..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>

                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {groupedPermissions.map(([groupName, perms]) => {
                      const allChecked = perms.every((p) => selectedPermSet.has(p.key));
                      return (
                        <div
                          key={groupName}
                          className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 overflow-hidden"
                        >
                          <div className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200/70 dark:border-slate-700/70">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                              {groupName}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleGroupPermissions(perms)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {allChecked ? (
                                <>
                                  <FiCheckSquare className="w-3.5 h-3.5" />
                                  Unselect Group
                                </>
                              ) : (
                                <>
                                  <FiSquare className="w-3.5 h-3.5" />
                                  Select Group
                                </>
                              )}
                            </button>
                          </div>
                          <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {perms.map((perm) => {
                              const checked = selectedPermSet.has(perm.key);
                              return (
                                <label
                                  key={perm.key}
                                  className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-blue-500/10 border-blue-500/30'
                                      : 'bg-white dark:bg-slate-900/50 border-slate-200/60 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => togglePermission(perm.key)}
                                    className="mt-0.5 w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                                      {perm.label || formatPermissionLabel(perm.key)}
                                    </p>
                                    <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                                      {perm.key}
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <FiLoader className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FiCheck className="w-3.5 h-3.5" />
                  )}
                  {editingRole ? 'Save Changes' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
