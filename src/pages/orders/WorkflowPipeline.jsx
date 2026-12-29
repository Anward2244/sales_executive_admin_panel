import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  FiGitBranch,
  FiRefreshCw,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiArrowUp,
  FiArrowDown,
  FiArrowRight,
  FiCornerUpLeft,
  FiUserCheck,
  FiClock,
  FiAlertTriangle,
  FiCheckCircle,
  FiLoader,
  FiX,
  FiSearch,
  FiLayers,
  FiExternalLink,
  FiSliders,
  FiList,
  FiShield,
  FiGrid,
  FiChevronRight,
  FiEye,
  FiUsers,
  FiCheck
} from 'react-icons/fi';
import {
  getWorkflowStagesApi,
  createWorkflowStageApi,
  reorderWorkflowStagesApi,
  updateWorkflowStageApi,
  deleteWorkflowStageApi,
  getWorkflowQueueApi,
  getOrderWorkflowApi,
  assignOrderWorkflowApi,
  advanceOrderWorkflowApi,
  sendBackOrderWorkflowApi,
  getRolesApi,
  getUsersApi
} from '@/api/axios';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmationContext';
import { useAuth } from '@/context/AuthContext';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';

const LINKED_ORDER_STATUSES = ['PENDING', 'APPROVED', 'BILLED', 'DISPATCHED', 'REJECTED', 'CANCELLED'];
const ENTRY_VISIBILITY_OPTIONS = [
  { value: 'ROLE_MEMBERS', label: 'Role Members' },
  { value: 'ASSIGNED_USER_ONLY', label: 'Assigned User Only' },
  { value: 'ALL_AUTHENTICATED', label: 'All Authenticated' }
];
const FALLBACK_ROLES = [
  'ADMIN',
  'PROCUREMENT_TEAM',
  'ACCOUNTS_TEAM',
  'BILLING_TEAM',
  'CHENNAI_BILLING_TEAM',
  'WAREHOUSE_TEAM',
  'SALES_EXECUTIVE'
];
const STAGE_COLOR_PRESETS = [
  '#F59E0B',
  '#3B82F6',
  '#14B8A6',
  '#22C55E',
  '#6366F1',
  '#8B5CF6',
  '#EC4899',
  '#EF4444'
];

