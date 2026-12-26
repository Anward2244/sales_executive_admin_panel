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
  FiEyeOff,
  FiAlertCircle,
  FiMail,
  FiPhone,
  FiUserPlus,
  FiClock
} from 'react-icons/fi';
import {
  getRolesApi,
  getRoleByIdApi,
  createRoleApi,
  updateRoleApi,
  deleteRoleApi,
  upsertRoleCredentialsApi,
  updateRolePasswordApi,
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
  syncExistingUsers: false,
  // Optional credentials (POST /roles & PATCH /roles/:id)
  email: '',
  password: '',
  firstName: '',
  lastName: '',
  phone: '',
  invalidateSessions: true,
  applyToAllRoleUsers: false
};

const emptyCredForm = {
  userId: '',
  email: '',
  password: '',
  firstName: '',
  lastName: '',
  phone: '',
  invalidateSessions: true,
  applyToAllRoleUsers: false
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
  const [accountSearch, setAccountSearch] = useState('');

  // Create / Edit modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [showCredSection, setShowCredSection] = useState(false);
  const [permSearch, setPermSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Credentials & Password modal state (POST /roles/:id/credentials, PATCH /roles/:id/password)
  const [credModalOpen, setCredModalOpen] = useState(false);
  const [credRole, setCredRole] = useState(null);
  const [credTab, setCredTab] = useState('credentials'); // 'credentials' | 'password'
  const [credForm, setCredForm] = useState(emptyCredForm);
  const [showCredPassword, setShowCredPassword] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credError, setCredError] = useState('');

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
        String(role.description || '').toLowerCase().includes(q) ||
        String(role.loginEmail || '').toLowerCase().includes(q) ||
        (Array.isArray(role.accounts) &&
          role.accounts.some((acc) =>
            String(acc.email || '').toLowerCase().includes(q)
          ))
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

  const filteredDetailAccounts = useMemo(() => {
    const accounts = Array.isArray(selectedRoleDetail?.accounts)
      ? selectedRoleDetail.accounts
      : [];
    const q = accountSearch.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((acc) => {
      const fullName = `${acc.firstName || ''} ${acc.lastName || ''}`.trim().toLowerCase();
      return (
        fullName.includes(q) ||
        String(acc.email || '').toLowerCase().includes(q) ||
        String(acc.phone || '').toLowerCase().includes(q)
      );
    });
  }, [selectedRoleDetail, accountSearch]);

  const openViewModal = async (role) => {
    setDetailModalOpen(true);
    setSelectedRoleDetail(role);
    setAccountSearch('');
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
    setShowFormPassword(false);
    setShowCredSection(false);
    setPermSearch('');
    setFormError('');
    setFormModalOpen(true);
  };

  const openEditModal = async (role) => {
    setEditingRole(role);
    setFormData({
      ...emptyForm,
      name: role.name || '',
      displayName: role.displayName || '',
      description: role.description || '',
      color: role.color || '#6366F1',
      defaultPermissions: Array.isArray(role.defaultPermissions)
        ? [...role.defaultPermissions]
        : [],
      isActive: role.isActive !== false,
      syncExistingUsers: false,
      email: role.loginEmail || ''
    });
    setShowFormPassword(false);
    setShowCredSection(false);
    setPermSearch('');
    setFormError('');
    setFormModalOpen(true);

    // Sync latest from GET /roles/:id
    try {
      const res = await getRoleByIdApi(role._id);
      const fresh = res?.data?.data || res?.data;
      if (fresh) {
        setEditingRole(fresh);
        setFormData((prev) => ({
          ...prev,
          name: fresh.name || '',
          displayName: fresh.displayName || '',
          description: fresh.description || '',
          color: fresh.color || '#6366F1',
          defaultPermissions: Array.isArray(fresh.defaultPermissions)
            ? [...fresh.defaultPermissions]
            : [],
          isActive: fresh.isActive !== false,
          email: prev.email || fresh.loginEmail || ''
        }));
      }
    } catch {
      // Keep pre-filled role data
    }
  };

  const openCredentialsModal = (role, { tab = 'credentials', account = null } = {}) => {
    setCredRole(role);
    setCredTab(tab);
    setCredError('');
    setShowCredPassword(false);

    if (account) {
      setCredForm({
        ...emptyCredForm,
        userId: account._id || '',
        email: account.email || '',
        firstName: account.firstName || '',
        lastName: account.lastName || '',
        phone: account.phone || ''
      });
    } else {
      const defaultEmail = role.loginEmail || '';
      const matched = Array.isArray(role.accounts)
        ? role.accounts.find((a) => a.email && a.email === defaultEmail)
        : null;
      setCredForm({
        ...emptyCredForm,
        userId: matched?._id || '',
        email: defaultEmail,
        firstName: matched?.firstName || '',
        lastName: matched?.lastName || '',
        phone: matched?.phone || ''
      });
    }
    setCredModalOpen(true);
  };

  const handleSelectAccountForCred = (userId) => {
    if (!userId) {
      setCredForm((prev) => ({
        ...prev,
        userId: '',
        email: '',
        firstName: '',
        lastName: '',
        phone: ''
      }));
      return;
    }
    const acc = (credRole?.accounts || []).find((a) => a._id === userId);
    if (acc) {
      setCredForm((prev) => ({
        ...prev,
        userId: acc._id || '',
        email: acc.email || '',
        firstName: acc.firstName || '',
        lastName: acc.lastName || '',
        phone: acc.phone || ''
      }));
    }
  };

  const handleCredSubmit = async (e) => {
    e.preventDefault();
    if (!credRole) return;
    setCredError('');

    const email = credForm.email.trim();
    const password = credForm.password;

    if (credTab === 'password') {
      if (!password) {
        setCredError('New password is required.');
        return;
      }
      if (!email && !credForm.applyToAllRoleUsers) {
        setCredError('Account email is required unless applying to all role users.');
        return;
      }
      const payload = {
        password,
        invalidateSessions: Boolean(credForm.invalidateSessions),
        applyToAllRoleUsers: Boolean(credForm.applyToAllRoleUsers)
      };
      if (email) payload.email = email;

      setCredSaving(true);
      try {
        await updateRolePasswordApi(credRole._id, payload);
        toast.success(
          `Password updated for ${credRole.displayName || credRole.name}`
        );
        setCredModalOpen(false);
        await fetchData({ silent: true });
        if (detailModalOpen && selectedRoleDetail?._id === credRole._id) {
          const res = await getRoleByIdApi(credRole._id).catch(() => null);
          const fresh = res?.data?.data || res?.data;
          if (fresh) setSelectedRoleDetail(fresh);
        }
      } catch (err) {
        setCredError(err.response?.data?.message || 'Failed to update password.');
      } finally {
        setCredSaving(false);
      }
      return;
    }

    // POST /roles/:id/credentials
    if (!email && !password) {
      setCredError('Provide at least an email or a password.');
      return;
    }

    const payload = {
      invalidateSessions: Boolean(credForm.invalidateSessions),
      applyToAllRoleUsers: Boolean(credForm.applyToAllRoleUsers)
    };
    if (credForm.userId.trim()) payload.userId = credForm.userId.trim();
    if (email) payload.email = email;
    if (password) payload.password = password;
    if (credForm.firstName.trim()) payload.firstName = credForm.firstName.trim();
    if (credForm.lastName.trim()) payload.lastName = credForm.lastName.trim();
    if (credForm.phone.trim()) payload.phone = credForm.phone.trim();

    setCredSaving(true);
    try {
      await upsertRoleCredentialsApi(credRole._id, payload);
      toast.success(
        `Credentials saved for ${credRole.displayName || credRole.name}`
      );
      setCredModalOpen(false);
      await fetchData({ silent: true });
      if (detailModalOpen && selectedRoleDetail?._id === credRole._id) {
        const res = await getRoleByIdApi(credRole._id).catch(() => null);
        const fresh = res?.data?.data || res?.data;
        if (fresh) setSelectedRoleDetail(fresh);
      }
    } catch (err) {
      setCredError(err.response?.data?.message || 'Failed to save credentials.');
    } finally {
      setCredSaving(false);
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
        const trimmedEmail = formData.email.trim();
        const emailChanged =
          trimmedEmail && trimmedEmail !== (editingRole.loginEmail || '');
        if (showCredSection && (emailChanged || formData.password)) {
          if (trimmedEmail) payload.email = trimmedEmail;
          if (formData.password) payload.password = formData.password;
          payload.invalidateSessions = Boolean(formData.invalidateSessions);
          payload.applyToAllRoleUsers = Boolean(formData.applyToAllRoleUsers);
        }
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
        const trimmedEmail = formData.email.trim();
        if (showCredSection && (trimmedEmail || formData.password)) {
          if (!trimmedEmail || !formData.password) {
            setFormError(
              'Both login email and password are required when seeding a login account.'
            );
            setSaving(false);
            return;
          }
          payload.email = trimmedEmail;
          payload.password = formData.password;
          if (formData.firstName.trim()) payload.firstName = formData.firstName.trim();
          if (formData.lastName.trim()) payload.lastName = formData.lastName.trim();
          if (formData.phone.trim()) payload.phone = formData.phone.trim();
        }
        await createRoleApi(payload);
        toast.success(
          payload.email
            ? `Role "${displayName}" created with login ${payload.email}`
            : `Role "${displayName}" created`
        );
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

                  {/* Seeded Login Email */}
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] min-w-0">
                    <FiMail
                      className={`w-3.5 h-3.5 shrink-0 ${
                        role.loginEmail ? 'text-blue-500' : 'text-slate-400'
                      }`}
                    />
                    {role.loginEmail ? (
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-300 truncate">
                        {role.loginEmail}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic truncate">
                        No seeded login email
                      </span>
                    )}
                  </div>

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
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openViewModal(role)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <FiEye className="w-3.5 h-3.5" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => openCredentialsModal(role)}
                        title="Manage login credentials & password"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 transition-colors cursor-pointer"
                      >
                        <FiLock className="w-3.5 h-3.5" />
                        Login
                      </button>
                    </div>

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

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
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
                      {selectedRoleDetail.activeUserCount !== undefined && (
                        <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 ml-1">
                          ({selectedRoleDetail.activeUserCount} active)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Login Email
                    </span>
                    <span
                      className="font-mono font-semibold text-slate-700 dark:text-slate-200 mt-0.5 block truncate"
                      title={selectedRoleDetail.loginEmail || 'Not configured'}
                    >
                      {selectedRoleDetail.loginEmail || 'Not set'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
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

                {/* Role Accounts (from GET /roles/:id) */}
                <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Login Accounts ({(selectedRoleDetail.accounts || []).length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => openCredentialsModal(selectedRoleDetail)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 border border-amber-500/20 cursor-pointer self-start sm:self-auto"
                    >
                      <FiUserPlus className="w-3.5 h-3.5" />
                      Add / Update Credentials
                    </button>
                  </div>

                  {(selectedRoleDetail.accounts || []).length > 4 && (
                    <div className="relative">
                      <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={accountSearch}
                        onChange={(e) => setAccountSearch(e.target.value)}
                        placeholder="Search accounts by name, email, or phone..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>
                  )}

                  {(selectedRoleDetail.accounts || []).length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-2">
                      No accounts linked to this role yet. Click &quot;Add / Update Credentials&quot; to register one.
                    </p>
                  ) : filteredDetailAccounts.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-2">
                      No accounts match &quot;{accountSearch}&quot;.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {filteredDetailAccounts.map((acc) => {
                        const fullName = `${acc.firstName || ''} ${acc.lastName || ''}`.trim() || 'Unnamed User';
                        const isPrimary =
                          selectedRoleDetail.loginEmail &&
                          acc.email === selectedRoleDetail.loginEmail;
                        return (
                          <div
                            key={acc._id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/50"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {fullName}
                                </span>
                                {isPrimary && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                    Primary
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                    acc.isActive !== false
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
                                  }`}
                                >
                                  {acc.isActive !== false ? 'Active' : 'Inactive'}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 flex-wrap mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1 font-mono truncate">
                                  <FiMail className="w-3 h-3 shrink-0" />
                                  {acc.email || '-'}
                                </span>
                                {acc.phone && (
                                  <span className="inline-flex items-center gap-1">
                                    <FiPhone className="w-3 h-3 shrink-0" />
                                    {acc.phone}
                                  </span>
                                )}
                                {acc.lastLoginAt && (
                                  <span className="inline-flex items-center gap-1 text-[10px]">
                                    <FiClock className="w-3 h-3 shrink-0" />
                                    {formatDateTimeDDMMYYYY(acc.lastLoginAt)}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                openCredentialsModal(selectedRoleDetail, {
                                  tab: 'password',
                                  account: acc
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer shrink-0 self-start sm:self-center"
                            >
                              <FiLock className="w-3 h-3" />
                              Reset Password
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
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

                {/* Optional Login Credentials Section (POST /roles & PATCH /roles/:id) */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowCredSection((v) => !v)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <FiLock className="w-3.5 h-3.5 text-amber-500" />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {editingRole
                          ? 'Update Login Credentials (Optional)'
                          : 'Seed Login Account (Optional)'}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {showCredSection ? 'Hide' : 'Configure'}
                    </span>
                  </button>

                  {showCredSection && (
                    <div className="p-3.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-3">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {editingRole
                          ? 'Optionally register or update login email & password for this role alongside role changes.'
                          : 'Optionally register an active login account for this custom role right away.'}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Login Email {!editingRole && '(required if seeding)'}
                          </label>
                          <input
                            type="email"
                            value={formData.email}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, email: e.target.value }))
                            }
                            placeholder={editingRole?.loginEmail || 'accounts@whatnot.in'}
                            className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Password {!editingRole && '(required if seeding)'}
                          </label>
                          <div className="relative">
                            <input
                              type={showFormPassword ? 'text' : 'password'}
                              value={formData.password}
                              onChange={(e) =>
                                setFormData((prev) => ({ ...prev, password: e.target.value }))
                              }
                              placeholder={
                                editingRole ? 'Leave blank to keep current' : 'Accounts@123'
                              }
                              className="w-full pl-3 pr-9 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                            />
                            <button
                              type="button"
                              onClick={() => setShowFormPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              aria-label={showFormPassword ? 'Hide password' : 'Show password'}
                            >
                              {showFormPassword ? (
                                <FiEyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <FiEye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {!editingRole ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              First Name
                            </label>
                            <input
                              type="text"
                              value={formData.firstName}
                              onChange={(e) =>
                                setFormData((prev) => ({ ...prev, firstName: e.target.value }))
                              }
                              placeholder="Accounts"
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Last Name
                            </label>
                            <input
                              type="text"
                              value={formData.lastName}
                              onChange={(e) =>
                                setFormData((prev) => ({ ...prev, lastName: e.target.value }))
                              }
                              placeholder="Desk"
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Phone
                            </label>
                            <input
                              type="text"
                              value={formData.phone}
                              onChange={(e) =>
                                setFormData((prev) => ({ ...prev, phone: e.target.value }))
                              }
                              placeholder="+919876543210"
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={formData.invalidateSessions}
                              onChange={(e) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  invalidateSessions: e.target.checked
                                }))
                              }
                              className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Invalidate active sessions
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={formData.applyToAllRoleUsers}
                              onChange={(e) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  applyToAllRoleUsers: e.target.checked
                                }))
                              }
                              className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Apply to all role users
                            </span>
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>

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

      {/* Manage Credentials & Password Modal (POST /roles/:id/credentials, PATCH /roles/:id/password) */}
      {credModalOpen &&
        credRole &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] dark:bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => !credSaving && setCredModalOpen(false)}
          >
            <form
              onSubmit={handleCredSubmit}
              className="w-full max-w-lg max-h-[90vh] flex flex-col backdrop-blur-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-amber-600/90 via-orange-600/80 to-rose-600/80">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md shrink-0">
                    <FiLock size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-white truncate">
                      Login Credentials: {credRole.displayName || credRole.name}
                    </h2>
                    <p className="text-[11px] font-mono text-amber-100 truncate">
                      {credRole.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !credSaving && setCredModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <SegmentedTabs
                  tabs={[
                    { id: 'credentials', label: 'Register / Update' },
                    { id: 'password', label: 'Reset Password' }
                  ]}
                  activeTab={credTab}
                  onChange={(tab) => {
                    setCredTab(tab);
                    setCredError('');
                  }}
                />

                {credError && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-400 text-xs font-medium">
                    <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{credError}</span>
                  </div>
                )}

                {Array.isArray(credRole.accounts) && credRole.accounts.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      {credTab === 'password'
                        ? 'Select Account'
                        : 'Existing Account (optional — leave blank to create new)'}
                    </label>
                    <select
                      value={credForm.userId}
                      onChange={(e) => handleSelectAccountForCred(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    >
                      <option value="">
                        {credTab === 'password'
                          ? '-- Choose account or type email below --'
                          : '-- Register new login account --'}
                      </option>
                      {credRole.accounts.map((acc) => {
                        const name = `${acc.firstName || ''} ${acc.lastName || ''}`.trim();
                        return (
                          <option key={acc._id} value={acc._id}>
                            {name ? `${name} (${acc.email})` : acc.email}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email {credTab === 'password' && !credForm.applyToAllRoleUsers ? '*' : ''}
                  </label>
                  <input
                    type="email"
                    value={credForm.email}
                    onChange={(e) =>
                      setCredForm((prev) => ({ ...prev, email: e.target.value }))
                    }
                    placeholder={credRole.loginEmail || 'accounts@whatnot.in'}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {credTab === 'password' ? 'New Password *' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showCredPassword ? 'text' : 'password'}
                      value={credForm.password}
                      onChange={(e) =>
                        setCredForm((prev) => ({ ...prev, password: e.target.value }))
                      }
                      required={credTab === 'password'}
                      placeholder={
                        credTab === 'password'
                          ? 'Enter new password'
                          : 'Leave blank to only update profile/email'
                      }
                      className="w-full pl-3 pr-10 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCredPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showCredPassword ? 'Hide password' : 'Show password'}
                    >
                      {showCredPassword ? (
                        <FiEyeOff className="w-4 h-4" />
                      ) : (
                        <FiEye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {credTab === 'credentials' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        First Name
                      </label>
                      <input
                        type="text"
                        value={credForm.firstName}
                        onChange={(e) =>
                          setCredForm((prev) => ({ ...prev, firstName: e.target.value }))
                        }
                        placeholder="Accounts"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Last Name
                      </label>
                      <input
                        type="text"
                        value={credForm.lastName}
                        onChange={(e) =>
                          setCredForm((prev) => ({ ...prev, lastName: e.target.value }))
                        }
                        placeholder="Lead"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Phone
                      </label>
                      <input
                        type="text"
                        value={credForm.phone}
                        onChange={(e) =>
                          setCredForm((prev) => ({ ...prev, phone: e.target.value }))
                        }
                        placeholder="+919876543210"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={credForm.invalidateSessions}
                      onChange={(e) =>
                        setCredForm((prev) => ({
                          ...prev,
                          invalidateSessions: e.target.checked
                        }))
                      }
                      className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                        Invalidate Sessions
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Sign out existing sessions
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={credForm.applyToAllRoleUsers}
                      onChange={(e) =>
                        setCredForm((prev) => ({
                          ...prev,
                          applyToAllRoleUsers: e.target.checked
                        }))
                      }
                      className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                        Apply to All Users
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Update all users in this role
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
                <button
                  type="button"
                  onClick={() => setCredModalOpen(false)}
                  disabled={credSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={credSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {credSaving ? (
                    <FiLoader className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FiCheck className="w-3.5 h-3.5" />
                  )}
                  {credTab === 'password' ? 'Update Password' : 'Save Credentials'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
