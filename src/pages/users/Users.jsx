import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  getUsersApi,
  getUserByIdApi,
  getUserActivityApi,
  createUserApi,
  updateUserStatusApi,
  updateUserApi,
  deleteUserApi,
  bulkDeleteUsersApi,
  setUserPasswordApi,
  updateUserBillingAssignmentApi,
  getPermissionsCatalogApi,
  getRolesApi,
  forceLogoutUserApi,
  forceLogoutAllUsersApi
} from '@/api/axios';
import UserPermissionsEditor from '@/components/users/UserPermissionsEditor';
import TeamAssignmentModal from '@/components/users/TeamAssignmentModal';
import {
  FiPlus, FiCheck, FiLoader, FiAlertCircle,
  FiSearch, FiUser, FiUserPlus, FiRefreshCcw, FiX,
  FiChevronDown, FiCopy, FiCalendar, FiClock, FiPhone,
  FiMail, FiEye, FiEyeOff, FiExternalLink, FiHash, FiBriefcase,
  FiLayers, FiUserCheck, FiUserX, FiShield, FiDownload, FiCheckCircle, FiXCircle,
  FiEdit2, FiEdit3, FiPower, FiMapPin, FiChevronLeft, FiChevronRight, FiImage, FiTag, FiUsers, FiLogOut,
  FiSmartphone, FiBell, FiBellOff, FiFilter, FiKey, FiActivity, FiTrash2
} from 'react-icons/fi';
import { useOutletContext, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import { useConfirm } from '@/context/ConfirmationContext';
import CopyButton from '@/components/ui/CopyButton';
import CustomDropdown from '@/components/ui/CustomDropdown';
import GmailLink from '@/components/ui/GmailLink';
import { BulkActionBar, BatchProgressModal, BackButton, PageHeader, TableToolbar, StatusBadge, EmptyState, SegmentedTabs } from '@/components/ui';
import { useDisplayPreferences, getDensityStyles } from '@/utils/displayPreferences';
import { createPortal } from 'react-dom';
import { formatPhone, formatEntityCode } from '@/utils/formatters';
import { validateEmail, validatePhone, validateEntityCode } from '@/utils/validators';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';

const USER_COLUMNS = [
  { id: 'sno', label: 'S.No.' },
  { id: 'user', label: 'User Details', alwaysVisible: true },
  { id: 'employeeCode', label: 'Emp Code' },
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'role', label: 'Role' },
  { id: 'assignedCompanies', label: 'Companies' },
  { id: 'status', label: 'Status' },
  { id: 'pushStatus', label: 'Push & Device' },
  { id: 'lastLoginAt', label: 'Last Login' },
  { id: 'lastAppActiveAt', label: 'Last App Active' },
  { id: 'createdAt', label: 'Created At' },
  { id: 'actions', label: 'Actions', alwaysVisible: true }
];

const getUserFullName = (user) => {
  if (!user) return '';
  const parts = [user.firstName, user.lastName].filter(Boolean);
  if (parts.length > 0) return parts.join(' ');
  return user.name || 'User';
};

const formatAssignedCompanies = (user) => {
  if (Array.isArray(user?.assignedCompanies) && user.assignedCompanies.length > 0) {
    return user.assignedCompanies.map((c) => c?.name || c).join(', ');
  }
  if (Array.isArray(user?.assignedCompanyIds) && user.assignedCompanyIds.length > 0) {
    return user.assignedCompanyIds
      .map((c) => (typeof c === 'object' && c !== null ? (c.name || c._id) : c))
      .join(', ');
  }
  return '-';
};

const USER_EXPORT_COLUMNS = [
  { id: 'sno', label: 'S.No', width: 6, defaultSelected: true, getValue: (_u, idx) => idx + 1 },
  { id: 'userId', label: 'User ID', width: 26, defaultSelected: false, getValue: (u) => u._id || u.id || '-' },
  { id: 'name', label: 'Name', width: 22, defaultSelected: true, getValue: (u) => getUserFullName(u) },
  { id: 'employeeCode', label: 'Employee Code', width: 15, defaultSelected: true, getValue: (u) => u.employeeCode || u.employeeId || '-' },
  { id: 'email', label: 'Email', width: 28, defaultSelected: true, getValue: (u) => u.email || '-' },
  { id: 'phone', label: 'Phone', width: 16, defaultSelected: true, getValue: (u) => u.phone || u.mobile || '-' },
  { id: 'role', label: 'Role', width: 18, defaultSelected: true, getValue: (u) => formatRoleName(u.role) },
  { id: 'status', label: 'Status', width: 10, defaultSelected: true, getValue: (u) => (u.isActive !== false ? 'ACTIVE' : 'INACTIVE') },
  { id: 'assignedCompanies', label: 'Assigned Companies', width: 28, defaultSelected: true, getValue: formatAssignedCompanies },
  { id: 'pushNotifications', label: 'Push Notifications', width: 18, defaultSelected: false, getValue: (u) => (u.pushNotificationEnabled ? 'Enabled' : 'Disabled') },
  { id: 'devicePlatform', label: 'Device Platform', width: 16, defaultSelected: false, getValue: (u) => u.devicePlatform || '-' },
  { id: 'reportingManager', label: 'Reporting Manager', width: 20, defaultSelected: false, getValue: (u) => u.reportingManager || '-' },
  { id: 'territory', label: 'Territory', width: 16, defaultSelected: false, getValue: (u) => u.territory || '-' },
  { id: 'emergencyContact', label: 'Emergency Contact', width: 18, defaultSelected: false, getValue: (u) => u.emergencyContact || '-' },
  { id: 'lastLoginAt', label: 'Last Login', width: 20, defaultSelected: false, getValue: (u) => (u.lastLoginAt ? formatDateTimeDDMMYYYY(u.lastLoginAt) : 'Never') },
  { id: 'lastAppActiveAt', label: 'Last App Active', width: 20, defaultSelected: false, getValue: (u) => (u.lastAppActiveAt ? formatDateTimeDDMMYYYY(u.lastAppActiveAt) : 'Never') },
  { id: 'createdAt', label: 'Joined Date', width: 14, defaultSelected: true, getValue: (u) => (u.createdAt ? formatDateDDMMYYYY(u.createdAt) : '-') }
];

const DEFAULT_EXPORT_COLUMN_IDS = USER_EXPORT_COLUMNS.filter((c) => c.defaultSelected).map((c) => c.id);

const getRoleBadgeClass = (role) => {
  switch ((role || '').toUpperCase()) {
    case 'ADMIN':
      return 'bg-purple-500/60 dark:bg-purple-500/10 text-white dark:text-purple-600 border-purple-500/20';
    case 'SALES_EXECUTIVE':
      return 'bg-blue-500/60 dark:bg-blue-500/10 text-white dark:text-blue-600 border-blue-500/20';
    case 'SALES_HEAD':
      return 'bg-indigo-500/60 dark:bg-indigo-500/10 text-white dark:text-indigo-600 border-indigo-500/20';
    case 'WAREHOUSE':
      return 'bg-amber-500/60 dark:bg-amber-500/10 text-white dark:text-amber-600 border-amber-500/20';
    case 'BILLING_TEAM':
    case 'BILLING':
      return 'bg-emerald-500/60 dark:bg-emerald-500/10 text-white dark:text-emerald-600 border-emerald-500/20';
    case 'PROCUREMENT_TEAM':
      return 'bg-cyan-500/60 dark:bg-cyan-500/10 text-white dark:text-cyan-600 border-cyan-500/20';
    default:
      return 'bg-slate-500/60 dark:bg-slate-500/10 text-white dark:text-slate-600 border-slate-500/20';
  }
};

const formatRoleName = (role) => {
  if (!role) return 'N/A';
  return role.replace(/_/g, ' ');
};

const formatRelativeTime = (dateString) => {
  if (!dateString) return 'Never';
  const date = new Date(dateString);
  if (isNaN(date.getTime()) || date.getTime() === 0) return 'Never';

  const now = new Date();
  const diffMs = now - date;
  if (diffMs < 0) return 'Just now';

  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatDateDDMMYYYY(date);
};