const formatRoleLabel = (role) =>
  String(role || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

const getSlaMeta = (slaDueAt) => {
  if (!slaDueAt) return null;
  const diffMs = new Date(slaDueAt).getTime() - Date.now();
  const diffHrs = Math.abs(diffMs) / 3600000;
  const isBreached = diffMs < 0;
  const label =
    diffHrs >= 24
      ? `${Math.floor(diffHrs / 24)}d ${Math.floor(diffHrs % 24)}h`
      : diffHrs >= 1
        ? `${diffHrs.toFixed(1)}h`
        : `${Math.max(1, Math.round(diffHrs * 60))}m`;
  return {
    isBreached,
    isSoon: !isBreached && diffHrs <= 3,
    text: isBreached ? `Overdue ${label}` : `${label} left`
  };
};

const getInitialStageForm = (nextOrder = 1) => ({
  key: '',
  name: '',
  description: '',
  order: nextOrder,
  color: '#6366F1',
  defaultRole: 'ACCOUNTS_TEAM',
  defaultAssigneeIds: [],
  allowedRoles: ['ADMIN'],
  entryVisibility: 'ROLE_MEMBERS',
  linkedOrderStatus: 'PENDING',
  isEntryStage: false,
  isTerminal: false,
  requireRemarksOnAdvance: false,
  slaHours: 24
});

const WorkflowPipeline = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { user, userPermissions } = useAuth();

  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';
  const canManageStages = isAdmin || userPermissions?.includes('MANAGE_WORKFLOW_STAGES');
  const canAssignWorkflow = isAdmin || userPermissions?.includes('ASSIGN_ORDER_WORKFLOW') || canManageStages;

  const [activeTab, setActiveTab] = useState('queue'); // 'queue' | 'stages'
  const [queueView, setQueueView] = useState('table'); // 'table' | 'board'
  const [stages, setStages] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [stageFilter, setStageFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);

  // Stage Create / Edit Modal
  const [stageModalOpen, setStageModalOpen] = useState(false);
  const [editingStage, setEditingStage] = useState(null);
  const [stageForm, setStageForm] = useState(getInitialStageForm(1));
  const [stageSaving, setStageSaving] = useState(false);
  const [reordering, setReordering] = useState(false);

  // Order Workflow Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerOrderId, setDrawerOrderId] = useState(null);
  const [drawerOrderSnapshot, setDrawerOrderSnapshot] = useState(null);
  const [drawerData, setDrawerData] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerActionTab, setDrawerActionTab] = useState('advance'); // 'advance' | 'assign' | 'sendback'
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const [advanceForm, setAdvanceForm] = useState({
    nextStageKey: '',
    assigneeId: '',
    assignedRole: '',
    remarks: ''
  });
  const [assignForm, setAssignForm] = useState({
    stageKey: '',
    assigneeId: '',
    assignedRole: '',
    remarks: ''
  });
  const [sendBackForm, setSendBackForm] = useState({
    targetStageKey: '',
    assigneeId: '',
    remarks: ''
  });

  const roleOptions = useMemo(() => {
    const names = roles
      .map((r) => (typeof r === 'string' ? r : (r.name || r.key || r.code || '')))
      .filter(Boolean);
    return Array.from(new Set([...names, ...FALLBACK_ROLES]));
  }, [roles]);

  const roleDropdownOptions = useMemo(
    () => roleOptions.map((r) => ({ value: r, label: formatRoleLabel(r) })),
    [roleOptions]
  );

  const userDropdownOptions = useMemo(
    () =>
      users.map((u) => {
        const uid = u._id || u.id;
        const name = u.fullName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email;
        return {
          value: uid,
          label: `${name}${u.role ? ` (${formatRoleLabel(u.role)})` : ''}`
        };
      }),
    [users]
  );

  const linkedStatusOptions = useMemo(
    () => LINKED_ORDER_STATUSES.map((st) => ({ value: st, label: st })),
    []
  );

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [queueRes, stagesRes] = await Promise.all([
        getWorkflowQueueApi().catch(() => null),
        getWorkflowStagesApi().catch(() => null)
      ]);
      const queuePayload = queueRes?.data?.data || queueRes?.data || {};
      const stagesPayload = stagesRes?.data?.data || stagesRes?.data;

      const resolvedStages = Array.isArray(stagesPayload)
        ? stagesPayload
        : (Array.isArray(queuePayload.stages) ? queuePayload.stages : []);
      const resolvedOrders = Array.isArray(queuePayload.orders) ? queuePayload.orders : [];

      setStages([...resolvedStages].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      setOrders(resolvedOrders);
    } catch (err) {
      console.error('Failed to load workflow data:', err);
      toast.error(err.response?.data?.message || 'Failed to load workflow pipeline.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
    Promise.all([
      getRolesApi().catch(() => null),
      getUsersApi().catch(() => null)
    ]).then(([rolesRes, usersRes]) => {
      const rList = rolesRes?.data?.data || rolesRes?.data;
      const uList = usersRes?.data?.data || usersRes?.data;
      if (Array.isArray(rList)) setRoles(rList);
      if (Array.isArray(uList)) setUsers(uList);
    });
  }, [fetchData]);

  // Escape key closes modal or drawer
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (stageModalOpen) setStageModalOpen(false);
      else if (drawerOpen) closeOrderDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stageModalOpen, drawerOpen]);

  const stageByKey = useMemo(() => {
    const map = {};
    stages.forEach((s) => {
      if (s?.key) map[s.key] = s;
    });
    return map;
  }, [stages]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const currentKey = order.workflow?.currentStageKey || '';
      if (stageFilter !== 'ALL') {
        if (stageFilter === 'UNTRACKED') {
          if (currentKey) return false;
        } else if (currentKey !== stageFilter) {
          return false;
        }
      }
      if (!q) return true;
      const firm = order.firmId?.firmName || '';
      const company = order.companyId?.name || order.companyName || '';
      const rep = order.salesExecutiveId?.fullName || `${order.salesExecutiveId?.firstName || ''} ${order.salesExecutiveId?.lastName || ''}`;
      return `${order.poNumber || ''} ${firm} ${company} ${order.brand || ''} ${order.status || ''} ${rep}`
        .toLowerCase()
        .includes(q);
    });
  }, [orders, stageFilter, searchQuery]);

  const untrackedCount = useMemo(
    () => orders.filter((o) => !o.workflow?.currentStageKey).length,
    [orders]
  );

  // Stage Modal handlers
  const openCreateStageModal = () => {
    setEditingStage(null);
    setStageForm(getInitialStageForm(stages.length + 1));
    setStageModalOpen(true);
  };

  const openEditStageModal = (stage) => {
    setEditingStage(stage);
    setStageForm({
      key: stage.key || '',
      name: stage.name || '',
      description: stage.description || '',
      order: stage.order ?? 1,
      color: stage.color || '#6366F1',
      defaultRole: stage.defaultRole || 'ADMIN',
      defaultAssigneeIds: Array.isArray(stage.defaultAssigneeIds)
        ? stage.defaultAssigneeIds.map((id) => (typeof id === 'object' ? (id._id || id.id) : id)).filter(Boolean)
        : [],
      allowedRoles: Array.isArray(stage.allowedRoles) ? stage.allowedRoles : [],
      entryVisibility: stage.entryVisibility || 'ROLE_MEMBERS',
      linkedOrderStatus: stage.linkedOrderStatus || 'PENDING',
      isEntryStage: Boolean(stage.isEntryStage),
      isTerminal: Boolean(stage.isTerminal),
      requireRemarksOnAdvance: Boolean(stage.requireRemarksOnAdvance),
      slaHours: Number(stage.slaHours) || 24
    });
    setStageModalOpen(true);
  };

  const toggleAllowedRole = (role) => {
    setStageForm((prev) => {
      const exists = prev.allowedRoles.includes(role);
      return {
        ...prev,
        allowedRoles: exists
          ? prev.allowedRoles.filter((r) => r !== role)
          : [...prev.allowedRoles, role]
      };
    });
  };

  const toggleDefaultAssignee = (userId) => {
    setStageForm((prev) => {
      const exists = prev.defaultAssigneeIds.includes(userId);
      return {
        ...prev,
        defaultAssigneeIds: exists
          ? prev.defaultAssigneeIds.filter((id) => id !== userId)
          : [...prev.defaultAssigneeIds, userId]
      };
    });
  };

  const handleSaveStage = async (e) => {
    e.preventDefault();
    if (!stageForm.name.trim()) {
      toast.error('Stage name is required.');
      return;
    }
    if (!editingStage && !stageForm.key.trim()) {
      toast.error('Stage key is required (e.g. ACCOUNTS_CLEARANCE).');
      return;
    }

    setStageSaving(true);
    try {
      const payload = {
        key: stageForm.key.trim().toUpperCase().replace(/\s+/g, '_'),
        name: stageForm.name.trim(),
        description: stageForm.description.trim(),
        order: Number(stageForm.order) || 1,
        color: stageForm.color || '#6366F1',
        defaultRole: stageForm.defaultRole,
        defaultAssigneeIds: stageForm.defaultAssigneeIds,
        allowedRoles: stageForm.allowedRoles,
        entryVisibility: stageForm.entryVisibility,
        linkedOrderStatus: stageForm.linkedOrderStatus,
        isEntryStage: Boolean(stageForm.isEntryStage),
        isTerminal: Boolean(stageForm.isTerminal),
        requireRemarksOnAdvance: Boolean(stageForm.requireRemarksOnAdvance),
        slaHours: Number(stageForm.slaHours) || 24
      };

      if (editingStage) {
        await updateWorkflowStageApi(editingStage._id || editingStage.key, payload);
        toast.success(`Stage "${payload.name}" updated.`);
      } else {
        await createWorkflowStageApi(payload);
        toast.success(`Stage "${payload.name}" created.`);
      }
      setStageModalOpen(false);
      await fetchData(true);
    } catch (err) {
      console.error('Save stage error:', err);
      toast.error(err.response?.data?.message || 'Failed to save workflow stage.');
    } finally {
      setStageSaving(false);
    }
  };

  const handleDeleteStage = async (stage) => {
    const ok = await confirm(
      `Delete or deactivate workflow stage "${stage.name}" (${stage.key})?`
    );
    if (!ok) return;
    try {
      await deleteWorkflowStageApi(stage._id || stage.key);
      toast.success(`Stage "${stage.name}" removed.`);
      await fetchData(true);
    } catch (err) {
      console.error('Delete stage error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete stage.');
    }
  };

  const handleMoveStage = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= stages.length) return;
    const nextStages = [...stages];
    const [moved] = nextStages.splice(index, 1);
    nextStages.splice(targetIndex, 0, moved);
    const orderedIds = nextStages.map((s) => s._id);

    setStages(nextStages.map((s, i) => ({ ...s, order: i + 1 })));
    setReordering(true);
    try {
      await reorderWorkflowStagesApi(orderedIds);
      toast.success('Pipeline stage order updated.');
      await fetchData(true);
    } catch (err) {
      console.error('Reorder stages error:', err);
      toast.error(err.response?.data?.message || 'Failed to reorder stages.');
      await fetchData(true);
    } finally {
      setReordering(false);
    }
  };

  // Order Workflow Drawer handlers
  const loadOrderWorkflow = useCallback(async (orderId) => {
    setDrawerLoading(true);
    try {
      const res = await getOrderWorkflowApi(orderId);
      const data = res.data?.data || res.data || null;
      setDrawerData(data);

      const nextStages = Array.isArray(data?.availableNextStages) ? data.availableNextStages : [];
      const prevStages = Array.isArray(data?.availablePreviousStages) ? data.availablePreviousStages : [];
      const currentKey = data?.workflow?.currentStageKey || '';
      const currentRole = data?.workflow?.currentAssignedRole || '';

      setAdvanceForm({
        nextStageKey: nextStages[0]?.key || '',
        assigneeId: '',
        assignedRole: nextStages[0]?.defaultRole || '',
        remarks: ''
      });
      setAssignForm({
        stageKey: currentKey,
        assigneeId: '',
        assignedRole: currentRole,
        remarks: ''
      });
      setSendBackForm({
        targetStageKey: prevStages[0]?.key || '',
        assigneeId: '',
        remarks: ''
      });

      if (nextStages.length > 0) setDrawerActionTab('advance');
      else if (prevStages.length > 0) setDrawerActionTab('sendback');
      else setDrawerActionTab('assign');
    } catch (err) {
      console.error('Failed to load order workflow:', err);
      toast.error(err.response?.data?.message || 'Failed to load order workflow details.');
    } finally {
      setDrawerLoading(false);
    }
  }, [toast]);

  const openOrderDrawer = (order) => {
    const id = order._id || order.id;
    setDrawerOrderId(id);
    setDrawerOrderSnapshot(order);
    setDrawerData(null);
    setDrawerOpen(true);
    loadOrderWorkflow(id);
  };

  const closeOrderDrawer = () => {
    setDrawerOpen(false);
    setDrawerOrderId(null);
    setDrawerOrderSnapshot(null);
    setDrawerData(null);
  };

  const handleAdvanceSubmit = async (e) => {
    e.preventDefault();
    if (!drawerOrderId) return;
    if (!advanceForm.nextStageKey) {
      toast.error('Select a target next stage.');
      return;
    }
    const payload = {
      nextStageKey: advanceForm.nextStageKey,
      ...(advanceForm.assigneeId ? { assigneeId: advanceForm.assigneeId } : {}),
      ...(advanceForm.assignedRole ? { assignedRole: advanceForm.assignedRole } : {}),
      ...(advanceForm.remarks.trim() ? { remarks: advanceForm.remarks.trim() } : {})
    };
    setActionSubmitting(true);
    try {
      await advanceOrderWorkflowApi(drawerOrderId, payload);
      toast.success('Order advanced to next workflow stage.');
      await Promise.all([loadOrderWorkflow(drawerOrderId), fetchData(true)]);
    } catch (err) {
      console.error('Advance workflow error:', err);
      toast.error(err.response?.data?.message || 'Failed to advance workflow stage.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!drawerOrderId) return;
    if (!assignForm.assigneeId && !assignForm.assignedRole) {
      toast.error('Select an assignee or assigned role.');
      return;
    }
    const payload = {
      ...(assignForm.stageKey ? { stageKey: assignForm.stageKey } : {}),
      ...(assignForm.assigneeId ? { assigneeId: assignForm.assigneeId } : {}),
      ...(assignForm.assignedRole ? { assignedRole: assignForm.assignedRole } : {}),
      ...(assignForm.remarks.trim() ? { remarks: assignForm.remarks.trim() } : {})
    };
    setActionSubmitting(true);
    try {
      await assignOrderWorkflowApi(drawerOrderId, payload);
      toast.success('Order workflow assignment updated.');
      await Promise.all([loadOrderWorkflow(drawerOrderId), fetchData(true)]);
    } catch (err) {
      console.error('Assign workflow error:', err);
      toast.error(err.response?.data?.message || 'Failed to assign order workflow.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleSendBackSubmit = async (e) => {
    e.preventDefault();
    if (!drawerOrderId) return;
    if (!sendBackForm.targetStageKey) {
      toast.error('Select a previous stage to send back to.');
      return;
    }
    if (!sendBackForm.remarks.trim()) {
      toast.error('A reason is required when sending an order back.');
      return;
    }
    const payload = {
      targetStageKey: sendBackForm.targetStageKey,
      ...(sendBackForm.assigneeId ? { assigneeId: sendBackForm.assigneeId } : {}),
      remarks: sendBackForm.remarks.trim()
    };
    setActionSubmitting(true);
    try {
      await sendBackOrderWorkflowApi(drawerOrderId, payload);
      toast.success('Order sent back to previous stage.');
      await Promise.all([loadOrderWorkflow(drawerOrderId), fetchData(true)]);
    } catch (err) {
      console.error('Send back workflow error:', err);
      toast.error(err.response?.data?.message || 'Failed to send order back.');
    } finally {
      setActionSubmitting(false);
    }
  };

  const totalActiveInPipeline = stages.reduce((sum, s) => sum + (Number(s.activeOrdersCount) || 0), 0);
  const totalSlaBreached = stages.reduce((sum, s) => sum + (Number(s.slaBreachedCount) || 0), 0);

  return (
    <div className="space-y-5 p-1 sm:p-2 lg:p-4 max-w-[1600px] mx-auto pb-12">
      <PageHeader
        title="Workflow Pipeline"
        subtitle="Track purchase orders across approval, billing, and dispatch stages with live SLA monitoring"
        icon={FiGitBranch}
        actions={
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => fetchData(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/80 dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {canManageStages && (
              <button
                type="button"
                onClick={openCreateStageModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md shadow-blue-500/25 transition-all cursor-pointer"
              >
                <FiPlus className="w-3.5 h-3.5" />
                <span>New Stage</span>
              </button>
            )}
          </div>
        }
      />

      {/* Visual Horizontal Pipeline Flow Strip */}
      <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-sm p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-3.5 flex-wrap">
          <div className="flex items-center gap-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pipeline Overview
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 tabular-nums">
              {totalActiveInPipeline} active
            </span>
            {totalSlaBreached > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 inline-flex items-center gap-1 tabular-nums">
                <FiAlertTriangle className="w-3 h-3" />
                {totalSlaBreached} SLA breached
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('queue');
                setStageFilter('ALL');
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
                stageFilter === 'ALL' && activeTab === 'queue'
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white/60 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:border-blue-400/50'
              }`}
            >
              All ({orders.length})
            </button>
            {untrackedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('queue');
                  setStageFilter('UNTRACKED');
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
                  stageFilter === 'UNTRACKED' && activeTab === 'queue'
                    ? 'bg-slate-700 text-white border-slate-700 shadow-sm'
                    : 'bg-white/60 dark:bg-white/5 text-slate-500 dark:text-slate-400 border-slate-200/80 dark:border-white/10 hover:border-slate-400/50'
                }`}
              >
                Legacy ({untrackedCount})
              </button>
            )}
          </div>
        </div>

        {/* Connected Stage Nodes */}
        <div className="flex items-stretch gap-2 overflow-x-auto pb-1 custom-scrollbar">
          {stages.map((stage, idx) => {
            const color = stage.color || '#6366F1';
            const isSelected = stageFilter === stage.key && activeTab === 'queue';
            const count = Number(stage.activeOrdersCount) || 0;
            const breached = Number(stage.slaBreachedCount) || 0;
            return (
              <div key={stage._id || stage.key} className="flex items-center gap-2 flex-1 min-w-[200px]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('queue');
                    setStageFilter(stage.key);
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group ${
                    isSelected
                      ? 'shadow-md ring-2 ring-offset-0'
                      : 'bg-slate-50/70 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/10 hover:bg-white dark:hover:bg-white/[0.06]'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: `${color}14`,
                          borderColor: color,
                          boxShadow: `0 6px 20px -6px ${color}45`
                        }
                      : undefined
                  }
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-1"
                    style={{ backgroundColor: color, opacity: isSelected ? 1 : 0.65 }}
                  />
                  <div className="flex items-start justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-lg text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 shadow-xs"
                        style={{ backgroundColor: color }}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {stage.name}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-end justify-between mt-3">
                    <div>
                      <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums leading-none">
                        {count}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 ml-1.5">orders</span>
                    </div>
                    <div className="flex flex-col items-end gap-0.5">
                      {breached > 0 && (
                        <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                          {breached} late
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 font-medium">
                        {stage.slaHours}h SLA
                      </span>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 truncate">
                    {formatRoleLabel(stage.defaultRole)}
                  </p>
                </button>
                {idx < stages.length - 1 && (
                  <FiChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedTabs
          tabs={[
            { id: 'queue', label: `Queue (${filteredOrders.length})`, icon: FiList },
            { id: 'stages', label: `Manage Stages (${stages.length})`, icon: FiSliders }
          ]}
          activeTab={activeTab}
          onChange={setActiveTab}
        />

        {activeTab === 'queue' && (
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative flex-1 sm:flex-none sm:w-72">
              <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search PO, firm, company, brand..."
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <FiX className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-white/10 border border-slate-200/80 dark:border-white/10">
              <button
                type="button"
                onClick={() => setQueueView('table')}
                title="Table View"
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  queueView === 'table'
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <FiList className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setQueueView('board')}
                title="Kanban Board View"
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  queueView === 'board'
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <FiGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 p-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <FiLoader className="w-7 h-7 animate-spin text-blue-500" />
          <p className="text-xs font-medium">Loading workflow pipeline...</p>
        </div>
      ) : activeTab === 'queue' ? (
        queueView === 'board' ? (
          /* KANBAN BOARD VIEW */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {stages.map((stage) => {
              const color = stage.color || '#6366F1';
              const columnOrders = filteredOrders.filter((o) => o.workflow?.currentStageKey === stage.key);
              return (
                <div
                  key={stage._id || stage.key}
                  className="bg-white/60 dark:bg-slate-900/50 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 overflow-hidden flex flex-col"
                >
                  <div
                    className="px-4 py-3 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2"
                    style={{ backgroundColor: `${color}12` }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <h3 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {stage.name}
                      </h3>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white tabular-nums shrink-0"
                      style={{ backgroundColor: color }}
                    >
                      {columnOrders.length}
                    </span>
                  </div>

                  <div className="p-3 space-y-2.5 max-h-[540px] overflow-y-auto custom-scrollbar">
                    {columnOrders.length === 0 ? (
                      <div className="py-8 text-center text-[11px] text-slate-400">
                        No orders in this stage
                      </div>
                    ) : (
                      columnOrders.map((order) => {
                        const sla = getSlaMeta(order.workflow?.slaDueAt);
                        return (
                          <div
                            key={order._id}
                            onClick={() => openOrderDrawer(order)}
                            className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 hover:border-blue-400/60 hover:shadow-md transition-all cursor-pointer space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-extrabold text-blue-600 dark:text-blue-400">
                                {order.poNumber}
                              </span>
                              <StatusBadge status={order.status} size="xs" />
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {order.firmId?.firmName || '-'}
                              </p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {order.companyId?.name || order.companyName || '-'} • {order.brand || '-'}
                              </p>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/5">
                              <span className="font-mono text-xs font-black text-slate-900 dark:text-white">
                                {formatINR(order.totalAmount)}
                              </span>
                              {sla && (
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                    sla.isBreached
                                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                      : sla.isSoon
                                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  <FiClock className="w-2.5 h-2.5" />
                                  {sla.text}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TABLE VIEW */
          <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden">
            {filteredOrders.length === 0 ? (
              <div className="p-14 text-center">
                <FiLayers className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No orders match this filter</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Try selecting another stage or clearing the search query.
                </p>
                {(stageFilter !== 'ALL' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStageFilter('ALL');
                      setSearchQuery('');
                    }}
                    className="mt-3 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-blue-600/10 text-blue-600 dark:text-blue-400 hover:bg-blue-600/20 cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full min-w-[1120px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-white/[0.04] border-b border-slate-200/80 dark:border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3.5 px-5 whitespace-nowrap">PO Number</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Firm & Company</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Amount</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Pipeline Stage</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Owner Role</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">SLA Status</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Order Status</th>
                      <th className="py-3.5 px-5 text-right whitespace-nowrap">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/5 text-xs">
                    {filteredOrders.map((order) => {
                      const wf = order.workflow;
                      const stageMeta = wf?.currentStageKey ? stageByKey[wf.currentStageKey] : null;
                      const stageColor = stageMeta?.color || '#6366F1';
                      const sla = getSlaMeta(wf?.slaDueAt);
                      return (
                        <tr key={order._id} className="hover:bg-blue-50/40 dark:hover:bg-white/[0.03] transition-colors group">
                          <td className="py-3.5 px-5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => navigate(`/purchase-orders?orderId=${encodeURIComponent(order._id)}`)}
                              className="font-mono font-extrabold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <span>{order.poNumber}</span>
                              <FiExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 shrink-0" />
                            </button>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5 whitespace-nowrap">
                              {formatDateTimeDDMMYYYY(order.createdAt)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 min-w-[200px] max-w-[280px]">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {order.firmId?.firmName || '-'}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {order.companyId?.name || order.companyName || '-'}
                              {order.brand ? ` • ${order.brand}` : ''}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <span className="font-mono font-black text-slate-900 dark:text-white">
                              {formatINR(order.totalAmount)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {wf?.currentStageName || wf?.currentStageKey ? (
                              <span
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap"
                                style={{
                                  backgroundColor: `${stageColor}18`,
                                  color: stageColor,
                                  borderColor: `${stageColor}40`
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: stageColor }} />
                                <span>{wf.currentStageName || wf.currentStageKey}</span>
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic whitespace-nowrap">Legacy (untracked)</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {wf?.currentAssignedRole ? formatRoleLabel(wf.currentAssignedRole) : '-'}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {sla ? (
                              <div className="space-y-0.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                                    sla.isBreached
                                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                      : sla.isSoon
                                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {sla.isBreached ? <FiAlertTriangle className="w-3 h-3 shrink-0" /> : <FiClock className="w-3 h-3 shrink-0" />}
                                  <span>{sla.text}</span>
                                </span>
                                <div className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
                                  {formatDateTimeDDMMYYYY(wf.slaDueAt)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <StatusBadge status={order.status} size="xs" />
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => openOrderDrawer(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-blue-600/10 hover:bg-blue-600 text-blue-600 dark:text-blue-400 hover:text-white border border-blue-500/25 transition-all cursor-pointer"
                            >
                              <FiGitBranch className="w-3 h-3" />
                              <span>Manage</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      ) : (
        /* PIPELINE STAGES MANAGEMENT */
        <div className="space-y-3">
          {reordering && (
            <div className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-500/10 px-4 py-2.5 rounded-2xl border border-blue-500/20">
              <FiLoader className="animate-spin" />
              <span>Saving new stage order...</span>
            </div>
          )}
          {stages.length === 0 ? (
            <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 p-14 text-center">
              <FiSliders className="w-8 h-8 mx-auto mb-2 text-slate-400" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No workflow stages configured</p>
              {canManageStages && (
                <button
                  type="button"
                  onClick={openCreateStageModal}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <FiPlus /> Create First Stage
                </button>
              )}
            </div>
          ) : (
            stages.map((stage, idx) => {
              const color = stage.color || '#6366F1';
              return (
                <div
                  key={stage._id || stage.key}
                  className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm hover:shadow-md transition-all relative overflow-hidden"
                >
                  <div className="absolute left-0 top-0 bottom-0 w-1.5" style={{ backgroundColor: color }} />

                  <div className="space-y-2.5 flex-1 min-w-0 pl-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className="w-7 h-7 rounded-xl text-white text-xs font-black flex items-center justify-center shrink-0 shadow-xs"
                        style={{ backgroundColor: color }}
                      >
                        {idx + 1}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{stage.name}</h3>
                      <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                        {stage.key}
                      </span>
                      {stage.isEntryStage && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          Entry Stage
                        </span>
                      )}
                      {stage.isTerminal && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                          Terminal
                        </span>
                      )}
                      {stage.isSystem && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 inline-flex items-center gap-1">
                          <FiShield className="w-2.5 h-2.5" /> System
                        </span>
                      )}
                      {stage.requireRemarksOnAdvance && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Remarks Required
                        </span>
                      )}
                    </div>

                    {stage.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                        {stage.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-white/5">
                        <FiUsers className="w-3 h-3 text-blue-500" />
                        <span>{formatRoleLabel(stage.defaultRole)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-white/5">
                        <FiClock className="w-3 h-3 text-amber-500" />
                        <span>{stage.slaHours}h SLA</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-white/5">
                        <FiEye className="w-3 h-3 text-indigo-500" />
                        <span>{formatRoleLabel(stage.entryVisibility)}</span>
                      </span>
                      <StatusBadge status={stage.linkedOrderStatus} size="xs" />
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 font-bold tabular-nums">
                        {stage.activeOrdersCount ?? 0} active
                      </span>
                    </div>

                    {Array.isArray(stage.allowedRoles) && stage.allowedRoles.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">Allowed:</span>
                        {stage.allowedRoles.map((r) => (
                          <span
                            key={r}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-500/8 text-blue-600 dark:text-blue-400 border border-blue-500/15"
                          >
                            {formatRoleLabel(r)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {canManageStages && (
                    <div className="flex items-center gap-2 shrink-0 pl-2 lg:pl-0">
                      <div className="flex items-center border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden bg-white/70 dark:bg-white/5">
                        <button
                          type="button"
                          onClick={() => handleMoveStage(idx, -1)}
                          disabled={idx === 0 || reordering}
                          title="Move Up"
                          className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                        >
                          <FiArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <div className="w-px h-5 bg-slate-200 dark:bg-white/10" />
                        <button
                          type="button"
                          onClick={() => handleMoveStage(idx, 1)}
                          disabled={idx === stages.length - 1 || reordering}
                          title="Move Down"
                          className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                        >
                          <FiArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditStageModal(stage)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStage(stage)}
                        title={stage.isSystem ? 'Deactivate Stage' : 'Delete Stage'}
                        className="p-2 rounded-xl border border-rose-500/25 bg-rose-500/5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* CREATE / EDIT STAGE MODAL */}
      {stageModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between shrink-0">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <FiSliders />
                <span>{editingStage ? `Edit Stage: ${editingStage.name}` : 'Create Workflow Stage'}</span>
              </h2>
              <button
                type="button"
                onClick={() => setStageModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStage} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Stage Key *</label>
                  <input
                    type="text"
                    value={stageForm.key}
                    disabled={Boolean(editingStage)}
                    onChange={(e) => setStageForm((p) => ({ ...p, key: e.target.value.toUpperCase() }))}
                    placeholder="ACCOUNTS_CLEARANCE"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white font-mono disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Stage Name *</label>
                  <input
                    type="text"
                    value={stageForm.name}
                    onChange={(e) => setStageForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Accounts Credit Clearance"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={stageForm.description}
                  onChange={(e) => setStageForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe what happens during this stage..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              {/* Color Swatches + Picker */}
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5">Accent Color</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {STAGE_COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setStageForm((p) => ({ ...p, color: hex }))}
                      className={`w-7 h-7 rounded-lg transition-transform cursor-pointer flex items-center justify-center ${
                        stageForm.color.toUpperCase() === hex ? 'scale-110 ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {stageForm.color.toUpperCase() === hex && <FiCheck className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                  <input
                    type="color"
                    value={stageForm.color}
                    onChange={(e) => setStageForm((p) => ({ ...p, color: e.target.value }))}
                    className="w-8 h-7 p-0.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Order</label>
                  <input
                    type="number"
                    min={1}
                    value={stageForm.order}
                    onChange={(e) => setStageForm((p) => ({ ...p, order: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">SLA (Hours)</label>
                  <input
                    type="number"
                    min={1}
                    value={stageForm.slaHours}
                    onChange={(e) => setStageForm((p) => ({ ...p, slaHours: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Linked Status</label>
                  <CustomDropdown
                    value={stageForm.linkedOrderStatus}
                    onChange={(val) => setStageForm((p) => ({ ...p, linkedOrderStatus: val }))}
                    options={linkedStatusOptions}
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Default Role</label>
                  <CustomDropdown
                    value={stageForm.defaultRole}
                    onChange={(val) => setStageForm((p) => ({ ...p, defaultRole: val }))}
                    options={roleDropdownOptions}
                    searchable
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Entry Visibility</label>
                  <CustomDropdown
                    value={stageForm.entryVisibility}
                    onChange={(val) => setStageForm((p) => ({ ...p, entryVisibility: val }))}
                    options={ENTRY_VISIBILITY_OPTIONS}
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-50/70 dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5">Allowed Roles</label>
                <div className="flex flex-wrap gap-2">
                  {roleOptions.map((r) => {
                    const checked = stageForm.allowedRoles.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => toggleAllowedRole(r)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-blue-400/50'
                        }`}
                      >
                        {formatRoleLabel(r)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Default Assignees ({stageForm.defaultAssigneeIds.length} selected)
                </label>
                <div className="max-h-32 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 gap-1.5 custom-scrollbar">
                  {users.map((u) => {
                    const uid = u._id || u.id;
                    const checked = stageForm.defaultAssigneeIds.includes(uid);
                    return (
                      <label key={uid} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDefaultAssignee(uid)}
                          className="rounded accent-blue-600"
                        />
                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                          {u.fullName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={stageForm.isEntryStage}
                    onChange={(e) => setStageForm((p) => ({ ...p, isEntryStage: e.target.checked }))}
                    className="accent-blue-600"
                  />
                  <span>Entry Stage</span>
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={stageForm.isTerminal}
                    onChange={(e) => setStageForm((p) => ({ ...p, isTerminal: e.target.checked }))}
                    className="accent-blue-600"
                  />
                  <span>Terminal Stage</span>
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={stageForm.requireRemarksOnAdvance}
                    onChange={(e) => setStageForm((p) => ({ ...p, requireRemarksOnAdvance: e.target.checked }))}
                    className="accent-blue-600"
                  />
                  <span>Require Remarks on Advance</span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStageModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stageSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-60"
                >
                  {stageSaving && <FiLoader className="animate-spin" />}
                  <span>{editingStage ? 'Save Changes' : 'Create Stage'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ORDER WORKFLOW SLIDE-OVER DRAWER */}
      {drawerOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 dark:bg-slate-950/50 backdrop-blur-md" onClick={closeOrderDrawer} />
          <div className="relative w-full max-w-2xl bg-white/40 dark:bg-slate-900/50 border-l border-slate-200 dark:border-white/10 shadow-2xl h-full flex flex-col">
            {/* Drawer Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shrink-0 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg font-black font-mono tracking-tight">
                      {drawerData?.poNumber || drawerOrderSnapshot?.poNumber || 'Order Workflow'}
                    </h2>
                    {(drawerData?.status || drawerOrderSnapshot?.status) && (
                      <StatusBadge status={drawerData?.status || drawerOrderSnapshot?.status} size="xs" isHeader />
                    )}
                  </div>
                  <p className="text-[11px] text-white/80 truncate">
                    {drawerOrderSnapshot?.firmId?.firmName || drawerData?.workflow?.currentStageName || 'Stage transition & assignment controls'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeOrderDrawer}
                  className="p-1.5 rounded-xl hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              {/* Mini Stage Progress Bar */}
              {(drawerData?.stages || stages).length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(drawerData?.stages || stages).map((st, i) => {
                    const currentOrder = drawerData?.workflow?.currentStageOrder ?? -1;
                    const isCurrent = st.key === drawerData?.workflow?.currentStageKey;
                    const isDone = currentOrder > 0 && (st.order ?? i + 1) < currentOrder;
                    return (
                      <div key={st.key} className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                            isCurrent
                              ? 'bg-white text-indigo-700 shadow-xs'
                              : isDone
                                ? 'bg-white/25 text-white'
                                : 'bg-black/20 text-white/60'
                          }`}
                        >
                          {isDone && <FiCheck className="w-2.5 h-2.5" />}
                          <span>{st.order ?? i + 1}. {st.name.split(' ')[0]}</span>
                        </span>
                        {i < (drawerData?.stages || stages).length - 1 && (
                          <div className={`w-3 h-0.5 rounded-full ${isDone ? 'bg-white/60' : 'bg-white/20'}`} />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs custom-scrollbar">
              {drawerLoading && !drawerData ? (
                <div className="py-16 flex flex-col items-center gap-2 text-slate-500">
                  <FiLoader className="w-6 h-6 animate-spin text-blue-500" />
                  <span>Loading workflow ledger...</span>
                </div>
              ) : drawerData ? (
                <>
                  {/* SLA Status Card */}
                  {drawerData.sla && (
                    <div
                      className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                        drawerData.sla.isSlaBreached
                          ? 'bg-rose-500/10 border-rose-500/30'
                          : 'bg-emerald-500/10 border-emerald-500/25'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            drawerData.sla.isSlaBreached
                              ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                              : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {drawerData.sla.isSlaBreached ? (
                            <FiAlertTriangle className="w-5 h-5" />
                          ) : (
                            <FiCheckCircle className="w-5 h-5" />
                          )}
                        </div>
                        <div>
                          <p className="font-extrabold text-slate-900 dark:text-white text-sm">
                            {drawerData.sla.isSlaBreached ? 'SLA Breached' : 'On Track (Within SLA)'}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {drawerData.sla.hoursInCurrentStage ?? 0}h elapsed in current stage
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="font-bold">Due: {drawerData.sla.slaDueAt ? formatDateTimeDDMMYYYY(drawerData.sla.slaDueAt) : '-'}</div>
                        <div className="text-slate-400">Entered: {drawerData.sla.stageEnteredAt ? formatDateTimeDDMMYYYY(drawerData.sla.stageEnteredAt) : '-'}</div>
                      </div>
                    </div>
                  )}

                  {/* Workflow Actions Card */}
                  {canAssignWorkflow && (
                    <div className="bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 space-y-4">
                      <SegmentedTabs
                        size="sm"
                        tabs={[
                          { id: 'advance', label: 'Advance', icon: FiArrowRight },
                          { id: 'assign', label: 'Assign', icon: FiUserCheck },
                          { id: 'sendback', label: 'Send Back', icon: FiCornerUpLeft }
                        ]}
                        activeTab={drawerActionTab}
                        onChange={setDrawerActionTab}
                      />

                      {drawerActionTab === 'advance' && (
                        <form onSubmit={handleAdvanceSubmit} className="space-y-3">
                          {Array.isArray(drawerData.availableNextStages) && drawerData.availableNextStages.length > 0 ? (
                            <>
                              <div>
                                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Next Stage *</label>
                                <CustomDropdown
                                  value={advanceForm.nextStageKey}
                                  onChange={(nextKey) => {
                                    const st = drawerData.availableNextStages.find((s) => s.key === nextKey);
                                    setAdvanceForm((p) => ({
                                      ...p,
                                      nextStageKey: nextKey,
                                      assignedRole: st?.defaultRole || p.assignedRole
                                    }));
                                  }}
                                  options={drawerData.availableNextStages.map((s) => ({
                                    value: s.key,
                                    label: `${s.name} (${s.key})`
                                  }))}
                                  containerClassName="w-full"
                                  className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                                />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Assign Role</label>
                                  <CustomDropdown
                                    value={advanceForm.assignedRole}
                                    onChange={(val) => setAdvanceForm((p) => ({ ...p, assignedRole: val }))}
                                    options={[{ value: '', label: 'Default Stage Role' }, ...roleDropdownOptions]}
                                    searchable
                                    containerClassName="w-full"
                                    className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                                  />
                                </div>
                                <div>
                                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Assignee (Optional)</label>
                                  <CustomDropdown
                                    value={advanceForm.assigneeId}
                                    onChange={(val) => setAdvanceForm((p) => ({ ...p, assigneeId: val }))}
                                    options={[{ value: '', label: 'Unassigned / Role Queue' }, ...userDropdownOptions]}
                                    searchable
                                    containerClassName="w-full"
                                    className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                                  />
                                </div>
                              </div>
                              <div>
                                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Remarks</label>
                                <textarea
                                  rows={2}
                                  value={advanceForm.remarks}
                                  onChange={(e) => setAdvanceForm((p) => ({ ...p, remarks: e.target.value }))}
                                  placeholder="Handover notes..."
                                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={actionSubmitting}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm cursor-pointer disabled:opacity-60"
                              >
                                {actionSubmitting ? <FiLoader className="animate-spin" /> : <FiArrowRight />}
                                <span>Advance Stage</span>
                              </button>
                            </>
                          ) : (
                            <p className="text-slate-500 italic">This order is at a terminal stage with no further forward transitions.</p>
                          )}
                        </form>
                      )}

                      {drawerActionTab === 'assign' && (
                        <form onSubmit={handleAssignSubmit} className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Stage</label>
                              <CustomDropdown
                                value={assignForm.stageKey}
                                onChange={(val) => setAssignForm((p) => ({ ...p, stageKey: val }))}
                                options={(drawerData.stages || stages).map((s) => ({
                                  value: s.key,
                                  label: s.name
                                }))}
                                containerClassName="w-full"
                                className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Assigned Role</label>
                              <CustomDropdown
                                value={assignForm.assignedRole}
                                onChange={(val) => setAssignForm((p) => ({ ...p, assignedRole: val }))}
                                options={[{ value: '', label: 'Keep Current Role' }, ...roleDropdownOptions]}
                                searchable
                                containerClassName="w-full"
                                className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Assignee User</label>
                            <CustomDropdown
                              value={assignForm.assigneeId}
                              onChange={(val) => setAssignForm((p) => ({ ...p, assigneeId: val }))}
                              options={[{ value: '', label: 'Select user...' }, ...userDropdownOptions]}
                              placeholder="Select user..."
                              searchable
                              containerClassName="w-full"
                              className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Remarks</label>
                            <textarea
                              rows={2}
                              value={assignForm.remarks}
                              onChange={(e) => setAssignForm((p) => ({ ...p, remarks: e.target.value }))}
                              placeholder="Reason for assignment..."
                              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={actionSubmitting}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-sm cursor-pointer disabled:opacity-60"
                          >
                            {actionSubmitting ? <FiLoader className="animate-spin" /> : <FiUserCheck />}
                            <span>Assign Order</span>
                          </button>
                        </form>
                      )}

                      {drawerActionTab === 'sendback' && (
                        <form onSubmit={handleSendBackSubmit} className="space-y-3">
                          {Array.isArray(drawerData.availablePreviousStages) && drawerData.availablePreviousStages.length > 0 ? (
                            <>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Return to Stage *</label>
                                  <CustomDropdown
                                    value={sendBackForm.targetStageKey}
                                    onChange={(val) => setSendBackForm((p) => ({ ...p, targetStageKey: val }))}
                                    options={drawerData.availablePreviousStages.map((s) => ({
                                      value: s.key,
                                      label: s.name
                                    }))}
                                    containerClassName="w-full"
                                    className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                                  />
                                </div>
                                <div>
                                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Assignee (Optional)</label>
                                  <CustomDropdown
                                    value={sendBackForm.assigneeId}
                                    onChange={(val) => setSendBackForm((p) => ({ ...p, assigneeId: val }))}
                                    options={[{ value: '', label: 'Default Stage Team' }, ...userDropdownOptions]}
                                    searchable
                                    containerClassName="w-full"
                                    className="w-full py-2.5 px-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10"
                                  />
                                </div>
                              </div>
                              <div>
                                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Mandatory Reason *</label>
                                <textarea
                                  rows={2}
                                  required
                                  value={sendBackForm.remarks}
                                  onChange={(e) => setSendBackForm((p) => ({ ...p, remarks: e.target.value }))}
                                  placeholder="Explain why this order is being returned..."
                                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={actionSubmitting}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shadow-sm cursor-pointer disabled:opacity-60"
                              >
                                {actionSubmitting ? <FiLoader className="animate-spin" /> : <FiCornerUpLeft />}
                                <span>Send Back</span>
                              </button>
                            </>
                          ) : (
                            <p className="text-slate-500 italic">This order is at the entry stage and cannot be sent back further.</p>
                          )}
                        </form>
                      )}
                    </div>
                  )}

                  {/* Stage History Connected Timeline */}
                  <div className="space-y-3">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <FiClock className="text-blue-500" /> Stage History
                    </h4>
                    {Array.isArray(drawerData.workflow?.stageHistory) && drawerData.workflow.stageHistory.length > 0 ? (
                      <div className="relative pl-6 space-y-3 before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-white/10">
                        {drawerData.workflow.stageHistory.map((sh, idx) => {
                          const stColor = stageByKey[sh.stageKey]?.color || '#3B82F6';
                          return (
                            <div key={sh._id || idx} className="relative">
                              <span
                                className="absolute -left-6 top-3 w-4 h-4 rounded-full border-2 border-white dark:border-slate-900 shadow-xs"
                                style={{ backgroundColor: stColor }}
                              />
                              <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-1">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {sh.action} • {sh.stageName || sh.stageKey}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {sh.actedAt ? formatDateTimeDDMMYYYY(sh.actedAt) : '-'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                  By <strong className="text-slate-800 dark:text-slate-100">{sh.actedByName || 'System'}</strong>
                                  {sh.actedByRoleLabel ? ` (${sh.actedByRoleLabel})` : ''}
                                </p>
                                {sh.remarks && (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-black/20 rounded-lg px-2.5 py-1.5 border border-slate-200/60 dark:border-white/5 italic">
                                    {sh.remarks}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic">No stage transitions recorded yet.</p>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
              {drawerOrderId && (
                <button
                  type="button"
                  onClick={() => navigate(`/purchase-orders?orderId=${encodeURIComponent(drawerOrderId)}`)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 cursor-pointer"
                >
                  <FiExternalLink className="w-3.5 h-3.5" />
                  <span>Open Full PO Details</span>
                </button>
              )}
              <button
                type="button"
                onClick={closeOrderDrawer}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200/80 hover:bg-slate-300/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-white cursor-pointer ml-auto"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default WorkflowPipeline;
