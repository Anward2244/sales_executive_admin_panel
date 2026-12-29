import { useState, useEffect, useMemo, useCallback, useRef, Fragment } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import {
  FiFileText,
  FiSearch,
  FiCheckCircle,
  FiClock,
  FiPackage,
  FiTruck,
  FiX,
  FiXCircle,
  FiEye,
  FiAlertCircle,
  FiRefreshCcw,
  FiMapPin,
  FiUser,
  FiBriefcase,
  FiActivity,
  FiLoader,
  FiTag,
  FiBox,
  FiLayers,
  FiDownload,
  FiMail,
  FiChevronLeft,
  FiChevronRight,
  FiChevronDown,
  FiList,
  FiMaximize2,
  FiMinimize2,
  FiCheck,
  FiUploadCloud,
  FiEdit2
} from 'react-icons/fi';
import {
  getBillingQueueApi,
  getPurchaseOrderByIdApi,
  getPurchaseOrderPdfApi,
  getPurchaseOrderInvoiceFileApi,
  dispatchPurchaseOrderApi
} from '@/api/axios';
import InvoiceModal from '@/components/orders/InvoiceModal';
import PoBillingToolsModal from '@/components/orders/PoBillingToolsModal';
import { getOrderInvoiceMeta, hasAttachedInvoice, openPoFilePreview } from '@/utils/poFilePreview';
import { useAuth } from '@/context/AuthContext';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import { formatCompactCurrency } from '@/utils/formatters';
import PageHeader from '@/components/ui/PageHeader';
import CopyButton from '@/components/ui/CopyButton';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { BulkActionBar, BatchProgressModal, TableToolbar, SegmentedTabs, StatusBadge } from '@/components/ui';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { useDisplayPreferences, getDensityStyles } from '@/utils/displayPreferences';
import { useToast } from '@/context/ToastContext';

const GROUP_BY_OPTIONS = [
  { id: 'none', label: 'None', icon: FiList },
  { id: 'company', label: 'Company Wise', icon: FiBriefcase },
  { id: 'firm', label: 'Firm Wise', icon: FiMapPin },
  { id: 'brand', label: 'Brand Wise', icon: FiTag },
  { id: 'state', label: 'State Wise', icon: FiMapPin }
];

const BILLING_QUEUE_COLUMNS = [
  { id: 'sno', label: 'S.No.' },
  { id: 'poNumber', label: 'PO Number', alwaysVisible: true },
  { id: 'entityId', label: 'Entity ID', optional: true },
  { id: 'company', label: 'Company' },
  { id: 'firm', label: 'Purchasing Firm' },
  { id: 'brand', label: 'Brand' },
  { id: 'state', label: 'State' },
  { id: 'salesRep', label: 'Sales Executive', optional: true },
  { id: 'items', label: 'Items' },
  { id: 'totalAmount', label: 'Total Amount' },
  { id: 'status', label: 'Status' },
  { id: 'invoice', label: 'Invoice' },
  { id: 'email', label: 'Email' },
  { id: 'date', label: 'Approved / Date' },
  { id: 'actions', label: 'Actions', alwaysVisible: true }
];

const getStatusBadge = (status) => {
  switch ((status || 'APPROVED').toUpperCase()) {
    case 'BILLED':
      return {
        label: 'Billed',
        icon: FiCheck,
        className: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20',
        dot: 'bg-violet-500'
      };
    case 'DISPATCHED':
      return {
        label: 'Dispatched',
        icon: FiTruck,
        className: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
        dot: 'bg-blue-500'
      };
    case 'PENDING':
      return {
        label: 'Pending',
        icon: FiClock,
        className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        dot: 'bg-amber-500'
      };
    case 'REJECTED':
      return {
        label: 'Rejected',
        icon: FiXCircle,
        className: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
        dot: 'bg-rose-500'
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        icon: FiXCircle,
        className: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
        dot: 'bg-slate-500'
      };
    case 'APPROVED':
    default:
      return {
        label: 'Approved',
        icon: FiCheckCircle,
        className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        dot: 'bg-emerald-500'
      };
  }
};

const getEmailStatusBadge = (emailStatus) => {
  const isSent = emailStatus?.isSent;
  const status = (emailStatus?.status || (isSent ? 'SENT' : 'PENDING')).toUpperCase();

  if (status === 'SENT') {
    return {
      label: 'Sent',
      icon: FiMail,
      className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
      dot: 'bg-emerald-500'
    };
  }
  if (status === 'FAILED') {
    return {
      label: 'Failed',
      icon: FiAlertCircle,
      className: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25',
      dot: 'bg-rose-500'
    };
  }
  return {
    label: 'Pending',
    icon: FiClock,
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
    dot: 'bg-amber-500'
  };
};

const getUserDisplayName = (person, fallback = 'N/A') => {
  if (!person) return fallback;
  if (typeof person === 'string') return person;
  return `${person.firstName || ''} ${person.lastName || ''}`.trim() || person.name || person.email || fallback;
};