const UsersList = () => {
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const { user: currentUser, hasPermission } = useAuth() || {};
  const isAdmin = String(currentUser?.role || '').toLowerCase() === 'admin';
  const canManageUsers = isAdmin || Boolean(hasPermission?.('MANAGE_USERS'));
  const canManageRoles = isAdmin || Boolean(hasPermission?.(['MANAGE_USERS', 'MANAGE_ROLES']));
  const canManageSessions = isAdmin || Boolean(hasPermission?.('MANAGE_USER_SESSIONS'));
  const [users, setUsers] = useState([]);
  const [dynamicRoles, setDynamicRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Set / Reset Password Modal (PATCH /users/{id}/password)
  const [passwordModalUser, setPasswordModalUser] = useState(null);
  const [passwordForm, setPasswordForm] = useState({ password: '', confirmPassword: '', invalidateSessions: true });
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);

  // Billing Assignment Modal (PATCH / PUT /users/{id}/billing-assignment)
  const [billingAssignUser, setBillingAssignUser] = useState(null);
  const [billingAssignForm, setBillingAssignForm] = useState({
    assignedBillingUserId: '',
    assignedBillingUserIds: [],
    assignedBillingRole: '',
    assignedSalesExecutiveIds: [],
    poVisibilityScope: 'AUTO',
    syncReverse: true
  });
  const [billingAssignSubmitting, setBillingAssignSubmitting] = useState(false);
  const [billingUserSearch, setBillingUserSearch] = useState('');
  const [salesExecSearch, setSalesExecSearch] = useState('');

  const handleOpenPasswordModal = (targetUser) => {
    setPasswordModalUser(targetUser);
    setPasswordForm({ password: '', confirmPassword: '', invalidateSessions: true });
    setShowResetPassword(false);
  };

  const handleSubmitPasswordReset = async (e) => {
    e.preventDefault();
    const targetId = passwordModalUser?._id || passwordModalUser?.id;
    if (!targetId) return;
    if (!passwordForm.password || passwordForm.password.length < 6) {
      toast?.error?.('Password must be at least 6 characters.');
      return;
    }
    if (passwordForm.password !== passwordForm.confirmPassword) {
      toast?.error?.('Passwords do not match.');
      return;
    }
    setPasswordSubmitting(true);
    try {
      const res = await setUserPasswordApi(targetId, {
        password: passwordForm.password,
        newPassword: passwordForm.password,
        invalidateSessions: passwordForm.invalidateSessions
      });
      toast?.success?.(res?.data?.message || 'User password updated successfully.');
      setPasswordModalUser(null);
    } catch (err) {
      toast?.error?.(err.response?.data?.message || err.message || 'Failed to update password.');
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const handleOpenBillingAssignmentModal = (targetUser) => {
    setBillingAssignUser(targetUser);
    setBillingUserSearch('');
    setSalesExecSearch('');
    const toIdList = (arr) =>
      Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' ? (x?._id || x?.id) : x)).filter(Boolean) : [];
    const primaryBillingId =
      typeof targetUser?.assignedBillingUserId === 'object'
        ? (targetUser.assignedBillingUserId?._id || targetUser.assignedBillingUserId?.id || '')
        : (targetUser?.assignedBillingUserId || '');

    setBillingAssignForm({
      assignedBillingUserId: primaryBillingId,
      assignedBillingUserIds: toIdList(targetUser?.assignedBillingUserIds),
      assignedBillingRole: targetUser?.assignedBillingRole || '',
      assignedSalesExecutiveIds: toIdList(targetUser?.assignedSalesExecutiveIds),
      poVisibilityScope: targetUser?.poVisibilityScope || 'AUTO',
      syncReverse: true
    });
  };

  const toggleIdInBillingForm = (field, id) => {
    setBillingAssignForm((prev) => {
      const set = new Set(prev[field] || []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...prev, [field]: Array.from(set) };
    });
  };

  const handleSubmitBillingAssignment = async (e) => {
    e.preventDefault();
    const targetId = billingAssignUser?._id || billingAssignUser?.id;
    if (!targetId) return;

    setBillingAssignSubmitting(true);
    try {
      const payload = {
        ...(billingAssignForm.assignedBillingUserId ? { assignedBillingUserId: billingAssignForm.assignedBillingUserId } : {}),
        ...(billingAssignForm.assignedBillingUserIds.length > 0 ? { assignedBillingUserIds: billingAssignForm.assignedBillingUserIds } : {}),
        ...(billingAssignForm.assignedBillingRole ? { assignedBillingRole: billingAssignForm.assignedBillingRole } : {}),
        ...(billingAssignForm.assignedSalesExecutiveIds.length > 0 ? { assignedSalesExecutiveIds: billingAssignForm.assignedSalesExecutiveIds } : {}),
        poVisibilityScope: billingAssignForm.poVisibilityScope || 'AUTO',
        syncReverse: Boolean(billingAssignForm.syncReverse)
      };
      const res = await updateUserBillingAssignmentApi(targetId, payload);
      const updated = res?.data?.data;
      if (updated) {
        setUsers((prev) => prev.map((u) => ((u._id || u.id) === targetId ? { ...u, ...updated } : u)));
        setDrawerUser((prev) => (prev && (prev._id || prev.id) === targetId ? { ...prev, ...updated } : prev));
      }
      toast?.success?.(res?.data?.message || 'Billing assignment updated and synced.');
      setBillingAssignUser(null);
    } catch (err) {
      toast?.error?.(err.response?.data?.message || err.message || 'Failed to update billing assignment.');
    } finally {
      setBillingAssignSubmitting(false);
    }
  };
  const navigate = useNavigate();
  const { id: urlUserId } = useParams();

  // Search and Filter Params
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSearchParam = searchParams.get('search') || searchParams.get('userId') || '';
  const [searchInput, setSearchInput] = useState(rawSearchParam);
  const lastPushedSearchRef = useRef(rawSearchParam);
  const searchTerm = rawSearchParam;
  const currentPage = parseInt(searchParams.get('page') || '1', 10);

  const selectedRole = searchParams.get('role') || '';
  const selectedStatus = searchParams.get('status') || '';
  const selectedPushFilter = searchParams.get('push') || '';
  const sortKey = searchParams.get('sortKey') || 'createdAt';
  const sortOrder = searchParams.get('sortOrder') || 'desc';
  const userTab = searchParams.get('tab') || 'all';

  // Toggle Filters Visibility (matching Firms.jsx)
  const [isFiltersVisible, setIsFiltersVisible] = useState(() => Boolean(selectedRole || selectedPushFilter));
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef(null);

  useEffect(() => {
    if (!isActionsMenuOpen) return;
    const handleClickOutside = (e) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target)) {
        setIsActionsMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsActionsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isActionsMenuOpen]);

  // Count active non-default dropdown filters
  const activeFiltersCount = useMemo(() => {
    return [
      Boolean(selectedRole),
      Boolean(selectedPushFilter)
    ].filter(Boolean).length;
  }, [selectedRole, selectedPushFilter]);

  const handleClearDropdowns = () => {
    setSearchParams(prev => {
      prev.delete('role');
      prev.delete('push');
      prev.set('page', '1');
      return prev;
    });
  };


  // Pagination & Display Preferences
  const { preferences: displayPrefs, updateTableColumnVisibility, resetTableColumnVisibility } = useDisplayPreferences();
  const densityStyles = getDensityStyles(displayPrefs.density);
  const userColumnVisibility = displayPrefs.columnVisibility?.users || {};
  const isColVisible = (colId) => userColumnVisibility[colId] !== false;
  const usersPerPage = displayPrefs.rowsPerPage || 10;

  const { setUsersUnreadCount } = useOutletContext() || {};

  const setCurrentPage = (pageVal) => {
    const pageNum = typeof pageVal === 'function' ? pageVal(currentPage) : pageVal;
    setSearchParams(prev => {
      prev.set('page', String(pageNum));
      return prev;
    });
  };

  const handleFilterChange = (key, value) => {
    setSearchParams(prev => {
      if (value) {
        prev.set(key, value);
      } else {
        prev.delete(key);
      }
      prev.set('page', '1');
      return prev;
    });
  };

  const handleSortChange = (key) => {
    setSearchParams(prev => {
      const effectiveKey = prev.get('sortKey') || 'createdAt';
      const effectiveOrder = prev.get('sortOrder') || 'desc';

      if (effectiveKey === key) {
        if (effectiveOrder === 'asc') {
          if (key === 'createdAt') {
            prev.delete('sortKey');
            prev.delete('sortOrder');
          } else {
            prev.set('sortOrder', 'desc');
          }
        } else if (key === 'createdAt') {
          prev.set('sortKey', 'createdAt');
          prev.set('sortOrder', 'asc');
        } else {
          prev.delete('sortKey');
          prev.delete('sortOrder');
        }
      } else {
        prev.set('sortKey', key);
        prev.set('sortOrder', 'asc');
      }
      prev.set('page', '1');
      return prev;
    });
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setSearchParams(prev => {
      prev.delete('search');
      prev.delete('userId');
      prev.delete('role');
      prev.delete('status');
      prev.delete('push');
      prev.delete('sortKey');
      prev.delete('sortOrder');
      prev.delete('tab');
      prev.set('page', '1');
      return prev;
    });
  };

  // Sync local input with URL search param
  useEffect(() => {
    const urlSearch = searchParams.get('search') || searchParams.get('userId') || '';
    if (urlSearch !== lastPushedSearchRef.current) {
      setSearchInput(urlSearch);
      lastPushedSearchRef.current = urlSearch;
    }
  }, [searchParams]);

  // Debounce search updates to URL
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      setSearchParams(prev => {
        const currentSearch = prev.get('search') || '';
        if (searchInput === currentSearch) return prev;

        if (searchInput) {
          prev.set('search', searchInput);
        } else {
          prev.delete('search');
        }
        prev.set('page', '1');
        lastPushedSearchRef.current = searchInput;
        return prev;
      }, { replace: true });
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [searchInput, setSearchParams]);

  // Fetch users from GET /users
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getUsersApi();
      let userList = [];

      if (response && response.data) {
        if (Array.isArray(response.data.data)) {
          userList = response.data.data;
        } else if (Array.isArray(response.data)) {
          userList = response.data;
        } else if (Array.isArray(response.data.users)) {
          userList = response.data.users;
        } else if (response.data.data && Array.isArray(response.data.data.users)) {
          userList = response.data.data.users;
        }
      }

      setUsers(userList);

      // Keep drawer user data in sync if open
      setDrawerUser((prev) => {
        if (!prev) return null;
        const fresh = userList.find((u) => (u._id || u.id) === (prev._id || prev.id));
        return fresh ? { ...prev, ...fresh } : prev;
      });

      if (setUsersUnreadCount) {
        setUsersUnreadCount(0);
      }
      window.dispatchEvent(new CustomEvent('users-updated', { detail: { users: userList } }));
    } catch (err) {
      console.error('Fetch users error:', err);
      setError(err.response?.data?.message || 'Failed to load users data.');
    } finally {
      setLoading(false);
    }
  }, [setUsersUnreadCount]);

  // Initial Load
  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);


  // Tab Filtering
  const tabFilteredUsers = useMemo(() => {
    switch (userTab) {
      case 'active':
        return users.filter(u => u.isActive === true);
      case 'inactive':
        return users.filter(u => u.isActive === false);
      case 'SALES_EXECUTIVE':
        return users.filter(u => (u.role || '').toUpperCase() === 'SALES_EXECUTIVE');
      case 'ADMIN':
        return users.filter(u => (u.role || '').toUpperCase() === 'ADMIN');
      case 'assigned':
        return users.filter(u => Array.isArray(u.assignedCompanyIds) && u.assignedCompanyIds.length > 0);
      default:
        return users;
    }
  }, [users, userTab]);

  // Search & Secondary Filter
  const filteredUsers = useMemo(() => {
    const term = (searchTerm || '').toLowerCase().trim();

    return tabFilteredUsers.filter(user => {
      // Role Filter
      if (selectedRole && (user.role || '').toUpperCase() !== selectedRole.toUpperCase()) {
        return false;
      }

      // Status Filter
      if (selectedStatus && selectedStatus !== 'all') {
        const isActiveStr = user.isActive ? 'active' : 'inactive';
        if (isActiveStr !== selectedStatus.toLowerCase()) {
          return false;
        }
      }

      // Push Notification Filter
      if (selectedPushFilter === 'enabled' && !user.pushNotificationEnabled) {
        return false;
      }
      if (selectedPushFilter === 'disabled' && Boolean(user.pushNotificationEnabled)) {
        return false;
      }

      // Search Query
      if (term) {
        const fullName = getUserFullName(user).toLowerCase();
        const firstName = (user.firstName || '').toLowerCase();
        const lastName = (user.lastName || '').toLowerCase();
        const email = (user.email || '').toLowerCase();
        const phone = (user.phone || '').toLowerCase();
        const id = String(user._id || user.id || user.userId || '').toLowerCase();
        const employeeCode = (user.employeeCode || '').toLowerCase();
        const role = (user.role || '').toLowerCase();
        const statusText = user.isActive ? 'active' : 'inactive';
        const reportingManager = (user.reportingManager || '').toLowerCase();
        const devicePlatform = (user.devicePlatform || '').toLowerCase();
        const pushPermission = (user.pushPermissionStatus || '').toLowerCase();
        const assignedCompaniesMatch = Array.isArray(user.assignedCompanyIds) &&
          user.assignedCompanyIds.some(cid => String(cid).toLowerCase().includes(term));

        const createdAtStr = user.createdAt ? formatDateDDMMYYYY(user.createdAt).toLowerCase() : '';

        const matches = fullName.includes(term) ||
          firstName.includes(term) ||
          lastName.includes(term) ||
          email.includes(term) ||
          phone.includes(term) ||
          id.includes(term) ||
          employeeCode.includes(term) ||
          role.includes(term) ||
          statusText.includes(term) ||
          reportingManager.includes(term) ||
          devicePlatform.includes(term) ||
          pushPermission.includes(term) ||
          assignedCompaniesMatch ||
          createdAtStr.includes(term);

        if (!matches) return false;
      }

      return true;
    });
  }, [tabFilteredUsers, selectedRole, selectedStatus, selectedPushFilter, searchTerm]);

  // Sorting
  const sortedUsers = useMemo(() => {
    if (!sortKey) return filteredUsers;
    const list = [...filteredUsers];

    list.sort((a, b) => {
      let aVal = a[sortKey];
      let bVal = b[sortKey];

      if (sortKey === 'name') {
        aVal = getUserFullName(a).toLowerCase();
        bVal = getUserFullName(b).toLowerCase();
      } else if (sortKey === 'assignedCompanies') {
        aVal = Array.isArray(a.assignedCompanyIds) ? a.assignedCompanyIds.length : 0;
        bVal = Array.isArray(b.assignedCompanyIds) ? b.assignedCompanyIds.length : 0;
      } else if (sortKey === 'createdAt' || sortKey === 'updatedAt' || sortKey === 'lastLoginAt' || sortKey === 'lastAppActiveAt' || sortKey === 'lastPushTokenAt') {
        aVal = aVal ? new Date(aVal).getTime() : 0;
        bVal = bVal ? new Date(bVal).getTime() : 0;
      } else if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = (bVal || '').toLowerCase();
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }, [filteredUsers, sortKey, sortOrder]);

  // Role dropdown options (combines live GET /roles + existing users)
  const assignableRoleOptions = useMemo(() => {
    const activeDynamic = dynamicRoles.filter((r) => r.isActive !== false && r.name);
    if (activeDynamic.length > 0) {
      return activeDynamic.map((r) => ({
        value: String(r.name).toUpperCase(),
        label: r.displayName || formatRoleName(r.name)
      }));
    }
    return [
      { value: 'SALES_EXECUTIVE', label: 'Sales Executive' },
      { value: 'BILLING_TEAM', label: 'Billing Team' },
      { value: 'PROCUREMENT_TEAM', label: 'Procurement Team' },
      { value: 'ADMIN', label: 'Admin' }
    ];
  }, [dynamicRoles]);

  const roleOptions = useMemo(() => {
    const map = new Map();
    dynamicRoles.forEach((r) => {
      if (r.name) {
        map.set(String(r.name).toUpperCase(), r.displayName || formatRoleName(r.name));
      }
    });
    users.forEach((u) => {
      if (u.role) {
        const key = String(u.role).toUpperCase();
        if (!map.has(key)) map.set(key, formatRoleName(u.role));
      }
    });
    return [
      { value: '', label: 'All Roles' },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label }))
    ];
  }, [dynamicRoles, users]);

  // Status counts for segmented filter
  const { activeCount, inactiveCount } = useMemo(() => {
    let active = 0;
    let inactive = 0;
    users.forEach((u) => {
      if (u.isActive) active++;
      else inactive++;
    });
    return { activeCount: active, inactiveCount: inactive };
  }, [users]);

  // Pagination logic
  const totalPages = Math.ceil(sortedUsers.length / usersPerPage) || 1;

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  const indexOfLastUser = currentPage * usersPerPage;
  const indexOfFirstUser = indexOfLastUser - usersPerPage;
  const currentUsers = sortedUsers.slice(indexOfFirstUser, indexOfLastUser);

  // Initial Create form state
  const initialFormstate = {
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    phone: "",
    role: "SALES_EXECUTIVE",
    employeeCode: "",
    poVisibilityScope: "AUTO",
    assignedBillingUserId: "",
    assignedBillingRole: "",
    isActive: true
  };
  
  const [formData, setFormData] = useState(initialFormstate);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [teamAssignModalOpen, setTeamAssignModalOpen] = useState(false);

  // Right-side User Details & Edit Drawer State
  const [drawerUser, setDrawerUser] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isDrawerClosing, setIsDrawerClosing] = useState(false);
  const [drawerTab, setDrawerTab] = useState('overview'); // 'overview' | 'edit' | 'permissions' | 'activity'
  const [userActivity, setUserActivity] = useState(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState('');
  const [permissionsCatalog, setPermissionsCatalog] = useState({ permissions: [], roleDefaults: {} });
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerSaving, setDrawerSaving] = useState(false);
  const [drawerSaveError, setDrawerSaveError] = useState('');
  const [drawerEditForm, setDrawerEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: 'SALES_EXECUTIVE',
    employeeCode: '',
    profileImage: '',
    reportingManager: '',
    territory: '',
    emergencyContact: '',
    poVisibilityScope: 'AUTO',
    assignedBillingUserId: '',
    assignedBillingUserIds: [],
    assignedBillingRole: '',
    assignedSalesExecutiveIds: [],
    isActive: true
  });

  // Fetch permissions catalog & dynamic roles once on mount
  useEffect(() => {
    let isMounted = true;
    Promise.all([
      getPermissionsCatalogApi().catch((err) => {
        console.warn('Could not load permissions catalog:', err);
        return null;
      }),
      getRolesApi().catch((err) => {
        console.warn('Could not load dynamic roles:', err);
        return null;
      })
    ])
      .then(([catRes, rolesRes]) => {
        if (!isMounted) return;
        if (catRes) {
          const cat = catRes?.data?.data || catRes?.data || {};
          setPermissionsCatalog({
            permissions: Array.isArray(cat.permissions) ? cat.permissions : [],
            roleDefaults: cat.roleDefaults && typeof cat.roleDefaults === 'object' ? cat.roleDefaults : {}
          });
        }
        if (rolesRes) {
          const body = rolesRes?.data || {};
          const list = Array.isArray(body.data)
            ? body.data
            : Array.isArray(body)
              ? body
              : [];
          setDynamicRoles(list);
        }
      })
      .finally(() => {
        if (isMounted) setLoadingCatalog(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Open User Drawer handler
  const handleOpenUserDrawer = async (user, targetTab = 'overview') => {
    if (!user) return;
    setDrawerUser(user);
    setDrawerTab(targetTab);
    setIsDrawerOpen(true);
    setDrawerSaveError('');
    setUserActivity(null);
    setActivityError('');

    const normalizeIdList = (arr) =>
      Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' ? (x?._id || x?.id) : x)).filter(Boolean) : [];
    const getBillingId = (u) =>
      typeof u?.assignedBillingUserId === 'object'
        ? (u.assignedBillingUserId?._id || u.assignedBillingUserId?.id || '')
        : (u?.assignedBillingUserId || '');

    setDrawerEditForm({
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      email: user.email || '',
      phone: user.phone || '',
      role: user.role || 'SALES_EXECUTIVE',
      employeeCode: user.employeeCode || '',
      profileImage: user.profileImage || '',
      reportingManager: user.reportingManager || '',
      territory: user.territory || '',
      emergencyContact: user.emergencyContact || '',
      poVisibilityScope: user.poVisibilityScope || 'AUTO',
      assignedBillingUserId: getBillingId(user),
      assignedBillingUserIds: normalizeIdList(user.assignedBillingUserIds),
      assignedBillingRole: user.assignedBillingRole || '',
      assignedSalesExecutiveIds: normalizeIdList(user.assignedSalesExecutiveIds),
      isActive: user.isActive !== undefined ? user.isActive : true
    });

    // Fetch full fresh details (for assignedCompanyIds, reportingManager, etc.)
    try {
      setDrawerLoading(true);
      const res = await getUserByIdApi(user._id);
      const fetched = res.data?.data || res.data;
      if (fetched && typeof fetched === 'object' && fetched._id) {
        setDrawerUser((prev) => (prev && prev._id === user._id ? { ...prev, ...fetched } : fetched));
        setUsers((prev) => prev.map((u) => (u._id === fetched._id ? { ...u, ...fetched } : u)));
        setDrawerEditForm({
          firstName: fetched.firstName || '',
          lastName: fetched.lastName || '',
          email: fetched.email || '',
          phone: fetched.phone || '',
          role: fetched.role || 'SALES_EXECUTIVE',
          employeeCode: fetched.employeeCode || '',
          profileImage: fetched.profileImage || '',
          reportingManager: fetched.reportingManager || '',
          territory: fetched.territory || '',
          emergencyContact: fetched.emergencyContact || '',
          poVisibilityScope: fetched.poVisibilityScope || 'AUTO',
          assignedBillingUserId: getBillingId(fetched),
          assignedBillingUserIds: normalizeIdList(fetched.assignedBillingUserIds),
          assignedBillingRole: fetched.assignedBillingRole || '',
          assignedSalesExecutiveIds: normalizeIdList(fetched.assignedSalesExecutiveIds),
          isActive: fetched.isActive !== undefined ? fetched.isActive : true
        });
      }
    } catch (err) {
      console.error('Failed to fetch full user details:', err);
    } finally {
      setDrawerLoading(false);
    }
  };

  // Close User Drawer handler with smooth exit animation
  const handleCloseDrawer = () => {
    if (isDrawerClosing) return;
    setIsDrawerClosing(true);
    setTimeout(() => {
      setIsDrawerOpen(false);
      setIsDrawerClosing(false);
      setDrawerUser(null);
      setDrawerSaveError('');
      setUserActivity(null);
      setActivityError('');
      if (urlUserId) {
        navigate('/users', { replace: true });
      }
    }, 280);
  };

  // Sync with URL parameter (/users/:id)
  const lastOpenedUrlIdRef = useRef(null);
  useEffect(() => {
    if (!urlUserId) {
      lastOpenedUrlIdRef.current = null;
      return;
    }
    if (lastOpenedUrlIdRef.current === urlUserId) return;

    const match = users.find((u) => u._id === urlUserId);
    if (match) {
      lastOpenedUrlIdRef.current = urlUserId;
      handleOpenUserDrawer(match);
    } else if (!loading) {
      lastOpenedUrlIdRef.current = urlUserId;
      getUserByIdApi(urlUserId)
        .then((res) => {
          const data = res.data?.data || res.data;
          if (data && data._id) {
            handleOpenUserDrawer(data);
          }
        })
        .catch((err) => {
          console.error('Failed to load user from URL param:', err);
        });
    }
  }, [urlUserId, users, loading]);

  // Fetch user order activity (GET /users/{id}/activity)
  const fetchUserActivity = useCallback(async (userId) => {
    if (!userId) return;
    setActivityLoading(true);
    setActivityError('');
    try {
      const res = await getUserActivityApi(userId);
      const data = res.data?.data || res.data || null;
      setUserActivity(data);
    } catch (err) {
      console.error('Failed to fetch user activity:', err);
      setActivityError(err.response?.data?.message || 'Failed to load user order activity.');
    } finally {
      setActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDrawerOpen && drawerTab === 'activity' && drawerUser?._id) {
      fetchUserActivity(drawerUser._id);
    }
  }, [isDrawerOpen, drawerTab, drawerUser?._id, fetchUserActivity]);

  // Stepper navigation among sortedUsers
  const selectedUserIndex = useMemo(() => {
    if (!drawerUser) return -1;
    return sortedUsers.findIndex((u) => u._id === drawerUser._id);
  }, [drawerUser, sortedUsers]);

  const canGoPrevUser = selectedUserIndex > 0;
  const canGoNextUser = selectedUserIndex >= 0 && selectedUserIndex < sortedUsers.length - 1;

  const handlePrevUser = () => {
    if (canGoPrevUser) {
      handleOpenUserDrawer(sortedUsers[selectedUserIndex - 1], drawerTab);
    }
  };

  const handleNextUser = () => {
    if (canGoNextUser) {
      handleOpenUserDrawer(sortedUsers[selectedUserIndex + 1], drawerTab);
    }
  };

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isDrawerOpen) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (e.key === 'Escape') {
        handleCloseDrawer();
      } else if (e.key === 'ArrowLeft' && canGoPrevUser && drawerTab === 'overview') {
        handlePrevUser();
      } else if (e.key === 'ArrowRight' && canGoNextUser && drawerTab === 'overview') {
        handleNextUser();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, canGoPrevUser, canGoNextUser, drawerTab, selectedUserIndex]);

  // Drawer status toggle
  const handleToggleDrawerUserStatus = async () => {
    if (!drawerUser) return;
    const targetId = drawerUser._id;
    const newStatus = !drawerUser.isActive;
    const actionText = newStatus ? 'activate' : 'deactivate';

    const isConfirmed = await confirm(`Are you sure you want to ${actionText} user "${getUserFullName(drawerUser)}"?`);
    if (!isConfirmed) return;

    setActionLoadingId(targetId);
    try {
      const res = await updateUserStatusApi(targetId, newStatus);
      toast.success(res.data?.message || `User ${actionText}d successfully!`);
      setDrawerUser((prev) => (prev ? { ...prev, isActive: newStatus } : null));
      setUsers((prev) => prev.map((u) => (u._id === targetId ? { ...u, isActive: newStatus } : u)));
    } catch (err) {
      console.error('Status toggle error:', err);
      toast.error(err.response?.data?.message || `Failed to ${actionText} user.`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Drawer delete user
  const handleDeleteDrawerUser = async () => {
    if (!drawerUser) return;
    const targetId = drawerUser._id;
    const label = getUserFullName(drawerUser) || drawerUser.email || targetId;
    const isConfirmed = await confirm(
      `Permanently delete user "${label}"? This action cannot be undone.`
    );
    if (!isConfirmed) return;

    setActionLoadingId(targetId);
    try {
      const res = await deleteUserApi(targetId);
      toast.success(res?.data?.message || `User "${label}" deleted successfully.`);
      setUsers((prev) => prev.filter((u) => u._id !== targetId));
      handleCloseDrawer();
    } catch (err) {
      console.error('Delete user error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete user.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Drawer edit input change
  const handleDrawerInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    let formattedValue = value;
    if (name === 'phone') {
      formattedValue = formatPhone(value);
    } else if (name === 'employeeCode') {
      formattedValue = formatEntityCode(value);
    }
    setDrawerEditForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : formattedValue
    }));
    if (drawerSaveError) setDrawerSaveError('');
  };

  // Drawer edit submit handler
  const handleSaveDrawerUser = async (e) => {
    e.preventDefault();
    setDrawerSaveError('');

    if (!drawerEditForm.firstName.trim()) {
      return setDrawerSaveError('First name is required.');
    }
    const phoneVal = validatePhone(drawerEditForm.phone);
    if (!phoneVal.isValid) {
      return setDrawerSaveError(phoneVal.error);
    }
    if (drawerEditForm.employeeCode) {
      const codeVal = validateEntityCode(drawerEditForm.employeeCode);
      if (!codeVal.isValid) {
        return setDrawerSaveError(`Employee code: ${codeVal.error}`);
      }
    }

    setDrawerSaving(true);
    try {
      const payload = {
        firstName: drawerEditForm.firstName.trim(),
        lastName: drawerEditForm.lastName.trim(),
        ...(drawerEditForm.email?.trim() ? { email: drawerEditForm.email.trim() } : {}),
        phone: drawerEditForm.phone.trim(),
        role: drawerEditForm.role,
        employeeCode: drawerEditForm.employeeCode.trim(),
        profileImage: drawerEditForm.profileImage.trim(),
        reportingManager: drawerEditForm.reportingManager.trim(),
        territory: drawerEditForm.territory.trim(),
        emergencyContact: drawerEditForm.emergencyContact.trim(),
        poVisibilityScope: drawerEditForm.poVisibilityScope || 'AUTO',
        ...(drawerEditForm.assignedBillingUserId ? { assignedBillingUserId: drawerEditForm.assignedBillingUserId } : {}),
        ...(Array.isArray(drawerEditForm.assignedBillingUserIds) ? { assignedBillingUserIds: drawerEditForm.assignedBillingUserIds } : {}),
        ...(drawerEditForm.assignedBillingRole ? { assignedBillingRole: drawerEditForm.assignedBillingRole } : {}),
        ...(Array.isArray(drawerEditForm.assignedSalesExecutiveIds) ? { assignedSalesExecutiveIds: drawerEditForm.assignedSalesExecutiveIds } : {}),
        isActive: Boolean(drawerEditForm.isActive)
      };

      const res = await updateUserApi(drawerUser._id, payload);
      const updatedUser = res.data?.data ? res.data.data : { ...drawerUser, ...payload };

      toast.success(res.data?.message || 'User profile updated successfully!');
      setDrawerUser(updatedUser);
      setUsers((prev) => prev.map((u) => (u._id === drawerUser._id ? { ...u, ...updatedUser } : u)));
      setDrawerTab('overview');
    } catch (err) {
      console.error('Update user error:', err);
      setDrawerSaveError(err.response?.data?.message || 'Failed to update user profile. Please try again.');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    let formattedValue = value;
    if (name === 'phone') {
      formattedValue = formatPhone(value);
    } else if (name === 'employeeCode') {
      formattedValue = formatEntityCode(value);
    }
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : formattedValue,
    }));
    if (formError) setFormError('');
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setFormError('');

    // 1. Client-side Validations
    if (!formData.firstName.trim()) {
      return setFormError('First name is required.');
    }
    const emailVal = validateEmail(formData.email);
    if (!emailVal.isValid) {
      return setFormError(emailVal.error);
    }
    if (!formData.password || formData.password.length < 6) {
      return setFormError('Password must be at least 6 characters.');
    }
    const phoneVal = validatePhone(formData.phone);
    if (!phoneVal.isValid) {
      return setFormError(phoneVal.error);
    }
    if (formData.employeeCode?.trim()) {
      const codeVal = validateEntityCode(formData.employeeCode);
      if (!codeVal.isValid) {
        return setFormError(`Employee Code: ${codeVal.error}`);
      }
    }

    setSubmitting(true);
    try {
      // 2. Send payload to backend
      const payload = {
        firstName: formData.firstName.trim(),
        email: formData.email.trim(),
        password: formData.password,
        phone: formData.phone.trim(),
        role: formData.role || 'SALES_EXECUTIVE',
        poVisibilityScope: formData.poVisibilityScope || 'AUTO',
        ...(formData.assignedBillingUserId ? { assignedBillingUserId: formData.assignedBillingUserId } : {}),
        ...(formData.assignedBillingRole ? { assignedBillingRole: formData.assignedBillingRole } : {}),
        isActive: formData.isActive !== false,
        assignedCompanyIds: []
      };
      if (formData.lastName?.trim()) {
        payload.lastName = formData.lastName.trim();
      }
      if (formData.employeeCode?.trim()) {
        payload.employeeCode = formData.employeeCode.trim();
      }

      const response = await createUserApi(payload);

      // 3. User feedback
      toast.success(response.data?.message || 'User created successfully!');

      // 4. Reset form & close modal
      setFormData(initialFormstate);
      setShowPassword(false);
      setIsCreateModalOpen(false);

      // 5. Re-fetch table so the new user appears immediately
      fetchUsers();
    } catch (err) {
      console.error('Create user error:', err);
      setFormError(err.response?.data?.message || 'Failed to create user. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle User Active Status (PATCH /users/{id}/status)
  const handleToggleUserStatus = async (user) => {
    if (!user) return;
    const targetId = user._id;
    const newStatus = !user.isActive;
    const actionText = newStatus ? 'activate' : 'deactivate';

    const isConfirmed = await confirm(`Are you sure you want to ${actionText} user "${getUserFullName(user)}"?`);
    if (!isConfirmed) return;

    setActionLoadingId(targetId);
    try {
      const res = await updateUserStatusApi(targetId, newStatus);
      toast.success(res.data?.message || `User ${actionText}d successfully!`, {
        onUndo: () => {
          updateUserStatusApi(targetId, !newStatus).then(() => {
            setUsers(prev => prev.map(u => u._id === targetId ? { ...u, isActive: !newStatus } : u));
            toast.info(`Reverted status for user "${getUserFullName(user)}".`);
          }).catch(err => {
            toast.error(err.response?.data?.message || 'Failed to revert user status.');
          });
        }
      });
      setUsers(prev => prev.map(u => u._id === targetId ? { ...u, isActive: newStatus } : u));
    } catch (err) {
      console.error('Status toggle error:', err);
      toast.error(err.response?.data?.message || `Failed to ${actionText} user.`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Bulk Operations State
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState(new Set());
  const [bulkRoleModalOpen, setBulkRoleModalOpen] = useState(false);
  const [bulkSelectedRole, setBulkSelectedRole] = useState('SALES_EXECUTIVE');
  const [batchProgress, setBatchProgress] = useState({
    isOpen: false,
    taskTitle: '',
    total: 0,
    current: 0,
    successCount: 0,
    failureCount: 0,
    logs: [],
    isFinished: false
  });
  const abortBatchRef = useRef(false);

  // Force Logout State (Single User, Bulk Selected Users, or Force Logout All by Role)
  const [forceLogoutModal, setForceLogoutModal] = useState({
    isOpen: false,
    mode: 'single', // 'single' | 'all' | 'bulk'
    targetUser: null,
    role: 'ALL',
    reason: 'Session reset by Administrator',
    clearPushTokens: true
  });
  const [forceLogoutSubmitting, setForceLogoutSubmitting] = useState(false);
  const [forceLogoutError, setForceLogoutError] = useState('');

  useEffect(() => {
    if (!forceLogoutModal.isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !forceLogoutSubmitting) {
        setForceLogoutModal((prev) => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [forceLogoutModal.isOpen, forceLogoutSubmitting]);

  const forceLogoutRoleOptions = useMemo(() => {
    const map = new Map();
    [
      { value: 'ADMIN', label: 'Admin' },
      { value: 'BILLING_TEAM', label: 'Billing Team' },
      { value: 'PROCUREMENT_TEAM', label: 'Procurement Team' },
      { value: 'SALES_EXECUTIVE', label: 'Sales Executive' }
    ].forEach((r) => map.set(r.value, r.label));
    dynamicRoles.forEach((r) => {
      if (r.name) map.set(String(r.name).toUpperCase(), r.displayName || formatRoleName(r.name));
    });
    users.forEach((u) => {
      if (u.role) {
        const key = String(u.role).toUpperCase();
        if (!map.has(key)) map.set(key, formatRoleName(u.role));
      }
    });
    return [
      { value: 'ALL', label: 'All Roles (Everyone)' },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label }))
    ];
  }, [dynamicRoles, users]);

  const handleOpenForceLogoutUser = (targetUser) => {
    if (!targetUser?._id) return;
    setForceLogoutError('');
    setForceLogoutModal({
      isOpen: true,
      mode: 'single',
      targetUser,
      role: 'ALL',
      reason: 'Session reset by Administrator',
      clearPushTokens: true
    });
  };

  const handleOpenForceLogoutAll = () => {
    setForceLogoutError('');
    setForceLogoutModal({
      isOpen: true,
      mode: 'all',
      targetUser: null,
      role: selectedRole ? String(selectedRole).toUpperCase() : 'ALL',
      reason: 'Mandatory security sign-out',
      clearPushTokens: true
    });
  };

  const handleOpenBulkForceLogout = () => {
    if (selectedUserIds.size === 0) return;
    setForceLogoutError('');
    setForceLogoutModal({
      isOpen: true,
      mode: 'bulk',
      targetUser: null,
      role: 'ALL',
      reason: 'Session reset by Administrator',
      clearPushTokens: true
    });
  };

  const handleSubmitForceLogout = async (e) => {
    e.preventDefault();
    const trimmedReason = forceLogoutModal.reason.trim();
    if (!trimmedReason) {
      setForceLogoutError('Please provide a reason for forcing logout.');
      return;
    }

    setForceLogoutError('');

    if (forceLogoutModal.mode === 'bulk') {
      const selectedUsers = users.filter((u) => selectedUserIds.has(u._id));
      if (selectedUsers.length === 0) return;
      const clearPushTokens = Boolean(forceLogoutModal.clearPushTokens);
      setForceLogoutModal((prev) => ({ ...prev, isOpen: false }));
      await runBatchTask({
        taskTitle: `Force Logout ${selectedUsers.length} Selected User(s)`,
        items: selectedUsers,
        processItemFn: async (userItem) => {
          await forceLogoutUserApi(userItem._id, {
            reason: trimmedReason,
            clearPushTokens
          });
        }
      });
      return;
    }

    setForceLogoutSubmitting(true);
    try {
      if (forceLogoutModal.mode === 'all') {
        const res = await forceLogoutAllUsersApi({
          role: forceLogoutModal.role || 'ALL',
          reason: trimmedReason,
          clearPushTokens: Boolean(forceLogoutModal.clearPushTokens)
        });
        const targetLabel =
          forceLogoutModal.role === 'ALL'
            ? 'all users'
            : `${formatRoleName(forceLogoutModal.role)} users`;
        toast.success(res.data?.message || `Force logout triggered for ${targetLabel}.`);
      } else if (forceLogoutModal.targetUser?._id) {
        const target = forceLogoutModal.targetUser;
        const res = await forceLogoutUserApi(target._id, {
          reason: trimmedReason,
          clearPushTokens: Boolean(forceLogoutModal.clearPushTokens)
        });
        toast.success(
          res.data?.message || `Force logged out "${getUserFullName(target)}" successfully.`
        );
      }
      setForceLogoutModal((prev) => ({ ...prev, isOpen: false }));
    } catch (err) {
      console.error('Force logout error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to force logout.';
      setForceLogoutError(errMsg);
      toast.error(errMsg);
    } finally {
      setForceLogoutSubmitting(false);
    }
  };

  const toggleSelectUser = (id) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllCurrentPageUsers = () => {
    const pageIds = currentUsers.map((u) => u._id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedUserIds.has(id));
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectAllInactiveUsers = () => {
    const inactiveIds = sortedUsers.filter((u) => u.isActive === false).map((u) => u._id);
    setSelectedUserIds(new Set(inactiveIds));
  };

  const selectAllActiveUsers = () => {
    const activeIds = sortedUsers.filter((u) => u.isActive !== false).map((u) => u._id);
    setSelectedUserIds(new Set(activeIds));
  };

  const selectAllPageUsers = () => {
    setSelectedUserIds(new Set(currentUsers.map((u) => u._id)));
  };

  const handleSelectAllFiltered = () => {
    if (sortedUsers.length > 0 && selectedUserIds.size === sortedUsers.length) {
      setSelectedUserIds(new Set());
    } else {
      setSelectedUserIds(new Set(sortedUsers.map((u) => u._id)));
    }
  };

  const runBatchTask = async ({ taskTitle, items, processItemFn }) => {
    abortBatchRef.current = false;
    setBatchProgress({
      isOpen: true,
      taskTitle,
      total: items.length,
      current: 0,
      successCount: 0,
      failureCount: 0,
      logs: [
        {
          time: new Date().toLocaleTimeString(),
          text: `Starting "${taskTitle}" on ${items.length} users...`,
          type: 'info'
        }
      ],
      isFinished: false
    });

    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < items.length; i++) {
      if (abortBatchRef.current) {
        setBatchProgress((p) => ({
          ...p,
          logs: [
            ...p.logs,
            { time: new Date().toLocaleTimeString(), text: 'Batch execution halted by user.', type: 'error' }
          ]
        }));
        break;
      }

      const item = items[i];
      try {
        await processItemFn(item, i);
        successCount++;
        setBatchProgress((p) => ({
          ...p,
          current: i + 1,
          successCount,
          logs: [
            ...p.logs,
            {
              time: new Date().toLocaleTimeString(),
              text: `Success: ${getUserFullName(item)}`,
              type: 'success'
            }
          ]
        }));
      } catch (err) {
        failureCount++;
        setBatchProgress((p) => ({
          ...p,
          current: i + 1,
          failureCount,
          logs: [
            ...p.logs,
            {
              time: new Date().toLocaleTimeString(),
              text: `Error on ${getUserFullName(item)}: ${err.response?.data?.message || err.message}`,
              type: 'error'
            }
          ]
        }));
      }
      await new Promise((r) => setTimeout(r, 40));
    }

    setBatchProgress((p) => ({ ...p, isFinished: true }));
    await fetchUsers();
    setSelectedUserIds(new Set());
    if (failureCount === 0) {
      toast.success(`Batch operation completed. ${successCount} succeeded.`);
    } else {
      toast.info(`Batch operation completed. ${successCount} succeeded, ${failureCount} failed.`);
    }
  };

  const handleBulkActivate = async () => {
    const selectedUsers = users.filter((u) => selectedUserIds.has(u._id));
    if (selectedUsers.length === 0) return;
    const isConfirmed = await confirm(`Are you sure you want to ACTIVATE ${selectedUsers.length} selected user account(s)?`);
    if (!isConfirmed) return;

    await runBatchTask({
      taskTitle: `Bulk Activate ${selectedUsers.length} Users`,
      items: selectedUsers,
      processItemFn: async (userItem) => {
        await updateUserStatusApi(userItem._id, true);
      }
    });
  };

  const handleBulkDeactivate = async () => {
    const selectedUsers = users.filter((u) => selectedUserIds.has(u._id));
    if (selectedUsers.length === 0) return;
    const isConfirmed = await confirm(`Are you sure you want to DEACTIVATE ${selectedUsers.length} selected user account(s)?`);
    if (!isConfirmed) return;

    await runBatchTask({
      taskTitle: `Bulk Deactivate ${selectedUsers.length} Users`,
      items: selectedUsers,
      processItemFn: async (userItem) => {
        await updateUserStatusApi(userItem._id, false);
      }
    });
  };

  const handleBulkChangeRole = async () => {
    const selectedUsers = users.filter((u) => selectedUserIds.has(u._id));
    if (selectedUsers.length === 0) return;
    const roleLabel = formatRoleName(bulkSelectedRole);
    setBulkRoleModalOpen(false);

    await runBatchTask({
      taskTitle: `Bulk Reassign Role (${roleLabel}) to ${selectedUsers.length} Users`,
      items: selectedUsers,
      processItemFn: async (userItem) => {
        await updateUserApi(userItem._id, { role: bulkSelectedRole });
      }
    });
  };

  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [selectedExportColumns, setSelectedExportColumns] = useState(DEFAULT_EXPORT_COLUMN_IDS);

  const exportTargetUsers = useMemo(
    () => (selectedUserIds.size > 0 ? users.filter((u) => selectedUserIds.has(u._id)) : sortedUsers),
    [selectedUserIds, users, sortedUsers]
  );

  useEffect(() => {
    if (!isExportModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsExportModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExportModalOpen]);

  const executeBulkSoftDeleteUsers = async () => {
    const ids = Array.from(selectedUserIds);
    if (ids.length === 0) return;
    const ok = await confirm(`Move ${ids.length} selected user(s) to Deleted Users?`);
    if (!ok) return;
    try {
      const res = await bulkDeleteUsersApi(ids, 'Inactive accounts archived by Admin');
      toast.success(res?.data?.message || `${ids.length} user(s) moved to Deleted Users.`);
      setUsers((prev) => prev.filter((u) => !selectedUserIds.has(u._id)));
      setSelectedUserIds(new Set());
      fetchUsers?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete selected users.');
    }
  };

  const handleBulkExport = () => {
    if (!isAdmin) return;
    if (exportTargetUsers.length === 0) {
      toast.warning('No users available to export.');
      return;
    }
    setIsExportModalOpen(true);
  };

  const handleToggleExportColumn = (columnId) => {
    setSelectedExportColumns((prev) =>
      prev.includes(columnId) ? prev.filter((id) => id !== columnId) : [...prev, columnId]
    );
  };

  const handleConfirmExportExcel = () => {
    if (!isAdmin) return;
    if (exportTargetUsers.length === 0) {
      toast.warning('No users available to export.');
      return;
    }
    const chosenColumns = USER_EXPORT_COLUMNS.filter((col) => selectedExportColumns.includes(col.id));
    if (chosenColumns.length === 0) {
      toast.warning('Please select at least one column to export.');
      return;
    }

    const rows = exportTargetUsers.map((u, idx) => {
      const row = {};
      chosenColumns.forEach((col) => {
        row[col.label] = col.getValue(u, idx);
      });
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = chosenColumns.map((col) => ({ wch: col.width }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Users');
    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Whatnot_Sales_Users_Export_${dateStamp}.xlsx`);
    setIsExportModalOpen(false);
    toast.success(
      `Exported ${exportTargetUsers.length} user${exportTargetUsers.length === 1 ? '' : 's'} (${chosenColumns.length} column${chosenColumns.length === 1 ? '' : 's'}) to Excel.`
    );
  };

  return (
      <div className="relative space-y-4 min-h-full z-0 isolate w-full">

        {/* Header Section */}
        <PageHeader
          title="Users List"
          icon={FiUser}
          subtitle="Manage user accounts, roles, and permissions."
          className="mb-4"
          action={
            <div className="flex items-center gap-3 w-full md:w-auto">
              <div className="relative w-full md:w-80">
                <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-400 z-10" />
                <input
                  type="text"
                  placeholder="Search by name, email, code, role..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-black/20 border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:bg-white dark:focus:bg-black/40 shadow-xs dark:shadow-inner backdrop-blur-md text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-sm font-medium transition-all"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                onClick={() => fetchUsers()}
                disabled={loading}
                className="p-2.5 bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl border border-slate-200/80 dark:border-white/10 transition-all cursor-pointer shadow-xs shrink-0"
                title="Refresh Users"
              >
                <FiRefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              </button>
            </div>
          }
        />

        {/* Users Count, Filters & Action Bar */}
        <div className="relative z-20 p-2.5 sm:px-3 sm:py-2 bg-white/40 dark:bg-black/20 border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-md shadow-slate-500/10 dark:shadow-none text-xs font-semibold text-slate-600 dark:text-slate-400 transition-all duration-200">
          {/* Top Row: User Counts, Status Tabs, Filter Toggle & Actions */}
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-2.5">

          {/* Top row on Mobile / Left side on Desktop: User Counts & Mobile Actions */}
          <div className="flex items-center justify-between gap-2 w-full lg:w-auto shrink-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-full shadow-xs dark:shadow-none text-slate-600 dark:text-slate-400 shrink-0">
                Total Users: <strong className="text-slate-900 dark:text-white">{users.length}</strong>
              </span>
              {(searchTerm || selectedRole || selectedStatus || userTab !== 'all') && (
                <span className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 rounded-full shrink-0">
                  Showing: <strong>{sortedUsers.length}</strong>
                </span>
              )}
            </div>

            {/* Mobile-only Action Buttons */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleBulkExport}
                  disabled={sortedUsers.length === 0 && selectedUserIds.size === 0}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer shrink-0 shadow-xs bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Export Users to Excel"
                >
                  <FiDownload className="text-sm" />
                  <span className="hidden xs:inline">Export</span>
                </button>
              )}
              {canManageSessions && (
                <button
                  type="button"
                  onClick={handleOpenForceLogoutAll}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer shrink-0 shadow-xs bg-rose-50 dark:bg-rose-500/10 border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                  title="Force Logout All Users"
                >
                  <FiLogOut className="text-sm" />
                  <span className="hidden xs:inline">Logout All</span>
                </button>
              )}
              {(canManageUsers || canManageSessions) && (
                <button
                  type="button"
                  onClick={() => {
                    setIsBulkMode((prev) => !prev);
                    if (isBulkMode) setSelectedUserIds(new Set());
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer shrink-0 shadow-xs ${
                    isBulkMode
                      ? 'bg-amber-500 border-amber-500/40 text-white'
                      : 'bg-white dark:bg-white/5 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                  title={isBulkMode ? 'Exit Bulk' : 'Bulk Operations'}
                >
                  <FiLayers className="text-sm" />
                  <span className="hidden xs:inline">{isBulkMode ? 'Exit' : 'Bulk'}</span>
                  {isBulkMode && selectedUserIds.size > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-600 text-white font-mono">
                      {selectedUserIds.size}
                    </span>
                  )}
                </button>
              )}
              {canManageUsers && (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenBillingAssignmentModal(users[0] || null)}
                    disabled={users.length === 0}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-cyan-600/20 cursor-pointer shrink-0 disabled:opacity-50"
                    title="Manage Billing Assignment"
                  >
                    <FiUsers className="text-xs" />
                    <span className="hidden xs:inline">Billing</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError('');
                      setFormData(initialFormstate);
                      setShowPassword(false);
                      setIsCreateModalOpen(true);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 cursor-pointer shrink-0"
                  >
                    <FiPlus className="text-xs" />
                    <span>Add User</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Middle/Bottom on Mobile / Right side on Desktop: Segmented Tabs & Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center lg:justify-end gap-2 w-full lg:w-auto lg:flex-1 min-w-0">

            {/* Desktop-only Billing Assignment & Add User buttons */}
            {canManageUsers && (
              <div className="hidden lg:flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTeamAssignModalOpen(true)}
                  disabled={users.length === 0}
                  className="flex items-center gap-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 cursor-pointer shrink-0 disabled:opacity-50"
                  title="Universal Team Assignment"
                >
                  <FiUsers className="text-xs" />
                  <span>Team Assign</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate('/trash?tab=users')}
                    className="flex items-center gap-1.5 px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold border border-rose-500/25 transition-all cursor-pointer shrink-0 whitespace-nowrap"
                    title="View Deleted Users in Trash"
                  >
                    <FiTrash2 className="text-xs" />
                    <span>Deleted</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenBillingAssignmentModal(users[0] || null)}
                  disabled={users.length === 0}
                  className="flex items-center gap-2 px-3.5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-cyan-600/20 cursor-pointer shrink-0 disabled:opacity-50"
                  title="Manage Billing Assignment"
                >
                  <FiUsers className="text-xs" />
                  <span>Billing Assignment</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setFormData(initialFormstate);
                    setShowPassword(false);
                    setIsCreateModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 cursor-pointer shrink-0"
                >
                  <FiPlus className="text-xs" />
                  <span>Add User</span>
                </button>
              </div>
            )}

            {/* Segmented Status Tabs (with mobile width distribution) */}
            <div className="w-full sm:w-auto sm:shrink-0 max-w-full min-w-0">
              <SegmentedTabs
                tabs={[
                  { id: 'all', label: 'All', count: users.length },
                  { id: 'active', label: 'Active', count: activeCount },
                  { id: 'inactive', label: 'Inactive', count: inactiveCount }
                ]}
                activeTab={selectedStatus || 'all'}
                onChange={(tabId) => handleFilterChange('status', tabId === 'all' ? '' : tabId)}
                className="w-full sm:w-auto"
                tabClassName="flex-1 sm:flex-initial justify-center"
              />
            </div>

            {/* Filter Toggle & Desktop Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto min-w-0">
              {/* Desktop-only Actions Dropdown (Bulk Operations, Permissions, Force Logout All) */}
              <div className="relative hidden lg:block shrink-0" ref={actionsMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsActionsMenuOpen((prev) => !prev)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs shadow-md font-bold transition-all border cursor-pointer shrink-0 ${
                    isBulkMode
                      ? 'bg-amber-500 border-amber-500/40 text-white'
                      : isActionsMenuOpen
                        ? 'bg-blue-600 border-blue-600 text-white shadow-blue-500/20'
                        : 'bg-white dark:bg-slate-800/90 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-blue-500/40'
                  }`}
                >
                  <FiLayers className={`text-sm ${isBulkMode || isActionsMenuOpen ? 'text-white' : 'text-blue-500'}`} />
                  <span>{isBulkMode ? 'Bulk Active' : 'Actions'}</span>
                  {isBulkMode && selectedUserIds.size > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-600 text-white font-mono leading-none">
                      {selectedUserIds.size}
                    </span>
                  )}
                  <FiChevronDown className={`text-xs transition-transform duration-200 ${isActionsMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isActionsMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white/40 dark:bg-slate-900/50 backdrop-blur-md border border-slate-200/90 dark:border-white/10 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                    {(canManageUsers || canManageSessions) && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsBulkMode((prev) => !prev);
                          if (isBulkMode) setSelectedUserIds(new Set());
                          setIsActionsMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <FiLayers className="text-sm text-amber-500 shrink-0" />
                          <span>{isBulkMode ? 'Exit Bulk Mode' : 'Bulk Operations'}</span>
                        </span>
                        {isBulkMode && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            Active
                          </span>
                        )}
                      </button>
                    )}

                    {canManageRoles && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionsMenuOpen(false);
                          navigate('/users/permissions');
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-slate-100/80 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        <FiShield className="text-sm shrink-0" />
                        <span>Permissions</span>
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsActionsMenuOpen(false);
                          handleBulkExport();
                        }}
                        disabled={sortedUsers.length === 0 && selectedUserIds.size === 0}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50/80 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FiDownload className="text-sm shrink-0" />
                        <span>Export Excel</span>
                      </button>
                    )}

                    {canManageSessions && (
                      <>
                        <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />

                        <button
                          type="button"
                          onClick={() => {
                            setIsActionsMenuOpen(false);
                            handleOpenForceLogoutAll();
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <FiLogOut className="text-sm shrink-0" />
                          <span>Force Logout All</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Toggle Filters Visibility Button (matching Firms.jsx) */}
              <button
                type="button"
                onClick={() => setIsFiltersVisible((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-full border transition-all cursor-pointer shrink-0 shadow-md ${
                  isFiltersVisible || activeFiltersCount > 0
                    ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30'
                    : 'bg-white dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:border-slate-300'
                }`}
                title={isFiltersVisible ? 'Collapse filter dropdowns' : 'Show filter dropdowns'}
              >
                <FiFilter className="text-xs" />
                <span>Filters</span>
                {activeFiltersCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">
                    {activeFiltersCount}
                  </span>
                )}
                <FiChevronDown className={`text-xs transition-transform duration-200 ${isFiltersVisible ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
          </div>

          {/* Collapsible Filter Dropdowns Strip with smooth CSS grid expansion */}
          <div
            className={`grid transition-all duration-300 ease-in-out ${
              isFiltersVisible
                ? 'grid-rows-[1fr] opacity-100 mt-2.5 pt-2 border-t border-slate-200/60 dark:border-white/5'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none mt-0 pt-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="flex items-center gap-2.5 flex-wrap pt-0.5">
                <div className="flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400 mr-0.5 shrink-0">
                  <FiFilter className="text-blue-500 text-xs" />
                  <span>Filters:</span>
                </div>

                {/* Role Dropdown */}
                <div className="min-w-[150px] sm:min-w-[170px] flex-1 sm:flex-initial">
                  <CustomDropdown
                    value={selectedRole}
                    onChange={(val) => handleFilterChange('role', val)}
                    options={roleOptions}
                    triggerLabel={selectedRole ? `Role: ${formatRoleName(selectedRole)}` : 'All Roles'}
                    statusColor={`!px-2.5 !py-1 text-xs font-semibold rounded-lg bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 ${
                      selectedRole ? 'text-blue-600 dark:text-blue-400 font-bold border-blue-500/30' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  />
                </div>

                {/* Push Notification State Dropdown */}
                <div className="min-w-[150px] sm:min-w-[170px] flex-1 sm:flex-initial">
                  <CustomDropdown
                    value={selectedPushFilter}
                    onChange={(val) => handleFilterChange('push', val)}
                    options={[
                      { value: '', label: 'All Push States' },
                      { value: 'enabled', label: 'Push Enabled' },
                      { value: 'disabled', label: 'Push Disabled' }
                    ]}
                    triggerLabel={
                      selectedPushFilter === 'enabled'
                        ? 'Push: Enabled'
                        : selectedPushFilter === 'disabled'
                          ? 'Push: Disabled'
                          : 'All Push'
                    }
                    statusColor={`!px-2.5 !py-1 text-xs font-semibold rounded-lg bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 ${
                      selectedPushFilter ? 'text-emerald-600 dark:text-emerald-400 font-bold border-emerald-500/30' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  />
                </div>

                {/* Clear Dropdown Filters shortcut if any active */}
                {(selectedRole || selectedPushFilter) && (
                  <button
                    type="button"
                    onClick={handleClearDropdowns}
                    className="px-2 py-1 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-lg transition-all cursor-pointer border border-rose-200/60 dark:border-rose-900/40 shrink-0"
                    title="Clear dropdown filters"
                  >
                    Clear dropdowns
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Active Filter Chips */}
        {(Boolean(searchTerm) || Boolean(selectedRole) || (Boolean(selectedStatus) && selectedStatus !== 'all') || Boolean(selectedPushFilter)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50/80 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-white/10 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 font-semibold mr-1">Active filters:</span>
              {searchTerm && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Search: {searchTerm}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      handleFilterChange('search', '');
                    }}
                    className="hover:text-blue-900 dark:hover:text-blue-100 cursor-pointer ml-0.5"
                    title="Clear search"
                  >
                    <FiX className="w-3 h-3" />
                  </button>
                </span>
              )}
              {selectedRole && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Role: {formatRoleName(selectedRole)}
                  <button
                    type="button"
                    onClick={() => handleFilterChange('role', '')}
                    className="hover:text-blue-900 dark:hover:text-blue-100 cursor-pointer ml-0.5"
                    title="Clear role filter"
                  >
                    <FiX className="w-3 h-3" />
                  </button>
                </span>
              )}
              {selectedStatus && selectedStatus !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Status: {selectedStatus}
                  <button
                    type="button"
                    onClick={() => handleFilterChange('status', '')}
                    className="hover:text-blue-900 dark:hover:text-blue-100 cursor-pointer ml-0.5"
                    title="Clear status filter"
                  >
                    <FiX className="w-3 h-3" />
                  </button>
                </span>
              )}
              {selectedPushFilter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Push: {selectedPushFilter === 'enabled' ? 'Enabled' : 'Disabled'}
                  <button
                    type="button"
                    onClick={() => handleFilterChange('push', '')}
                    className="hover:text-emerald-900 dark:hover:text-emerald-100 cursor-pointer ml-0.5"
                    title="Clear push filter"
                  >
                    <FiX className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer text-xs"
            >
              Clear all filters
            </button>
          </div>
        )}

        {/* Content Area */}
        {loading ? (
          <TableSkeleton columns={isBulkMode ? 12 : 11} rows={7} />
        ) : error ? (
          <div className="text-rose-600 dark:text-red-400 bg-rose-50 dark:bg-red-900/20 p-5 rounded-2xl border border-rose-200 dark:border-red-500/30 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FiAlertCircle className="text-xl shrink-0" />
              <span className="font-medium text-sm">{error}</span>
            </div>
            <button
              onClick={() => fetchUsers()}
              className="px-3 py-1.5 bg-rose-600 text-white text-xs font-bold rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="relative z-10 bg-white/40 dark:bg-transparent border border-slate-200/80 dark:border-white/10 shadow-xl dark:shadow-2xl shadow-slate-500/30 dark:shadow-black/50 rounded-3xl overflow-hidden flex flex-col h-full isolate will-change-transform">
            {/* Table Toolbar */}
            <TableToolbar
              columns={USER_COLUMNS}
              visibleColumns={userColumnVisibility}
              onToggleColumn={(colId, val) => updateTableColumnVisibility('users', colId, val)}
              onResetColumns={() => resetTableColumnVisibility('users')}
              totalCount={sortedUsers.length}
              selectedCount={selectedUserIds.size}
              className="border-b rounded-b-none border-x-0 border-t-0 bg-white/60 dark:bg-slate-900/60"
            />

            <div className="overflow-auto custom-scrollbar max-h-[70vh]">
              <table className="w-full text-left border-collapse whitespace-nowrap min-w-200">
                <thead className="sticky top-0 z-20 bg-white/60 dark:bg-slate-900/80 backdrop-blur-md shadow-xs dark:shadow-md border-b border-slate-200/80 dark:border-white/10">
                  <tr className="border-b border-slate-200/80 dark:border-white/10 text-xs uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    {isBulkMode && (
                      <th className={`p-3 text-center w-12 ${densityStyles.th}`}>
                        <input
                          type="checkbox"
                          checked={currentUsers.length > 0 && currentUsers.every((u) => selectedUserIds.has(u._id))}
                          ref={(el) => {
                            if (el) {
                              const isAllSelected = currentUsers.length > 0 && currentUsers.every((u) => selectedUserIds.has(u._id));
                              const isSomeSelected = currentUsers.some((u) => selectedUserIds.has(u._id));
                              el.indeterminate = isSomeSelected && !isAllSelected;
                            }
                          }}
                          onChange={toggleSelectAllCurrentPageUsers}
                          className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                          title="Select / deselect all users on current page"
                        />
                      </th>
                    )}
                    {isColVisible('sno') && (
                      <th className={`p-3 font-bold text-center w-14 ${densityStyles.th}`}>S.No</th>
                    )}

                    {/* Name Sort */}
                    {isColVisible('user') && (
                      <th
                        onClick={() => handleSortChange('name')}
                        className={`p-4 font-bold text-left cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors ${densityStyles.th}`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className={sortKey === 'name' ? 'text-blue-600 dark:text-blue-400 font-extrabold' : ''}>User</span>
                          {sortKey === 'name' ? (
                            sortOrder === 'asc' ? <span className="text-blue-600 dark:text-blue-400">▲</span> : <span className="text-blue-600 dark:text-blue-400">▼</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">⇅</span>
                          )}
                        </div>
                      </th>
                    )}

                    {/* Employee Code */}
                    {isColVisible('employeeCode') && (
                      <th
                        onClick={() => handleSortChange('employeeCode')}
                        className={`p-4 font-bold text-left cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors ${densityStyles.th}`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className={sortKey === 'employeeCode' ? 'text-blue-600 dark:text-blue-400 font-extrabold' : ''}>Emp Code</span>
                          {sortKey === 'employeeCode' ? (
                            sortOrder === 'asc' ? <span className="text-blue-600 dark:text-blue-400">▲</span> : <span className="text-blue-600 dark:text-blue-400">▼</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">⇅</span>
                          )}
                        </div>
                      </th>
                    )}

                    {/* Email */}
                    {isColVisible('email') && (
                      <th className={`p-4 font-bold text-left ${densityStyles.th}`}>Email</th>
                    )}

                    {/* Phone */}
                    {isColVisible('phone') && (
                      <th className={`p-4 font-bold text-center ${densityStyles.th}`}>Phone</th>
                    )}

                    {/* Role */}
                    {isColVisible('role') && (
                      <th className={`p-4 font-bold text-center ${densityStyles.th}`}>Role</th>
                    )}

                    {/* Assigned Companies */}
                    {isColVisible('assignedCompanies') && (
                      <th
                        onClick={() => handleSortChange('assignedCompanies')}
                        className={`p-4 font-bold text-center cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors ${densityStyles.th}`}
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span className={sortKey === 'assignedCompanies' ? 'text-blue-600 dark:text-blue-400 font-extrabold' : ''}>Companies</span>
                          {sortKey === 'assignedCompanies' ? (
                            sortOrder === 'asc' ? <span className="text-blue-600 dark:text-blue-400">▲</span> : <span className="text-blue-600 dark:text-blue-400">▼</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">⇅</span>
                          )}
                        </div>
                      </th>
                    )}

                    {/* Status */}
                    {isColVisible('status') && (
                      <th className={`p-4 font-bold text-center ${densityStyles.th}`}>Status</th>
                    )}

                    {/* Push & Device */}
                    {isColVisible('pushStatus') && (
                      <th className={`p-4 font-bold text-center ${densityStyles.th}`}>Push &amp; Device</th>
                    )}

                    {/* Last Login */}
                    {isColVisible('lastLoginAt') && (
                      <th
                        onClick={() => handleSortChange('lastLoginAt')}
                        className={`p-4 font-bold text-center cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors ${densityStyles.th}`}
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span className={sortKey === 'lastLoginAt' ? 'text-blue-600 dark:text-blue-400 font-extrabold' : ''}>Last Login</span>
                          {sortKey === 'lastLoginAt' ? (
                            sortOrder === 'asc' ? <span className="text-blue-600 dark:text-blue-400">▲</span> : <span className="text-blue-600 dark:text-blue-400">▼</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">⇅</span>
                          )}
                        </div>
                      </th>
                    )}

                    {/* Last App Active */}
                    {isColVisible('lastAppActiveAt') && (
                      <th
                        onClick={() => handleSortChange('lastAppActiveAt')}
                        className={`p-4 font-bold text-center cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors ${densityStyles.th}`}
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span className={sortKey === 'lastAppActiveAt' ? 'text-blue-600 dark:text-blue-400 font-extrabold' : ''}>Last App Active</span>
                          {sortKey === 'lastAppActiveAt' ? (
                            sortOrder === 'asc' ? <span className="text-blue-600 dark:text-blue-400">▲</span> : <span className="text-blue-600 dark:text-blue-400">▼</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">⇅</span>
                          )}
                        </div>
                      </th>
                    )}

                    {/* Created At */}
                    {isColVisible('createdAt') && (
                      <th
                        onClick={() => handleSortChange('createdAt')}
                        className={`p-4 font-bold text-center cursor-pointer select-none hover:text-slate-900 dark:hover:text-white transition-colors ${densityStyles.th}`}
                      >
                        <div className="flex items-center justify-center gap-1.5">
                          <span className={sortKey === 'createdAt' ? 'text-blue-600 dark:text-blue-400 font-extrabold' : ''}>Created At</span>
                          {sortKey === 'createdAt' ? (
                            sortOrder === 'asc' ? <span className="text-blue-600 dark:text-blue-400">▲</span> : <span className="text-blue-600 dark:text-blue-400">▼</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">⇅</span>
                          )}
                        </div>
                      </th>
                    )}

                    <th className="p-4 font-bold text-center">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-300/80 dark:divide-white/5">
                  {currentUsers.length > 0 ? (
                    currentUsers.map((user, index) => {
                      const fullName = getUserFullName(user);
                      const initials = [user.firstName?.[0], user.lastName?.[0]].filter(Boolean).join('').toUpperCase() || 'U';
                      const isSelected = selectedUserIds.has(user._id);

                      return (
                        <tr
                          key={user._id}
                          className={`hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors group ${
                            isBulkMode && isSelected
                              ? 'bg-blue-50/70 dark:bg-blue-900/15'
                              : ''
                          }`}
                        >
                          {isBulkMode && (
                            <td className={`p-3 text-center ${densityStyles.td}`} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectUser(user._id)}
                                className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                              />
                            </td>
                          )}
                          {isColVisible('sno') && (
                            <td className={`p-3 text-slate-500 dark:text-slate-400 text-center font-medium ${densityStyles.td}`}>
                              {indexOfFirstUser + index + 1}
                            </td>
                          )}

                          {/* Name & ID */}
                          {isColVisible('user') && (
                            <td className={`p-4 text-slate-900 dark:text-white font-medium ${densityStyles.td}`}>
                              <div
                                onClick={() => handleOpenUserDrawer(user)}
                                className="flex items-center gap-3 cursor-pointer group"
                              >
                                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 !text-white flex items-center justify-center text-xs font-extrabold shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                                  {initials}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                                      {fullName}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 mt-0.5" onClick={(e) => e.stopPropagation()}>
                                    <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono font-medium">
                                      {user._id}
                                    </span>
                                    <CopyButton text={user._id} />
                                  </div>
                                </div>
                              </div>
                            </td>
                          )}

                          {/* Employee Code */}
                          {isColVisible('employeeCode') && (
                            <td className={`p-4 ${densityStyles.td}`}>
                              {user.employeeCode ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-white/5 text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 text-xs font-mono font-bold">
                                  <FiHash className="text-[10px] text-slate-400" />
                                  {user.employeeCode}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs font-mono">-</span>
                              )}
                            </td>
                          )}

                          {/* Email */}
                          {isColVisible('email') && (
                            <td className={`p-4 text-slate-700 dark:text-slate-300 ${densityStyles.td}`}>
                              <div className="flex items-center gap-1.5">
                                <GmailLink email={user.email} />
                                {user.isEmailVerified && (
                                  <FiCheckCircle
                                    className="text-emerald-500 shrink-0 text-xs"
                                    title="Email Verified"
                                  />
                                )}
                              </div>
                            </td>
                          )}

                          {/* Phone */}
                          {isColVisible('phone') && (
                            <td className={`p-4 text-center text-slate-700 dark:text-slate-300 font-mono ${densityStyles.td}`}>
                              {user.phone ? (
                                <a
                                  href={`tel:${user.phone}`}
                                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                >
                                  {user.phone}
                                </a>
                              ) : (
                                <span className="text-slate-400 text-xs">-</span>
                              )}
                            </td>
                          )}

                          {/* Role */}
                          {isColVisible('role') && (
                            <td className={`p-4 text-center ${densityStyles.td}`}>
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getRoleBadgeClass(user.role)}`}>
                                {formatRoleName(user.role)}
                              </span>
                            </td>
                          )}

                          {/* Assigned Companies */}
                          {isColVisible('assignedCompanies') && (
                            <td className={`p-4 text-center ${densityStyles.td}`}>
                              {Array.isArray(user.assignedCompanyIds) && user.assignedCompanyIds.length > 0 ? (
                                <span
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-blue-500/60 dark:bg-blue-500/10 text-white dark:text-blue-400 border border-blue-500/20"
                                  title={`${user.assignedCompanyIds.length} Assigned ${user.assignedCompanyIds.length === 1 ? 'Company' : 'Companies'}: ${user.assignedCompanyIds.join(', ')}`}
                                >
                                  <FiBriefcase className="text-xs" />
                                  <span>{user.assignedCompanyIds.length} {user.assignedCompanyIds.length === 1 ? 'Company' : 'Companies'}</span>
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500 text-xs font-mono">-</span>
                              )}
                            </td>
                          )}

                          {/* Status Toggle (PATCH /users/{id}/status) */}
                          {isColVisible('status') && (
                            <td className={`p-4 text-center ${densityStyles.td}`}>
                              <StatusBadge
                                status={user.isActive ? 'ACTIVE' : 'INACTIVE'}
                                size="xs"
                                dot
                                onClick={() => handleToggleUserStatus(user)}
                                className="cursor-pointer hover:opacity-80"
                                title={`Click to ${user.isActive ? 'deactivate' : 'activate'} user`}
                              />
                            </td>
                          )}

                          {/* Push & Device */}
                          {isColVisible('pushStatus') && (
                            <td className={`p-4 text-center ${densityStyles.td}`}>
                              <div className="flex flex-col items-center gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                    user.pushNotificationEnabled
                                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                      : 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20'
                                  }`}
                                  title={`Permission: ${user.pushPermissionStatus || 'UNKNOWN'}`}
                                >
                                  {user.pushNotificationEnabled ? <FiBell size={10} /> : <FiBellOff size={10} />}
                                  <span>{user.pushNotificationEnabled ? 'Enabled' : 'Disabled'}</span>
                                </span>
                                <span className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                  <FiSmartphone size={10} />
                                  <span>{user.devicePlatform || 'unknown'}</span>
                                </span>
                              </div>
                            </td>
                          )}

                          {/* Last Login */}
                          {isColVisible('lastLoginAt') && (
                            <td className={`p-4 text-center font-medium ${densityStyles.td}`}>
                              {user.lastLoginAt ? (
                                <div className="flex flex-col items-center">
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                    <FiClock className="text-blue-600 dark:text-blue-400 text-[11px]" />
                                    {formatRelativeTime(user.lastLoginAt)}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono mt-0.5" title={new Date(user.lastLoginAt).toLocaleString()}>
                                    {formatDateDDMMYYYY(user.lastLoginAt)}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500 text-xs font-mono">Never</span>
                              )}
                            </td>
                          )}

                          {/* Last App Active */}
                          {isColVisible('lastAppActiveAt') && (
                            <td className={`p-4 text-center font-medium ${densityStyles.td}`}>
                              {user.lastAppActiveAt ? (
                                <div className="flex flex-col items-center">
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                    <FiSmartphone className="text-emerald-600 dark:text-emerald-400 text-[11px]" />
                                    {formatRelativeTime(user.lastAppActiveAt)}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono mt-0.5" title={new Date(user.lastAppActiveAt).toLocaleString()}>
                                    {formatDateDDMMYYYY(user.lastAppActiveAt)}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500 text-xs font-mono">-</span>
                              )}
                            </td>
                          )}

                          {/* Created At */}
                          {isColVisible('createdAt') && (
                            <td className={`p-4 text-center font-medium ${densityStyles.td}`}>
                              {user.createdAt ? (
                                <div className="flex flex-col items-center">
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                                    <FiCalendar className="text-blue-600 dark:text-blue-400 text-[11px]" />
                                    {formatDateDDMMYYYY(user.createdAt)}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                                    {formatDateTimeDDMMYYYY(user.createdAt).split(', ')[1] || ''}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 text-xs font-mono">-</span>
                              )}
                            </td>
                          )}

                          {/* Sticky Action Column Cell */}
                          {isColVisible('actions') && (
                            <td className={`p-4 text-center ${densityStyles.td}`}>
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenUserDrawer(user, 'overview')}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white dark:text-blue-400 bg-blue-500/75 dark:bg-blue-500/10 hover:bg-blue-600 dark:hover:bg-blue-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                  title="View Details"
                                >
                                  <FiEye size={13} />
                                  {/* <span>View</span> */}
                                </button>
                                {canManageRoles && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenUserDrawer(user, 'permissions')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 border border-indigo-400/80 dark:border-indigo-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                    title="Manage User Permissions"
                                  >
                                    <FiShield size={12} />
                                    {/* <span>Perms</span> */}
                                  </button>
                                )}
                                {canManageSessions && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenForceLogoutUser(user)}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-400/60 dark:border-rose-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                    title="Force Logout User (Invalidate Active Session)"
                                  >
                                    <FiLogOut size={12} />
                                    {/* <span className="hidden xl:inline">Logout</span> */}
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={(isBulkMode ? 1 : 0) + USER_COLUMNS.filter(c => isColVisible(c.id)).length} className="p-4 text-center">
                        <EmptyState
                          icon={FiUsers}
                          title={searchTerm || selectedRole || selectedStatus || userTab !== 'all' ? 'No matching users found' : 'No users found'}
                          description="Try clearing your search query or switching active filter tabs."
                          actionText="Reset Filters"
                          onAction={handleClearFilters}
                          contained={false}
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {!loading && !error && sortedUsers.length > 0 && (
              <div className="p-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 bg-slate-50/50 dark:bg-white/2 backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 text-center sm:text-left">
                    Showing <span className="font-bold text-slate-800 dark:text-white">{indexOfFirstUser + 1}</span> to <span className="font-bold text-slate-800 dark:text-white">{Math.min(indexOfLastUser, sortedUsers.length)}</span> of <span className="font-bold text-slate-800 dark:text-white">{sortedUsers.length}</span> users
                  </span>
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="px-3 sm:px-4 py-2 bg-white dark:bg-slate-950/20 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-all text-xs sm:text-sm font-bold border border-slate-200/80 dark:border-white/10 shadow-xs dark:shadow-none transform-gpu cursor-pointer"
                  >
                    &larr;
                  </button>
                  <div className="flex gap-1 mx-1 sm:mx-2 overflow-x-auto custom-scrollbar pb-1 sm:pb-0 items-center">
                    {(() => {
                      const pageNumbers = [];
                      if (totalPages <= 7) {
                        for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
                      } else {
                        if (currentPage <= 4) {
                          for (let i = 1; i <= 5; i++) pageNumbers.push(i);
                          pageNumbers.push('...');
                          pageNumbers.push(totalPages);
                        } else if (currentPage >= totalPages - 3) {
                          pageNumbers.push(1);
                          pageNumbers.push('...');
                          for (let i = totalPages - 4; i <= totalPages; i++) pageNumbers.push(i);
                        } else {
                          pageNumbers.push(1);
                          pageNumbers.push('...');
                          for (let i = currentPage - 1; i <= currentPage + 1; i++) pageNumbers.push(i);
                          pageNumbers.push('...');
                          pageNumbers.push(totalPages);
                        }
                      }
                      return pageNumbers.map((page, index) => (
                        <button
                          key={index}
                          onClick={() => {
                            if (page !== '...') setCurrentPage(page);
                          }}
                          disabled={page === '...'}
                          className={`min-w-8 h-8 px-2 flex items-center justify-center rounded-lg text-xs sm:text-sm font-medium border transition-colors shrink-0 transform-gpu ${page === currentPage
                            ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-500/20'
                            : page === '...'
                              ? 'bg-transparent text-slate-400 dark:text-slate-500 border-transparent cursor-default'
                              : 'bg-white dark:bg-slate-950/20 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                            }`}
                        >
                          {page}
                        </button>
                      ));
                    })()}
                  </div>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="px-3 sm:px-4 py-2 bg-white dark:bg-slate-950/20 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-all text-xs sm:text-sm font-bold border border-slate-200/80 dark:border-white/10 shadow-xs dark:shadow-none transform-gpu cursor-pointer"
                  >
                    &rarr;
                  </button>
                </div>
              </div>
            )}
          </div>
        )}


        {/* Create User Modal */}
        {isCreateModalOpen && createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
              className="absolute inset-0 dark:bg-slate-950/50 backdrop-blur-lg animate-fade-in"
              onClick={() => !submitting && setIsCreateModalOpen(false)}
            />

            {/* Modal Box */}
            <div className="relative bg-white/40 dark:bg-slate-950/25 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200 z-10">

              {/* Modal Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-blue-600/60 via-indigo-600/50 to-purple-600/50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20 shrink-0">
                    <FiUserPlus size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Create New User</h3>
                    <p className="text-[11px] text-blue-100 dark:text-blue-200 mt-0.5">
                      Add a new admin or sales executive account.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
                {/* Error Message */}
                {formError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-2">
                    <FiAlertCircle className="shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

              {/* Form */}
              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">First Name *</label>
                    <input
                      type="text"
                      name="firstName"
                      value={formData.firstName}
                      onChange={handleInputChange}
                      required
                      placeholder="Vikram"
                      className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500/50 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Last Name</label>
                    <input
                      type="text"
                      name="lastName"
                      value={formData.lastName}
                      onChange={handleInputChange}
                      placeholder="Mehta"
                      className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500/50 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      required
                      placeholder="vikram.mehta@whatnot.in"
                      className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500/50 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Phone *</label>
                    <input
                      type="tel"
                      name="phone"
                      value={formData.phone}
                      onChange={handleInputChange}
                      required
                      placeholder="+919877001122"
                      className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500/50 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Role *</label>
                    <div className="mt-1">
                      <CustomDropdown
                        value={formData.role}
                        onChange={(val) => setFormData((prev) => ({ ...prev, role: val }))}
                        options={assignableRoleOptions}
                        statusColor="!p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white text-xs font-medium"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Employee Code <span className="text-slate-400 text-[10px] font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      name="employeeCode"
                      value={formData.employeeCode}
                      onChange={handleInputChange}
                      placeholder="SE-105"
                      className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white text-xs font-mono font-medium focus:ring-2 focus:ring-blue-500/50 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Password *</label>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      required
                      placeholder="Sales@123456"
                      className="w-full p-2.5 pr-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-blue-500/50 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors rounded-lg focus:outline-none cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="createIsActive"
                    name="isActive"
                    checked={formData.isActive}
                    onChange={handleInputChange}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <label htmlFor="createIsActive" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                    Active Account
                  </label>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3 pt-3 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setIsCreateModalOpen(false)}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 shadow-md shadow-blue-500/20"
                  >
                    {submitting && <FiLoader className="animate-spin text-xs" />}
                    <span>{submitting ? 'Creating...' : 'Create User'}</span>
                  </button>
                </div>
              </form>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* ================= USER DETAILS & EDIT SLIDE-OVER DRAWER ================= */}
        {isDrawerOpen && drawerUser &&
          createPortal(
            <div className="fixed inset-0 z-[9999] overflow-hidden">
              {/* Backdrop */}
              <div
                className={`fixed inset-0 dark:bg-slate-950/60 backdrop-blur-md transition-opacity duration-300 ease-in-out ${
                  isDrawerClosing ? 'opacity-0' : 'opacity-100 animate-in fade-in duration-300'
                }`}
                onClick={handleCloseDrawer}
              />

              {/* Slide-over Container (Pinned to Right) */}
              <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-6 md:pl-10 pointer-events-none">
                <div
                  className={`w-screen max-w-full sm:max-w-2xl md:max-w-3xl bg-white/40 dark:bg-slate-900/40 border-l border-slate-200/80 dark:border-white/10 shadow-2xl flex flex-col h-full pointer-events-auto z-10 text-left transition-transform duration-300 ease-in-out ${
                    isDrawerClosing ? 'translate-x-full' : 'translate-x-0 animate-in slide-in-from-right duration-300'
                  }`}
                >
                  {/* Sticky Drawer Header */}
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-blue-600/70 via-indigo-600/60 to-purple-600/60 dark:from-blue-600/80 dark:via-indigo-600/70 dark:to-purple-600/70 backdrop-blur-md shrink-0 space-y-2.5">
                    {/* Top Bar: User Avatar + Name + Actions + Close */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {drawerUser.profileImage ? (
                          <img
                            src={drawerUser.profileImage}
                            alt={getUserFullName(drawerUser)}
                            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-white/20 shadow-xs shrink-0"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        ) : (
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center text-xs sm:text-sm font-extrabold shrink-0 border border-white/20 shadow-xs">
                            {[drawerUser.firstName?.[0], drawerUser.lastName?.[0]].filter(Boolean).join('').toUpperCase() || 'U'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-sm sm:text-base font-bold text-white truncate tracking-tight">
                              {getUserFullName(drawerUser)}
                            </h2>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                drawerUser.isActive !== false
                                  ? 'bg-emerald-500/20 text-emerald-100 border border-emerald-400/30'
                                  : 'bg-rose-500/20 text-rose-100 border border-rose-400/30'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full mr-1 ${drawerUser.isActive !== false ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
                              {drawerUser.isActive !== false ? 'Active' : 'Inactive'}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border bg-white/15 text-white border-white/20">
                              {formatRoleName(drawerUser.role)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5 flex-wrap">
                            <GmailLink
                              email={drawerUser.email}
                              showIcon={true}
                              iconSize={13}
                              iconClassName="text-white shrink-0"
                              copyClassName="text-blue-100 hover:text-white transition-colors"
                              copySize={11}
                              className="text-[11px] text-blue-100 hover:text-white font-medium"
                            />
                            {drawerUser.employeeCode && (
                              <>
                                <span className="text-white/40 text-xs">•</span>
                                <span className="font-mono text-[11px] font-bold text-blue-100">
                                  #{drawerUser.employeeCode}
                                </span>
                                <CopyButton text={drawerUser.employeeCode} size={11} title="Copy Employee Code" className="text-blue-100 hover:text-white" />
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {canManageSessions && (
                          <button
                            type="button"
                            onClick={() => handleOpenForceLogoutUser(drawerUser)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer bg-amber-500 hover:bg-amber-600 text-white border-amber-300/60 shadow-sm"
                            title="Force Logout User"
                          >
                            <FiLogOut size={12} />
                            <span className="hidden sm:inline">Force Logout</span>
                          </button>
                        )}

                        {canManageUsers && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenPasswordModal(drawerUser)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-300/60 shadow-sm"
                              title="Set or Reset Password"
                            >
                              <FiKey size={12} />
                              <span className="hidden sm:inline">Password</span>
                            </button>

                            <button
                              type="button"
                              disabled={actionLoadingId === drawerUser._id}
                              onClick={handleToggleDrawerUserStatus}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer shadow-sm disabled:opacity-50 ${
                                drawerUser.isActive !== false
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-300/60'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-300/60'
                              }`}
                              title={drawerUser.isActive !== false ? 'Deactivate Account' : 'Activate Account'}
                            >
                              <FiPower size={12} />
                              <span className="hidden sm:inline">{drawerUser.isActive !== false ? 'Deactivate' : 'Activate'}</span>
                            </button>

                            {isAdmin && (
                              <button
                                type="button"
                                disabled={actionLoadingId === drawerUser._id}
                                onClick={handleDeleteDrawerUser}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer shadow-sm bg-rose-700 hover:bg-rose-800 text-white border-rose-300/60 disabled:opacity-50"
                                title="Delete User"
                              >
                                <FiTrash2 size={12} />
                                <span className="hidden sm:inline">Delete</span>
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={handleCloseDrawer}
                          className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
                          title="Close drawer (Esc)"
                        >
                          <FiX size={18} />
                        </button>
                      </div>
                    </div>

                    {/* Bottom Sub-Bar: Mode Selector Tabs & Stepper Navigation */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15 flex-wrap sm:flex-nowrap">
                      <div className="flex items-center p-0.5 bg-black/20 backdrop-blur-md rounded-lg border border-white/15">
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerTab('overview');
                            setDrawerSaveError('');
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                            drawerTab === 'overview'
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-white/80 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          <FiEye className="text-[11px]" />
                          <span>Overview</span>
                        </button>
                        {canManageUsers && (
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerTab('edit');
                              setDrawerSaveError('');
                            }}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                              drawerTab === 'edit'
                                ? 'bg-white text-blue-700 shadow-xs'
                                : 'text-white/80 hover:text-white hover:bg-white/10'
                            }`}
                          >
                            <FiEdit2 className="text-[11px]" />
                            <span>Edit Profile</span>
                          </button>
                        )}
                        {canManageRoles && (
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerTab('permissions');
                              setDrawerSaveError('');
                            }}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                              drawerTab === 'permissions'
                                ? 'bg-white text-blue-700 shadow-xs'
                                : 'text-white/80 hover:text-white hover:bg-white/10'
                            }`}
                          >
                            <FiShield className="text-[11px]" />
                            <span>Permissions</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerTab('activity');
                            setDrawerSaveError('');
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                            drawerTab === 'activity'
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-white/80 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          <FiActivity className="text-[11px]" />
                          <span>Activity</span>
                        </button>
                      </div>

                      {/* User Stepper Navigation */}
                      {selectedUserIndex >= 0 && sortedUsers.length > 1 && (
                        <div className="flex items-center gap-1 bg-black/20 backdrop-blur-md border border-white/15 rounded-lg px-2 py-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={handlePrevUser}
                            disabled={!canGoPrevUser}
                            title="Previous User (Left Arrow)"
                            className="p-0.5 rounded text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <FiChevronLeft size={14} />
                          </button>
                          <span className="font-mono text-[10px] font-semibold text-white select-none px-1">
                            {selectedUserIndex + 1} / {sortedUsers.length}
                          </span>
                          <button
                            type="button"
                            onClick={handleNextUser}
                            disabled={!canGoNextUser}
                            title="Next User (Right Arrow)"
                            className="p-0.5 rounded text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <FiChevronRight size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Scrollable Body Content */}
                  <div className="flex-1 overflow-y-auto p-4 sm:p-7 custom-scrollbar space-y-5 sm:space-y-6">
                    {drawerLoading && (
                      <div className="flex items-center justify-center p-2 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-500/10 rounded-xl border border-blue-500/20">
                        <FiLoader className="animate-spin mr-2" />
                        <span>Refreshing live user profile...</span>
                      </div>
                    )}

                    {drawerTab === 'activity' ? (
                      <div className="space-y-5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                            <FiActivity className="text-blue-500" />
                            <span>Order Activity</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => fetchUserActivity(drawerUser?._id)}
                            disabled={activityLoading}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <FiRefreshCcw className={`w-3 h-3 ${activityLoading ? 'animate-spin' : ''}`} />
                            <span>Refresh</span>
                          </button>
                        </div>

                        {activityLoading && !userActivity ? (
                          <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-500 dark:text-slate-400">
                            <FiLoader className="w-6 h-6 animate-spin text-blue-500" />
                            <p className="text-xs font-medium">Loading order activity...</p>
                          </div>
                        ) : activityError ? (
                          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <FiAlertCircle className="w-4 h-4 shrink-0" />
                              <span>{activityError}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => fetchUserActivity(drawerUser?._id)}
                              className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 font-semibold transition-colors cursor-pointer shrink-0"
                            >
                              Retry
                            </button>
                          </div>
                        ) : (() => {
                          const summary = userActivity?.summary || {};
                          const member = Array.isArray(userActivity?.members) ? userActivity.members[0] : null;
                          const recentActions = Array.isArray(userActivity?.recentActions) ? userActivity.recentActions : [];
                          const formatINR = (amt) =>
                            new Intl.NumberFormat('en-IN', {
                              style: 'currency',
                              currency: 'INR',
                              maximumFractionDigits: 0
                            }).format(Number(amt) || 0);

                          const getActionBadgeClass = (action) => {
                            switch (String(action || '').toUpperCase()) {
                              case 'APPROVED':
                                return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
                              case 'REJECTED':
                              case 'CANCELLED':
                                return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20';
                              case 'BILLED':
                              case 'INVOICE_UPLOADED':
                                return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
                              case 'DISPATCHED':
                                return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20';
                              case 'MODIFIED':
                                return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
                              default:
                                return 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20';
                            }
                          };

                          const statItems = [
                            { label: 'Total Actions', value: summary.totalActions ?? 0, color: 'text-slate-900 dark:text-white' },
                            { label: 'Approved', value: summary.totalApproved ?? 0, color: 'text-emerald-600 dark:text-emerald-400' },
                            { label: 'Rejected', value: summary.totalRejected ?? 0, color: 'text-red-600 dark:text-red-400' },
                            { label: 'Billed', value: summary.totalBilled ?? 0, color: 'text-blue-600 dark:text-blue-400' },
                            { label: 'Invoices', value: summary.totalInvoiceUploaded ?? 0, color: 'text-indigo-600 dark:text-indigo-400' },
                            { label: 'Dispatched', value: summary.totalDispatched ?? 0, color: 'text-purple-600 dark:text-purple-400' },
                            { label: 'Modified', value: summary.totalModified ?? 0, color: 'text-amber-600 dark:text-amber-400' },
                            { label: 'Cancelled', value: summary.totalCancelled ?? 0, color: 'text-rose-600 dark:text-rose-400' },
                            { label: 'Billing Notes', value: summary.totalBillingNotes ?? 0, color: 'text-cyan-600 dark:text-cyan-400' }
                          ];

                          return (
                            <>
                              {/* Summary Stats Grid */}
                              <div className="grid grid-cols-3 gap-2.5">
                                {statItems.map((item) => (
                                  <div
                                    key={item.label}
                                    className="bg-slate-50/80 dark:bg-white/[0.03] p-3 rounded-xl border border-slate-200/80 dark:border-white/10"
                                  >
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                      {item.label}
                                    </p>
                                    <p className={`text-lg font-bold mt-0.5 tabular-nums ${item.color}`}>
                                      {item.value}
                                    </p>
                                  </div>
                                ))}
                              </div>

                              {/* Monetary & Timing Highlights */}
                              {member && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-3.5">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                      Total Approved Amount
                                    </p>
                                    <p className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                                      {formatINR(member.totalApprovedAmount)}
                                    </p>
                                  </div>
                                  <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-3.5">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                                      Total Billed Amount
                                    </p>
                                    <p className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                                      {formatINR(member.totalBilledAmount)}
                                    </p>
                                  </div>
                                  {member.lastActionAt && (
                                    <div className="sm:col-span-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-white/[0.03] px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10">
                                      <FiClock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                      <span>Last order action:</span>
                                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                                        {formatDateTimeDDMMYYYY(member.lastActionAt)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Recent Actions Timeline */}
                              <div className="space-y-3">
                                <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                  Recent Actions ({recentActions.length})
                                </h4>
                                {recentActions.length === 0 ? (
                                  <div className="bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 rounded-2xl p-6 text-center">
                                    <FiActivity className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">No recent order actions</p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                      Actions performed by this user on purchase orders will appear here.
                                    </p>
                                  </div>
                                ) : (
                                  <div className="space-y-2.5">
                                    {recentActions.map((act) => {
                                      const order = act.order || {};
                                      const orderLabel = order.displayOrderNumber || order.poNumber || 'Order';
                                      return (
                                        <div
                                          key={act._id}
                                          className="bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 space-y-2"
                                        >
                                          <div className="flex items-start justify-between gap-2 flex-wrap">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getActionBadgeClass(act.action)}`}
                                              >
                                                {String(act.action || '').replace(/_/g, ' ')}
                                              </span>
                                              {act.previousStatus && act.newStatus && (
                                                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                                  {act.previousStatus} → {act.newStatus}
                                                </span>
                                              )}
                                            </div>
                                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                                              {act.timestamp ? formatDateTimeDDMMYYYY(act.timestamp) : '-'}
                                            </span>
                                          </div>

                                          {order.poId ? (
                                            <div className="flex items-center justify-between gap-2">
                                              <button
                                                type="button"
                                                onClick={() => navigate(`/purchase-orders?orderId=${encodeURIComponent(order.poId)}`)}
                                                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                              >
                                                <span>{orderLabel}</span>
                                                <FiExternalLink className="w-3 h-3" />
                                              </button>
                                              {order.totalAmount !== undefined && (
                                                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                                                  {formatINR(order.totalAmount)}
                                                </span>
                                              )}
                                            </div>
                                          ) : null}

                                          {(order.firmName || order.companyName) && (
                                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                              {[order.firmName, order.companyName].filter(Boolean).join(' • ')}
                                            </p>
                                          )}

                                          {act.reason && (
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-white/60 dark:bg-black/20 rounded-lg px-2.5 py-1.5 border border-slate-200/60 dark:border-white/5">
                                              {act.reason}
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    ) : drawerTab === 'permissions' ? (
                      <UserPermissionsEditor
                        user={drawerUser}
                        catalog={permissionsCatalog}
                        loadingCatalog={loadingCatalog}
                        onSaved={(userId, updatedPermissions, updatedUserObj) => {
                          setDrawerUser((prev) =>
                            prev && prev._id === userId
                              ? {
                                  ...prev,
                                  ...(updatedUserObj && typeof updatedUserObj === 'object' ? updatedUserObj : {}),
                                  permissions: updatedPermissions
                                }
                              : prev
                          );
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
                        }}
                      />
                    ) : drawerTab === 'overview' ? (
                      <>
                        {/* Hero Info Card */}
                        <div className="bg-slate-50/80 dark:bg-white/[0.03] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                              <FiUser className="text-blue-500" />
                              <span>Account Details</span>
                            </h3>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-[11px] font-bold text-slate-400">User ID:</span>
                              <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300 select-all truncate max-w-[140px]" title={drawerUser._id}>
                                {drawerUser._id}
                              </span>
                              <CopyButton text={drawerUser._id} size={11} title="Copy User ID" />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                            <div>
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">First Name</p>
                              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                {drawerUser.firstName || '-'}
                              </p>
                            </div>

                            <div>
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Last Name</p>
                              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                {drawerUser.lastName || '-'}
                              </p>
                            </div>

                            <div>
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Role</p>
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${getRoleBadgeClass(drawerUser.role)}`}>
                                {formatRoleName(drawerUser.role)}
                              </span>
                            </div>

                            <div>
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Employee Code</p>
                              <p className="text-sm font-mono font-bold text-slate-800 dark:text-slate-100">
                                {drawerUser.employeeCode || '-'}
                              </p>
                            </div>

                            <div>
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Reporting Manager</p>
                              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                                {drawerUser.reportingManager || 'Not Assigned'}
                              </p>
                            </div>

                            <div>
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Territory / Region</p>
                              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                                {drawerUser.territory || 'Unassigned'}
                              </p>
                            </div>

                            <div>
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Account Status</p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold ${
                                  drawerUser.isActive !== false
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${drawerUser.isActive !== false ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                  {drawerUser.isActive !== false ? 'Active Account' : 'Deactivated'}
                                </span>
                                {drawerUser.isEmailVerified !== undefined && (
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                    drawerUser.isEmailVerified
                                      ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                                  }`}>
                                    {drawerUser.isEmailVerified ? <FiCheckCircle size={11} /> : <FiAlertCircle size={11} />}
                                    {drawerUser.isEmailVerified ? 'Email Verified' : 'Unverified'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Contact & Media Card */}
                        <div className="bg-slate-50/80 dark:bg-white/[0.03] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-4">
                          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                            <FiMail className="text-blue-500" />
                            <span>Contact Information</span>
                          </h3>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5 flex items-center justify-between">
                              <div>
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Email Address</span>
                                <div className="mt-1">
                                  <GmailLink email={drawerUser.email} className="text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-xs font-semibold" />
                                </div>
                              </div>
                              <CopyButton text={drawerUser.email} />
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5 flex items-center justify-between">
                              <div>
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Phone Number</span>
                                <p className="text-slate-900 dark:text-white font-semibold text-xs mt-1 font-mono">{drawerUser.phone || 'N/A'}</p>
                              </div>
                              {drawerUser.phone && <CopyButton text={drawerUser.phone} />}
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5 flex items-center justify-between">
                              <div>
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Emergency Contact</span>
                                <p className="text-slate-900 dark:text-white font-semibold text-xs mt-1 font-mono">{drawerUser.emergencyContact || 'Not provided'}</p>
                              </div>
                              {drawerUser.emergencyContact && <CopyButton text={drawerUser.emergencyContact} />}
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5 flex items-center justify-between">
                              <div className="min-w-0 flex-1 pr-2">
                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Profile Image URL</span>
                                <p className="text-slate-700 dark:text-slate-300 text-xs mt-1 truncate font-mono" title={drawerUser.profileImage || 'None'}>
                                  {drawerUser.profileImage || 'No image URL provided'}
                                </p>
                              </div>
                              {drawerUser.profileImage && (
                                <img
                                  src={drawerUser.profileImage}
                                  alt="Preview"
                                  className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-white/10 shrink-0"
                                />
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Assigned Companies Card */}
                        <div className="bg-slate-50/80 dark:bg-white/[0.03] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                              <FiBriefcase className="text-blue-500" />
                              <span>Assigned Companies</span>
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                              {Array.isArray(drawerUser.assignedCompanyIds) ? drawerUser.assignedCompanyIds.length : 0} Assigned
                            </span>
                          </div>

                          {Array.isArray(drawerUser.assignedCompanyIds) && drawerUser.assignedCompanyIds.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {drawerUser.assignedCompanyIds.map((companyId, idx) => {
                                const cId = typeof companyId === 'object' && companyId !== null ? companyId._id : companyId;
                                const cName = typeof companyId === 'object' && companyId !== null ? companyId.name : null;
                                return (
                                  <div
                                    key={cId || idx}
                                    className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5 flex items-center justify-between gap-2"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xs shrink-0 font-bold">
                                        <FiBriefcase size={13} />
                                      </div>
                                      <div className="min-w-0">
                                        {cName && <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{cName}</p>}
                                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate select-all" title={cId}>
                                          {cId}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <CopyButton text={cId} size={11} title="Copy Company ID" />
                                      <button
                                        type="button"
                                        onClick={() => navigate(`/companies/${cId}`)}
                                        className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                                        title="View Company"
                                      >
                                        <FiExternalLink size={12} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-6 text-center bg-white/40 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-white/10 rounded-xl">
                              <FiBriefcase className="text-2xl text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
                              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Companies Assigned</p>
                              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">This user is not mapped to any specific companies.</p>
                            </div>
                          )}
                        </div>

                        {/* Device & Push Notifications Card */}
                        <div className="bg-slate-50/80 dark:bg-white/[0.03] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                            <FiSmartphone className="text-blue-500" />
                            <span>Device &amp; Push Notifications</span>
                          </h3>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Device Platform</span>
                              <p className="text-slate-900 dark:text-white font-bold text-xs mt-1 uppercase font-mono">
                                {drawerUser.devicePlatform || 'unknown'}
                              </p>
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Push Status</span>
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold mt-1 border ${
                                drawerUser.pushNotificationEnabled
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                  : 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20'
                              }`}>
                                {drawerUser.pushNotificationEnabled ? <FiBell size={11} /> : <FiBellOff size={11} />}
                                {drawerUser.pushNotificationEnabled ? 'Enabled' : 'Disabled'}
                              </span>
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Push Permission</span>
                              <p className="text-slate-900 dark:text-white font-bold text-xs mt-1 font-mono">
                                {drawerUser.pushPermissionStatus || 'UNKNOWN'}
                              </p>
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Last Push Token</span>
                              <p className="text-slate-900 dark:text-white font-semibold text-xs mt-1 font-mono">
                                {drawerUser.lastPushTokenAt ? formatDateTimeDDMMYYYY(drawerUser.lastPushTokenAt) : 'Never'}
                              </p>
                              {drawerUser.lastPushTokenAt && (
                                <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                  {formatRelativeTime(drawerUser.lastPushTokenAt)}
                                </span>
                              )}
                            </div>
                          </div>

                          {drawerUser.forceLoggedOutAt && (
                            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold">
                                <FiLogOut className="shrink-0" />
                                <span>
                                  Force Logged Out {formatRelativeTime(drawerUser.forceLoggedOutAt)}
                                  {drawerUser.forceLoggedOutReason ? ` — ${drawerUser.forceLoggedOutReason}` : ''}
                                </span>
                              </div>
                              <span className="text-[10px] font-mono text-rose-500/80">
                                {formatDateTimeDDMMYYYY(drawerUser.forceLoggedOutAt)}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Timestamps & Activity Card */}
                        <div className="bg-slate-50/80 dark:bg-white/[0.03] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                            <FiClock className="text-blue-500" />
                            <span>Timestamps & Activity</span>
                          </h3>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Created Date</span>
                              <p className="text-slate-900 dark:text-white font-semibold text-xs mt-1 font-mono">
                                {drawerUser.createdAt ? formatDateTimeDDMMYYYY(drawerUser.createdAt) : 'N/A'}
                              </p>
                              <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                {formatRelativeTime(drawerUser.createdAt)}
                              </span>
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Last Updated</span>
                              <p className="text-slate-900 dark:text-white font-semibold text-xs mt-1 font-mono">
                                {drawerUser.updatedAt ? formatDateTimeDDMMYYYY(drawerUser.updatedAt) : 'N/A'}
                              </p>
                              <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                {formatRelativeTime(drawerUser.updatedAt)}
                              </span>
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Last Login</span>
                              <p className="text-slate-900 dark:text-white font-semibold text-xs mt-1 font-mono">
                                {drawerUser.lastLoginAt ? formatDateTimeDDMMYYYY(drawerUser.lastLoginAt) : 'Never logged in'}
                              </p>
                              <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                {formatRelativeTime(drawerUser.lastLoginAt)}
                              </span>
                            </div>

                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-white/5">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Last App Active</span>
                              <p className="text-slate-900 dark:text-white font-semibold text-xs mt-1 font-mono">
                                {drawerUser.lastAppActiveAt ? formatDateTimeDDMMYYYY(drawerUser.lastAppActiveAt) : 'Never'}
                              </p>
                              {drawerUser.lastAppActiveAt && (
                                <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                  {formatRelativeTime(drawerUser.lastAppActiveAt)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      /* Edit Form */
                      <form onSubmit={handleSaveDrawerUser} className="space-y-4">
                        {drawerSaveError && (
                          <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-2">
                            <FiAlertCircle className="shrink-0 text-sm" />
                            <span>{drawerSaveError}</span>
                          </div>
                        )}

                        <div className="bg-slate-50/80 dark:bg-white/[0.03] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-4">
                          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                            <FiEdit2 className="text-blue-500" />
                            <span>Personal & Profile Information</span>
                          </h3>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                First Name *
                              </label>
                              <input
                                type="text"
                                name="firstName"
                                value={drawerEditForm.firstName}
                                onChange={handleDrawerInputChange}
                                placeholder="e.g. Rahul"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                                required
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Last Name
                              </label>
                              <input
                                type="text"
                                name="lastName"
                                value={drawerEditForm.lastName}
                                onChange={handleDrawerInputChange}
                                placeholder="e.g. Sharma"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Phone Number *
                              </label>
                              <input
                                type="tel"
                                name="phone"
                                value={drawerEditForm.phone}
                                onChange={handleDrawerInputChange}
                                placeholder="+919876543210"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                                required
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Role *
                              </label>
                              <CustomDropdown
                                value={drawerEditForm.role}
                                onChange={(val) => setDrawerEditForm((prev) => ({ ...prev, role: val }))}
                                options={assignableRoleOptions}
                                statusColor="!px-3 !py-2 !bg-white dark:!bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white font-medium"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Email Address
                              </label>
                              <input
                                type="email"
                                name="email"
                                value={drawerEditForm.email || ''}
                                onChange={handleDrawerInputChange}
                                placeholder="updated.email@whatnot.in"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                PO Visibility Scope
                              </label>
                              <CustomDropdown
                                value={drawerEditForm.poVisibilityScope || 'AUTO'}
                                onChange={(val) => setDrawerEditForm((prev) => ({ ...prev, poVisibilityScope: val }))}
                                options={[
                                  { value: 'AUTO', label: 'AUTO (Default)' },
                                  { value: 'ASSIGNED_ONLY', label: 'ASSIGNED_ONLY' },
                                  { value: 'ALL', label: 'ALL' }
                                ]}
                                statusColor="!px-3 !py-2 !bg-white dark:!bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white font-medium"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Employee Code
                              </label>
                              <input
                                type="text"
                                name="employeeCode"
                                value={drawerEditForm.employeeCode}
                                onChange={handleDrawerInputChange}
                                placeholder="e.g. SE-105"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40 uppercase"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Reporting Manager
                              </label>
                              <input
                                type="text"
                                name="reportingManager"
                                value={drawerEditForm.reportingManager}
                                onChange={handleDrawerInputChange}
                                placeholder="e.g. Vansh Jain"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Territory / Region
                              </label>
                              <input
                                type="text"
                                name="territory"
                                value={drawerEditForm.territory}
                                onChange={handleDrawerInputChange}
                                placeholder="e.g. North Region"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                Emergency Contact
                              </label>
                              <input
                                type="tel"
                                name="emergencyContact"
                                value={drawerEditForm.emergencyContact}
                                onChange={handleDrawerInputChange}
                                placeholder="+919876543210"
                                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Profile Image URL
                            </label>
                            <input
                              type="url"
                              name="profileImage"
                              value={drawerEditForm.profileImage}
                              onChange={handleDrawerInputChange}
                              placeholder="https://example.com/avatar.jpg"
                              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                            />
                          </div>

                          <div className="pt-2 border-t border-slate-200/60 dark:border-white/5">
                            <label className="flex items-center gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                name="isActive"
                                checked={drawerEditForm.isActive}
                                onChange={handleDrawerInputChange}
                                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                Active Account Status
                              </span>
                            </label>
                          </div>
                        </div>

                        {/* Form Actions */}
                        <div className="flex items-center justify-end gap-3 pt-3">
                          <button
                            type="button"
                            disabled={drawerSaving}
                            onClick={() => {
                              setDrawerTab('overview');
                              setDrawerSaveError('');
                            }}
                            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-all cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={drawerSaving}
                            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-md shadow-blue-500/20 disabled:opacity-50 cursor-pointer flex items-center gap-2"
                          >
                            {drawerSaving && <FiLoader className="animate-spin text-xs" />}
                            <span>{drawerSaving ? 'Saving Changes...' : 'Save Changes'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Floating Bulk Action Bar */}
        {isBulkMode && !batchProgress.isOpen && !bulkRoleModalOpen && !forceLogoutModal.isOpen && !isDrawerOpen && (
          <BulkActionBar
            selectedCount={selectedUserIds.size}
            totalCount={sortedUsers.length}
            onClearSelection={() => setSelectedUserIds(new Set())}
            onSelectAll={handleSelectAllFiltered}
            isAllSelected={sortedUsers.length > 0 && selectedUserIds.size === sortedUsers.length}
            onExitBulkMode={() => {
              setIsBulkMode(false);
              setSelectedUserIds(new Set());
            }}
            quickSelectors={[
              {
                label: 'Select Page',
                onClick: selectAllPageUsers
              },
              {
                label: 'Select Inactive',
                onClick: selectAllInactiveUsers
              },
              {
                label: 'Select Active',
                onClick: selectAllActiveUsers
              }
            ]}
            actions={[
              {
                id: 'activate',
                label: 'Activate',
                icon: FiUserCheck,
                variant: 'success',
                disabled: selectedUserIds.size === 0,
                onClick: handleBulkActivate
              },
              {
                id: 'deactivate',
                label: 'Deactivate',
                icon: FiUserX,
                variant: 'danger',
                disabled: selectedUserIds.size === 0,
                onClick: handleBulkDeactivate
              },
              {
                id: 'reassign-role',
                label: 'Change Role',
                icon: FiShield,
                variant: 'warning',
                disabled: selectedUserIds.size === 0,
                onClick: () => {
                  setBulkSelectedRole('SALES_EXECUTIVE');
                  setBulkRoleModalOpen(true);
                }
              },
              {
                id: 'force-logout',
                label: 'Force Logout',
                icon: FiLogOut,
                variant: 'danger',
                disabled: selectedUserIds.size === 0,
                onClick: handleOpenBulkForceLogout
              },
              ...(isAdmin
                ? [
                    {
                      id: 'bulk-soft-delete',
                      label: 'Move to Deleted',
                      icon: FiTrash2,
                      variant: 'danger',
                      disabled: selectedUserIds.size === 0,
                      onClick: executeBulkSoftDeleteUsers
                    },
                    {
                      id: 'export',
                      label: 'Export Excel',
                      icon: FiDownload,
                      variant: 'secondary',
                      disabled: selectedUserIds.size === 0 && sortedUsers.length === 0,
                      onClick: handleBulkExport
                    }
                  ]
                : [])
            ]}
          />
        )}

        {/* Bulk Role Reassignment Modal */}
        {bulkRoleModalOpen &&
          createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 dark:bg-slate-950/50 backdrop-blur-md animate-in fade-in duration-200">
              <div className="bg-white/40 dark:bg-slate-950/25 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-amber-600/60 via-orange-600/50 to-amber-700/50">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-amber-600 text-white shadow-md shadow-amber-500/20 shrink-0">
                      <FiShield size={20} />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white">Change User Role</h3>
                      <p className="text-[11px] text-amber-100 dark:text-amber-200 mt-0.5 font-mono">
                        {selectedUserIds.size} user account(s) selected
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBulkRoleModalOpen(false)}
                    className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                  >
                    <FiX size={18} />
                  </button>
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Reassign role for <span className="font-bold text-slate-900 dark:text-white">{selectedUserIds.size}</span> selected user account(s):
                  </p>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">
                      Target Role
                    </label>
                    <CustomDropdown
                      value={bulkSelectedRole}
                      onChange={(val) => setBulkSelectedRole(val)}
                      options={assignableRoleOptions}
                      statusColor="!px-3.5 !py-2.5 !bg-slate-50 dark:!bg-slate-800/80 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setBulkRoleModalOpen(false)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkChangeRole}
                      disabled={!bulkSelectedRole}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-amber-600/25 cursor-pointer disabled:opacity-50"
                    >
                      Apply Role Change
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Export Users Excel Column Selection Modal (Admin Only) */}
        {isAdmin && isExportModalOpen &&
          createPortal(
            <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 dark:bg-slate-950/60 backdrop-blur-md animate-in fade-in duration-200">
              <div
                className="absolute inset-0"
                onClick={() => setIsExportModalOpen(false)}
              />
              <div className="relative z-10 bg-white/40 dark:bg-slate-950/40 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-emerald-600/50 via-teal-600/50 to-emerald-700/50">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md backdrop-blur-sm shrink-0">
                      <FiDownload className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white">Export Users to Excel</h3>
                      <p className="text-[11px] text-emerald-100 mt-0.5 font-mono">
                        {selectedUserIds.size > 0
                          ? `${exportTargetUsers.length} selected user(s)`
                          : `${exportTargetUsers.length} filtered user(s)`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsExportModalOpen(false)}
                    className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                  >
                    <FiX size={18} />
                  </button>
                </div>

                {/* Column Selection Body */}
                <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Choose columns ({selectedExportColumns.length} of {USER_EXPORT_COLUMNS.length} selected)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedExportColumns(USER_EXPORT_COLUMNS.map((c) => c.id))}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedExportColumns(DEFAULT_EXPORT_COLUMN_IDS)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        Default
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedExportColumns([])}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/20 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {USER_EXPORT_COLUMNS.map((col) => {
                      const isChecked = selectedExportColumns.includes(col.id);
                      return (
                        <label
                          key={col.id}
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all select-none ${
                            isChecked
                              ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                              : 'bg-white dark:bg-white/[0.03] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleExportColumn(col.id)}
                            className="rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer shrink-0"
                          />
                          <span className="truncate">{col.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Footer */}
                <div className="px-5 py-4 sm:px-6 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2.5 shrink-0 bg-slate-50/70 dark:bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => setIsExportModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmExportExcel}
                    disabled={selectedExportColumns.length === 0 || exportTargetUsers.length === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-emerald-600/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <FiDownload className="w-3.5 h-3.5" />
                    <span>Export Excel ({selectedExportColumns.length})</span>
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Force Logout Confirmation Modal */}
        {forceLogoutModal.isOpen &&
          createPortal(
            <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 dark:bg-slate-950/60 backdrop-blur-md animate-in fade-in duration-200">
              <div
                className="absolute inset-0"
                onClick={() => !forceLogoutSubmitting && setForceLogoutModal((prev) => ({ ...prev, isOpen: false }))}
              />
              <div className="relative z-10 bg-white/95 dark:bg-slate-950/90 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
                {/* Modal Header */}
                <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-rose-600/85 via-red-600/75 to-rose-700/75">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md backdrop-blur-sm">
                      <FiLogOut className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                        {forceLogoutModal.mode === 'all'
                          ? 'Force Logout All Users'
                          : forceLogoutModal.mode === 'bulk'
                            ? `Force Logout ${selectedUserIds.size} Selected User(s)`
                            : 'Force Logout User'}
                      </h3>
                      <p className="text-[11px] text-rose-100 mt-0.5">
                        {forceLogoutModal.mode === 'all'
                          ? 'Immediately invalidate active sessions across users or a role.'
                          : forceLogoutModal.mode === 'bulk'
                            ? 'Invalidate active sessions for all selected user accounts.'
                            : `Terminate active session for ${getUserFullName(forceLogoutModal.targetUser)}.`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={forceLogoutSubmitting}
                    onClick={() => setForceLogoutModal((prev) => ({ ...prev, isOpen: false }))}
                    className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <FiX className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Form Body */}
                <form onSubmit={handleSubmitForceLogout} className="p-5 sm:p-6 space-y-4">
                  {forceLogoutError && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-start gap-2.5 text-rose-600 dark:text-rose-400 text-xs font-medium">
                      <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{forceLogoutError}</span>
                    </div>
                  )}

                  {forceLogoutModal.mode === 'single' && forceLogoutModal.targetUser && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {getUserFullName(forceLogoutModal.targetUser)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {forceLogoutModal.targetUser.email}
                        </p>
                      </div>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${getRoleBadgeClass(forceLogoutModal.targetUser.role)}`}>
                        {formatRoleName(forceLogoutModal.targetUser.role)}
                      </span>
                    </div>
                  )}

                  {forceLogoutModal.mode === 'all' && (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                        Target Role Scope
                      </label>
                      <CustomDropdown
                        value={forceLogoutModal.role}
                        onChange={(val) =>
                          setForceLogoutModal((prev) => ({ ...prev, role: val || 'ALL' }))
                        }
                        options={forceLogoutRoleOptions}
                        triggerLabel={
                          forceLogoutModal.role === 'ALL'
                            ? 'All Roles (Everyone)'
                            : `Role: ${formatRoleName(forceLogoutModal.role)}`
                        }
                        className="w-full"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="forceLogoutReason"
                      className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block"
                    >
                      Logout Reason <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="forceLogoutReason"
                      rows={2}
                      value={forceLogoutModal.reason}
                      onChange={(e) => {
                        setForceLogoutModal((prev) => ({ ...prev, reason: e.target.value }));
                        if (forceLogoutError) setForceLogoutError('');
                      }}
                      disabled={forceLogoutSubmitting}
                      placeholder={
                        forceLogoutModal.mode === 'all'
                          ? 'e.g., Mandatory security sign-out for v1.1.0 release'
                          : 'e.g., Session reset by Administrator'
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/30 resize-none disabled:opacity-60"
                    />
                  </div>

                  <label
                    htmlFor="forceLogoutClearPushTokens"
                    className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 cursor-pointer"
                  >
                    <input
                      id="forceLogoutClearPushTokens"
                      type="checkbox"
                      checked={Boolean(forceLogoutModal.clearPushTokens)}
                      disabled={forceLogoutSubmitting}
                      onChange={(e) =>
                        setForceLogoutModal((prev) => ({
                          ...prev,
                          clearPushTokens: e.target.checked
                        }))
                      }
                      className="mt-0.5 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 accent-rose-600 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">
                        Clear Push Notification Tokens
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                        Remove registered mobile/web push tokens so logged-out devices stop receiving alerts.
                      </span>
                    </div>
                  </label>

                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      disabled={forceLogoutSubmitting}
                      onClick={() => setForceLogoutModal((prev) => ({ ...prev, isOpen: false }))}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={forceLogoutSubmitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-rose-600/25 cursor-pointer disabled:opacity-50"
                    >
                      {forceLogoutSubmitting ? (
                        <FiLoader className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FiLogOut className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {forceLogoutSubmitting
                          ? 'Logging Out...'
                          : forceLogoutModal.mode === 'all'
                            ? 'Confirm Logout All'
                            : forceLogoutModal.mode === 'bulk'
                              ? `Logout ${selectedUserIds.size} User(s)`
                              : 'Confirm Force Logout'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )}

        {/* Batch Progress Modal */}
        {batchProgress.isOpen && (
          <BatchProgressModal
            isOpen={batchProgress.isOpen}
            title={batchProgress.taskTitle}
            current={batchProgress.current}
            total={batchProgress.total}
            successCount={batchProgress.successCount}
            failureCount={batchProgress.failureCount}
            isFinished={batchProgress.isFinished}
            logs={batchProgress.logs}
            onAbort={() => {
              abortBatchRef.current = true;
            }}
            onClose={() => {
              setBatchProgress((p) => ({ ...p, isOpen: false }));
            }}
          />
        )}

        {/* Set / Reset User Password Modal (PATCH /users/{id}/password) */}
        {passwordModalUser &&
          createPortal(
            <div className="fixed inset-0 z-[10005] dark:bg-black/60 backdrop-blur-lg flex items-center justify-center p-4">
              <div className="w-full max-w-md rounded-3xl bg-white/60 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      Set / Reset Password
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {`${passwordModalUser.firstName || ''} ${passwordModalUser.lastName || ''}`.trim() || passwordModalUser.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPasswordModalUser(null)}
                    className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                  >
                    <FiX />
                  </button>
                </div>

                <form onSubmit={handleSubmitPasswordReset} className="p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      New Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showResetPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={passwordForm.password}
                        onChange={(e) => setPasswordForm((p) => ({ ...p, password: e.target.value }))}
                        placeholder="Enter new password"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showResetPassword ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Confirm Password <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                      placeholder="Re-enter new password"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={passwordForm.invalidateSessions}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, invalidateSessions: e.target.checked }))}
                      className="rounded"
                    />
                    Invalidate existing login sessions
                  </label>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPasswordModalUser(null)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={passwordSubmitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      {passwordSubmitting ? <FiLoader className="animate-spin" /> : <FiKey />}
                      <span>{passwordSubmitting ? 'Updating...' : 'Update Password'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )}

        {/* Billing Assignment Modal (PATCH /users/{id}/billing-assignment) */}
        {billingAssignUser &&
          createPortal(
            <div className="fixed inset-0 z-[10005] dark:bg-black/60 backdrop-blur-lg flex items-center justify-center p-4">
              <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white/60 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between shrink-0">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      Billing Assignment
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {`${billingAssignUser.firstName || ''} ${billingAssignUser.lastName || ''}`.trim() || billingAssignUser.email} • {billingAssignUser.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBillingAssignUser(null)}
                    className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                  >
                    <FiX />
                  </button>
                </div>

                <form onSubmit={handleSubmitBillingAssignment} className="flex-1 overflow-y-auto p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Target User
                    </label>
                    <CustomDropdown
                      value={billingAssignUser._id || billingAssignUser.id || ''}
                      onChange={(val) => {
                        const picked = users.find((u) => (u._id || u.id) === val);
                        if (picked) handleOpenBillingAssignmentModal(picked);
                      }}
                      options={users.map((u) => ({
                        value: u._id || u.id,
                        label: `${`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email} (${u.role})`
                      }))}
                      searchable
                      placeholder="Select target user..."
                      statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Primary Billing User
                      </label>
                      <CustomDropdown
                        value={billingAssignForm.assignedBillingUserId}
                        onChange={(val) => setBillingAssignForm((p) => ({ ...p, assignedBillingUserId: val }))}
                        options={[
                          { value: '', label: 'None / Unassigned' },
                          ...users
                            .filter((u) => String(u.role || '').toUpperCase().includes('BILLING'))
                            .map((u) => ({
                              value: u._id || u.id,
                              label: `${`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email} (${u.role})`
                            }))
                        ]}
                        statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Assigned Billing Role
                      </label>
                      <CustomDropdown
                        value={billingAssignForm.assignedBillingRole}
                        onChange={(val) => setBillingAssignForm((p) => ({ ...p, assignedBillingRole: val }))}
                        options={[
                          { value: '', label: 'None' },
                          ...Array.from(
                            new Set([
                              ...dynamicRoles.map((r) => r.name || r.code || r.slug).filter(Boolean),
                              'BILLING_TEAM',
                              'CHENNAI_BILLING_TEAM',
                              'HYD_BILLING_TEAM'
                            ])
                          ).map((roleName) => ({ value: roleName, label: roleName }))
                        ]}
                        allowCustom
                        statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      PO Visibility Scope
                    </label>
                    <CustomDropdown
                      value={billingAssignForm.poVisibilityScope}
                      onChange={(val) => setBillingAssignForm((p) => ({ ...p, poVisibilityScope: val }))}
                      options={[
                        { value: 'AUTO', label: 'AUTO (Default)' },
                        { value: 'ASSIGNED_ONLY', label: 'ASSIGNED_ONLY' },
                        { value: 'ALL', label: 'ALL' }
                      ]}
                      statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                    />
                  </div>

                  {/* Multi-select Billing Users */}
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Assigned Billing Users ({billingAssignForm.assignedBillingUserIds.length})
                      </label>
                      <div className="relative w-full sm:w-56">
                        <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                        <input
                          type="text"
                          value={billingUserSearch}
                          onChange={(e) => setBillingUserSearch(e.target.value)}
                          placeholder="Search billing users..."
                          className="w-full pl-7 pr-6 py-1 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                        />
                        {billingUserSearch && (
                          <button
                            type="button"
                            onClick={() => setBillingUserSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <FiX size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="max-h-32 overflow-y-auto p-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(() => {
                        const q = billingUserSearch.trim().toLowerCase();
                        const list = users.filter((u) => {
                          if (!String(u.role || '').toUpperCase().includes('BILLING')) return false;
                          if (!q) return true;
                          return `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''} ${u.phone || ''}`.toLowerCase().includes(q);
                        });
                        if (list.length === 0) {
                          return <p className="col-span-2 text-xs text-slate-400 p-2 text-center">No matching billing users found.</p>;
                        }
                        return list.map((u) => {
                          const uid = u._id || u.id;
                          const checked = billingAssignForm.assignedBillingUserIds.includes(uid);
                          return (
                            <label key={uid} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-200/50 dark:hover:bg-white/5 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleIdInBillingForm('assignedBillingUserIds', uid)}
                                className="rounded"
                              />
                              <span className="truncate">
                                {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                              </span>
                            </label>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  {/* Multi-select Sales Executives */}
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Assigned Sales Executives ({billingAssignForm.assignedSalesExecutiveIds.length})
                      </label>
                      <div className="relative w-full sm:w-56">
                        <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                        <input
                          type="text"
                          value={salesExecSearch}
                          onChange={(e) => setSalesExecSearch(e.target.value)}
                          placeholder="Search sales executives..."
                          className="w-full pl-7 pr-6 py-1 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                        />
                        {salesExecSearch && (
                          <button
                            type="button"
                            onClick={() => setSalesExecSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <FiX size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(() => {
                        const q = salesExecSearch.trim().toLowerCase();
                        const list = users.filter((u) => {
                          if (!String(u.role || '').toUpperCase().includes('SALES')) return false;
                          if (!q) return true;
                          return `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''} ${u.phone || ''}`.toLowerCase().includes(q);
                        });
                        if (list.length === 0) {
                          return <p className="col-span-2 text-xs text-slate-400 p-2 text-center">No matching sales executives found.</p>;
                        }
                        return list.map((u) => {
                          const uid = u._id || u.id;
                          const checked = billingAssignForm.assignedSalesExecutiveIds.includes(uid);
                          return (
                            <label key={uid} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-200/50 dark:hover:bg-white/5 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleIdInBillingForm('assignedSalesExecutiveIds', uid)}
                                className="rounded"
                              />
                              <span className="truncate">
                                {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                              </span>
                            </label>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={billingAssignForm.syncReverse}
                      onChange={(e) => setBillingAssignForm((p) => ({ ...p, syncReverse: e.target.checked }))}
                      className="rounded"
                    />
                    Sync reverse assignment automatically (syncReverse)
                  </label>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setBillingAssignUser(null)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={billingAssignSubmitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      {billingAssignSubmitting ? <FiLoader className="animate-spin" /> : <FiCheck />}
                      <span>{billingAssignSubmitting ? 'Saving...' : 'Save Assignment'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )}
        <TeamAssignmentModal
          isOpen={teamAssignModalOpen}
          onClose={() => setTeamAssignModalOpen(false)}
          users={users}
          initialUserId={drawerUser?._id || users[0]?._id || ''}
          onSaved={() => fetchUsers()}
        />
      </div>
    );
};

export default UsersList;