const BillingQueue = () => {
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const role = String(user?.role || '').toLowerCase();
  const isAdmin = !role || role === 'admin';
  const canDispatch = isAdmin || Boolean(hasPermission?.('DISPATCH_PURCHASE_ORDERS'));
  const canManageInvoices = isAdmin || Boolean(hasPermission?.('MANAGE_INVOICES'));

  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const navTargetId =
    location.state?.orderId ||
    location.state?.highlightOrderId ||
    location.state?.poId ||
    searchParams.get('orderId') ||
    searchParams.get('id') ||
    searchParams.get('poId') ||
    null;

  const navTargetPoNum = location.state?.poNumber || searchParams.get('poNumber') || null;

  const isMongoId = useCallback(
    (val) => typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val.trim()),
    []
  );

  const effectiveTargetId = isMongoId(navTargetId) ? String(navTargetId).trim() : null;
  const effectiveTargetPoNum = navTargetPoNum
    ? String(navTargetPoNum).trim()
    : navTargetId && !isMongoId(navTargetId)
      ? String(navTargetId).trim()
      : null;

  // Queue state
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [emailFilter, setEmailFilter] = useState('all'); // 'all' | 'FAILED'
  const [groupBy, setGroupBy] = useState('none');
  const [collapsedGroups, setCollapsedGroups] = useState(new Set());

  // Display Preferences
  const {
    preferences: displayPrefs,
    updateTableColumnVisibility,
    resetTableColumnVisibility
  } = useDisplayPreferences();
  const density = displayPrefs.density || 'comfortable';
  const densityStyles = getDensityStyles(density);
  const queueColumnVisibility = displayPrefs.columnVisibility?.billingQueue || {
    entityId: false,
    salesRep: false
  };
  const isColVisible = (colId) => {
    if (queueColumnVisibility[colId] !== undefined) return queueColumnVisibility[colId];
    if (colId === 'entityId' || colId === 'salesRep') return false;
    return true;
  };

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = displayPrefs.rowsPerPage || 10;

  // Details Drawer State
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isDrawerClosing, setIsDrawerClosing] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState(null);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState(null);
  const [invoiceModalOrder, setInvoiceModalOrder] = useState(null);
  const [billingToolsOrder, setBillingToolsOrder] = useState(null);

  // Dispatch Modal State
  const [dispatchModalOrder, setDispatchModalOrder] = useState(null);
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [dispatchSubmitting, setDispatchSubmitting] = useState(false);

  // Bulk Mode State
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState(new Set());
  const [bulkDispatchModalOpen, setBulkDispatchModalOpen] = useState(false);
  const [bulkDispatchData, setBulkDispatchData] = useState({
    carrier: 'Blue Dart Express',
    trackingPrefix: 'WHATNOT-DISP',
    notes: ''
  });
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

  const handleCloseDetailsDrawer = useCallback(() => {
    if (isDrawerClosing) return;
    setIsDrawerClosing(true);
    setTimeout(() => {
      setSelectedOrder(null);
      setIsDrawerClosing(false);
      if (navTargetId || navTargetPoNum) {
        navigate('/purchase-orders/billing', { replace: true, state: {} });
      }
    }, 280);
  }, [isDrawerClosing, navTargetId, navTargetPoNum, navigate]);

  const fetchBillingQueue = useCallback(async (isSilent = false) => {
    if (isSilent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const response = await getBillingQueueApi();
      const resData = response.data || {};
      const queueList = Array.isArray(resData.data)
        ? resData.data
        : Array.isArray(resData)
          ? resData
          : [];
      setOrders(queueList);
    } catch (err) {
      console.error('Error fetching billing queue:', err);
      setError(err.response?.data?.message || err.message || 'Failed to load billing queue.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchBillingQueue(false);
  }, [fetchBillingQueue]);

  // Company filter options derived from queue data
  const companyOptions = useMemo(() => {
    const map = new Map();
    orders.forEach((o) => {
      const id = o.companyId?._id || (typeof o.companyId === 'string' ? o.companyId : null);
      const name = o.companyId?.name || o.companyName;
      const code = o.companyId?.code || o.companyId?.companyCode || o.companyCode;
      if (id && name && !map.has(id)) {
        map.set(id, {
          value: id,
          label: code ? `${name} (${code})` : name
        });
      }
    });
    return [{ value: 'all', label: 'All Companies' }, ...Array.from(map.values())];
  }, [orders]);

  // View Order Details (GET /purchase-orders/{id})
  const handleViewOrderDetails = useCallback(async (orderOrId, fallbackPoNum = '') => {
    if (!orderOrId) return;
    const isObj = typeof orderOrId === 'object' && orderOrId !== null;
    const targetOrder = isObj ? orderOrId : null;
    const targetId = isObj ? (orderOrId._id || orderOrId.id) : String(orderOrId).trim();

    if (targetOrder) {
      setSelectedOrder(targetOrder);
    } else {
      setSelectedOrder({
        _id: targetId,
        poNumber: fallbackPoNum || 'Loading...',
        status: 'APPROVED'
      });
    }

    setLoadingDetails(true);
    if (targetId && isMongoId(targetId)) {
      try {
        const res = await getPurchaseOrderByIdApi(targetId);
        const fullData = res.data?.data || res.data;
        if (fullData && typeof fullData === 'object') {
          setSelectedOrder((prev) => ({ ...(prev || {}), ...fullData }));
          setOrders((prev) => {
            const exists = prev.some((o) => (o._id || o.id) === targetId);
            if (exists) {
              return prev.map((o) => ((o._id || o.id) === targetId ? { ...o, ...fullData } : o));
            }
            return prev;
          });
        }
      } catch (err) {
        console.warn('Could not fetch full PO details, showing queue data:', err);
      } finally {
        setLoadingDetails(false);
      }
    } else {
      setLoadingDetails(false);
    }
  }, [isMongoId]);

  // Deep-link handling
  const lastHandledNavRef = useRef(null);
  useEffect(() => {
    if (!effectiveTargetId && !effectiveTargetPoNum) return;
    const navKey = `${effectiveTargetId || ''}::${effectiveTargetPoNum || ''}`;
    if (lastHandledNavRef.current === navKey) return;

    const matchedOrder = orders.find((o) => {
      const oId = o._id || o.id;
      const oPo = o.poNumber || o.orderNumber;
      if (effectiveTargetId && oId === effectiveTargetId) return true;
      if (effectiveTargetPoNum && oPo && String(oPo).trim().toLowerCase() === effectiveTargetPoNum.toLowerCase()) {
        return true;
      }
      return false;
    });

    if (matchedOrder) {
      lastHandledNavRef.current = navKey;
      setStatusFilter('all');
      handleViewOrderDetails(matchedOrder);
      return;
    }

    if (effectiveTargetId) {
      lastHandledNavRef.current = navKey;
      setStatusFilter('all');
      handleViewOrderDetails(effectiveTargetId, effectiveTargetPoNum);
      return;
    }

    if (effectiveTargetPoNum && !loading) {
      lastHandledNavRef.current = navKey;
      setStatusFilter('all');
      setSearchTerm(effectiveTargetPoNum);
    }
  }, [effectiveTargetId, effectiveTargetPoNum, orders, loading, handleViewOrderDetails]);

  // Preview Tally-style PO PDF
  const handleDownloadPoPdf = async (order) => {
    const orderId = order?._id || order?.id;
    if (!orderId || downloadingPdfId === orderId) return;
    const poNum = order.poNumber || order.orderNumber || orderId;
    setDownloadingPdfId(orderId);
    try {
      await openPoFilePreview({
        fetchApi: getPurchaseOrderPdfApi,
        orderId,
        documentLabel: `Purchase Order "${poNum}" PDF`,
        fallbackMime: 'application/pdf',
        toast
      });
    } finally {
      setDownloadingPdfId(null);
    }
  };

  // Preview or Download Attached PO Invoice File (GET /purchase-orders/{id}/invoice/file)
  const handleDownloadInvoiceFile = async (order) => {
    const orderId = order?._id || order?.id;
    if (!orderId || downloadingInvoiceId === orderId) return;
    const invMeta = getOrderInvoiceMeta(order);
    const poNum = order.poNumber || order.orderNumber || orderId;
    setDownloadingInvoiceId(orderId);
    try {
      await openPoFilePreview({
        fetchApi: getPurchaseOrderInvoiceFileApi,
        orderId,
        documentLabel: invMeta?.invoiceNumber ? `Invoice "${invMeta.invoiceNumber}"` : `Invoice for ${poNum}`,
        fallbackMime: invMeta?.mimeType || 'application/pdf',
        toast
      });
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  const handleInvoiceSuccess = (updatedOrder) => {
    if (!updatedOrder?._id) return;
    setOrders((prev) => prev.map((o) => (o._id === updatedOrder._id ? { ...o, ...updatedOrder } : o)));
    if (selectedOrder?._id === updatedOrder._id) {
      setSelectedOrder((prev) => ({ ...(prev || {}), ...updatedOrder }));
    }
  };

  // Dispatch PO (PATCH /purchase-orders/{id}/dispatch)
  const handleOpenDispatchModal = (order) => {
    setDispatchModalOrder(order);
    setDispatchNotes('');
  };

  const handleConfirmDispatch = async (e) => {
    e.preventDefault();
    if (!dispatchModalOrder) return;

    setDispatchSubmitting(true);
    const orderId = dispatchModalOrder._id;
    const poNum = dispatchModalOrder.poNumber || dispatchModalOrder.orderNumber || orderId;

    try {
      const payload = dispatchNotes.trim() ? { notes: dispatchNotes.trim() } : {};
      const response = await dispatchPurchaseOrderApi(orderId, payload);
      const updatedOrder = response.data?.data || response.data || { ...dispatchModalOrder, status: 'DISPATCHED' };

      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, ...updatedOrder, status: 'DISPATCHED' } : o))
      );
      if (selectedOrder?._id === orderId) {
        setSelectedOrder((prev) => ({ ...prev, ...updatedOrder, status: 'DISPATCHED' }));
      }
      setDispatchModalOrder(null);
      toast.success(`Purchase Order "${poNum}" marked as dispatched!`);
    } catch (err) {
      console.error('Dispatch order error:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to dispatch purchase order.');
    } finally {
      setDispatchSubmitting(false);
    }
  };

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const statusMatch =
        statusFilter === 'all' || (o.status || 'APPROVED').toUpperCase() === statusFilter.toUpperCase();

      const companyId = o.companyId?._id || o.companyId;
      const companyMatch = companyFilter === 'all' || companyId === companyFilter;

      const emailSt = (o.emailStatus?.status || (o.emailStatus?.isSent ? 'SENT' : 'PENDING')).toUpperCase();
      const emailMatch = emailFilter === 'all' || emailSt === emailFilter;

      const term = searchTerm.toLowerCase().trim();
      if (!term) return statusMatch && companyMatch && emailMatch;

      const orderId = String(o._id || o.id || '').toLowerCase();
      const poNum = String(o.poNumber || o.orderNumber || '').toLowerCase();
      const compName = (o.companyId?.name || o.companyName || '').toLowerCase();
      const compCode = (o.companyId?.code || o.companyId?.companyCode || o.companyCode || '').toLowerCase();
      const firmName = (o.firmId?.firmName || '').toLowerCase();
      const firmCode = (o.firmId?.firmCode || '').toLowerCase();
      const pocName = (o.firmId?.pocName || o.firmId?.contactPerson || '').toLowerCase();
      const city = (o.firmId?.city || '').toLowerCase();
      const repName = getUserDisplayName(o.salesExecutiveId, '').toLowerCase();
      const repEmail = (o.salesExecutiveId?.email || '').toLowerCase();
      const brandStr = String(o.brand || '').toLowerCase();
      const stateStr = String(o.state || '').toLowerCase();
      const emailStatusStr = `${emailSt} ${o.emailStatus?.lastError || ''} ${(o.emailStatus?.recipients || []).join(' ')}`.toLowerCase();
      const itemsMatch = Array.isArray(o.items) && o.items.some((it) => {
        const itSku = String(it.sku || it.skuSnapshot || '').toLowerCase();
        const itName = String(it.productName || it.productNameSnapshot || '').toLowerCase();
        const itVarName = String(it.variantName || it.variantNameSnapshot || '').toLowerCase();
        return itSku.includes(term) || itName.includes(term) || itVarName.includes(term);
      });

      const searchMatch =
        orderId.includes(term) ||
        poNum.includes(term) ||
        compName.includes(term) ||
        compCode.includes(term) ||
        firmName.includes(term) ||
        firmCode.includes(term) ||
        pocName.includes(term) ||
        city.includes(term) ||
        repName.includes(term) ||
        repEmail.includes(term) ||
        brandStr.includes(term) ||
        stateStr.includes(term) ||
        emailStatusStr.includes(term) ||
        itemsMatch;

      return statusMatch && companyMatch && emailMatch && searchMatch;
    });
  }, [orders, statusFilter, companyFilter, emailFilter, searchTerm]);

  // Queue KPI stats
  const stats = useMemo(() => {
    let approved = 0;
    let billed = 0;
    let dispatched = 0;
    let emailFailed = 0;
    let totalValue = 0;

    orders.forEach((o) => {
      const st = (o.status || 'APPROVED').toUpperCase();
      if (st === 'APPROVED') approved++;
      else if (st === 'BILLED') billed++;
      else if (st === 'DISPATCHED') dispatched++;

      const emailSt = (o.emailStatus?.status || (o.emailStatus?.isSent ? 'SENT' : 'PENDING')).toUpperCase();
      if (emailSt === 'FAILED') emailFailed++;

      const val = Number(o.totalAmount || o.totalValue || o.subtotal || 0);
      totalValue += isNaN(val) ? 0 : val;
    });

    return {
      total: orders.length,
      approved,
      billed,
      dispatched,
      emailFailed,
      totalValue
    };
  }, [orders]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / itemsPerPage));
  const currentOrders = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(start, start + itemsPerPage);
  }, [filteredOrders, currentPage, itemsPerPage]);

  // Grouping
  const groupedData = useMemo(() => {
    if (groupBy === 'none') return [];
    const map = new Map();

    filteredOrders.forEach((order) => {
      let key = '';
      let title = '';
      let subtitle = '';
      let avatar = null;
      let icon = FiBriefcase;

      if (groupBy === 'company') {
        const comp = typeof order.companyId === 'object' && order.companyId !== null ? order.companyId : null;
        const compId = comp?._id || (typeof order.companyId === 'string' ? order.companyId : '');
        const compName = comp?.name || order.companyName || 'Unassigned Company';
        const compCode = comp?.code || comp?.companyCode || order.companyCode;
        key = compId || compName || 'unassigned_company';
        title = compName;
        subtitle = compCode ? `Code: ${compCode}` : '';
        avatar = comp?.logo || null;
        icon = FiBriefcase;
      } else if (groupBy === 'firm') {
        const firm = typeof order.firmId === 'object' && order.firmId !== null ? order.firmId : null;
        const firmId = firm?._id || (typeof order.firmId === 'string' ? order.firmId : '');
        const firmName = firm?.firmName || 'Direct / No Firm';
        key = firmId || firmName;
        title = firmName;
        const parts = [];
        if (firm?.firmCode) parts.push(`Code: ${firm.firmCode}`);
        if (firm?.city) parts.push(firm.city);
        if (firm?.pocName || firm?.contactPerson) parts.push(`POC: ${firm.pocName || firm.contactPerson}`);
        subtitle = parts.join(' • ');
        icon = FiMapPin;
      } else if (groupBy === 'brand') {
        const brandName = order.brand || 'Unassigned Brand';
        key = brandName;
        title = brandName;
        subtitle = 'Brand Grouping';
        icon = FiTag;
      } else if (groupBy === 'state') {
        const stateName = order.state || 'Unspecified State';
        key = stateName;
        title = stateName;
        subtitle = 'State / Region';
        icon = FiMapPin;
      }

      if (!map.has(key)) {
        map.set(key, {
          key,
          title,
          subtitle,
          avatar,
          icon,
          orders: [],
          totalAmount: 0,
          totalUnits: 0,
          statusCounts: { APPROVED: 0, BILLED: 0, DISPATCHED: 0 }
        });
      }

      const grp = map.get(key);
      grp.orders.push(order);
      grp.totalAmount += Number(order.totalAmount || order.totalValue || order.subtotal || 0) || 0;
      grp.totalUnits += Array.isArray(order.items)
        ? order.items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
        : 0;
      const st = (order.status || 'APPROVED').toUpperCase();
      if (grp.statusCounts[st] !== undefined) grp.statusCounts[st] += 1;
    });

    return Array.from(map.values()).sort((a, b) => b.orders.length - a.orders.length);
  }, [filteredOrders, groupBy]);

  const groupsPerPage = 8;
  const totalGroupPages = Math.max(1, Math.ceil(groupedData.length / groupsPerPage));
  const currentGroups = useMemo(() => {
    if (groupBy === 'none') return [];
    const start = (currentPage - 1) * groupsPerPage;
    return groupedData.slice(start, start + groupsPerPage);
  }, [groupedData, currentPage, groupsPerPage, groupBy]);

  const visiblePageOrders = useMemo(() => {
    if (groupBy === 'none') return currentOrders;
    return currentGroups.flatMap((g) => g.orders);
  }, [groupBy, currentOrders, currentGroups]);

  const activeTotalPages = groupBy === 'none' ? totalPages : totalGroupPages;

  const toggleGroupCollapse = (groupKey) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const toggleAllGroupsCollapse = () => {
    if (collapsedGroups.size === groupedData.length) {
      setCollapsedGroups(new Set());
    } else {
      setCollapsedGroups(new Set(groupedData.map((g) => g.key)));
    }
  };

  // Drawer stepping
  const selectedOrderIndex = useMemo(() => {
    if (!selectedOrder) return -1;
    return filteredOrders.findIndex((o) => o._id === selectedOrder._id);
  }, [selectedOrder, filteredOrders]);

  const canGoPrevOrder = selectedOrderIndex > 0;
  const canGoNextOrder = selectedOrderIndex >= 0 && selectedOrderIndex < filteredOrders.length - 1;

  const handlePrevOrder = useCallback(() => {
    if (selectedOrderIndex > 0) {
      handleViewOrderDetails(filteredOrders[selectedOrderIndex - 1]);
    }
  }, [selectedOrderIndex, filteredOrders, handleViewOrderDetails]);

  const handleNextOrder = useCallback(() => {
    if (selectedOrderIndex >= 0 && selectedOrderIndex < filteredOrders.length - 1) {
      handleViewOrderDetails(filteredOrders[selectedOrderIndex + 1]);
    }
  }, [selectedOrderIndex, filteredOrders, handleViewOrderDetails]);

  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
      if (e.key === 'Escape') handleCloseDetailsDrawer();
      else if (e.key === 'ArrowLeft' && canGoPrevOrder) handlePrevOrder();
      else if (e.key === 'ArrowRight' && canGoNextOrder) handleNextOrder();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrder, canGoPrevOrder, canGoNextOrder, handlePrevOrder, handleNextOrder, handleCloseDetailsDrawer]);

  useEffect(() => {
    document.body.style.overflow = selectedOrder ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [selectedOrder]);

  // Bulk helpers
  const toggleSelectOrder = (id) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllCurrentPageOrders = () => {
    const pageIds = visiblePageOrders.map((o) => o._id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedOrderIds.has(id));
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (allSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const selectByStatus = (targetStatus) => {
    const ids = filteredOrders
      .filter((o) => (o.status || '').toUpperCase() === targetStatus)
      .map((o) => o._id);
    setSelectedOrderIds(new Set(ids));
  };

  const selectAllPageOrders = () => {
    setSelectedOrderIds(new Set(visiblePageOrders.map((o) => o._id)));
  };

  const executeBulkDispatch = async () => {
    const selectedList = orders.filter((o) => selectedOrderIds.has(o._id));
    const dispatchable = selectedList.filter((o) => ['APPROVED', 'BILLED'].includes((o.status || '').toUpperCase()));
    if (dispatchable.length === 0) {
      toast.error('Only orders in APPROVED or BILLED status can be dispatched.');
      return;
    }

    setBulkDispatchModalOpen(false);
    abortBatchRef.current = false;
    setBatchProgress({
      isOpen: true,
      taskTitle: `Bulk Dispatch ${dispatchable.length} Orders`,
      total: dispatchable.length,
      current: 0,
      successCount: 0,
      failureCount: 0,
      logs: [{ time: new Date().toLocaleTimeString(), text: `Starting dispatch on ${dispatchable.length} orders...`, type: 'info' }],
      isFinished: false
    });

    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < dispatchable.length; i++) {
      if (abortBatchRef.current) break;
      const item = dispatchable[i];
      try {
        const trackingNum = `${bulkDispatchData.trackingPrefix || 'TRK'}-${Date.now().toString().slice(-5)}-${i + 1}`;
        await dispatchPurchaseOrderApi(item._id, {
          trackingNumber: trackingNum,
          carrier: bulkDispatchData.carrier || 'Express Logistics',
          notes: bulkDispatchData.notes || 'Bulk dispatched via Billing Queue'
        });
        successCount++;
        setBatchProgress((p) => ({
          ...p,
          current: i + 1,
          successCount,
          logs: [...p.logs, { time: new Date().toLocaleTimeString(), text: `Dispatched: ${item.poNumber || item._id}`, type: 'success' }]
        }));
      } catch (err) {
        failureCount++;
        setBatchProgress((p) => ({
          ...p,
          current: i + 1,
          failureCount,
          logs: [...p.logs, { time: new Date().toLocaleTimeString(), text: `Error on ${item.poNumber || item._id}: ${err.response?.data?.message || err.message}`, type: 'error' }]
        }));
      }
      await new Promise((r) => setTimeout(r, 40));
    }

    setBatchProgress((p) => ({ ...p, isFinished: true }));
    await fetchBillingQueue(true);
    setSelectedOrderIds(new Set());
  };

  const executeBulkExport = () => {
    const listToExport =
      selectedOrderIds.size > 0 ? orders.filter((o) => selectedOrderIds.has(o._id)) : filteredOrders;
    if (listToExport.length === 0) {
      toast.info('No billing queue orders available to export.');
      return;
    }
    const rows = listToExport.map((o, idx) => ({
      'S.No': idx + 1,
      'PO Number': o.poNumber || o.orderNumber || o._id,
      'Company Name': o.companyId?.name || o.companyName || '-',
      'Company Code': o.companyId?.code || o.companyId?.companyCode || o.companyCode || '-',
      'Brand': o.brand || '-',
      'State': o.state || '-',
      'Purchasing Firm': o.firmId?.firmName || '-',
      'Firm Code': o.firmId?.firmCode || '-',
      'POC / Contact': o.firmId?.pocName || o.firmId?.contactPerson || '-',
      'Firm Phone': o.firmId?.phone || '-',
      'Firm City': o.firmId?.city || '-',
      'Sales Executive': getUserDisplayName(o.salesExecutiveId, '-'),
      'Items Count': Array.isArray(o.items) ? o.items.length : 0,
      'Total Units': Array.isArray(o.items) ? o.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) : 0,
      'Total Amount (INR)': Number(o.totalAmount || o.subtotal || 0),
      Status: (o.status || 'APPROVED').toUpperCase(),
      'Approved By': getUserDisplayName(o.approvedBy, '-'),
      'Approved At': o.approvedAt ? formatDateTimeDDMMYYYY(o.approvedAt) : '-',
      'Dispatched By': getUserDisplayName(o.dispatchedBy, '-'),
      'Dispatched At': o.dispatchedAt ? formatDateTimeDDMMYYYY(o.dispatchedAt) : '-',
      'Email Status': o.emailStatus?.status || (o.emailStatus?.isSent ? 'SENT' : 'PENDING'),
      'Email Error': o.emailStatus?.lastError || '-',
      'Modified': (o.hasBeenModified || o.isModified) ? 'Yes' : 'No',
      'Modified Count': Number(o.modifiedCount || 0)
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Billing Queue');
    XLSX.writeFile(wb, `Whatnot_Billing_Queue_${Date.now()}.xlsx`);
  };

  return (
    <div className="space-y-3.5 w-full pb-12">
      {/* Page Header */}
      <PageHeader
        title="Billing Queue"
        subtitle="Inspect approved, billed, and dispatched purchase orders ready for billing operations."
        badgeIcon={FiFileText}
        actions={
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
              <input
                type="text"
                placeholder="Search PO #, company, firm, brand..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-8 pr-7 py-1.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-slate-900 dark:text-white placeholder-slate-400 shadow-xs"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                >
                  <FiX size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => fetchBillingQueue(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/80 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl border border-slate-200/80 dark:border-white/10 transition-all shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
              title="Refresh Billing Queue"
            >
              <FiRefreshCcw className={`text-sm ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
        }
      />

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">In Queue</p>
            <span className="w-9 h-9 rounded-xl kpi-icon-purple flex items-center justify-center text-base shrink-0">
              <FiFileText />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight font-mono">
            {stats.total}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Total billing queue</p>
        </div>

        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Approved</p>
            <span className="w-9 h-9 rounded-xl kpi-icon-emerald flex items-center justify-center text-base shrink-0">
              <FiCheckCircle />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight font-mono">
            {stats.approved}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Ready for billing</p>
        </div>

        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Billed</p>
            <span className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center text-base shrink-0">
              <FiCheck />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight font-mono">
            {stats.billed}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Invoiced orders</p>
        </div>

        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Dispatched</p>
            <span className="w-9 h-9 rounded-xl kpi-icon-blue flex items-center justify-center text-base shrink-0">
              <FiTruck />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight font-mono">
            {stats.dispatched}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Shipped &amp; completed</p>
        </div>

        <div
          onClick={() => {
            if (stats.emailFailed > 0) {
              setEmailFilter((prev) => (prev === 'FAILED' ? 'all' : 'FAILED'));
              setCurrentPage(1);
            }
          }}
          className={`bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border shadow-md transition-all ${
            emailFilter === 'FAILED'
              ? 'border-rose-500/50 ring-2 ring-rose-500/20 cursor-pointer'
              : stats.emailFailed > 0
                ? 'border-slate-200/80 dark:border-white/10 hover:border-rose-500/40 cursor-pointer'
                : 'border-slate-200/80 dark:border-white/10'
          }`}
          title={stats.emailFailed > 0 ? 'Click to filter POs with failed billing emails' : undefined}
        >
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Email Failed</p>
            <span className="w-9 h-9 rounded-xl kpi-icon-rose flex items-center justify-center text-base shrink-0">
              <FiAlertCircle />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight font-mono">
            {stats.emailFailed}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
            {emailFilter === 'FAILED' ? 'Showing failed only' : 'Delivery alerts'}
          </p>
        </div>

        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Queue Value</p>
            <span className="w-9 h-9 rounded-xl kpi-icon-emerald flex items-center justify-center text-base shrink-0">
              <FiActivity />
            </span>
          </div>
          <p
            className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight font-mono"
            title={`₹${stats.totalValue.toLocaleString('en-IN')}`}
          >
            {formatCompactCurrency(stats.totalValue)}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Approved &amp; billed value</p>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="bg-white/40 dark:bg-slate-900/60 backdrop-blur-xl p-2 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="w-full md:w-auto min-w-0 max-w-full">
            <SegmentedTabs
              tabs={[
                { id: 'all', label: 'All Queue', count: stats.total },
                { id: 'APPROVED', label: 'Approved', count: stats.approved },
                { id: 'BILLED', label: 'Billed', count: stats.billed },
                { id: 'DISPATCHED', label: 'Dispatched', count: stats.dispatched }
              ]}
              activeTab={statusFilter}
              onChange={(tabId) => {
                setStatusFilter(tabId);
                setCurrentPage(1);
              }}
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap shrink-0">
            <div className="min-w-[160px]">
              <CustomDropdown
                value={companyFilter}
                onChange={(val) => {
                  setCompanyFilter(val);
                  setCurrentPage(1);
                }}
                options={companyOptions}
                statusColor="!px-3 !py-2 bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200"
              />
            </div>

            {stats.emailFailed > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEmailFilter((prev) => (prev === 'FAILED' ? 'all' : 'FAILED'));
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  emailFilter === 'FAILED'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 hover:bg-rose-500/20'
                }`}
              >
                <FiAlertCircle size={13} />
                <span>Failed Emails ({stats.emailFailed})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsBulkMode((prev) => !prev);
                if (isBulkMode) setSelectedOrderIds(new Set());
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                isBulkMode
                  ? 'bg-white dark:bg-amber-500/10 border-amber-500/40 text-amber-600 dark:text-amber-400'
                  : 'bg-white/80 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-blue-500/40 shadow-xs'
              }`}
            >
              <FiLayers className="text-sm" />
              <span>{isBulkMode ? 'Exit Bulk Mode' : 'Bulk Operations'}</span>
              {isBulkMode && selectedOrderIds.size > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-white font-mono">
                  {selectedOrderIds.size}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={executeBulkExport}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-emerald-600/20 cursor-pointer"
            >
              <FiDownload size={13} />
              <span>Export</span>
            </button>
          </div>
        </div>
      </div>

      {/* Queue Table Card */}
      <div className="bg-white/60 dark:bg-slate-900/60 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden">
        <TableToolbar
          columns={BILLING_QUEUE_COLUMNS}
          visibleColumns={queueColumnVisibility}
          onToggleColumn={(colId, val) => updateTableColumnVisibility('billingQueue', colId, val)}
          onResetColumns={() => resetTableColumnVisibility('billingQueue')}
          totalCount={filteredOrders.length}
          selectedCount={selectedOrderIds.size}
          extraActions={
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-white/5 p-0.5 rounded-xl border border-slate-200/80 dark:border-white/10 text-xs">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-2 flex items-center gap-1 select-none">
                  <FiLayers className="text-xs text-blue-500" />
                  <span className="hidden sm:inline">Group:</span>
                </span>
                {GROUP_BY_OPTIONS.map((opt) => {
                  const OptIcon = opt.icon;
                  const isActive = groupBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setGroupBy(opt.id);
                        setCurrentPage(1);
                        setCollapsedGroups(new Set());
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer border transition-colors duration-150 ${
                        isActive
                          ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs font-bold border-blue-500/20'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/5'
                      }`}
                    >
                      <OptIcon className="text-xs shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {groupBy !== 'none' && groupedData.length > 0 && (
                <button
                  type="button"
                  onClick={toggleAllGroupsCollapse}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-slate-100 dark:bg-white/5 rounded-xl border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
                >
                  {collapsedGroups.size === groupedData.length ? (
                    <>
                      <FiMaximize2 className="text-xs" />
                      <span>Expand All</span>
                    </>
                  ) : (
                    <>
                      <FiMinimize2 className="text-xs" />
                      <span>Collapse All</span>
                    </>
                  )}
                </button>
              )}
            </div>
          }
          className="border-b rounded-b-none border-x-0 border-t-0"
        />

        {loading && <TableSkeleton columns={10} rows={8} className="border-0 shadow-none rounded-none" />}

        {!loading && error && (
          <div className="p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <FiAlertCircle className="text-xl" />
            </div>
            <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">Failed to load billing queue</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={() => fetchBillingQueue(false)}
              className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-sm"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            <div className="overflow-x-auto custom-scrollbar max-h-[70vh]">
              <table className="w-full text-left border-collapse whitespace-nowrap min-w-[960px]">
                <thead className="sticky top-0 z-10 bg-white/60 dark:bg-slate-900/90 backdrop-blur-md shadow-xs border-b border-slate-200/80 dark:border-white/10 select-none">
                  <tr className="text-xs uppercase tracking-wider text-slate-600 dark:text-slate-400 font-bold">
                    {isBulkMode && (
                      <th className={`${densityStyles.th} pl-5 w-10 text-center`}>
                        <input
                          type="checkbox"
                          checked={visiblePageOrders.length > 0 && visiblePageOrders.every((o) => selectedOrderIds.has(o._id))}
                          onChange={toggleSelectAllCurrentPageOrders}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </th>
                    )}
                    {isColVisible('sno') && <th className={`${densityStyles.th} text-center w-14`}>S.No.</th>}
                    {isColVisible('poNumber') && <th className={densityStyles.th}>PO Number</th>}
                    {isColVisible('entityId') && <th className={densityStyles.th}>Entity ID</th>}
                    {isColVisible('company') && <th className={densityStyles.th}>Company</th>}
                    {isColVisible('firm') && <th className={densityStyles.th}>Purchasing Firm</th>}
                    {isColVisible('brand') && <th className={densityStyles.th}>Brand</th>}
                    {isColVisible('state') && <th className={densityStyles.th}>State</th>}
                    {isColVisible('salesRep') && <th className={densityStyles.th}>Sales Executive</th>}
                    {isColVisible('items') && <th className={`${densityStyles.th} text-center`}>Items</th>}
                    {isColVisible('totalAmount') && <th className={`${densityStyles.th} text-right`}>Total Amount</th>}
                    {isColVisible('status') && <th className={`${densityStyles.th} text-center`}>Status</th>}
                    {isColVisible('invoice') && <th className={`${densityStyles.th} text-center`}>Invoice</th>}
                    {isColVisible('email') && <th className={`${densityStyles.th} text-center`}>Email</th>}
                    {isColVisible('date') && <th className={`${densityStyles.th} text-center`}>Approved / Date</th>}
                    {/* {isColVisible('actions') && <th className={`${densityStyles.th} text-center`}>Actions</th>} */}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 text-xs">
                  {(() => {
                    const visibleColCount = BILLING_QUEUE_COLUMNS.filter((c) => isColVisible(c.id)).length + (isBulkMode ? 1 : 0);

                    const renderRow = (order, idx, serialNo) => {
                      const poNum = order.poNumber || order.orderNumber || `#PO-${order._id?.slice(-6) || idx + 1}`;
                      const companyName = order.companyId?.name || order.companyName || 'Company';
                      const companyCode = order.companyId?.code || order.companyId?.companyCode || order.companyCode;
                      const companyLogo = order.companyId?.logo;
                      const firmName = order.firmId?.firmName || null;
                      const firmCode = order.firmId?.firmCode;
                      const firmCity = order.firmId?.city;
                      const pocName = order.firmId?.pocName || order.firmId?.contactPerson;
                      const isOrderModified = Boolean(order.hasBeenModified || order.isModified);
                      const orderModifiedCount = Number(order.modifiedCount || 0);
                      const repName = getUserDisplayName(order.salesExecutiveId, 'Unassigned');
                      const repEmail = order.salesExecutiveId?.email;
                      const itemCount = Array.isArray(order.items) ? order.items.length : 0;
                      const totalUnits = Array.isArray(order.items)
                        ? order.items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
                        : 0;
                      const status = (order.status || 'APPROVED').toUpperCase();
                      const badge = getStatusBadge(status);
                      const BadgeIcon = badge.icon;
                      const isDispatchable = status === 'APPROVED' || status === 'BILLED';
                      const canManageInvoice = canManageInvoices && ['APPROVED', 'BILLED', 'DISPATCHED'].includes(status);
                      const invoiceMeta = getOrderInvoiceMeta(order);

                      return (
                        <tr
                          key={order._id || idx}
                          className={`hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors ${
                            selectedOrderIds.has(order._id) ? 'bg-blue-500/[0.06] dark:bg-blue-500/10' : ''
                          }`}
                        >
                          {isBulkMode && (
                            <td className={`${densityStyles.td} pl-5 text-center`}>
                              <input
                                type="checkbox"
                                checked={selectedOrderIds.has(order._id)}
                                onChange={() => toggleSelectOrder(order._id)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>
                          )}

                          {isColVisible('sno') && (
                            <td className={`${densityStyles.td} text-center font-mono text-xs font-semibold text-slate-500 dark:text-slate-400`}>
                              {serialNo}
                            </td>
                          )}

                          {isColVisible('poNumber') && (
                            <td className={`${densityStyles.td} font-mono font-bold text-slate-900 dark:text-white`}>
                              <div className="flex items-center gap-1.5">
                                <span
                                  onClick={() => handleViewOrderDetails(order)}
                                  className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                >
                                  {poNum}
                                </span>
                                {isOrderModified && (
                                  <span
                                    className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[9px] font-sans font-bold uppercase"
                                    title={`Modified ${orderModifiedCount} time${orderModifiedCount === 1 ? '' : 's'}`}
                                  >
                                    Mod{orderModifiedCount > 0 ? ` ×${orderModifiedCount}` : ''}
                                  </span>
                                )}
                                <CopyButton text={poNum} size={11} />
                              </div>
                            </td>
                          )}

                          {isColVisible('entityId') && (
                            <td className={`${densityStyles.td} font-mono text-[11px] text-slate-500 dark:text-slate-400`}>
                              <div className="flex items-center gap-1">
                                <span className="truncate max-w-[90px] text-[10px]" title={order._id}>
                                  {order._id}
                                </span>
                                <CopyButton text={order._id} size={10} />
                              </div>
                            </td>
                          )}

                          {isColVisible('company') && (
                            <td className={densityStyles.td}>
                              <div className="flex items-center gap-2">
                                {companyLogo ? (
                                  <img
                                    src={companyLogo}
                                    alt={companyName}
                                    className="w-6 h-6 rounded-md object-contain bg-white dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-white/10 shrink-0"
                                  />
                                ) : (
                                  <FiBriefcase className="text-slate-400 text-xs shrink-0" />
                                )}
                                <div>
                                  <span className="font-semibold text-slate-800 dark:text-slate-200 block">{companyName}</span>
                                  {companyCode && (
                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                                      {companyCode}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                          )}

                          {isColVisible('firm') && (
                            <td className={densityStyles.td}>
                              {firmName ? (
                                <div className="flex flex-col">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-slate-900 dark:text-white max-w-[200px] truncate" title={firmName}>
                                      {firmName}
                                    </span>
                                    {firmCode && (
                                      <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                                        {firmCode}
                                      </span>
                                    )}
                                  </div>
                                  {(firmCity || pocName) && (
                                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                      {firmCity && (
                                        <span className="flex items-center gap-0.5">
                                          <FiMapPin className="text-[10px]" /> {firmCity}
                                        </span>
                                      )}
                                      {pocName && <span className="truncate max-w-[120px]">• {pocName}</span>}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">Direct / No Firm</span>
                              )}
                            </td>
                          )}

                          {isColVisible('brand') && (
                            <td className={densityStyles.td}>
                              {order.brand ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                                  <FiTag className="text-[10px]" />
                                  {order.brand}
                                </span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          )}

                          {isColVisible('state') && (
                            <td className={densityStyles.td}>
                              {order.state ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                  <FiMapPin className="text-[10px]" />
                                  {order.state}
                                </span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          )}

                          {isColVisible('salesRep') && (
                            <td className={densityStyles.td}>
                              <div className="flex flex-col">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">{repName}</span>
                                {repEmail && <span className="text-[10px] text-slate-400 truncate max-w-[140px]">{repEmail}</span>}
                              </div>
                            </td>
                          )}

                          {isColVisible('items') && (
                            <td className={`${densityStyles.td} text-center`}>
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-help"
                                title={
                                  Array.isArray(order.items)
                                    ? order.items
                                        .map(
                                          (it) =>
                                            `${it.productNameSnapshot || 'Product'}${it.variantNameSnapshot ? ` (${it.variantNameSnapshot})` : ''} [${it.skuSnapshot || '-'}] × ${it.quantity}`
                                        )
                                        .join('\n')
                                    : ''
                                }
                              >
                                <FiBox className="text-blue-500 text-[10px]" />
                                <span>
                                  {itemCount} {itemCount === 1 ? 'item' : 'items'} ({totalUnits})
                                </span>
                              </span>
                            </td>
                          )}

                          {isColVisible('totalAmount') && (
                            <td className={`${densityStyles.td} text-right font-mono font-black text-slate-900 dark:text-white`}>
                              ₹{(order.totalAmount || order.totalValue || order.subtotal || 0).toLocaleString('en-IN')}
                            </td>
                          )}

                          {isColVisible('status') && (
                            <td className={`${densityStyles.td} text-center`}>
                              <div className="flex flex-col items-center">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${badge.className}`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                                  <BadgeIcon className="text-[11px]" />
                                  <span>{badge.label}</span>
                                </span>
                                {order.approvedBy && (
                                  <span className="text-[9px] text-slate-400 mt-0.5 truncate max-w-[110px]">
                                    by {order.approvedBy.firstName || 'Admin'}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {isColVisible('invoice') && (
                            <td className={`${densityStyles.td} text-center`}>
                              {invoiceMeta ? (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadInvoiceFile(order)}
                                  disabled={downloadingInvoiceId === order._id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/25 hover:bg-violet-500/20 cursor-pointer transition-colors disabled:opacity-50"
                                  title="Preview or Download Invoice File"
                                >
                                  {downloadingInvoiceId === order._id ? (
                                    <FiLoader className="animate-spin text-[10px]" />
                                  ) : (
                                    <FiFileText className="text-[10px]" />
                                  )}
                                  <span className="font-mono">{invoiceMeta.invoiceNumber || 'Attached'}</span>
                                </button>
                              ) : canManageInvoice ? (
                                <button
                                  type="button"
                                  onClick={() => setInvoiceModalOrder(order)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 hover:bg-amber-500/20 cursor-pointer transition-colors"
                                  title="Upload Billing Invoice"
                                >
                                  <FiUploadCloud className="text-[10px]" />
                                  <span>Pending</span>
                                </button>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          )}

                          {isColVisible('email') && (
                            <td className={`${densityStyles.td} text-center`}>
                              {(() => {
                                const eb = getEmailStatusBadge(order.emailStatus);
                                const EbIcon = eb.icon;
                                const recCount = order.emailStatus?.recipients?.length || 0;
                                return (
                                  <div className="flex flex-col items-center">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${eb.className}`}
                                      title={order.emailStatus?.lastError || (order.emailStatus?.lastSentAt ? `Last sent: ${formatDateTimeDDMMYYYY(order.emailStatus.lastSentAt)}` : `Email ${eb.label}`)}
                                    >
                                      <EbIcon className="text-[10px]" />
                                      <span>{eb.label}</span>
                                    </span>
                                    {recCount > 0 && (
                                      <span className="text-[9px] text-slate-400 font-mono mt-0.5">
                                        {recCount} recipient{recCount === 1 ? '' : 's'}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                          )}

                          {isColVisible('date') && (
                            <td className={`${densityStyles.td} text-center text-slate-500 dark:text-slate-400 font-mono`}>
                              {formatDateDDMMYYYY(order.approvedAt || order.createdAt)}
                            </td>
                          )}

                          {/* {isColVisible('actions') && (
                            <td className={`${densityStyles.td} text-center`}>
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleViewOrderDetails(order)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 border border-blue-200/60 dark:border-blue-500/20 rounded-xl transition-all cursor-pointer shadow-xs"
                                  title="Inspect Purchase Order Details"
                                >
                                  <FiEye size={12} />
                                  <span>Details</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDownloadPoPdf(order)}
                                  disabled={downloadingPdfId === order._id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 border border-indigo-200/60 dark:border-indigo-500/20 rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50"
                                  title="Preview PO PDF"
                                >
                                  {downloadingPdfId === order._id ? (
                                    <FiLoader className="text-xs animate-spin" />
                                  ) : (
                                    <FiFileText size={12} />
                                  )}
                                  <span>PDF</span>
                                </button>

                                {invoiceMeta && (
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadInvoiceFile(order)}
                                    disabled={downloadingInvoiceId === order._id}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 border border-emerald-200/60 dark:border-emerald-500/20 rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50"
                                    title="Preview / Download Invoice File (GET /invoice/file)"
                                  >
                                    {downloadingInvoiceId === order._id ? (
                                      <FiLoader className="text-xs animate-spin" />
                                    ) : (
                                      <FiDownload size={12} />
                                    )}
                                    <span>Invoice</span>
                                  </button>
                                )}

                                {canManageInvoice && (
                                  <button
                                    type="button"
                                    onClick={() => setInvoiceModalOrder(order)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-violet-600 dark:text-violet-400 bg-violet-50 hover:bg-violet-100 dark:bg-violet-500/10 dark:hover:bg-violet-500/20 border border-violet-200/60 dark:border-violet-500/20 rounded-xl transition-all cursor-pointer shadow-xs"
                                    title={invoiceMeta ? 'Update Existing Invoice (PUT /invoice)' : 'Upload Invoice (POST /invoice)'}
                                  >
                                    {invoiceMeta ? <FiEdit2 size={12} /> : <FiUploadCloud size={12} />}
                                    <span>{invoiceMeta ? 'Edit Inv' : 'Invoice'}</span>
                                  </button>
                                )}

                                {canDispatch && isDispatchable && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDispatchModal(order)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/20 border border-cyan-200/60 dark:border-cyan-500/20 rounded-xl transition-all cursor-pointer shadow-xs"
                                    title="Mark Purchase Order as Dispatched"
                                  >
                                    <FiTruck size={12} />
                                    <span>Dispatch</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )} */}
                        </tr>
                      );
                    };

                    if (groupBy !== 'none') {
                      if (currentGroups.length === 0) {
                        return (
                          <tr>
                            <td colSpan={visibleColCount} className="p-16 text-center text-slate-500 dark:text-slate-400">
                              <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
                                <FiFileText className="text-2xl" />
                              </div>
                              <h3 className="text-base font-bold text-slate-800 dark:text-white">No matching billing queue items</h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                                Try adjusting your search, status tab, or company filter.
                              </p>
                            </td>
                          </tr>
                        );
                      }

                      return currentGroups.map((group) => {
                        const isCollapsed = collapsedGroups.has(group.key);
                        const GroupIcon = group.icon;
                        return (
                          <Fragment key={group.key}>
                            <tr
                              onClick={() => toggleGroupCollapse(group.key)}
                              className="bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/70 dark:hover:bg-slate-750 transition-colors border-y-2 border-slate-300/80 dark:border-white/10 cursor-pointer select-none"
                            >
                              <td colSpan={visibleColCount} className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="p-1 text-slate-500 dark:text-slate-400">
                                      {isCollapsed ? <FiChevronRight /> : <FiChevronDown className="text-blue-600 dark:text-blue-400" />}
                                    </div>
                                    {group.avatar ? (
                                      <img
                                        src={group.avatar}
                                        alt={group.title}
                                        className="w-7 h-7 rounded-lg object-contain bg-white dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-white/10 shrink-0"
                                      />
                                    ) : (
                                      <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
                                        <GroupIcon className="text-sm" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold text-sm text-slate-900 dark:text-white">{group.title}</span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                          {group.orders.length} {group.orders.length === 1 ? 'order' : 'orders'}
                                        </span>
                                      </div>
                                      {group.subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{group.subtitle}</p>}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5 flex-wrap ml-auto">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-white/10 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                      <FiBox className="text-blue-500 text-[10px]" />
                                      <span>{group.totalUnits} items</span>
                                    </span>
                                    <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-black bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                      ₹{group.totalAmount.toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                </div>
                              </td>
                            </tr>
                            {!isCollapsed && group.orders.map((order, orderIdx) => renderRow(order, orderIdx, orderIdx + 1))}
                          </Fragment>
                        );
                      });
                    }

                    if (currentOrders.length === 0) {
                      return (
                        <tr>
                          <td colSpan={visibleColCount} className="p-16 text-center text-slate-500 dark:text-slate-400">
                            <div className="w-16 h-16 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
                              <FiFileText className="text-2xl" />
                            </div>
                            <h3 className="text-base font-bold text-slate-800 dark:text-white">No billing queue orders found</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                              {searchTerm || statusFilter !== 'all' || companyFilter !== 'all' || emailFilter !== 'all'
                                ? 'No orders matched your active filters.'
                                : 'Approved purchase orders awaiting billing or dispatch will appear here.'}
                            </p>
                          </td>
                        </tr>
                      );
                    }

                    return currentOrders.map((order, idx) =>
                      renderRow(order, idx, (currentPage - 1) * itemsPerPage + idx + 1)
                    );
                  })()}
                </tbody>
              </table>
            </div>

            {filteredOrders.length > 0 && (
              <div className="p-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 bg-slate-50/50 dark:bg-white/2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {groupBy !== 'none' ? (
                    <>
                      Showing groups <span className="font-bold text-slate-800 dark:text-white">{(currentPage - 1) * groupsPerPage + 1}</span> to{' '}
                      <span className="font-bold text-slate-800 dark:text-white">{Math.min(currentPage * groupsPerPage, groupedData.length)}</span> of{' '}
                      <span className="font-bold text-slate-800 dark:text-white">{groupedData.length}</span> ({filteredOrders.length} total orders)
                    </>
                  ) : (
                    <>
                      Showing <span className="font-bold text-slate-800 dark:text-white">{(currentPage - 1) * itemsPerPage + 1}</span> to{' '}
                      <span className="font-bold text-slate-800 dark:text-white">{Math.min(currentPage * itemsPerPage, filteredOrders.length)}</span> of{' '}
                      <span className="font-bold text-slate-800 dark:text-white">{filteredOrders.length}</span> queue orders
                    </>
                  )}
                </span>

                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 rounded-xl disabled:opacity-40 transition-all text-xs font-bold border border-slate-200/80 dark:border-white/10 cursor-pointer disabled:cursor-not-allowed"
                  >
                    &larr; Prev
                  </button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: activeTotalPages }, (_, i) => i + 1).map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setCurrentPage(num)}
                        className={`w-7 h-7 flex items-center justify-center rounded-xl text-xs font-bold cursor-pointer ${
                          currentPage === num
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/10'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.min(prev + 1, activeTotalPages))}
                    disabled={currentPage === activeTotalPages}
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 rounded-xl disabled:opacity-40 transition-all text-xs font-bold border border-slate-200/80 dark:border-white/10 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Next &rarr;
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* SLIDE-OVER PO DETAIL DRAWER */}
      {selectedOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10000] overflow-hidden">
            <div
              className={`fixed inset-0 dark:bg-slate-950/60 backdrop-blur-md transition-opacity duration-300 ${
                isDrawerClosing ? 'opacity-0' : 'opacity-100 animate-in fade-in duration-300'
              }`}
              onClick={handleCloseDetailsDrawer}
            />

            <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-6 md:pl-10 pointer-events-none">
              <div
                className={`w-screen max-w-full sm:max-w-2xl md:max-w-3xl bg-white/40 dark:bg-slate-950/25 border-l border-slate-200/80 dark:border-white/10 shadow-2xl flex flex-col h-full pointer-events-auto transition-transform duration-300 ease-in-out z-10 ${
                  isDrawerClosing ? 'translate-x-full' : 'translate-x-0 animate-in slide-in-from-right duration-300'
                }`}
              >
                {/* Header */}
                <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-blue-600/70 via-indigo-600/60 to-purple-600/60 dark:from-blue-600/80 dark:via-indigo-600/70 dark:to-purple-600/70 backdrop-blur-md shrink-0">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-xl bg-blue-600 text-white shadow-sm flex items-center justify-center shrink-0">
                        <FiPackage size={17} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm sm:text-base font-bold text-white font-mono truncate">
                            {selectedOrder.poNumber || selectedOrder.orderNumber || 'Purchase Order'}
                          </h3>
                          <CopyButton text={selectedOrder.poNumber || selectedOrder._id} size={10} className="text-blue-100/80 hover:text-white" />
                          {loadingDetails && <FiLoader className="text-white animate-spin text-xs" />}
                          <StatusBadge status={selectedOrder.status} size="xs" isHeader />
                          {(selectedOrder.hasBeenModified || selectedOrder.isModified) && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-100 border border-amber-300/30 text-[10px] font-bold uppercase">
                              Modified{selectedOrder.modifiedCount > 0 ? ` (${selectedOrder.modifiedCount})` : ''}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-blue-100/80 truncate mt-0.5">
                          Created on {formatDateTimeDDMMYYYY(selectedOrder.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      {selectedOrderIndex >= 0 && (
                        <div className="flex items-center gap-1 bg-black/20 backdrop-blur-md border border-white/15 rounded-lg px-2 py-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={handlePrevOrder}
                            disabled={!canGoPrevOrder}
                            className="p-0.5 rounded text-white/80 hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <FiChevronLeft size={14} />
                          </button>
                          <span className="font-mono text-[10px] font-semibold text-white px-1">
                            {selectedOrderIndex + 1} / {filteredOrders.length}
                          </span>
                          <button
                            type="button"
                            onClick={handleNextOrder}
                            disabled={!canGoNextOrder}
                            className="p-0.5 rounded text-white/80 hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <FiChevronRight size={14} />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleCloseDetailsDrawer}
                        className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                      >
                        <FiX size={18} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-7 custom-scrollbar space-y-4 sm:space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs">
                    {/* Trading Company */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Trading Company</span>
                      <div className="flex items-center gap-2">
                        {selectedOrder.companyId?.logo ? (
                          <img
                            src={selectedOrder.companyId.logo}
                            alt={selectedOrder.companyId?.name || selectedOrder.companyName || 'Company'}
                            className="w-8 h-8 rounded-lg object-contain bg-white dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                            <FiBriefcase className="text-sm" />
                          </div>
                        )}
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white text-sm block">
                            {selectedOrder.companyId?.name || selectedOrder.companyName || 'Company Entity'}
                          </span>
                          {(selectedOrder.companyId?.code || selectedOrder.companyId?.companyCode || selectedOrder.companyCode) && (
                            <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400 font-bold">
                              Code: {selectedOrder.companyId?.code || selectedOrder.companyId?.companyCode || selectedOrder.companyCode}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Purchasing Firm */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Purchasing Firm</span>
                      {selectedOrder.firmId ? (
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900 dark:text-white text-sm">
                              {selectedOrder.firmId.firmName}
                            </span>
                            {selectedOrder.firmId.firmCode && (
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                                {selectedOrder.firmId.firmCode}
                              </span>
                            )}
                          </div>
                          {(selectedOrder.firmId.pocName || selectedOrder.firmId.contactPerson) && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 flex items-center gap-1.5">
                              <FiUser className="text-[10px] text-slate-400" />
                              <span>{selectedOrder.firmId.pocName || selectedOrder.firmId.contactPerson}</span>
                              {selectedOrder.firmId.phone && (
                                <a href={`tel:${selectedOrder.firmId.phone}`} className="font-mono text-blue-600 dark:text-blue-400 hover:underline">
                                  ({selectedOrder.firmId.phone})
                                </a>
                              )}
                            </p>
                          )}
                          {(selectedOrder.firmId.address || selectedOrder.firmId.city) && (
                            <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                              <FiMapPin className="text-[10px] text-rose-500 shrink-0" />
                              <span>{[selectedOrder.firmId.address, selectedOrder.firmId.city, selectedOrder.firmId.state].filter(Boolean).join(', ')}</span>
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-slate-400 italic text-xs">Direct / No Purchasing Firm linked</p>
                      )}
                    </div>

                    {/* Sales Executive */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Sales Executive</span>
                      <span className="font-semibold text-slate-900 dark:text-white text-xs block">
                        {getUserDisplayName(selectedOrder.salesExecutiveId, 'Self / System Generated')}
                      </span>
                      {selectedOrder.salesExecutiveId?.email && (
                        <a href={`mailto:${selectedOrder.salesExecutiveId.email}`} className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline block mt-0.5">
                          {selectedOrder.salesExecutiveId.email}
                        </a>
                      )}
                    </div>

                    {/* Approval & Dispatch Audit */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Workflow Audit</span>
                      <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        {selectedOrder.approvedBy && (
                          <div>
                            <span className="text-slate-400">Approved: </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{getUserDisplayName(selectedOrder.approvedBy)}</span>
                            {selectedOrder.approvedAt && (
                              <span className="block text-[10px] font-mono text-slate-400">{formatDateTimeDDMMYYYY(selectedOrder.approvedAt)}</span>
                            )}
                          </div>
                        )}
                        {selectedOrder.dispatchedBy && (
                          <div>
                            <span className="text-slate-400">Dispatched: </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{getUserDisplayName(selectedOrder.dispatchedBy)}</span>
                            {selectedOrder.dispatchedAt && (
                              <span className="block text-[10px] font-mono text-slate-400">{formatDateTimeDDMMYYYY(selectedOrder.dispatchedAt)}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {(selectedOrder.brand || selectedOrder.state) && (
                      <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/80 dark:border-white/10">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Brand</span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold text-xs border border-amber-500/20">
                            <FiTag className="text-[11px]" />
                            {selectedOrder.brand || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Order Region / State</span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold text-xs border border-emerald-500/20">
                            <FiMapPin className="text-[11px]" />
                            {selectedOrder.state || '-'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Order Notes */}
                  {selectedOrder.notes && (
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-100/95 via-amber-50/95 to-yellow-50/90 dark:from-amber-500/25 dark:via-amber-500/15 dark:to-yellow-500/10 border-2 border-amber-400/80 dark:border-amber-400/50 border-l-[6px] border-l-amber-500 shadow-md shadow-amber-500/15">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                          <span className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs">
                            <FiAlertCircle className="text-sm" />
                          </span>
                          Order Notes
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-amber-500 text-white shadow-xs">
                          Important
                        </span>
                      </div>
                      <p className="text-sm font-bold text-amber-950 dark:text-amber-50 leading-relaxed whitespace-pre-wrap pl-8">
                        {selectedOrder.notes}
                      </p>
                    </div>
                  )}

                  {/* Internal Billing Notes (highlighted below Order Notes) */}
                  {Array.isArray(selectedOrder.billingNotes) && selectedOrder.billingNotes.length > 0 && (
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-100/95 via-amber-50/95 to-yellow-50/90 dark:from-amber-500/25 dark:via-amber-500/15 dark:to-yellow-500/10 border-2 border-amber-400/80 dark:border-amber-400/50 border-l-[6px] border-l-amber-500 shadow-md shadow-amber-500/15 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                          <span className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs">
                            <FiAlertCircle className="text-sm" />
                          </span>
                          Billing Notes ({selectedOrder.billingNotes.length})
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-amber-500 text-white shadow-xs">
                          Important
                        </span>
                      </div>
                      <div className="space-y-2 pl-8">
                        {selectedOrder.billingNotes.map((bn, idx) => {
                          const isObj = bn && typeof bn === 'object';
                          const text = isObj ? (bn.note || bn.text || bn.message || bn.reason || '') : String(bn || '');
                          const author = isObj
                            ? (bn.authorName || bn.createdByName || (bn.createdBy && typeof bn.createdBy === 'object' ? `${bn.createdBy.firstName || ''} ${bn.createdBy.lastName || ''}`.trim() : '') || '')
                            : '';
                          const role = isObj ? (bn.authorRole || bn.team || '') : '';
                          const targetCompany = isObj ? (bn.suggestedCompanyName || bn.companyName || '') : '';
                          return (
                            <div
                              key={(isObj && (bn._id || bn.id)) || idx}
                              className="p-2.5 rounded-xl bg-white/70 dark:bg-amber-950/30 border border-amber-400/40 dark:border-amber-400/25 space-y-1"
                            >
                              <p className="text-sm font-bold text-amber-950 dark:text-amber-50 leading-relaxed whitespace-pre-wrap">
                                {text}
                              </p>
                              {(author || role || targetCompany || (isObj && bn.createdAt)) && (
                                <div className="flex flex-wrap items-center gap-2 text-[10px] text-amber-800/80 dark:text-amber-200/80">
                                  {author && <span className="font-bold">{author}</span>}
                                  {role && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-900 dark:text-amber-200 font-semibold">
                                      {role}
                                    </span>
                                  )}
                                  {targetCompany && (
                                    <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-amber-900/40 border border-amber-400/40 font-semibold">
                                      Bill from: {targetCompany}
                                    </span>
                                  )}
                                  {isObj && bn.createdAt && (
                                    <span className="font-mono opacity-80">{formatDateTimeDDMMYYYY(bn.createdAt)}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Billing Invoice Card */}
                  {(() => {
                    const invMeta = getOrderInvoiceMeta(selectedOrder);
                    const canEditInv =
                      canManageInvoices && ['APPROVED', 'BILLED', 'DISPATCHED'].includes((selectedOrder.status || '').toUpperCase());
                    return (
                      <div className="p-4 rounded-2xl bg-violet-500/5 dark:bg-violet-500/10 border border-violet-500/20 text-xs">
                        <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                          <span className="text-xs font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider flex items-center gap-1.5">
                            <FiFileText /> Billing Invoice
                          </span>
                          <div className="flex items-center gap-2">
                            {invMeta && (
                              <button
                                type="button"
                                onClick={() => handleDownloadInvoiceFile(selectedOrder)}
                                disabled={downloadingInvoiceId === selectedOrder._id}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                {downloadingInvoiceId === selectedOrder._id ? (
                                  <FiLoader className="animate-spin text-[11px]" />
                                ) : (
                                  <FiDownload size={11} />
                                )}
                                <span>Preview / Download</span>
                              </button>
                            )}
                            {canEditInv && (
                              <button
                                type="button"
                                onClick={() => setInvoiceModalOrder(selectedOrder)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {invMeta ? <FiEdit2 size={11} /> : <FiUploadCloud size={11} />}
                                <span>{invMeta ? 'Update Invoice' : 'Upload Invoice'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {invMeta ? (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            <div>
                              <span className="text-slate-400 text-[10px] uppercase font-bold block">Invoice Number</span>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {invMeta.invoiceNumber || '-'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] uppercase font-bold block">Invoice Date</span>
                              <span className="font-mono text-slate-800 dark:text-slate-200">
                                {invMeta.invoiceDate ? formatDateDDMMYYYY(invMeta.invoiceDate) : '-'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] uppercase font-bold block">Invoice Amount</span>
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {invMeta.invoiceAmount != null ? `₹${Number(invMeta.invoiceAmount).toLocaleString('en-IN')}` : '-'}
                              </span>
                            </div>
                            {invMeta.remarks && (
                              <div className="col-span-2 sm:col-span-3">
                                <span className="text-slate-400 text-[10px] uppercase font-bold block">Billing Remarks</span>
                                <span className="text-slate-700 dark:text-slate-300 italic">"{invMeta.remarks}"</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-slate-500 dark:text-slate-400">
                            No invoice uploaded yet for this purchase order.
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Email Dispatch Card */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                        <FiMail className="text-blue-500" /> Delivery Email Dispatch
                      </span>
                      {(() => {
                        const eb = getEmailStatusBadge(selectedOrder.emailStatus);
                        const EbIcon = eb.icon;
                        return (
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${eb.className}`}>
                            <EbIcon className="text-[10px]" />
                            <span>{eb.label}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">Last Attempt / Sent</span>
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {selectedOrder.emailStatus?.lastSentAt ? formatDateTimeDDMMYYYY(selectedOrder.emailStatus.lastSentAt) : 'Not Sent Yet'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">Message ID</span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate block">
                          {selectedOrder.emailStatus?.messageId || '-'}
                        </span>
                      </div>
                    </div>
                    {selectedOrder.emailStatus?.lastError && (
                      <div className="mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-mono break-all">
                        <span className="font-bold uppercase block mb-0.5 font-sans">Last Error:</span>
                        {selectedOrder.emailStatus.lastError}
                      </div>
                    )}
                    {Array.isArray(selectedOrder.emailStatus?.recipients) && selectedOrder.emailStatus.recipients.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-white/10">
                        <span className="text-slate-400 text-[10px] uppercase font-bold block mb-1.5">
                          Recipients ({selectedOrder.emailStatus.recipients.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedOrder.emailStatus.recipients.map((rec, rIdx) => (
                            <span
                              key={rIdx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 text-[11px] font-mono text-slate-700 dark:text-slate-300"
                            >
                              <FiMail className="text-slate-400 text-[10px]" />
                              <span>{rec}</span>
                              <CopyButton text={rec} />
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Line Items Snapshot */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <FiFileText /> Item Snapshots ({Array.isArray(selectedOrder.items) ? selectedOrder.items.length : 0})
                    </h4>
                    <div className="border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 text-[10px] font-bold uppercase text-slate-500">
                          <tr>
                            <th className="p-2.5">Product &amp; SKU</th>
                            <th className="p-2.5 text-center">Qty</th>
                            <th className="p-2.5 text-right">Unit Price</th>
                            <th className="p-2.5 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                          {Array.isArray(selectedOrder.items) && selectedOrder.items.length > 0 ? (
                            selectedOrder.items.map((item, i) => (
                              <tr key={item.productId || item.variantId || i} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                <td className="p-2.5">
                                  <div className="flex flex-col gap-0.5">
                                    <div className="flex items-center flex-wrap gap-1.5">
                                      <span className="font-bold text-slate-900 dark:text-white">
                                        {item.productNameSnapshot || item.productId?.name || 'Product Item'}
                                      </span>
                                      {item.variantNameSnapshot && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-semibold">
                                          <FiLayers className="text-[9px]" />
                                          {item.variantNameSnapshot}
                                        </span>
                                      )}
                                    </div>
                                    <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                                      {item.skuSnapshot || item.productId?.sku || '-'}
                                    </span>
                                  </div>
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold">{item.quantity}</td>
                                <td className="p-2.5 text-right font-mono">₹{(item.unitPrice || 0).toLocaleString('en-IN')}</td>
                                <td className="p-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                                  ₹{(item.totalPrice != null ? item.totalPrice : (item.quantity || 0) * (item.unitPrice || 0)).toLocaleString('en-IN')}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan="4" className="p-4 text-center text-slate-400">
                                No snapshot items found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Total Amount */}
                  <div className="p-4 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1.5">
                    {selectedOrder.subtotal != null && selectedOrder.subtotal !== (selectedOrder.totalAmount || selectedOrder.totalValue) && (
                      <div className="flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase text-[10px]">Subtotal</span>
                        <span className="font-mono font-bold">₹{Number(selectedOrder.subtotal).toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-1">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Total Order Amount</span>
                      <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                        ₹{(selectedOrder.totalAmount || selectedOrder.totalValue || selectedOrder.subtotal || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Status History & Complete Audit Log */}
                  <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/10 space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <FiActivity className="text-blue-500" /> Complete Status History & Audit Log
                    </h4>

                    {Array.isArray(selectedOrder.statusHistory) && selectedOrder.statusHistory.length > 0 ? (
                      <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-white/10">
                        {selectedOrder.statusHistory.map((historyItem, hIdx) => {
                          const st = historyItem.newStatus || historyItem.status || 'PENDING';
                          const badge = getStatusBadge(st);
                          const BadgeIcon = badge.icon;
                          const changer = historyItem.changedBy;
                          const changerName = changer
                            ? typeof changer === 'object'
                              ? `${changer.firstName || ''} ${changer.lastName || ''}`.trim() || changer.name || changer.email
                              : changer
                            : 'System';
                          const changerRole = changer && typeof changer === 'object' ? changer.role : null;
                          const changerEmail = changer && typeof changer === 'object' ? changer.email : null;

                          return (
                            <div key={historyItem._id || hIdx} className="relative">
                              <span
                                className={`absolute -left-6 top-0.5 w-4 h-4 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 ${badge.dot}`}
                              />
                              <div className="text-xs">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold uppercase text-[9px] border ${badge.className}`}
                                  >
                                    <BadgeIcon className="text-[10px]" />
                                    {st}
                                  </span>
                                  <span className="text-[11px] text-slate-400 font-mono">
                                    {formatDateTimeDDMMYYYY(historyItem.createdAt || historyItem.timestamp || historyItem.date)}
                                  </span>
                                </div>
                                {changer && (
                                  <p className="text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-1.5 flex-wrap">
                                    <span>Action by:</span>
                                    <span className="font-bold text-slate-900 dark:text-white">{changerName}</span>
                                    {changerRole && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-[9px] font-bold uppercase text-slate-600 dark:text-slate-300">
                                        {changerRole}
                                      </span>
                                    )}
                                    {changerEmail && (
                                      <span className="text-[10px] text-slate-400">({changerEmail})</span>
                                    )}
                                  </p>
                                )}
                                {historyItem.reason && (
                                  <p className="text-slate-500 dark:text-slate-400 italic mt-0.5">
                                    Reason: &quot;{historyItem.reason}&quot;
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No status history entries recorded yet.</p>
                    )}
                  </div>
                </div>

                {/* Sticky Footer */}
                <div className="shrink-0 p-4 sm:p-5 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-950/80 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCloseDetailsDrawer}
                      className="px-4 py-2.5 rounded-xl bg-slate-200/80 hover:bg-slate-300 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer transition-colors"
                    >
                      Close Drawer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPoPdf(selectedOrder)}
                      disabled={downloadingPdfId === (selectedOrder._id || selectedOrder.id)}
                      className="px-4 py-2.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-bold text-xs flex items-center gap-1.5 border border-indigo-500/20 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {downloadingPdfId === (selectedOrder._id || selectedOrder.id) ? (
                        <FiLoader className="text-xs animate-spin" />
                      ) : (
                        <FiFileText size={13} />
                      )}
                      <span>{downloadingPdfId === (selectedOrder._id || selectedOrder.id) ? 'Opening PDF...' : 'Preview PDF'}</span>
                    </button>
                  </div>

                  {(canManageInvoices || canDispatch) &&
                    ['APPROVED', 'BILLED', 'DISPATCHED'].includes((selectedOrder.status || '').toUpperCase()) && (
                      <div className="flex items-center gap-2">
                        {canManageInvoices && (
                          <>
                          <button
                            type="button"
                            onClick={() => setBillingToolsOrder(selectedOrder)}
                            className="px-3.5 py-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 font-bold text-xs flex items-center gap-1.5 border border-cyan-500/20 cursor-pointer"
                          >
                            <FiFileText size={13} />
                            <span>Billing Notes{isAdmin ? ' & Assign' : ''}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setInvoiceModalOrder(selectedOrder)}
                            className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-violet-600/20 cursor-pointer"
                          >
                            {hasAttachedInvoice(selectedOrder) ? <FiEdit2 size={13} /> : <FiUploadCloud size={13} />}
                            <span>{hasAttachedInvoice(selectedOrder) ? 'Update Invoice' : 'Upload Invoice'}</span>
                          </button>
                          </>
                        )}

                        {canDispatch && ['APPROVED', 'BILLED'].includes((selectedOrder.status || '').toUpperCase()) && (
                          <button
                            type="button"
                            onClick={() => handleOpenDispatchModal(selectedOrder)}
                            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-cyan-600/20 cursor-pointer"
                          >
                            <FiTruck />
                            <span>Dispatch Order</span>
                          </button>
                        )}
                      </div>
                    )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* DISPATCH MODAL */}
      {dispatchModalOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 dark:bg-slate-950/60 backdrop-blur-lg"
              onClick={() => !dispatchSubmitting && setDispatchModalOrder(null)}
            />
            <div className="relative bg-white/20 dark:bg-slate-950/90 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col z-10">
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-gradient-to-r from-cyan-600/80 via-blue-600/70 to-indigo-600/70">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-cyan-600 text-white shadow-md shrink-0">
                    <FiTruck size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Dispatch Purchase Order</h3>
                    <p className="text-[11px] text-cyan-100 mt-0.5">Mark order as DISPATCHED.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDispatchModalOrder(null)}
                  disabled={dispatchSubmitting}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <form onSubmit={handleConfirmDispatch} className="space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Confirm shipment and dispatch of{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {dispatchModalOrder.poNumber || dispatchModalOrder._id}
                    </strong>
                    .
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                      Dispatch / Courier Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={dispatchNotes}
                      onChange={(e) => setDispatchNotes(e.target.value)}
                      disabled={dispatchSubmitting}
                      placeholder="e.g. Courier tracking #TRK99241 via BlueDart..."
                      className="w-full px-3.5 py-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30 resize-none"
                    />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setDispatchModalOrder(null)}
                      disabled={dispatchSubmitting}
                      className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={dispatchSubmitting}
                      className="flex-1 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {dispatchSubmitting && <FiLoader className="animate-spin text-xs" />}
                      <span>{dispatchSubmitting ? 'Dispatching...' : 'Confirm Dispatch'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* BULK ACTION BAR */}
      {isBulkMode && (
        <BulkActionBar
          selectedCount={selectedOrderIds.size}
          totalCount={currentOrders.length}
          onClear={() => setSelectedOrderIds(new Set())}
          onExit={() => {
            setIsBulkMode(false);
            setSelectedOrderIds(new Set());
          }}
          quickSelectors={[
            { label: `Select Approved (${stats.approved})`, onClick: () => selectByStatus('APPROVED') },
            ...(stats.billed > 0 ? [{ label: `Select Billed (${stats.billed})`, onClick: () => selectByStatus('BILLED') }] : []),
            { label: 'Select Page', onClick: selectAllPageOrders }
          ]}
          actions={[
            ...(canDispatch
              ? [
                  {
                    label: 'Dispatch Selected',
                    icon: FiTruck,
                    variant: 'success',
                    onClick: () => {
                      if (selectedOrderIds.size === 0) return;
                      setBulkDispatchModalOpen(true);
                    }
                  }
                ]
              : []),
            {
              label: 'Export Selected',
              icon: FiDownload,
              variant: 'secondary',
              onClick: executeBulkExport
            }
          ]}
        />
      )}

      {/* BULK DISPATCH MODAL */}
      {bulkDispatchModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[10002] flex items-center justify-center p-4 backdrop-blur-md">
            <div className="bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-gradient-to-r from-emerald-600/80 via-teal-600/70 to-cyan-600/70">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-emerald-600 text-white shadow-md shrink-0">
                    <FiTruck size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Bulk Dispatch Orders</h3>
                    <p className="text-[11px] text-emerald-100 mt-0.5 font-mono">{selectedOrderIds.size} order(s) selected</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkDispatchModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Orders in <span className="font-bold text-emerald-600">APPROVED</span> or <span className="font-bold text-violet-600">BILLED</span> status will be moved to DISPATCHED.
                </p>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">Logistics Carrier</label>
                    <input
                      type="text"
                      value={bulkDispatchData.carrier}
                      onChange={(e) => setBulkDispatchData((p) => ({ ...p, carrier: e.target.value }))}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">Tracking Prefix</label>
                    <input
                      type="text"
                      value={bulkDispatchData.trackingPrefix}
                      onChange={(e) => setBulkDispatchData((p) => ({ ...p, trackingPrefix: e.target.value }))}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">Dispatch Notes</label>
                    <input
                      type="text"
                      value={bulkDispatchData.notes}
                      onChange={(e) => setBulkDispatchData((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="e.g. Dispatched from billing desk"
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBulkDispatchModalOpen(false)}
                    className="flex-1 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={executeBulkDispatch}
                    className="flex-1 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md cursor-pointer"
                  >
                    Confirm Dispatch
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      <BatchProgressModal
        isOpen={batchProgress.isOpen}
        taskTitle={batchProgress.taskTitle}
        total={batchProgress.total}
        current={batchProgress.current}
        successCount={batchProgress.successCount}
        failureCount={batchProgress.failureCount}
        logs={batchProgress.logs}
        isFinished={batchProgress.isFinished}
        onAbort={() => {
          abortBatchRef.current = true;
        }}
        onClose={() => setBatchProgress((p) => ({ ...p, isOpen: false }))}
      />

      <InvoiceModal
        isOpen={Boolean(invoiceModalOrder)}
        order={invoiceModalOrder}
        onClose={() => setInvoiceModalOrder(null)}
        onSuccess={handleInvoiceSuccess}
      />

      <PoBillingToolsModal
        isOpen={Boolean(billingToolsOrder)}
        order={billingToolsOrder}
        onClose={() => setBillingToolsOrder(null)}
        onUpdated={(updated) => {
          if (updated && (updated._id || updated.id)) {
            setSelectedOrder((prev) => (prev ? { ...prev, ...updated } : updated));
          }
          fetchBillingQueue(true);
        }}
      />
    </div>
  );
};

export default BillingQueue;
