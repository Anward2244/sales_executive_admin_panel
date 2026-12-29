import { useState, useEffect, useMemo, useCallback, useRef, Fragment } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import {
  FiShoppingCart,
  FiPlus,
  FiSearch,
  FiCheckCircle,
  FiClock,
  FiFileText,
  FiPackage,
  FiTruck,
  FiXCircle,
  FiCheck,
  FiX,
  FiEye,
  FiTrash2,
  FiAlertCircle,
  FiRefreshCcw,
  FiMapPin,
  FiCalendar,
  FiSend,
  FiUser,
  FiBriefcase,
  FiActivity,
  FiLoader,
  FiTag,
  FiBox,
  FiLayers,
  FiDownload,
  FiMail,
  FiPhone,
  FiHash,
  FiShield,
  FiChevronLeft,
  FiChevronRight,
  FiChevronDown,
  FiList,
  FiUsers,
  FiMaximize2,
  FiMinimize2,
  FiUserX,
  FiUploadCloud,
  FiEdit2
} from 'react-icons/fi';
import {
  getPurchaseOrdersApi,
  createPurchaseOrderApi,
  getPurchaseOrderByIdApi,
  getPurchaseOrderPdfApi,
  getPurchaseOrderInvoiceFileApi,
  approvePurchaseOrderApi,
  rejectPurchaseOrderApi,
  dispatchPurchaseOrderApi,
  modifyPurchaseOrderApi,
  switchPurchaseOrderCompanyApi,
  cancelPurchaseOrderApi,
  deletePurchaseOrderApi,
  bulkDeletePurchaseOrdersApi,
  getCompanyCodesApi,
  getCompaniesApi,
  getFirmsApi,
  getProductsApi
} from '@/api/axios';
import InvoiceModal from '@/components/orders/InvoiceModal';
import PoBillingToolsModal from '@/components/orders/PoBillingToolsModal';
import { getOrderInvoiceMeta, hasAttachedInvoice, openPoFilePreview } from '@/utils/poFilePreview';
import { useAuth } from '@/context/AuthContext';
import { useConfirm } from '@/context/ConfirmationContext';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import { formatCompactCurrency } from '@/utils/formatters';
import PageHeader from '@/components/ui/PageHeader';
import CopyButton from '@/components/ui/CopyButton';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { BulkActionBar, BatchProgressModal, TableToolbar, SegmentedTabs, StatusBadge } from '@/components/ui';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { useDisplayPreferences, getDensityStyles } from '@/utils/displayPreferences';
import { useToast } from '@/context/ToastContext';

const STATUS_TABS = [
  { key: 'all', label: 'All Orders' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'BILLED', label: 'Billed' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'REJECTED', label: 'Rejected' }
];

const GROUP_BY_OPTIONS = [
  { id: 'none', label: 'None', icon: FiList },
  { id: 'company', label: 'Company Wise', icon: FiBriefcase },
  { id: 'firm', label: 'Firm Wise', icon: FiMapPin },
  { id: 'user', label: 'Users Wise', icon: FiUser }
];

const PO_COLUMNS = [
  { id: 'sno', label: 'S.No.' },
  { id: 'poNumber', label: 'PO Number', alwaysVisible: true },
  { id: 'entityId', label: 'Entity ID', optional: true },
  { id: 'company', label: 'Company' },
  { id: 'firm', label: 'Purchasing Firm' },
  { id: 'brand', label: 'Brand', optional: true },
  { id: 'state', label: 'State', optional: true },
  { id: 'salesRep', label: 'Sales Executive' },
  { id: 'items', label: 'Items' },
  { id: 'totalAmount', label: 'Total Amount' },
  { id: 'status', label: 'Status' },
  { id: 'invoice', label: 'Invoice' },
  { id: 'email', label: 'Email' },
  { id: 'date', label: 'Date' }
  // { id: 'actions', label: 'Actions', alwaysVisible: true }
];

const getStatusBadge = (status) => {
  switch ((status || 'PENDING').toUpperCase()) {
    case 'APPROVED':
      return {
        label: 'Approved',
        icon: FiCheckCircle,
        className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        dot: 'bg-emerald-500'
      };
    case 'BILLED':
      return {
        label: 'Billed',
        icon: FiFileText,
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
    default:
      return {
        label: 'Pending',
        icon: FiClock,
        className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        dot: 'bg-amber-500 animate-pulse'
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

const SAMPLE_PO_BODY = {
  companyId: '65f1a2b3c4d5e6f7a8b9c0d2',
  firmId: '65f1a2b3c4d5e6f7a8b9c0d3',
  notes: 'Urgent festival delivery requested',
  items: [
    {
      productId: '65f1a2b3c4d5e6f7a8b9c0d5',
      quantity: 50,
      unitPrice: 1699
    }
  ]
};

const PurchaseOrders = () => {
  const { user, hasPermission } = useAuth();
  const { confirm: confirmDialog } = useConfirm() || {};
  const { toast } = useToast();
  const isAdmin = !user?.role || String(user?.role).toLowerCase() === 'admin';
  const canViewAllOrders = isAdmin || Boolean(hasPermission?.('VIEW_PURCHASE_ORDERS'));
  const canCreateOrders =
    isAdmin ||
    String(user?.role).toLowerCase() === 'sales_executive' ||
    Boolean(hasPermission?.('CREATE_PURCHASE_ORDERS'));
  const canApproveOrders = isAdmin || Boolean(hasPermission?.('APPROVE_PURCHASE_ORDERS'));
  const canRejectOrders = isAdmin || Boolean(hasPermission?.('REJECT_PURCHASE_ORDERS'));
  const canDispatchOrders = isAdmin || Boolean(hasPermission?.('DISPATCH_PURCHASE_ORDERS'));
  const canManageInvoices = isAdmin || Boolean(hasPermission?.('MANAGE_INVOICES'));
  const canModifyOrders = isAdmin || Boolean(hasPermission?.('MODIFY_PURCHASE_ORDERS'));
  const canModifyApprovedOrders = isAdmin || Boolean(hasPermission?.('MODIFY_APPROVED_PURCHASE_ORDERS'));
  const canChangePoCompany = isAdmin || canModifyApprovedOrders || Boolean(hasPermission?.('CHANGE_PO_COMPANY'));

  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Extract target order identifiers from navigation state or URL query parameters
  const navTargetId =
    location.state?.orderId ||
    location.state?.highlightOrderId ||
    location.state?.poId ||
    searchParams.get('orderId') ||
    searchParams.get('id') ||
    searchParams.get('poId') ||
    searchParams.get('highlightOrderId') ||
    null;

  const navTargetPoNum =
    location.state?.poNumber ||
    searchParams.get('poNumber') ||
    null;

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

  const [isDrawerClosing, setIsDrawerClosing] = useState(false);

  const handleCloseDetailsDrawer = useCallback(() => {
    if (isDrawerClosing) return;
    setIsDrawerClosing(true);
    setTimeout(() => {
      setSelectedOrder(null);
      setIsDrawerClosing(false);
      if (navTargetId || navTargetPoNum) {
        navigate('/purchase-orders', { replace: true, state: {} });
      }
    }, 280);
  }, [isDrawerClosing, navTargetId, navTargetPoNum, navigate]);

  // Orders state
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [groupBy, setGroupBy] = useState('none'); // 'none' | 'company' | 'firm' | 'user'
  const [collapsedGroups, setCollapsedGroups] = useState(new Set());

  // Display Preferences & Table UX (Density, Columns, Sticky)
  const {
    preferences: displayPrefs,
    updatePreference,
    updateTableColumnVisibility,
    resetTableColumnVisibility
  } = useDisplayPreferences();
  const density = displayPrefs.density || 'comfortable';
  const densityStyles = getDensityStyles(density);
  const poColumnVisibility = displayPrefs.columnVisibility?.purchaseOrders || { entityId: false, brand: false, state: false };
  const isColVisible = (colId) => {
    if (poColumnVisibility[colId] !== undefined) return poColumnVisibility[colId];
    if (colId === 'entityId' || colId === 'brand' || colId === 'state') return false;
    return true;
  };

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = displayPrefs.rowsPerPage || 10;

  // Selection / Details Modal (GET /purchase-orders/{id})
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Action Loading tracking
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState(null);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState(null);
  const [invoiceModalOrder, setInvoiceModalOrder] = useState(null);
  const [billingToolsOrder, setBillingToolsOrder] = useState(null);

  // Switch Company Modal (PATCH /purchase-orders/{id}/company + GET /companies/codes)
  const [switchCompanyOrder, setSwitchCompanyOrder] = useState(null);
  const [companyCodes, setCompanyCodes] = useState([]);
  const [loadingCompanyCodes, setLoadingCompanyCodes] = useState(false);
  const [switchCompanyForm, setSwitchCompanyForm] = useState({ companyId: '', reason: '' });
  const [switchCompanySubmitting, setSwitchCompanySubmitting] = useState(false);

  // Cancel PO Modal (POST /purchase-orders/{id}/cancel)
  const [cancelOrder, setCancelOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Modify PO Modal (PATCH /purchase-orders/{id})
  const [modifyOrder, setModifyOrder] = useState(null);
  const [modifyForm, setModifyForm] = useState({ companyId: '', items: [], notes: '', reason: '' });
  const [modifySubmitting, setModifySubmitting] = useState(false);

  const handleOpenModifyModal = async (order) => {
    setModifyOrder(order);
    const currentCompId =
      order?.companyId?._id || order?.companyId?.id || order?.company?._id || order?.company?.id || (typeof order?.companyId === 'string' ? order.companyId : '');
    const initialItems = Array.isArray(order?.items)
      ? order.items.map((it) => ({
          productId: typeof it.productId === 'object' ? (it.productId?._id || it.productId?.id || '') : (it.productId || ''),
          variantId: typeof it.variantId === 'object' ? (it.variantId?._id || it.variantId?.id || '') : (it.variantId || ''),
          variantName: it.variantName || it.variantNameSnapshot || '',
          productNameSnapshot: it.productNameSnapshot || it.productId?.name || 'Product',
          skuSnapshot: it.skuSnapshot || it.sku || '',
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0
        }))
      : [];
    setModifyForm({
      companyId: currentCompId || '',
      items: initialItems,
      notes: order?.notes || '',
      reason: ''
    });

    if (companyCodes.length === 0) {
      setLoadingCompanyCodes(true);
      try {
        const res = await getCompanyCodesApi();
        const list = Array.isArray(res?.data?.data) ? res.data.data : (Array.isArray(res?.data) ? res.data : []);
        setCompanyCodes(list);
      } catch (err) {
        console.error('Failed to load company codes:', err);
      } finally {
        setLoadingCompanyCodes(false);
      }
    }
  };

  const handleUpdateModifyItem = (index, field, value) => {
    setModifyForm((prev) => {
      const next = [...prev.items];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, items: next };
    });
  };

  const handleRemoveModifyItem = (index) => {
    setModifyForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index)
    }));
  };

  const handleConfirmModifyOrder = async (e) => {
    e.preventDefault();
    const orderId = modifyOrder?._id || modifyOrder?.id;
    if (!orderId) return;
    if (modifyForm.items.length === 0) {
      toast.error('At least one line item is required.');
      return;
    }

    setModifySubmitting(true);
    try {
      const payload = {
        ...(modifyForm.companyId ? { companyId: modifyForm.companyId } : {}),
        items: modifyForm.items.map((it) => ({
          productId: it.productId,
          ...(it.variantId ? { variantId: it.variantId } : {}),
          ...(it.variantName ? { variantName: it.variantName } : {}),
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0
        })),
        notes: modifyForm.notes.trim(),
        ...(modifyForm.reason.trim() ? { reason: modifyForm.reason.trim() } : {})
      };
      const res = await modifyPurchaseOrderApi(orderId, payload);
      toast.success(res?.data?.message || 'Purchase order modified successfully.');
      const updated = res?.data?.data;
      if (updated) {
        setSelectedOrder(updated);
      } else {
        const detailRes = await getPurchaseOrderByIdApi(orderId).catch(() => null);
        if (detailRes?.data?.data) setSelectedOrder(detailRes.data.data);
      }
      setModifyOrder(null);
      fetchOrders?.(true);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to modify purchase order.');
    } finally {
      setModifySubmitting(false);
    }
  };

  const handleOpenSwitchCompanyModal = async (order) => {
    setSwitchCompanyOrder(order);
    const currentCompId =
      order?.companyId?._id || order?.companyId?.id || order?.company?._id || order?.company?.id || (typeof order?.companyId === 'string' ? order.companyId : '');
    setSwitchCompanyForm({ companyId: currentCompId || '', reason: '' });
    if (companyCodes.length === 0) {
      setLoadingCompanyCodes(true);
      try {
        const res = await getCompanyCodesApi();
        const list = Array.isArray(res?.data?.data) ? res.data.data : (Array.isArray(res?.data) ? res.data : []);
        setCompanyCodes(list);
      } catch (err) {
        console.error('Failed to load company codes:', err);
        toast.error(err.response?.data?.message || 'Failed to load company codes.');
      } finally {
        setLoadingCompanyCodes(false);
      }
    }
  };

  const handleConfirmSwitchCompany = async (e) => {
    e.preventDefault();
    const orderId = switchCompanyOrder?._id || switchCompanyOrder?.id;
    if (!orderId || !switchCompanyForm.companyId) {
      toast.error('Please select a target billing company.');
      return;
    }
    setSwitchCompanySubmitting(true);
    try {
      const res = await switchPurchaseOrderCompanyApi(orderId, {
        companyId: switchCompanyForm.companyId,
        ...(switchCompanyForm.reason.trim() ? { reason: switchCompanyForm.reason.trim() } : {})
      });
      toast.success(res?.data?.message || 'Billing company switched successfully.');
      const updated = res?.data?.data;
      if (updated) {
        setSelectedOrder(updated);
      } else {
        const detailRes = await getPurchaseOrderByIdApi(orderId).catch(() => null);
        if (detailRes?.data?.data) setSelectedOrder(detailRes.data.data);
      }
      setSwitchCompanyOrder(null);
      fetchOrders?.(true);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to switch billing company.');
    } finally {
      setSwitchCompanySubmitting(false);
    }
  };

  const handleOpenCancelModal = (order) => {
    setCancelOrder(order);
    setCancelReason('');
  };

  const handleConfirmCancelOrder = async (e) => {
    e.preventDefault();
    const orderId = cancelOrder?._id || cancelOrder?.id;
    if (!orderId) return;
    setCancelSubmitting(true);
    try {
      const res = await cancelPurchaseOrderApi(orderId, {
        reason: cancelReason.trim() || 'Cancelled by admin'
      });
      toast.success(res?.data?.message || 'Purchase order cancelled successfully.');
      const updated = res?.data?.data;
      if (updated) {
        setSelectedOrder(updated);
      } else {
        setSelectedOrder((prev) => (prev && (prev._id || prev.id) === orderId ? { ...prev, status: 'CANCELLED' } : prev));
      }
      setCancelOrder(null);
      fetchOrders?.(true);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to cancel purchase order.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleDeleteOrder = async (order) => {
    const orderId = order?._id || order?.id;
    if (!orderId) return;
    const poLabel = order.poNumber || orderId;
    const confirmed = await confirm(
      `Permanently delete purchase order "${poLabel}"? This action cannot be undone.`
    );
    if (!confirmed) return;
    try {
      const res = await deletePurchaseOrderApi(orderId);
      toast.success(res?.data?.message || `Purchase order ${poLabel} deleted.`);
      setOrders((prev) => prev.filter((o) => (o._id || o.id) !== orderId));
      if (selectedOrder && (selectedOrder._id || selectedOrder.id) === orderId) {
        handleCloseDrawer();
      }
      fetchOrders?.(true);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to delete purchase order.');
    }
  };

  // Create Order Modal (POST /purchase-orders)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [companiesList, setCompaniesList] = useState([]);
  const [firmsList, setFirmsList] = useState([]);
  const [productsList, setProductsList] = useState([]);
  const [loadingEntities, setLoadingEntities] = useState(false);

  // Create Form State
  const [createForm, setCreateForm] = useState({
    companyId: '',
    firmId: '',
    notes: '',
    items: [{ productId: '', quantity: 1, unitPrice: 0, productNameSnapshot: '', skuSnapshot: '' }]
  });
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState(null);

  const handleFillSample = () => {
    setCreateForm({
      companyId: SAMPLE_PO_BODY.companyId,
      firmId: SAMPLE_PO_BODY.firmId,
      notes: SAMPLE_PO_BODY.notes,
      items: SAMPLE_PO_BODY.items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        productNameSnapshot: 'Festival Bulk Product',
        skuSnapshot: 'SKU-FEST-50'
      }))
    });
    setCreateError(null);
  };


  // Reject Modal State (PATCH /purchase-orders/{id}/reject)
  const [rejectModalOrder, setRejectModalOrder] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [rejectError, setRejectError] = useState(null);

  // Dispatch Modal State (PATCH /purchase-orders/{id}/dispatch)
  const [dispatchModalOrder, setDispatchModalOrder] = useState(null);
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [dispatchSubmitting, setDispatchSubmitting] = useState(false);

  // 1. Fetch Orders (GET /purchase-orders)
  const fetchOrders = useCallback(async (isSilent = false) => {
    if (isSilent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const response = await getPurchaseOrdersApi();
      const resData = response.data || {};
      const rawOrderList = Array.isArray(resData.data)
        ? resData.data
        : Array.isArray(resData)
          ? resData
          : [];
      const currentUserId = String(user?._id || user?.id || '');
      const orderList = canViewAllOrders
        ? rawOrderList
        : rawOrderList.filter((o) => {
            const execId = o.salesExecutiveId?._id || o.salesExecutiveId?.id || o.salesExecutiveId || o.createdBy?._id || o.createdBy;
            return !execId || !currentUserId || String(execId) === currentUserId;
          });
      setOrders(orderList);
    } catch (err) {
      console.error('Error fetching purchase orders:', err);
      setError(err.response?.data?.message || err.message || 'Failed to load purchase orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canViewAllOrders, user?._id, user?.id]);

  useEffect(() => {
    fetchOrders(false);
    loadSelectableEntities();
  }, [fetchOrders]);

  // Load companies, firms, products for Create Modal
  const loadSelectableEntities = async () => {
    if (companiesList.length > 0 && firmsList.length > 0 && productsList.length > 0) return;
    setLoadingEntities(true);
    try {
      const [compRes, firmRes, prodRes] = await Promise.allSettled([
        getCompaniesApi(),
        getFirmsApi(),
        getProductsApi()
      ]);

      if (compRes.status === 'fulfilled') {
        const cData = compRes.value.data?.data || compRes.value.data || [];
        const list = Array.isArray(cData) ? cData : [];
        setCompaniesList(isAdmin ? list : list.filter((c) => c.isActive !== false));
      }
      if (firmRes.status === 'fulfilled') {
        const fData = firmRes.value.data?.data || firmRes.value.data || [];
        const list = Array.isArray(fData) ? fData : [];
        setFirmsList(isAdmin ? list : list.filter((f) => f.isActive !== false));
      }
      if (prodRes.status === 'fulfilled') {
        const pData = prodRes.value.data?.data || prodRes.value.data || [];
        const list = Array.isArray(pData) ? pData : [];
        setProductsList(isAdmin ? list : list.filter((p) => p.isActive !== false));
      }
    } catch (err) {
      console.error('Failed to load entity options:', err);
    } finally {
      setLoadingEntities(false);
    }
  };

  const handleOpenCreateModal = () => {
    loadSelectableEntities();
    setCreateForm({
      companyId: companiesList[0]?._id || '',
      firmId: firmsList[0]?._id || '',
      notes: '',
      items: [{ productId: '', quantity: 1, unitPrice: 0, productNameSnapshot: '', skuSnapshot: '' }]
    });
    setCreateError(null);
    setIsCreateModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('create') === 'true') {
      handleOpenCreateModal();
      navigate('/purchase-orders', { replace: true });
    }
  }, [searchParams, navigate]);

  // 2. View Order Details with Status History (GET /purchase-orders/{id})
  const handleViewOrderDetails = useCallback(async (orderOrId, fallbackPoNum = '') => {
    if (!orderOrId) return;

    const isObj = typeof orderOrId === 'object' && orderOrId !== null;
    const targetOrder = isObj ? orderOrId : null;
    const targetId = isObj ? (orderOrId._id || orderOrId.id) : String(orderOrId).trim();

    if (targetOrder) {
      setSelectedOrder(targetOrder);
    } else {
      // Temporary placeholder while loading details
      setSelectedOrder({
        _id: targetId,
        poNumber: fallbackPoNum || 'Loading...',
        status: 'PENDING'
      });
    }

    setLoadingDetails(true);

    if (targetId && isMongoId(targetId)) {
      try {
        const res = await getPurchaseOrderByIdApi(targetId);
        const fullData = res.data?.data || res.data;
        if (fullData && typeof fullData === 'object') {
          setSelectedOrder(fullData);
          // Also update the list instance with fresh details
          setOrders((prev) => {
            const exists = prev.some((o) => (o._id || o.id) === targetId);
            if (exists) {
              return prev.map((o) => ((o._id || o.id) === targetId ? fullData : o));
            }
            return [fullData, ...prev];
          });
        }
      } catch (err) {
        console.warn('Could not fetch full order details, displaying cached item:', err);
      } finally {
        setLoadingDetails(false);
      }
    } else {
      setLoadingDetails(false);
    }
  }, [isMongoId]);

  // Auto-open drawer when navigating from Notifications, Email Logs, or direct URL with PO param
  const lastHandledNavRef = useRef(null);

  useEffect(() => {
    if (!effectiveTargetId && !effectiveTargetPoNum) return;

    const navKey = `${effectiveTargetId || ''}::${effectiveTargetPoNum || ''}`;
    if (lastHandledNavRef.current === navKey) return;

    // 1. Try finding matching order in current orders state
    const matchedOrder = orders.find((o) => {
      const oId = o._id || o.id;
      const oPo = o.poNumber || o.orderNumber;
      if (effectiveTargetId && oId === effectiveTargetId) return true;
      if (
        effectiveTargetPoNum &&
        oPo &&
        String(oPo).trim().toLowerCase() === effectiveTargetPoNum.toLowerCase()
      ) {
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

    // 2. If valid MongoDB ID is available, directly fetch by ID and open drawer
    if (effectiveTargetId) {
      lastHandledNavRef.current = navKey;
      setStatusFilter('all');
      handleViewOrderDetails(effectiveTargetId, effectiveTargetPoNum);
      return;
    }

    // 3. If only PO number is available and initial orders fetch has completed
    if (effectiveTargetPoNum && !loading) {
      lastHandledNavRef.current = navKey;
      setStatusFilter('all');
      setSearchTerm(effectiveTargetPoNum);
    }
  }, [effectiveTargetId, effectiveTargetPoNum, orders, loading, handleViewOrderDetails]);

  // 3. Create PO Handler (POST /purchase-orders)
  const handleAddItemRow = () => {
    setCreateForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: '',
          variantId: '',
          variantNameSnapshot: '',
          quantity: 1,
          unitPrice: 0,
          productNameSnapshot: '',
          skuSnapshot: ''
        }
      ]
    }));
  };

  const handleRemoveItemRow = (index) => {
    setCreateForm((prev) => {
      if (prev.items.length <= 1) return prev;
      const updated = prev.items.filter((_, idx) => idx !== index);
      return { ...prev, items: updated };
    });
  };

  const handleItemChange = (index, field, value) => {
    setCreateForm((prev) => {
      const updatedItems = [...prev.items];
      const target = { ...updatedItems[index] };

      if (field === 'productId') {
        const selectedProd = productsList.find((p) => p._id === value);
        target.productId = value;
        target.productNameSnapshot = selectedProd?.name || '';
        target.skuSnapshot = selectedProd?.sku || '';
        target.unitPrice = Number(selectedProd?.defaultPrice || selectedProd?.price || 0);

        // If product has variants, pre-select first variant
        if (selectedProd?.variants?.length > 0) {
          const firstVar = selectedProd.variants[0];
          target.variantId = firstVar._id;
          target.variantNameSnapshot = firstVar.name || '';
          target.skuSnapshot = firstVar.sku || selectedProd.sku || '';
          target.unitPrice = Number(firstVar.price != null ? firstVar.price : (selectedProd?.defaultPrice || selectedProd?.price || 0));
        } else {
          target.variantId = '';
          target.variantNameSnapshot = '';
        }
      } else if (field === 'variantId') {
        target.variantId = value;
        const selectedProd = productsList.find((p) => p._id === target.productId);
        const selectedVar = selectedProd?.variants?.find((v) => v._id === value);
        if (selectedVar) {
          target.variantNameSnapshot = selectedVar.name || '';
          target.skuSnapshot = selectedVar.sku || selectedProd?.sku || '';
          target.unitPrice = Number(selectedVar.price != null ? selectedVar.price : (selectedProd?.defaultPrice || selectedProd?.price || 0));
        } else {
          target.variantNameSnapshot = '';
          target.skuSnapshot = selectedProd?.sku || '';
          target.unitPrice = Number(selectedProd?.defaultPrice || selectedProd?.price || 0);
        }
      } else if (field === 'quantity') {
        target.quantity = Math.max(1, parseInt(value, 10) || 1);
      } else if (field === 'unitPrice') {
        target.unitPrice = Math.max(0, parseFloat(value) || 0);
      }

      updatedItems[index] = target;
      return { ...prev, items: updatedItems };
    });
  };

  const handleCreateOrderSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);

    if (!createForm.companyId) {
      setCreateError('Please select or enter a trading company ID.');
      return;
    }
    if (!createForm.firmId) {
      setCreateError('Please select or enter a purchasing firm ID.');
      return;
    }

    const validItems = createForm.items.filter((it) => it.productId);
    if (validItems.length === 0) {
      setCreateError('Please add at least one valid product line item.');
      return;
    }

    const payload = {
      companyId: String(createForm.companyId).trim(),
      firmId: String(createForm.firmId).trim(),
      ...(createForm.notes?.trim() ? { notes: createForm.notes.trim() } : {}),
      items: validItems.map((it) => ({
        productId: String(it.productId).trim(),
        ...(it.variantId ? { variantId: String(it.variantId).trim() } : {}),
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unitPrice) || 0
      }))
    };

    setCreateSubmitting(true);

    try {
      const response = await createPurchaseOrderApi(payload);
      const newOrder = response.data?.data || response.data || payload;
      setOrders((prev) => [newOrder, ...prev]);
      setIsCreateModalOpen(false);
      toast.success('Purchase Order created successfully!');
    } catch (err) {
      console.error('Failed to create purchase order:', err);
      setCreateError(err.response?.data?.message || err.message || 'Failed to create purchase order.');
    } finally {
      setCreateSubmitting(false);
    }
  };


  // 4. Approve PO (PATCH /purchase-orders/{id}/approve)
  const handleApproveOrder = async (order) => {
    if (!order) return;
    const poNum = order.poNumber || order.orderNumber || order._id;
    const message = `Are you sure you want to approve Purchase Order "${poNum}"? This advances the order status to APPROVED.`;

    let isConfirmed = false;
    if (confirmDialog) {
      isConfirmed = await confirmDialog(message);
    } else {
      isConfirmed = window.confirm(message);
    }
    if (!isConfirmed) return;

    setActionLoadingId(order._id);
    try {
      const response = await approvePurchaseOrderApi(order._id);
      const updatedOrder = response.data?.data || response.data || { ...order, status: 'APPROVED' };

      setOrders((prev) =>
        prev.map((o) => (o._id === order._id ? { ...o, ...updatedOrder, status: 'APPROVED' } : o))
      );
      if (selectedOrder?._id === order._id) {
        setSelectedOrder((prev) => ({ ...prev, ...updatedOrder, status: 'APPROVED' }));
      }
      toast.success(`Purchase Order "${poNum}" approved successfully!`);
    } catch (err) {
      console.error('Approve order error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to approve order.';
      toast.error(errMsg);
    } finally {
      setActionLoadingId(null);
    }
  };

  // 5. Reject PO (PATCH /purchase-orders/{id}/reject)
  const handleOpenRejectModal = (order) => {
    setRejectModalOrder(order);
    setRejectionReason('');
    setRejectError(null);
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModalOrder) return;
    const reasonTrimmed = rejectionReason.trim();

    if (!reasonTrimmed) {
      setRejectError('A reason for rejection is mandatory.');
      return;
    }

    setRejectSubmitting(true);
    setRejectError(null);
    const orderId = rejectModalOrder._id;
    const poNum = rejectModalOrder.poNumber || rejectModalOrder.orderNumber || orderId;

    try {
      const response = await rejectPurchaseOrderApi(orderId, { reason: reasonTrimmed });
      const updatedOrder = response.data?.data || response.data || {
        ...rejectModalOrder,
        status: 'REJECTED',
        rejectionReason: reasonTrimmed
      };

      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, ...updatedOrder, status: 'REJECTED' } : o))
      );
      if (selectedOrder?._id === orderId) {
        setSelectedOrder((prev) => ({ ...prev, ...updatedOrder, status: 'REJECTED', rejectionReason: reasonTrimmed }));
      }
      setRejectModalOrder(null);
      toast.success(`Purchase Order "${poNum}" was rejected.`);
    } catch (err) {
      console.error('Reject order error:', err);
      setRejectError(err.response?.data?.message || err.message || 'Failed to reject purchase order.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  // 6. Dispatch PO (PATCH /purchase-orders/{id}/dispatch)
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
      const errMsg = err.response?.data?.message || err.message || 'Failed to dispatch purchase order.';
      toast.error(errMsg);
    } finally {
      setDispatchSubmitting(false);
    }
  };

  // 7. Preview Tally-style PO PDF in New Tab (GET /purchase-orders/{id}/pdf)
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

  // 8. Preview / Download Attached PO Invoice File (GET /purchase-orders/{id}/invoice/file)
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

  // Filtered and Sorted Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const statusMatch =
        statusFilter === 'all' || (o.status || 'PENDING').toUpperCase() === statusFilter.toUpperCase();

      const companyId = o.companyId?._id || o.companyId;
      const companyMatch = companyFilter === 'all' || companyId === companyFilter;

      const orderId = String(o._id || o.id || o.orderId || '').toLowerCase();
      const poNum = String(o.poNumber || '').toLowerCase();
      const orderNum = String(o.orderNumber || '').toLowerCase();
      const companyIdStr = String(o.companyId?._id || o.companyId?.id || (typeof o.companyId === 'string' ? o.companyId : '')).toLowerCase();
      const firmIdStr = String(o.firmId?._id || o.firmId?.id || (typeof o.firmId === 'string' ? o.firmId : '')).toLowerCase();
      const repIdStr = String(o.salesExecutiveId?._id || o.salesExecutiveId?.id || (typeof o.salesExecutiveId === 'string' ? o.salesExecutiveId : '')).toLowerCase();
      const compName = (o.companyId?.name || '').toLowerCase();
      const compCode = (o.companyId?.code || '').toLowerCase();
      const firmName = (o.firmId?.firmName || '').toLowerCase();
      const firmCode = (o.firmId?.firmCode || '').toLowerCase();
      const contactPerson = (o.firmId?.contactPerson || '').toLowerCase();
      const city = (o.firmId?.city || '').toLowerCase();
      const repName = (
        o.salesExecutiveId?.name ||
        `${o.salesExecutiveId?.firstName || ''} ${o.salesExecutiveId?.lastName || ''}`
      ).toLowerCase();
      const repEmpCode = (o.salesExecutiveId?.employeeCode || '').toLowerCase();
      const repEmail = (o.salesExecutiveId?.email || '').toLowerCase();
      const emailStatus = (o.emailStatus?.status || '').toLowerCase();
      const brandStr = String(o.brand || '').toLowerCase();
      const stateStr = String(o.state || '').toLowerCase();

      const term = searchTerm.toLowerCase().trim();
      const itemsMatch = Array.isArray(o.items) && o.items.some((it) => {
        const itId = String(it._id || it.id || it.productId?._id || it.productId || '').toLowerCase();
        const itVarId = String(it.variantId?._id || it.variantId || '').toLowerCase();
        const itSku = String(it.sku || it.skuSnapshot || '').toLowerCase();
        const itName = String(it.productName || it.productNameSnapshot || '').toLowerCase();
        const itVarName = String(it.variantName || it.variantNameSnapshot || '').toLowerCase();
        return (
          itId.includes(term) ||
          itVarId.includes(term) ||
          itSku.includes(term) ||
          itName.includes(term) ||
          itVarName.includes(term)
        );
      });

      const searchMatch =
        !term ||
        orderId.includes(term) ||
        poNum.includes(term) ||
        orderNum.includes(term) ||
        companyIdStr.includes(term) ||
        firmIdStr.includes(term) ||
        repIdStr.includes(term) ||
        compName.includes(term) ||
        compCode.includes(term) ||
        firmName.includes(term) ||
        firmCode.includes(term) ||
        contactPerson.includes(term) ||
        city.includes(term) ||
        repName.includes(term) ||
        repEmpCode.includes(term) ||
        repEmail.includes(term) ||
        emailStatus.includes(term) ||
        brandStr.includes(term) ||
        stateStr.includes(term) ||
        itemsMatch;

      return statusMatch && companyMatch && searchMatch;
    });
  }, [orders, statusFilter, companyFilter, searchTerm]);

  // Statistics calculation
  const stats = useMemo(() => {
    let pendingCount = 0;
    let approvedCount = 0;
    let billedCount = 0;
    let dispatchedCount = 0;
    let rejectedCount = 0;
    let totalVal = 0;

    orders.forEach((o) => {
      const st = (o.status || 'PENDING').toUpperCase();
      if (st === 'PENDING') pendingCount++;
      else if (st === 'APPROVED') approvedCount++;
      else if (st === 'BILLED') billedCount++;
      else if (st === 'DISPATCHED') dispatchedCount++;
      else if (st === 'REJECTED') rejectedCount++;

      const val = Number(o.totalAmount || o.totalValue || o.subtotal || 0);
      totalVal += isNaN(val) ? 0 : val;
    });

    return {
      total: orders.length,
      pending: pendingCount,
      approved: approvedCount,
      billed: billedCount,
      dispatched: dispatchedCount,
      rejected: rejectedCount,
      totalValue: totalVal
    };
  }, [orders]);

  // Pagination slicing
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / itemsPerPage));
  const currentOrders = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(start, start + itemsPerPage);
  }, [filteredOrders, currentPage, itemsPerPage]);

  // Grouped Orders Calculation (Company Wise, Firm Wise, Users Wise)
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
        const compName =
          comp?.name || (compId ? companiesList.find((c) => c._id === compId)?.name : null) || 'Unassigned Company';
        const compCode = comp?.code || (compId ? companiesList.find((c) => c._id === compId)?.code : null);
        const compLogo = comp?.logo || (compId ? companiesList.find((c) => c._id === compId)?.logo : null);

        key = compId || compName || 'unassigned_company';
        title = compName;
        subtitle = compCode ? `Code: ${compCode}` : '';
        avatar = compLogo;
        icon = FiBriefcase;
      } else if (groupBy === 'firm') {
        const firm = typeof order.firmId === 'object' && order.firmId !== null ? order.firmId : null;
        const firmId = firm?._id || (typeof order.firmId === 'string' ? order.firmId : '');
        const firmName =
          firm?.firmName || (firmId ? firmsList.find((f) => f._id === firmId)?.firmName : null) || 'Unassigned Firm';
        const firmCode = firm?.firmCode || (firmId ? firmsList.find((f) => f._id === firmId)?.firmCode : null);
        const firmCity = firm?.city || (firmId ? firmsList.find((f) => f._id === firmId)?.city : null);
        const contactPerson =
          firm?.contactPerson || (firmId ? firmsList.find((f) => f._id === firmId)?.contactPerson : null);

        key = firmId || firmName || 'unassigned_firm';
        title = firmName;
        const subParts = [];
        if (firmCode) subParts.push(`Code: ${firmCode}`);
        if (firmCity) subParts.push(firmCity);
        if (contactPerson) subParts.push(`Contact: ${contactPerson}`);
        subtitle = subParts.join(' • ');
        icon = FiMapPin;
      } else if (groupBy === 'user') {
        const rep =
          typeof order.salesExecutiveId === 'object' && order.salesExecutiveId !== null
            ? order.salesExecutiveId
            : null;
        const repId = rep?._id || (typeof order.salesExecutiveId === 'string' ? order.salesExecutiveId : '');
        const repName = rep
          ? `${rep.firstName || ''} ${rep.lastName || ''}`.trim() || rep.name || 'Sales Representative'
          : order.createdBy?.name ||
            (typeof order.createdBy === 'object'
              ? `${order.createdBy.firstName || ''} ${order.createdBy.lastName || ''}`.trim()
              : null) ||
            'Unassigned User';
        const repEmpCode = rep?.employeeCode;
        const repEmail = rep?.email;

        key = repId || repName || 'unassigned_user';
        title = repName;
        const subParts = [];
        if (repEmpCode) subParts.push(`Emp ID: ${repEmpCode}`);
        if (repEmail) subParts.push(repEmail);
        subtitle = subParts.join(' • ');
        icon = FiUser;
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
          statusCounts: { PENDING: 0, APPROVED: 0, BILLED: 0, DISPATCHED: 0, REJECTED: 0 }
        });
      }

      const grp = map.get(key);
      grp.orders.push(order);
      const amt = Number(order.totalAmount || order.totalValue || order.subtotal || 0) || 0;
      grp.totalAmount += amt;
      const units = Array.isArray(order.items)
        ? order.items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
        : 0;
      grp.totalUnits += units;
      const st = (order.status || 'PENDING').toUpperCase();
      if (grp.statusCounts[st] !== undefined) {
        grp.statusCounts[st] += 1;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.orders.length - a.orders.length);
  }, [filteredOrders, groupBy, companiesList, firmsList]);

  // Group pagination (e.g. 8 groups per page)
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
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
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

  const toggleSelectGroupOrders = (groupOrders) => {
    const groupOrderIds = groupOrders.map((o) => o._id);
    const allSelected = groupOrderIds.length > 0 && groupOrderIds.every((id) => selectedOrderIds.has(id));
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        groupOrderIds.forEach((id) => next.delete(id));
      } else {
        groupOrderIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  // Slide-Over Detail Drawer navigation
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
  }, [selectedOrderIndex, filteredOrders]);

  const handleNextOrder = useCallback(() => {
    if (selectedOrderIndex >= 0 && selectedOrderIndex < filteredOrders.length - 1) {
      handleViewOrderDetails(filteredOrders[selectedOrderIndex + 1]);
    }
  }, [selectedOrderIndex, filteredOrders]);

  // Keyboard navigation & Esc listener for Slide-Over Drawer
  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) {
        return;
      }
      if (e.key === 'Escape') {
        handleCloseDetailsDrawer();
      } else if (e.key === 'ArrowLeft') {
        if (canGoPrevOrder) handlePrevOrder();
      } else if (e.key === 'ArrowRight') {
        if (canGoNextOrder) handleNextOrder();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrder, canGoPrevOrder, canGoNextOrder, handlePrevOrder, handleNextOrder]);

  // Prevent background scroll when Drawer is open
  useEffect(() => {
    if (selectedOrder) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [selectedOrder]);

  // Bulk Operations State
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState(new Set());
  const [bulkActionModal, setBulkActionModal] = useState(null); // 'approve' | 'dispatch' | 'reject'
  const [bulkApproveRemarks, setBulkApproveRemarks] = useState('');
  const [bulkRejectReason, setBulkRejectReason] = useState('');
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

  // Toggle order selection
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
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectAllPendingOrders = () => {
    const pendingIds = filteredOrders
      .filter((o) => (o.status || '').toUpperCase() === 'PENDING')
      .map((o) => o._id);
    setSelectedOrderIds(new Set(pendingIds));
  };

  const selectAllApprovedOrders = () => {
    const approvedIds = filteredOrders
      .filter((o) => (o.status || '').toUpperCase() === 'APPROVED')
      .map((o) => o._id);
    setSelectedOrderIds(new Set(approvedIds));
  };

  const selectAllPageOrders = () => {
    setSelectedOrderIds(new Set(visiblePageOrders.map((o) => o._id)));
  };

  // Batch Execution Engine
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
          text: `Starting "${taskTitle}" on ${items.length} orders...`,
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
              text: `Success: ${item.poNumber || item.orderNumber || item._id}`,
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
              text: `Error on ${item.poNumber || item._id}: ${err.response?.data?.message || err.message}`,
              type: 'error'
            }
          ]
        }));
      }
      await new Promise((r) => setTimeout(r, 40));
    }

    setBatchProgress((p) => ({ ...p, isFinished: true }));
    await fetchOrders(true);
    setSelectedOrderIds(new Set());
  };

  // Bulk Approve Execution
  const executeBulkApprove = async () => {
    const selectedOrders = orders.filter((o) => selectedOrderIds.has(o._id));
    const pendingOrders = selectedOrders.filter((o) => (o.status || '').toUpperCase() === 'PENDING');
    if (pendingOrders.length === 0) {
      toast.error('None of the selected orders are in PENDING status.');
      return;
    }
    setBulkActionModal(null);
    await runBatchTask({
      taskTitle: `Bulk Approve ${pendingOrders.length} Orders`,
      items: pendingOrders,
      processItemFn: async (order) => {
        await approvePurchaseOrderApi(order._id, { remarks: bulkApproveRemarks || 'Bulk approved via Order Operations' });
      }
    });
  };

  // Bulk Dispatch Execution
  const executeBulkDispatch = async () => {
    const selectedOrders = orders.filter((o) => selectedOrderIds.has(o._id));
    const approvedOrders = selectedOrders.filter((o) => ['APPROVED', 'BILLED'].includes((o.status || '').toUpperCase()));
    if (approvedOrders.length === 0) {
      toast.error('Only orders in APPROVED or BILLED status can be dispatched.');
      return;
    }
    setBulkActionModal(null);
    await runBatchTask({
      taskTitle: `Bulk Dispatch ${approvedOrders.length} Orders`,
      items: approvedOrders,
      processItemFn: async (order, idx) => {
        const trackingNum = `${bulkDispatchData.trackingPrefix || 'TRK'}-${Date.now().toString().slice(-5)}-${idx + 1}`;
        await dispatchPurchaseOrderApi(order._id, {
          trackingNumber: trackingNum,
          carrier: bulkDispatchData.carrier || 'Express Logistics',
          notes: bulkDispatchData.notes || 'Bulk dispatched via Order Operations'
        });
      }
    });
  };

  // Bulk Reject Execution
  const executeBulkReject = async () => {
    if (!bulkRejectReason.trim()) {
      toast.error('A rejection reason is required.');
      return;
    }
    const selectedOrders = orders.filter((o) => selectedOrderIds.has(o._id));
    setBulkActionModal(null);
    await runBatchTask({
      taskTitle: `Bulk Reject ${selectedOrders.length} Orders`,
      items: selectedOrders,
      processItemFn: async (order) => {
        await rejectPurchaseOrderApi(order._id, bulkRejectReason.trim());
      }
    });
  };

  // Bulk Soft Delete (POST /purchase-orders/bulk-delete)
  const executeBulkSoftDelete = async () => {
    const ids = Array.from(selectedOrderIds);
    if (ids.length === 0) return;
    const ok = await confirm(
      `Move ${ids.length} selected purchase order(s) to Deleted POs?`
    );
    if (!ok) return;
    try {
      const res = await bulkDeletePurchaseOrdersApi(ids, 'Bulk moved to Deleted POs by Admin');
      toast.success(res?.data?.message || `${ids.length} order(s) moved to Deleted POs.`);
      setOrders((prev) => prev.filter((o) => !selectedOrderIds.has(o._id)));
      setSelectedOrderIds(new Set());
      fetchOrders?.(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete selected purchase orders.');
    }
  };

  // Bulk Export Execution
  const executeBulkExport = () => {
    const listToExport =
      selectedOrderIds.size > 0 ? orders.filter((o) => selectedOrderIds.has(o._id)) : filteredOrders;
    if (listToExport.length === 0) {
      toast.info('No orders available to export.');
      return;
    }
    const rows = listToExport.map((o, idx) => ({
      'S.No': idx + 1,
      'PO Number': o.poNumber || o.orderNumber || o._id,
      'Order Date': formatDateDDMMYYYY(o.createdAt || o.orderDate),
      'Company Name': o.companyId?.name || o.companyName || '-',
      'Company Code': o.companyId?.code || o.companyId?.companyCode || o.companyCode || '-',
      'Brand': o.brand || '-',
      'State': o.state || '-',
      'Buyer Firm': o.firmId?.firmName || o.firmName || '-',
      'Firm Code': o.firmId?.firmCode || '-',
      'Firm Contact': o.firmId?.contactPerson || o.firmId?.pocName || '-',
      'Firm City': o.firmId?.city || '-',
      'Sales Executive': o.salesExecutiveId
        ? `${o.salesExecutiveId.firstName || ''} ${o.salesExecutiveId.lastName || ''}`.trim()
        : '-',
      'Sales Rep Code': o.salesExecutiveId?.employeeCode || '-',
      'Sales Rep Email': o.salesExecutiveId?.email || '-',
      'Items Count': Array.isArray(o.items) ? o.items.length : 0,
      'Items Details': Array.isArray(o.items)
        ? o.items
          .map(
            (it) =>
              `${it.productNameSnapshot || it.productId?.name || 'Product'}${it.variantNameSnapshot ? ` (${it.variantNameSnapshot})` : ''
              } [${it.skuSnapshot || it.sku || '-'}] x ${it.quantity} @ Rs.${it.unitPrice || 0}`
          )
          .join('; ')
        : '-',
      'Subtotal (INR)': Number(o.subtotal || o.totalAmount || o.orderTotal || 0),
      'Total Amount (INR)': Number(o.totalAmount || o.orderTotal || 0),
      Status: (o.status || 'PENDING').toUpperCase(),
      'Approved By': o.approvedBy ? `${o.approvedBy.firstName || ''} ${o.approvedBy.lastName || ''}`.trim() : '-',
      'Approved At': o.approvedAt ? formatDateTimeDDMMYYYY(o.approvedAt) : '-',
      'Email Status': o.emailStatus?.status || (o.emailStatus?.isSent ? 'SENT' : 'PENDING'),
      'Email Last Sent': o.emailStatus?.lastSentAt ? formatDateTimeDDMMYYYY(o.emailStatus.lastSentAt) : '-',
      'Email Recipients': Array.isArray(o.emailStatus?.recipients) ? o.emailStatus.recipients.join(', ') : '-',
      'Modified': (o.hasBeenModified || o.isModified) ? 'Yes' : 'No',
      'Modified Count': Number(o.modifiedCount || 0)
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Purchase Orders');
    XLSX.writeFile(wb, `Whatnot_Sales_Orders_Export_${Date.now()}.xlsx`);
  };

  // Estimated create PO total
  const estimatedCreateTotal = useMemo(() => {
    return createForm.items.reduce((sum, it) => {
      return sum + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
    }, 0);
  }, [createForm.items]);

  return (
    <div className="space-y-3.5 w-full pb-12">
      {/* Page Header */}
      <PageHeader
        title="Purchase Orders"
        subtitle="Create, review, and track vendor purchase orders."
        badgeIcon={FiShoppingCart}
        actions={
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
              <input
                type="text"
                placeholder="Search PO #, company, firm, rep..."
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
              onClick={() => fetchOrders(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/80 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl border border-slate-200/80 dark:border-white/10 transition-all shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
              title="Refresh Orders"
            >
              <FiRefreshCcw className={`text-sm ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/trash?tab=orders')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold rounded-xl border border-rose-500/25 transition-all shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
                title="View Deleted POs in Trash"
              >
                <FiTrash2 className="text-xs" />
                <span className="hidden sm:inline">Deleted POs</span>
              </button>
            )}
          </div>
        }
      />

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total POs */}
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Total POs</p>
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl kpi-icon-purple flex items-center justify-center text-base shrink-0">
              <FiShoppingCart />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono">
            {stats.total}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">All recorded procurement</p>
        </div>

        {/* Pending Review */}
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Pending</p>
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl kpi-icon-amber flex items-center justify-center text-base shrink-0">
              <FiClock />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono">
            {stats.pending}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Awaiting manager approval</p>
        </div>

        {/* Approved */}
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Approved</p>
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl kpi-icon-emerald flex items-center justify-center text-base shrink-0">
              <FiCheckCircle />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono">
            {stats.approved}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Ready for dispatch</p>
        </div>

        {/* Dispatched */}
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Dispatched</p>
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl kpi-icon-blue flex items-center justify-center text-base shrink-0">
              <FiTruck />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono">
            {stats.dispatched}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Shipped &amp; in transit</p>
        </div>

        {/* Rejected */}
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Rejected</p>
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl kpi-icon-rose flex items-center justify-center text-base shrink-0">
              <FiUserX />
            </span>
          </div>
          <p className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono">
            {stats.rejected}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Rejected &amp; Cancelled</p>
        </div>

        {/* Total PO Value */}
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl p-3.5 sm:p-4 rounded-xl border border-slate-200/80 dark:border-white/10 shadow-md">
          <div className="flex items-center justify-between">
            <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Total Value</p>
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl kpi-icon-emerald flex items-center justify-center text-base shrink-0">
              <FiActivity />
            </span>
          </div>
          <p
            className="kpi-card-value text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono"
            title={`₹${stats.totalValue.toLocaleString('en-IN')}`}
          >
            {formatCompactCurrency(stats.totalValue)}
          </p>
          <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">Total procurement</p>
        </div>
      </div>

      {/* Filter, Search & Status Bar */}
      <div className="bg-white/40 dark:bg-slate-900/60 backdrop-blur-xl p-2 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Status Tabs */}
          <div className="w-full md:w-auto min-w-0 max-w-full">
            <SegmentedTabs
              tabs={[
                { id: 'all', label: 'All Orders', count: stats.total },
                { id: 'PENDING', label: 'Pending', count: stats.pending },
                { id: 'APPROVED', label: 'Approved', count: stats.approved },
                { id: 'BILLED', label: 'Billed', count: stats.billed },
                { id: 'DISPATCHED', label: 'Dispatched', count: stats.dispatched },
                { id: 'REJECTED', label: 'Rejected', count: stats.rejected }
              ]}
              activeTab={statusFilter}
              onChange={(tabId) => {
                setStatusFilter(tabId);
                setCurrentPage(1);
              }}
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 w-full md:w-auto justify-end flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsBulkMode((prev) => !prev);
                if (isBulkMode) setSelectedOrderIds(new Set());
              }}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${isBulkMode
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
            {canCreateOrders && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-blue-600/25 cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
              >
                <FiPlus className="text-base" />
                <span>Create Purchase Order</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Orders Table Card */}
      <div className="bg-white/60 dark:bg-slate-900/60 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden">
        {/* Table UX Toolbar: Column Visibility, Counts & Grouping */}
        <TableToolbar
          columns={PO_COLUMNS}
          visibleColumns={poColumnVisibility}
          onToggleColumn={(colId, val) => updateTableColumnVisibility('purchaseOrders', colId, val)}
          onResetColumns={() => resetTableColumnVisibility('purchaseOrders')}
          totalCount={filteredOrders.length}
          selectedCount={selectedOrderIds.size}
          extraActions={
            <div className="flex items-center gap-2 flex-wrap">
              {/* Group By Selector */}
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
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer outline-none focus:outline-none border transition-colors duration-150 ${
                        isActive
                          ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs font-bold border-blue-500/20'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/5'
                      }`}
                      title={`Group data ${opt.label.toLowerCase()}`}
                    >
                      <OptIcon className="text-xs shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Expand / Collapse All Toggle */}
              {groupBy !== 'none' && groupedData.length > 0 && (
                <button
                  type="button"
                  onClick={toggleAllGroupsCollapse}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-slate-100 dark:bg-white/5 hover:bg-slate-200/60 dark:hover:bg-white/10 rounded-xl border border-slate-200/80 dark:border-white/10 transition-colors duration-150 outline-none focus:outline-none cursor-pointer"
                  title={collapsedGroups.size === groupedData.length ? 'Expand all groups' : 'Collapse all groups'}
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

        {/* Loading State */}
        {loading && (
          <TableSkeleton columns={10} rows={8} className="border-0 shadow-none rounded-none" />
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <FiAlertCircle className="text-xl" />
            </div>
            <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">Failed to load purchase orders</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={() => fetchOrders(false)}
              className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-sm"
            >
              Retry
            </button>
          </div>
        )}

        {/* Orders Table */}
        {!loading && !error && (
          <>
            <div className="overflow-x-auto custom-scrollbar max-h-[70vh]">
              <table className="w-full text-left border-collapse whitespace-nowrap min-w-[900px]">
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
                    {isColVisible('sno') && (
                      <th className={`${densityStyles.th} text-center w-14 whitespace-nowrap`}>S.No.</th>
                    )}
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
                    {isColVisible('date') && <th className={`${densityStyles.th} text-center`}>Date</th>}
                    {/* {isColVisible('actions') && <th className={`${densityStyles.th} text-center`}>Actions</th>} */}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 text-xs">
                  {(() => {
                    const visibleColCount = PO_COLUMNS.filter((c) => isColVisible(c.id)).length + (isBulkMode ? 1 : 0);

                    const renderOrderRow = (order, idx, serialNo) => {
                      const poNum =
                        order.poNumber || order.orderNumber || order.orderId || `#ORD-${order._id?.slice(-6) || idx + 1}`;
                      const companyName = order.companyId?.name || order.companyName || 'Company';
                      const companyCode = order.companyId?.code || order.companyId?.companyCode || order.companyCode;
                      const companyLogo = order.companyId?.logo;
                      const firmName = order.firmId?.firmName || 'Firm Buyer';
                      const firmCode = order.firmId?.firmCode;
                      const firmCity = order.firmId?.city;
                      const contactPerson = order.firmId?.contactPerson || order.firmId?.pocName;
                      const isOrderModified = Boolean(order.hasBeenModified || order.isModified);
                      const orderModifiedCount = Number(order.modifiedCount || 0);
                      const repName = order.salesExecutiveId
                        ? `${order.salesExecutiveId.firstName || ''} ${order.salesExecutiveId.lastName || ''}`.trim() ||
                          order.salesExecutiveId.name ||
                          'Sales Rep'
                        : 'N/A';
                      const repEmpCode = order.salesExecutiveId?.employeeCode;
                      const repEmail = order.salesExecutiveId?.email;
                      const itemCount = Array.isArray(order.items) ? order.items.length : 0;
                      const totalUnits = Array.isArray(order.items)
                        ? order.items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)
                        : 0;
                      const status = (order.status || 'PENDING').toUpperCase();
                      const badge = getStatusBadge(status);
                      const BadgeIcon = badge.icon;
                      const isPending = status === 'PENDING';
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

                          {/* S.No */}
                          {isColVisible('sno') && (
                            <td className={`${densityStyles.td} text-center font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap`}>
                              {serialNo}
                            </td>
                          )}

                          {/* PO Number */}
                          {isColVisible('poNumber') && (
                            <td className={`${densityStyles.td} font-mono font-bold text-slate-900 dark:text-white`}>
                              <div className="flex items-center gap-1.5">
                                <span
                                  onClick={() => handleViewOrderDetails(order)}
                                  className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                  title="Click to view full PO details"
                                >
                                  {poNum}
                                </span>
                                <CopyButton text={poNum} size={11} />
                                {isOrderModified && (
                                  <span
                                    className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[9px] font-sans font-bold uppercase"
                                    title={`Modified ${orderModifiedCount} time${orderModifiedCount === 1 ? '' : 's'}`}
                                  >
                                    Mod{orderModifiedCount > 0 ? ` ×${orderModifiedCount}` : ''}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {/* Entity ID (Optional) */}
                          {isColVisible('entityId') && (
                            <td className={`${densityStyles.td} font-mono text-[11px] text-slate-500 dark:text-slate-400`}>
                              <div className="flex items-center gap-1">
                                <span className="truncate max-w-[90px] font-mono text-[10px]" title={order._id}>
                                  {order._id}
                                </span>
                                <CopyButton text={order._id} size={10} />
                              </div>
                            </td>
                          )}

                          {/* Company */}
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
                                  <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                                    {companyName}
                                  </span>
                                  {companyCode && (
                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                                      {companyCode}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                          )}

                          {/* Purchasing Firm */}
                          {isColVisible('firm') && (
                            <td className={densityStyles.td}>
                              <div className="flex flex-col">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {firmName}
                                  </span>
                                  {firmCode && (
                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                                      {firmCode}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                  {firmCity && (
                                    <span className="flex items-center gap-0.5">
                                      <FiMapPin className="text-[10px]" /> {firmCity}
                                    </span>
                                  )}
                                  {contactPerson && (
                                    <span className="truncate max-w-[120px]">• {contactPerson}</span>
                                  )}
                                </div>
                              </div>
                            </td>
                          )}

                          {/* Brand (Optional) */}
                          {isColVisible('brand') && (
                            <td className={densityStyles.td}>
                              {order.brand ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                                  <FiTag className="text-[10px]" />
                                  {order.brand}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">-</span>
                              )}
                            </td>
                          )}

                          {/* State (Optional) */}
                          {isColVisible('state') && (
                            <td className={densityStyles.td}>
                              {order.state ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                  <FiMapPin className="text-[10px]" />
                                  {order.state}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">-</span>
                              )}
                            </td>
                          )}

                          {/* Sales Executive */}
                          {isColVisible('salesRep') && (
                            <td className={densityStyles.td}>
                              <div className="flex flex-col">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {repName}
                                  </span>
                                  {repEmpCode && (
                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                      {repEmpCode}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                  {repEmail && (
                                    <span className="truncate max-w-[140px]" title={repEmail}>
                                      {repEmail}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                          )}

                          {/* Items Count & Units */}
                          {isColVisible('items') && (
                            <td className={`${densityStyles.td} text-center`}>
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-help"
                                title={
                                  Array.isArray(order.items)
                                    ? order.items
                                      .map(
                                        (it) =>
                                          `${it.productNameSnapshot || it.productId?.name || 'Product'}${it.variantNameSnapshot ? ` (${it.variantNameSnapshot})` : ''
                                          } [${it.skuSnapshot || it.sku || '-'}] × ${it.quantity}`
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

                          {/* Total Amount */}
                          {isColVisible('totalAmount') && (
                            <td className={`${densityStyles.td} text-right font-mono font-black text-slate-900 dark:text-white`}>
                              ₹{(order.totalAmount || order.totalValue || order.subtotal || 0).toLocaleString('en-IN')}
                            </td>
                          )}

                          {/* Status */}
                          {isColVisible('status') && (
                            <td className={`${densityStyles.td} text-center`}>
                              <div className="flex flex-col items-center">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${badge.className}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                                  <BadgeIcon className="text-[11px]" />
                                  <span>{badge.label}</span>
                                </span>
                                {order.approvedBy && (
                                  <span className="text-[9px] text-slate-400 mt-0.5 truncate max-w-[110px]" title={`Approved by ${order.approvedBy.firstName || ''} ${order.approvedBy.lastName || ''}`}>
                                    by {order.approvedBy.firstName}
                                  </span>
                                )}
                                {!order.approvedBy && status === 'CANCELLED' && order.cancelledBy && (
                                  <span
                                    className="text-[9px] text-slate-400 mt-0.5 truncate max-w-[110px]"
                                    title={`Cancelled by ${typeof order.cancelledBy === 'object' ? (order.cancelledBy.fullName || `${order.cancelledBy.firstName || ''} ${order.cancelledBy.lastName || ''}`.trim() || order.cancelledBy.email) : order.cancelledBy}`}
                                  >
                                    by {typeof order.cancelledBy === 'object' ? (order.cancelledBy.firstName || order.cancelledBy.fullName || order.cancelledBy.email) : order.cancelledBy}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {/* Invoice */}
                          {isColVisible('invoice') && (
                            <td className={`${densityStyles.td} text-center`}>
                              {invoiceMeta ? (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadInvoiceFile(order)}
                                  disabled={downloadingInvoiceId === order._id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/25 hover:bg-violet-500/20 cursor-pointer transition-colors disabled:opacity-50"
                                  title="Preview / Download Invoice File (GET /invoice/file)"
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
                                  title="Upload Billing Invoice (POST /invoice)"
                                >
                                  <FiUploadCloud className="text-[10px]" />
                                  <span>Pending</span>
                                </button>
                              ) : (
                                <span className="text-slate-400 text-xs">-</span>
                              )}
                            </td>
                          )}

                          {/* Email Status */}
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
                                      title={
                                        order.emailStatus?.lastSentAt
                                          ? `Last sent: ${formatDateTimeDDMMYYYY(order.emailStatus.lastSentAt)} (${recCount} recipients)`
                                          : `Email ${eb.label}`
                                      }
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

                          {/* Date */}
                          {isColVisible('date') && (
                            <td className={`${densityStyles.td} text-center text-slate-500 dark:text-slate-400 font-mono`}>
                              {formatDateDDMMYYYY(order.createdAt)}
                            </td>
                          )}

                          {/* Action Buttons (commented out)
                          {isColVisible('actions') && (
                            <td className={`${densityStyles.td} text-center`}>
                              <div className="flex items-center justify-center gap-1.5">
                                // Details (GET /purchase-orders/{id})
                                <button
                                  type="button"
                                  onClick={() => handleViewOrderDetails(order)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 border border-blue-200/60 dark:border-blue-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                  title="View Complete Order Details & Audit History"
                                >
                                  <FiEye size={12} />
                                  <span>Details</span>
                                </button>

                                // Tally-style PO PDF (GET /purchase-orders/{id}/pdf)
                                <button
                                  type="button"
                                  onClick={() => handleDownloadPoPdf(order)}
                                  disabled={downloadingPdfId === order._id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 border border-indigo-200/60 dark:border-indigo-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                                  title="Preview Tally-style Purchase Order PDF in New Tab (GET /pdf)"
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
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 border border-emerald-200/60 dark:border-emerald-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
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
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-violet-600 dark:text-violet-400 bg-violet-50 hover:bg-violet-100 dark:bg-violet-500/10 dark:hover:bg-violet-500/20 border border-violet-200/60 dark:border-violet-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                    title={invoiceMeta ? 'Update Existing PO Invoice (PUT /invoice)' : 'Upload PO Invoice (POST /invoice)'}
                                  >
                                    {invoiceMeta ? <FiEdit2 size={12} /> : <FiUploadCloud size={12} />}
                                    <span>{invoiceMeta ? 'Edit Inv' : 'Bill'}</span>
                                  </button>
                                )}

                                // Status Transitions
                                {isPending && (canApproveOrders || canRejectOrders) && (
                                  <>
                                    // Approve (PATCH /purchase-orders/{id}/approve)
                                    {canApproveOrders && (
                                      <button
                                        type="button"
                                        onClick={() => handleApproveOrder(order)}
                                        disabled={actionLoadingId === order._id}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 border border-emerald-200/60 dark:border-emerald-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                                        title="Approve Purchase Order (PATCH /approve)"
                                      >
                                        {actionLoadingId === order._id ? (
                                          <FiLoader className="text-xs animate-spin" />
                                        ) : (
                                          <FiCheck size={12} />
                                        )}
                                        <span>Approve</span>
                                      </button>
                                    )}

                                    // Reject (PATCH /purchase-orders/{id}/reject)
                                    {canRejectOrders && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenRejectModal(order)}
                                        disabled={actionLoadingId === order._id}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200/60 dark:border-rose-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                                        title="Reject Purchase Order with Reason (PATCH /reject)"
                                      >
                                        <FiX size={12} />
                                        <span>Reject</span>
                                      </button>
                                    )}
                                  </>
                                )}

                                {canDispatchOrders && isDispatchable && (
                                  // Dispatch (PATCH /purchase-orders/{id}/dispatch)
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDispatchModal(order)}
                                    disabled={actionLoadingId === order._id}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-500/10 dark:hover:bg-cyan-500/20 border border-cyan-200/60 dark:border-cyan-500/20 rounded-xl transition-all cursor-pointer shadow-xs hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                                    title="Dispatch Purchase Order (PATCH /dispatch)"
                                  >
                                    <FiTruck size={12} />
                                    <span>Dispatch</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                          */}
                        </tr>
                      );
                    };

                    if (groupBy !== 'none') {
                      if (currentGroups.length === 0) {
                        return (
                          <tr>
                            <td
                              colSpan={visibleColCount}
                              className="p-16 text-center text-slate-500 dark:text-slate-400"
                            >
                              <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
                                <FiShoppingCart className="text-2xl" />
                              </div>
                              <h3 className="text-base font-bold text-slate-800 dark:text-white">
                                No matching purchase orders
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                                {searchTerm || statusFilter !== 'all'
                                  ? 'No purchase orders matched your search or status criteria.'
                                  : 'No purchase orders have been created yet.'}
                              </p>
                            </td>
                          </tr>
                        );
                      }

                      return currentGroups.map((group) => {
                        const isCollapsed = collapsedGroups.has(group.key);
                        const GroupIcon = group.icon;
                        const groupOrderIds = group.orders.map((o) => o._id);
                        const allGroupSelected =
                          groupOrderIds.length > 0 && groupOrderIds.every((id) => selectedOrderIds.has(id));
                        const someGroupSelected =
                          groupOrderIds.some((id) => selectedOrderIds.has(id)) && !allGroupSelected;

                        return (
                          <Fragment key={group.key}>
                            {/* Group Header Row: Single column with all metadata */}
                            <tr
                              onClick={() => toggleGroupCollapse(group.key)}
                              className="bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/70 dark:hover:bg-slate-750 transition-colors border-y-2 border-slate-300/80 dark:border-white/10 cursor-pointer select-none"
                            >
                              <td colSpan={visibleColCount} className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  {/* Left: Checkbox + Chevron + Icon/Avatar + Title + Subtitle + Orders Badge */}
                                  <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                                    {isBulkMode && (
                                      <div onClick={(e) => e.stopPropagation()} className="flex items-center">
                                        <input
                                          type="checkbox"
                                          checked={allGroupSelected}
                                          ref={(el) => {
                                            if (el) el.indeterminate = someGroupSelected;
                                          }}
                                          onChange={() => toggleSelectGroupOrders(group.orders)}
                                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                          title="Select all orders in this group"
                                        />
                                      </div>
                                    )}

                                    <div className="p-1 rounded-lg hover:bg-slate-200/80 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors shrink-0">
                                      {isCollapsed ? (
                                        <FiChevronRight className="text-base text-slate-500" />
                                      ) : (
                                        <FiChevronDown className="text-base text-blue-600 dark:text-blue-400" />
                                      )}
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
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                                          {group.title}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 whitespace-nowrap shrink-0">
                                          {group.orders.length} {group.orders.length === 1 ? 'order' : 'orders'}
                                        </span>
                                      </div>
                                      {group.subtitle && (
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                          {group.subtitle}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Right: Items + Total Amount + Status breakdown chips */}
                                  <div className="flex items-center gap-2.5 flex-wrap ml-auto">
                                    <span
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-white/10 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                                      title={`${group.totalUnits} items across ${group.orders.length} orders`}
                                    >
                                      <FiBox className="text-blue-500 text-[10px]" />
                                      <span>{group.totalUnits} items</span>
                                    </span>

                                    <span
                                      className="px-2.5 py-1 rounded-lg text-xs font-mono font-black bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 whitespace-nowrap"
                                      title={`Total Procurement Value: ₹${group.totalAmount.toLocaleString('en-IN')}`}
                                    >
                                      ₹{group.totalAmount.toLocaleString('en-IN')}
                                    </span>

                                    <div className="flex items-center gap-1.5 flex-wrap border-l border-slate-300/60 dark:border-white/10 pl-2">
                                      {group.statusCounts.PENDING > 0 && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 whitespace-nowrap">
                                          {group.statusCounts.PENDING} Pending
                                        </span>
                                      )}
                                      {group.statusCounts.APPROVED > 0 && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 whitespace-nowrap">
                                          {group.statusCounts.APPROVED} Approved
                                        </span>
                                      )}
                                      {group.statusCounts.BILLED > 0 && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20 whitespace-nowrap">
                                          {group.statusCounts.BILLED} Billed
                                        </span>
                                      )}
                                      {group.statusCounts.DISPATCHED > 0 && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 whitespace-nowrap">
                                          {group.statusCounts.DISPATCHED} Dispatched
                                        </span>
                                      )}
                                      {group.statusCounts.REJECTED > 0 && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 whitespace-nowrap">
                                          {group.statusCounts.REJECTED} Rejected
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>

                            {/* Group Orders Rows */}
                            {!isCollapsed &&
                              group.orders.map((order, orderIdx) => renderOrderRow(order, orderIdx, orderIdx + 1))}
                          </Fragment>
                        );
                      });
                    }

                    if (currentOrders.length === 0) {
                      return (
                        <tr>
                          <td
                            colSpan={visibleColCount}
                            className="p-16 text-center text-slate-500 dark:text-slate-400"
                          >
                            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
                              <FiShoppingCart className="text-2xl" />
                            </div>
                            <h3 className="text-base font-bold text-slate-800 dark:text-white">
                              No matching purchase orders
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                              {searchTerm || statusFilter !== 'all'
                                ? 'No purchase orders matched your search or status criteria.'
                                : 'No purchase orders have been created yet.'}
                            </p>
                            {canCreateOrders && !searchTerm && statusFilter === 'all' && (
                              <button
                                type="button"
                                onClick={handleOpenCreateModal}
                                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer hover:bg-blue-700"
                              >
                                <FiPlus />
                                <span>Create First PO</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    }

                    return currentOrders.map((order, idx) =>
                      renderOrderRow(order, idx, (currentPage - 1) * itemsPerPage + idx + 1)
                    );
                  })()}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {filteredOrders.length > 0 && (
              <div className="p-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 bg-slate-50/50 dark:bg-white/2">
                {groupBy !== 'none' ? (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Showing groups <span className="font-bold text-slate-800 dark:text-white">{(currentPage - 1) * groupsPerPage + 1}</span> to{' '}
                    <span className="font-bold text-slate-800 dark:text-white">
                      {Math.min(currentPage * groupsPerPage, groupedData.length)}
                    </span>{' '}
                    of <span className="font-bold text-slate-800 dark:text-white">{groupedData.length}</span>{' '}
                    {groupBy === 'company'
                      ? groupedData.length === 1
                        ? 'company'
                        : 'companies'
                      : groupBy === 'firm'
                        ? groupedData.length === 1
                          ? 'firm'
                          : 'firms'
                        : groupedData.length === 1
                          ? 'user'
                          : 'users'}{' '}
                    (<span className="font-bold text-slate-800 dark:text-white">{filteredOrders.length}</span> total orders)
                  </span>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Showing <span className="font-bold text-slate-800 dark:text-white">{(currentPage - 1) * itemsPerPage + 1}</span> to{' '}
                    <span className="font-bold text-slate-800 dark:text-white">
                      {Math.min(currentPage * itemsPerPage, filteredOrders.length)}
                    </span>{' '}
                    of <span className="font-bold text-slate-800 dark:text-white">{filteredOrders.length}</span> orders
                  </span>
                )}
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
                        className={`w-7 h-7 flex items-center justify-center rounded-xl text-xs font-bold cursor-pointer ${currentPage === num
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

      {/* =========================================================================
          SLIDE-OVER DETAIL DRAWER: ORDER DETAILS & COMPLETE AUDIT LOG (GET /purchase-orders/{id})
         ========================================================================= */}
      {selectedOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10000] overflow-hidden">
            {/* Backdrop Blur Overlay */}
            <div
              className={`fixed inset-0 dark:bg-slate-950/60 backdrop-blur-md transition-opacity duration-300 ease-in-out ${isDrawerClosing ? 'opacity-0' : 'opacity-100 animate-in fade-in duration-300'
                }`}
              onClick={handleCloseDetailsDrawer}
            />

            {/* Slide-Over Drawer Container (Pinned to Right) */}
            <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-6 md:pl-10 pointer-events-none">
              <div
                className={`w-screen max-w-full sm:max-w-2xl md:max-w-3xl bg-white/40 dark:bg-slate-950/25 border-l border-slate-200/80 dark:border-white/10 shadow-2xl flex flex-col h-full pointer-events-auto transition-transform duration-300 ease-in-out z-10 ${isDrawerClosing ? 'translate-x-full' : 'translate-x-0 animate-in slide-in-from-right duration-300'
                  }`}
              >
                {/* 1. Sticky Drawer Header */}
                <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-blue-600/70 via-indigo-600/60 to-purple-600/60 dark:from-blue-600/80 dark:via-indigo-600/70 dark:to-purple-600/70 backdrop-blur-md shrink-0">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-xl bg-blue-600 text-white shadow-sm flex items-center justify-center shrink-0">
                        <FiPackage size={17} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm sm:text-base font-bold text-white font-mono truncate tracking-tight">
                            {selectedOrder.poNumber || selectedOrder.orderNumber || 'Purchase Order'}
                          </h3>
                          <CopyButton text={selectedOrder.poNumber || selectedOrder.orderNumber || selectedOrder._id} size={10} className="text-blue-100/80 hover:text-white" />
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

                    {/* Header Actions: Quick Order Stepping + Close */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      {selectedOrderIndex >= 0 && (
                        <div className="flex items-center gap-1 bg-black/20 backdrop-blur-md border border-white/15 rounded-lg px-2 py-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={handlePrevOrder}
                            disabled={!canGoPrevOrder}
                            title="Previous Order (Left Arrow)"
                            className="p-0.5 rounded text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <FiChevronLeft size={14} />
                          </button>
                          <span className="font-mono text-[10px] font-semibold text-white select-none px-1">
                            {selectedOrderIndex + 1} / {filteredOrders.length}
                          </span>
                          <button
                            type="button"
                            onClick={handleNextOrder}
                            disabled={!canGoNextOrder}
                            title="Next Order (Right Arrow)"
                            className="p-0.5 rounded text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <FiChevronRight size={14} />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleCloseDetailsDrawer}
                        title="Close drawer (Esc)"
                        className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        <FiX size={18} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* 2. Scrollable Body Content */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-7 custom-scrollbar space-y-4 sm:space-y-5">
                  {/* Order Overview Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs">
                    {/* Trading Company */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Trading Company</span>
                      <div className="flex items-center gap-2">
                        {selectedOrder.companyId?.logo ? (
                          <img
                            src={selectedOrder.companyId.logo}
                            alt={selectedOrder.companyId?.name || 'Company'}
                            className="w-8 h-8 rounded-lg object-contain bg-white dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-white/10 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                            <FiBriefcase className="text-sm" />
                          </div>
                        )}
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white text-sm block">
                            {selectedOrder.companyId?.name || 'Company Entity'}
                          </span>
                          {selectedOrder.companyId?.code && (
                            <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400 font-bold">
                              Code: {selectedOrder.companyId.code}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Purchasing Firm */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Purchasing Firm</span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            {selectedOrder.firmId?.firmName || 'Retailer Firm'}
                          </span>
                          {selectedOrder.firmId?.firmCode && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300">
                              {selectedOrder.firmId.firmCode}
                            </span>
                          )}
                        </div>
                        {selectedOrder.firmId?.contactPerson && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 flex items-center gap-1.5">
                            <FiUser className="text-[10px] text-slate-400" />
                            <span>{selectedOrder.firmId.contactPerson}</span>
                            {selectedOrder.firmId.phone && (
                              <a href={`tel:${selectedOrder.firmId.phone}`} className="font-mono text-blue-600 dark:text-blue-400 hover:underline">
                                ({selectedOrder.firmId.phone})
                              </a>
                            )}
                          </p>
                        )}
                        {(selectedOrder.firmId?.address || selectedOrder.firmId?.city) && (
                          <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                            <FiMapPin className="text-[10px] text-rose-500 shrink-0" />
                            <span>
                              {[selectedOrder.firmId.address, selectedOrder.firmId.city, selectedOrder.firmId.state].filter(Boolean).join(', ')}
                            </span>
                          </p>
                        )}
                        {selectedOrder.firmId?.gstin && (
                          <div className="flex items-center gap-1 mt-1 text-[10px] font-mono text-amber-600 dark:text-amber-400 font-bold">
                            <span>GSTIN: {selectedOrder.firmId.gstin}</span>
                            <CopyButton text={selectedOrder.firmId.gstin} />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Sales Executive */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Sales Executive</span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white text-xs">
                            {selectedOrder.salesExecutiveId
                              ? `${selectedOrder.salesExecutiveId.firstName || ''} ${selectedOrder.salesExecutiveId.lastName || ''}`.trim() ||
                              selectedOrder.salesExecutiveId.name
                              : 'Self / System Generated'}
                          </span>
                          {selectedOrder.salesExecutiveId?.employeeCode && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400">
                              {selectedOrder.salesExecutiveId.employeeCode}
                            </span>
                          )}
                        </div>
                        {selectedOrder.salesExecutiveId?.email && (
                          <a href={`mailto:${selectedOrder.salesExecutiveId.email}`} className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline block mt-0.5">
                            {selectedOrder.salesExecutiveId.email}
                          </a>
                        )}
                        {selectedOrder.salesExecutiveId?.phone && (
                          <a href={`tel:${selectedOrder.salesExecutiveId.phone}`} className="text-[10px] font-mono text-slate-500 dark:text-slate-400 block">
                            {selectedOrder.salesExecutiveId.phone}
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Current Status & Approval Audit */}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Current Lifecycle Status</span>
                      <div>
                        {(() => {
                          const badge = getStatusBadge(selectedOrder.status);
                          const BadgeIcon = badge.icon;
                          return (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${badge.className}`}
                            >
                              <BadgeIcon className="text-[11px]" />
                              <span>{badge.label}</span>
                            </span>
                          );
                        })()}
                        {selectedOrder.approvedBy && (
                          <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="text-slate-400">Approved By: </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {selectedOrder.approvedBy.firstName || ''} {selectedOrder.approvedBy.lastName || ''}
                            </span>
                            {selectedOrder.approvedAt && (
                              <span className="block text-[10px] font-mono text-slate-400">
                                {formatDateTimeDDMMYYYY(selectedOrder.approvedAt)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Brand & State / Region */}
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

                  {/* Billing Invoice Card */}
                  {(() => {
                    const invMeta = getOrderInvoiceMeta(selectedOrder);
                    const canEditInv =
                      canManageInvoices && ['APPROVED', 'BILLED', 'DISPATCHED'].includes((selectedOrder.status || '').toUpperCase());
                    if (!invMeta && !canEditInv) return null;
                    return (
                      <div className="p-4 rounded-2xl bg-violet-500/5 dark:bg-violet-500/10 border border-violet-500/20 text-xs mb-5">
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

                  {/* Notification Email Status Card */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs mb-5">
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
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">Sent Timestamp</span>
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {selectedOrder.emailStatus?.lastSentAt
                            ? formatDateTimeDDMMYYYY(selectedOrder.emailStatus.lastSentAt)
                            : 'Not Dispatched Yet'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">Message ID</span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate block max-w-full" title={selectedOrder.emailStatus?.messageId}>
                          {selectedOrder.emailStatus?.messageId || '-'}
                        </span>
                      </div>
                    </div>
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

                  {/* Order Notes / Rejection Reason */}
                  {selectedOrder.notes && (
                    <div className="mb-5 p-4 rounded-2xl bg-gradient-to-r from-amber-100/95 via-amber-50/95 to-yellow-50/90 dark:from-amber-500/25 dark:via-amber-500/15 dark:to-yellow-500/10 border-2 border-amber-400/80 dark:border-amber-400/50 border-l-[6px] border-l-amber-500 shadow-md shadow-amber-500/15">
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
                    <div className="mb-5 p-4 rounded-2xl bg-gradient-to-r from-amber-100/95 via-amber-50/95 to-yellow-50/90 dark:from-amber-500/25 dark:via-amber-500/15 dark:to-yellow-500/10 border-2 border-amber-400/80 dark:border-amber-400/50 border-l-[6px] border-l-amber-500 shadow-md shadow-amber-500/15 space-y-2.5">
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

                  {selectedOrder.rejectionReason && (
                    <div className="mb-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs">
                      <span className="font-bold text-rose-700 dark:text-rose-300 block mb-0.5 flex items-center gap-1.5">
                        <FiXCircle /> Rejection Reason:
                      </span>
                      <p className="text-slate-700 dark:text-slate-200 italic">"{selectedOrder.rejectionReason}"</p>
                    </div>
                  )}

                  {(selectedOrder.cancellationReason || selectedOrder.cancelledAt || selectedOrder.cancelledBy) && (
                    <div className="mb-4 p-3.5 rounded-2xl bg-slate-500/10 border border-slate-500/20 text-xs space-y-1">
                      <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <FiXCircle /> Cancelled Details:
                      </span>
                      {selectedOrder.cancellationReason && (
                        <p className="text-slate-700 dark:text-slate-200 italic">"{selectedOrder.cancellationReason}"</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {selectedOrder.cancelledBy && (
                          <span>
                            By:{' '}
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              {typeof selectedOrder.cancelledBy === 'object'
                                ? (selectedOrder.cancelledBy.fullName ||
                                    `${selectedOrder.cancelledBy.firstName || ''} ${selectedOrder.cancelledBy.lastName || ''}`.trim() ||
                                    selectedOrder.cancelledBy.email)
                                : selectedOrder.cancelledBy}
                            </span>
                          </span>
                        )}
                        {selectedOrder.cancelledAt && (
                          <span className="font-mono">{formatDateTimeDDMMYYYY(selectedOrder.cancelledAt)}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Workflow Stage & SLA */}
                  {selectedOrder.workflow && (selectedOrder.workflow.currentStageName || selectedOrder.workflow.currentStageKey) && (
                    <div className="mb-4 p-4 rounded-2xl bg-blue-500/5 border border-blue-500/20 text-xs space-y-2.5">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <h4 className="font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                          <FiLayers /> Workflow Stage
                        </h4>
                        {selectedOrder.workflow.currentAssignedRole && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                            {String(selectedOrder.workflow.currentAssignedRole).replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {selectedOrder.workflow.currentStageName || selectedOrder.workflow.currentStageKey}
                        </span>
                        {selectedOrder.workflow.slaDueAt && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            SLA Due: {formatDateTimeDDMMYYYY(selectedOrder.workflow.slaDueAt)}
                          </span>
                        )}
                      </div>
                      {Array.isArray(selectedOrder.workflow.stageHistory) && selectedOrder.workflow.stageHistory.length > 0 && (
                        <div className="pt-2 border-t border-blue-500/15 space-y-1.5">
                          {selectedOrder.workflow.stageHistory.map((sh, idx) => (
                            <div key={sh._id || idx} className="flex flex-wrap items-start justify-between gap-2 text-[11px]">
                              <div className="text-slate-600 dark:text-slate-300">
                                <span className="font-bold text-slate-800 dark:text-slate-100">{sh.action}</span>
                                {sh.stageName ? ` • ${sh.stageName}` : ''}
                                {sh.actedByName ? ` — ${sh.actedByName}` : ''}
                                {sh.remarks && (
                                  <span className="block text-slate-500 dark:text-slate-400 italic">{sh.remarks}</span>
                                )}
                              </div>
                              {sh.actedAt && (
                                <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                  {formatDateTimeDDMMYYYY(sh.actedAt)}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actor Summary */}
                  {selectedOrder.actorSummary && Object.values(selectedOrder.actorSummary).some(Boolean) && (
                    <div className="mb-4 p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                        <FiUser className="text-blue-500" /> Action Summary
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        {[
                          { key: 'createdBy', label: 'Created By' },
                          { key: 'approvedBy', label: 'Approved By' },
                          { key: 'rejectedBy', label: 'Rejected By' },
                          { key: 'billedBy', label: 'Billed By' },
                          { key: 'invoiceUploadedBy', label: 'Invoice Uploaded By' },
                          { key: 'dispatchedBy', label: 'Dispatched By' },
                          { key: 'modifiedBy', label: 'Modified By' },
                          { key: 'cancelledBy', label: 'Cancelled By' }
                        ]
                          .filter(({ key }) => selectedOrder.actorSummary[key])
                          .map(({ key, label }) => {
                            const actor = selectedOrder.actorSummary[key];
                            const actorName =
                              actor.fullName ||
                              actor.name ||
                              `${actor.firstName || ''} ${actor.lastName || ''}`.trim() ||
                              actor.email ||
                              '-';
                            return (
                              <div
                                key={key}
                                className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-white/10"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    {label}
                                  </span>
                                  {actor.role && (
                                    <span className="text-[9px] font-semibold text-slate-400">
                                      {String(actor.role).replace(/_/g, ' ')}
                                    </span>
                                  )}
                                </div>
                                <p className="font-bold text-slate-900 dark:text-white mt-0.5 truncate">{actorName}</p>
                                {actor.at && (
                                  <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                                    {formatDateTimeDDMMYYYY(actor.at)}
                                  </p>
                                )}
                                {actor.detail && (
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 italic mt-0.5 truncate" title={actor.detail}>
                                    {actor.detail}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* Line Items Snapshot */}
                  <div className="space-y-2 mb-5">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <FiFileText /> Item Snapshots ({Array.isArray(selectedOrder.items) ? selectedOrder.items.length : 0})
                    </h4>
                    <div className="border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-100 dark:bg-white/5 border-b border-slate-200 dark:border-white/10 text-[10px] font-bold uppercase text-slate-500">
                          <tr>
                            <th className="p-2.5">Product & SKU</th>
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
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-semibold font-sans">
                                          <FiLayers className="text-[9px]" />
                                          {item.variantNameSnapshot}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 font-mono text-[10px] text-blue-600 dark:text-blue-400">
                                      <span>{item.skuSnapshot || item.productId?.sku || '-'}</span>
                                      {item.variantId && (
                                        <span className="text-slate-400 text-[9px]">
                                          • Var: {typeof item.variantId === 'string' ? item.variantId.slice(-6) : item.variantId?._id?.slice(-6) || '-'}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold">{item.quantity}</td>
                                <td className="p-2.5 text-right font-mono">
                                  ₹{(item.unitPrice || 0).toLocaleString('en-IN')}
                                </td>
                                <td className="p-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                                  ₹{(item.totalPrice != null ? item.totalPrice : ((item.quantity || 0) * (item.unitPrice || 0))).toLocaleString('en-IN')}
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

                  {/* Total Order Amount */}
                  <div className="p-4 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 mb-5 space-y-1.5">
                    {selectedOrder.subtotal != null && selectedOrder.subtotal !== (selectedOrder.totalAmount || selectedOrder.totalValue) && (
                      <div className="flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase text-[10px]">Subtotal</span>
                        <span className="font-mono font-bold">₹{Number(selectedOrder.subtotal).toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-1 border-t border-slate-200/60 dark:border-white/5">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                        Total Order Amount
                      </span>
                      <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                        ₹{(selectedOrder.totalAmount || selectedOrder.totalValue || selectedOrder.subtotal || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Status History & Complete Audit Log */}
                  <div className="mb-5 p-4 rounded-2xl bg-slate-50/70 dark:bg-white/2 border border-slate-200/80 dark:border-white/10 space-y-3">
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
                            <div key={hIdx} className="relative">
                              <span
                                className={`absolute -left-6 top-0.5 w-4 h-4 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 ${badge.dot}`}
                              />
                              <div className="text-xs">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.2 rounded-full font-bold uppercase text-[9px] border ${badge.className}`}
                                  >
                                    <BadgeIcon className="text-[10px]" />
                                    {st}
                                  </span>
                                  <span className="text-[11px] text-slate-400 font-mono">
                                    {formatDateTimeDDMMYYYY(historyItem.createdAt || historyItem.timestamp || historyItem.date)}
                                  </span>
                                </div>
                                {changer && (
                                  <p className="text-slate-600 dark:text-slate-300 mt-1">
                                    Action by:{' '}
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      {changerName}
                                    </span>
                                    {changerRole && (
                                      <span className="ml-1 text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-400">
                                        {changerRole}
                                      </span>
                                    )}
                                    {changerEmail && changerEmail !== changerName && (
                                      <span className="text-[10px] text-slate-400 ml-1">
                                        ({changerEmail})
                                      </span>
                                    )}
                                  </p>
                                )}
                                {historyItem.reason && (
                                  <p className="text-slate-700 dark:text-slate-300 mt-0.5">
                                    <span className="font-semibold text-slate-500">Reason: </span>
                                    <span className="italic font-medium">"{historyItem.reason}"</span>
                                  </p>
                                )}
                                {historyItem.notes && (
                                  <p className="text-slate-500 dark:text-slate-400 mt-0.5 italic">
                                    Note: "{historyItem.notes}"
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 space-y-1.5 py-1">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span>Order initiated: {formatDateTimeDDMMYYYY(selectedOrder.createdAt)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-500" />
                          <span>Current Lifecycle Stage: <strong>{selectedOrder.status || 'PENDING'}</strong></span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Sticky Action Footer */}
                <div className="shrink-0 p-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/95 dark:bg-slate-950/90 backdrop-blur-md space-y-2.5">
                  {/* Row 1: Document & Management Tools */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPoPdf(selectedOrder)}
                      disabled={downloadingPdfId === (selectedOrder._id || selectedOrder.id)}
                      className="px-3 py-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-bold text-xs flex items-center gap-1.5 border border-indigo-500/20 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                      title="Preview Tally-style Purchase Order PDF in New Tab"
                    >
                      {downloadingPdfId === (selectedOrder._id || selectedOrder.id) ? (
                        <FiLoader className="text-xs animate-spin" />
                      ) : (
                        <FiFileText size={13} />
                      )}
                      <span>{downloadingPdfId === (selectedOrder._id || selectedOrder.id) ? 'Opening PDF...' : 'Preview PDF'}</span>
                    </button>

                    {hasAttachedInvoice(selectedOrder) && (
                      <button
                        type="button"
                        onClick={() => handleDownloadInvoiceFile(selectedOrder)}
                        disabled={downloadingInvoiceId === (selectedOrder._id || selectedOrder.id)}
                        className="px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 border border-emerald-500/20 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                        title="Preview or Download Attached PO Invoice File"
                      >
                        {downloadingInvoiceId === (selectedOrder._id || selectedOrder.id) ? (
                          <FiLoader className="text-xs animate-spin" />
                        ) : (
                          <FiDownload size={13} />
                        )}
                        <span>{downloadingInvoiceId === (selectedOrder._id || selectedOrder.id) ? 'Opening Invoice...' : 'View Invoice'}</span>
                      </button>
                    )}

                    {((selectedOrder.status === 'PENDING' && (canModifyOrders || user?._id === (selectedOrder.createdBy?._id || selectedOrder.createdBy) || user?._id === (selectedOrder.salesExecutiveId?._id || selectedOrder.salesExecutiveId))) ||
                      (selectedOrder.status === 'APPROVED' && canModifyApprovedOrders)) && (
                      <button
                        type="button"
                        onClick={() => handleOpenModifyModal(selectedOrder)}
                        className="px-3 py-2 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-bold text-xs flex items-center gap-1.5 border border-indigo-500/20 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <FiEdit2 size={13} />
                        <span>Modify PO</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setBillingToolsOrder(selectedOrder)}
                      className="px-3 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 font-bold text-xs flex items-center gap-1.5 border border-cyan-500/20 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <FiFileText size={13} />
                      <span>Billing Notes{isAdmin ? ' & Assign' : ''}</span>
                    </button>

                    {((selectedOrder.status === 'PENDING' && (canChangePoCompany || user?._id === (selectedOrder.createdBy?._id || selectedOrder.createdBy))) ||
                      (selectedOrder.status === 'APPROVED' && !hasAttachedInvoice(selectedOrder) && canChangePoCompany)) && (
                      <button
                        type="button"
                        onClick={() => handleOpenSwitchCompanyModal(selectedOrder)}
                        className="px-3 py-2 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center gap-1.5 border border-blue-500/20 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <FiEdit2 size={13} />
                        <span>Switch Company</span>
                      </button>
                    )}
                  </div>

                  {/* Row 2: Close & Primary Lifecycle Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 dark:border-white/10">
                    <button
                      type="button"
                      onClick={handleCloseDetailsDrawer}
                      className="px-3.5 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                    >
                      Close Drawer
                    </button>

                    {(isAdmin || canApproveOrders || canRejectOrders || canManageInvoices || canDispatchOrders || canModifyApprovedOrders) && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(selectedOrder)}
                            className="px-3.5 py-2 rounded-xl bg-rose-600/10 hover:bg-rose-600 text-rose-600 hover:text-white font-bold text-xs flex items-center gap-1.5 border border-rose-500/30 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <FiTrash2 size={13} />
                            <span>Delete PO</span>
                          </button>
                        )}
                        {((selectedOrder.status === 'PENDING' && (canRejectOrders || canModifyApprovedOrders || user?._id === (selectedOrder.createdBy?._id || selectedOrder.createdBy))) ||
                          (selectedOrder.status === 'APPROVED' && !hasAttachedInvoice(selectedOrder) && canModifyApprovedOrders)) && (
                          <button
                            type="button"
                            onClick={() => handleOpenCancelModal(selectedOrder)}
                            className="px-3.5 py-2 rounded-xl bg-slate-200/70 hover:bg-rose-500/15 text-slate-700 hover:text-rose-600 dark:bg-white/10 dark:text-slate-300 dark:hover:text-rose-400 font-bold text-xs flex items-center gap-1.5 border border-slate-300/60 dark:border-white/10 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <FiXCircle size={13} />
                            <span>Cancel PO</span>
                          </button>
                        )}

                        {selectedOrder.status === 'PENDING' && (
                          <>
                            {canRejectOrders && (
                              <button
                                type="button"
                                onClick={() => {
                                  const ord = selectedOrder;
                                  handleOpenRejectModal(ord);
                                }}
                                className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center gap-1.5 border border-rose-500/20 cursor-pointer transition-colors whitespace-nowrap"
                              >
                                <FiX size={13} />
                                <span>Reject PO</span>
                              </button>
                            )}
                            {canApproveOrders && (
                              <button
                                type="button"
                                onClick={() => handleApproveOrder(selectedOrder)}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer transition-colors whitespace-nowrap"
                              >
                                <FiCheck size={13} />
                                <span>Approve PO</span>
                              </button>
                            )}
                          </>
                        )}

                        {canManageInvoices && ['APPROVED', 'BILLED', 'DISPATCHED'].includes((selectedOrder.status || '').toUpperCase()) && (
                          <button
                            type="button"
                            onClick={() => setInvoiceModalOrder(selectedOrder)}
                            className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-violet-600/20 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            {hasAttachedInvoice(selectedOrder) ? <FiEdit2 size={13} /> : <FiUploadCloud size={13} />}
                            <span>{hasAttachedInvoice(selectedOrder) ? 'Update Invoice' : 'Upload Invoice'}</span>
                          </button>
                        )}

                        {canDispatchOrders && (selectedOrder.status === 'APPROVED' || selectedOrder.status === 'BILLED') && (
                          <button
                            type="button"
                            onClick={() => {
                              const ord = selectedOrder;
                              handleOpenDispatchModal(ord);
                            }}
                            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-cyan-600/20 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <FiTruck size={13} />
                            <span>Dispatch Order</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =========================================================================
          MODAL 2: CREATE PURCHASE ORDER (POST /purchase-orders)
         ========================================================================= */}
      {isCreateModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 dark:bg-slate-950/50 backdrop-blur-lg animate-fade-in"
              onClick={() => !createSubmitting && setIsCreateModalOpen(false)}
            />
            <div className="relative bg-white/40 dark:bg-slate-950/25 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 z-10">
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-blue-600/60 via-indigo-600/50 to-purple-600/50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20 shrink-0">
                    <FiPlus size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Create Purchase Order
                    </h3>
                    <p className="text-[11px] font-mono text-blue-100 dark:text-blue-200 mt-0.5">
                      POST /purchase-orders with structured line items.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleFillSample}
                    className="px-2.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white border border-white/20 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                    title="Load sample festival delivery PO payload"
                  >
                    <span>⚡ Load Sample</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    disabled={createSubmitting}
                    className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                  >
                    <FiX size={18} />
                  </button>
                </div>
              </div>

              {/* Form Content */}
              <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
                {createError && (
                  <div className="p-3.5 mb-4 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-2">
                    <FiAlertCircle className="shrink-0" />
                    <span>{createError}</span>
                  </div>
                )}

                <form onSubmit={handleCreateOrderSubmit} className="space-y-4">
                  {/* Company & Firm selection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                          Trading Company <span className="text-rose-500">*</span>
                        </label>
                        {createForm.companyId && (
                          <span className="text-[10px] font-mono text-slate-400 truncate max-w-[120px]">
                            ID: {createForm.companyId}
                          </span>
                        )}
                      </div>
                      <CustomDropdown
                        value={createForm.companyId}
                        onChange={(val) => setCreateForm((prev) => ({ ...prev, companyId: val }))}
                        disabled={createSubmitting || loadingEntities}
                        defaultLabel="Select Trading Company"
                        options={[
                          { value: '', label: 'Select Trading Company' },
                          ...companiesList.map((c) => ({
                            value: c._id,
                            label: `${c.name} ${c.code ? `(${c.code})` : ''}`
                          }))
                        ]}
                        statusColor="!px-3.5 !py-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Or paste custom companyId..."
                        value={createForm.companyId}
                        onChange={(e) => setCreateForm((prev) => ({ ...prev, companyId: e.target.value }))}
                        disabled={createSubmitting}
                        className="w-full mt-1.5 px-3 py-1.5 bg-slate-100/50 dark:bg-white/2 border border-slate-200/60 dark:border-white/5 rounded-lg text-xs font-mono text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                          Purchasing Firm <span className="text-rose-500">*</span>
                        </label>
                        {createForm.firmId && (
                          <span className="text-[10px] font-mono text-slate-400 truncate max-w-[120px]">
                            ID: {createForm.firmId}
                          </span>
                        )}
                      </div>
                      <CustomDropdown
                        value={createForm.firmId}
                        onChange={(val) => setCreateForm((prev) => ({ ...prev, firmId: val }))}
                        disabled={createSubmitting || loadingEntities}
                        defaultLabel="Select Purchasing Firm"
                        options={[
                          { value: '', label: 'Select Purchasing Firm' },
                          ...firmsList.map((f) => ({
                            value: f._id,
                            label: `${f.firmName} ${f.city ? `(${f.city})` : ''}`
                          }))
                        ]}
                        statusColor="!px-3.5 !py-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Or paste custom firmId..."
                        value={createForm.firmId}
                        onChange={(e) => setCreateForm((prev) => ({ ...prev, firmId: e.target.value }))}
                        disabled={createSubmitting}
                        className="w-full mt-1.5 px-3 py-1.5 bg-slate-100/50 dark:bg-white/2 border border-slate-200/60 dark:border-white/5 rounded-lg text-xs font-mono text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500/30"
                      />
                    </div>
                  </div>

                  {/* Line Items Section */}
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        Line Items ({createForm.items.length}) <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleAddItemRow}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        <FiPlus size={13} />
                        <span>Add Product</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {createForm.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-2xl flex flex-col sm:flex-row items-center gap-3"
                        >
                          {/* Product Selector / Custom ProductId Input */}
                          <div className="flex-1 w-full space-y-1">
                            <CustomDropdown
                              value={item.productId}
                              onChange={(val) => handleItemChange(idx, 'productId', val)}
                              disabled={createSubmitting}
                              defaultLabel="Select Catalog Product"
                              options={[
                                { value: '', label: 'Select Catalog Product' },
                                ...productsList.map((p) => ({
                                  value: p._id,
                                  label: `${p.name} ${p.sku ? `[${p.sku}]` : ''} - ₹${p.defaultPrice || p.price || 0}`
                                }))
                              ]}
                              statusColor="!px-3 !py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white"
                            />

                            {/* Variant Dropdown if chosen product has variants */}
                            {(() => {
                              const prod = productsList.find((p) => p._id === item.productId);
                              if (prod?.variants?.length > 0) {
                                return (
                                  <div className="pt-0.5">
                                    <CustomDropdown
                                      value={item.variantId || ''}
                                      onChange={(val) => handleItemChange(idx, 'variantId', val)}
                                      disabled={createSubmitting}
                                      defaultLabel="Select Variant"
                                      options={[
                                        { value: '', label: 'No Specific Variant (Base Product)' },
                                        ...prod.variants.map((v) => ({
                                          value: v._id,
                                          label: `${v.name} ${v.sku ? `[${v.sku}]` : ''} - ₹${v.price ?? prod.price ?? 0}`
                                        }))
                                      ]}
                                      statusColor="!px-2.5 !py-1.5 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-500/20 rounded-lg text-xs text-indigo-900 dark:text-indigo-200"
                                    />
                                  </div>
                                );
                              }
                              return null;
                            })()}

                            <input
                              type="text"
                              placeholder="Or enter productId..."
                              value={item.productId}
                              onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                              disabled={createSubmitting}
                              className="w-full px-2.5 py-1 bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-white/5 rounded-lg text-[11px] font-mono text-slate-700 dark:text-slate-300"
                            />
                          </div>

                          {/* Quantity */}
                          <div className="w-full sm:w-24">
                            <label className="text-[10px] text-slate-400 font-bold block mb-0.5 sm:hidden">Qty</label>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                              disabled={createSubmitting}
                              placeholder="Qty"
                              className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-center font-mono font-bold text-slate-900 dark:text-white"
                            />
                          </div>

                          {/* Unit Price */}
                          <div className="w-full sm:w-28">
                            <label className="text-[10px] text-slate-400 font-bold block mb-0.5 sm:hidden">Unit ₹</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unitPrice}
                              onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                              disabled={createSubmitting}
                              placeholder="Unit ₹"
                              className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-right font-mono text-slate-900 dark:text-white"
                            />
                          </div>

                          {/* Subtotal */}
                          <div className="w-full sm:w-28 text-right font-mono font-bold text-xs text-slate-900 dark:text-white">
                            ₹{((item.quantity || 0) * (item.unitPrice || 0)).toLocaleString('en-IN')}
                          </div>

                          {/* Remove Row */}
                          {createForm.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItemRow(idx)}
                              disabled={createSubmitting}
                              className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
                              title="Remove product"
                            >
                              <FiTrash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                      Order Remarks / Delivery Notes
                    </label>
                    <textarea
                      rows={2}
                      value={createForm.notes}
                      onChange={(e) => setCreateForm((prev) => ({ ...prev, notes: e.target.value }))}
                      disabled={createSubmitting}
                      placeholder="e.g. Urgent festival delivery requested..."
                      className="w-full px-3.5 py-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 resize-none"
                    />
                  </div>

                  {/* Total Calculation */}
                  <div className="flex justify-between items-center p-3.5 rounded-2xl bg-blue-500/5 dark:bg-blue-500/10 border border-blue-500/20">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Estimated Order Booking:
                    </span>
                    <span className="text-base font-black font-mono text-blue-600 dark:text-blue-400">
                      ₹{estimatedCreateTotal.toLocaleString('en-IN')}
                    </span>
                  </div>

                  {/* Buttons */}
                  <div className="flex gap-3 pt-3 border-t border-slate-200/80 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsCreateModalOpen(false)}
                      disabled={createSubmitting}
                      className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={createSubmitting}
                      className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-all shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {createSubmitting && <FiLoader className="animate-spin text-xs" />}
                      <span>{createSubmitting ? 'Creating...' : 'Submit Purchase Order'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =========================================================================
          MODAL 3: REJECT PURCHASE ORDER (PATCH /purchase-orders/{id}/reject)
         ========================================================================= */}
      {rejectModalOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 dark:bg-slate-950/50 backdrop-blur-lg animate-fade-in"
              onClick={() => !rejectSubmitting && setRejectModalOrder(null)}
            />
            <div className="relative bg-white/40 dark:bg-slate-950/25 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 z-10">
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-rose-600/60 via-red-600/50 to-rose-700/50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-rose-600 text-white shadow-md shadow-rose-500/20 shrink-0">
                    <FiXCircle size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Reject Purchase Order
                    </h3>
                    <p className="text-[11px] text-rose-100 dark:text-rose-200 mt-0.5">
                      Mandatory reason required (PATCH /reject).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRejectModalOrder(null)}
                  disabled={rejectSubmitting}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                {rejectError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold">
                    {rejectError}
                  </div>
                )}

                <form onSubmit={handleConfirmReject} className="space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Please provide a detailed justification for rejecting order{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {rejectModalOrder.poNumber || rejectModalOrder.orderNumber || rejectModalOrder._id}
                    </strong>
                    .
                  </p>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                      Rejection Reason <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      disabled={rejectSubmitting}
                      placeholder="e.g. Insufficient credit limit, item unavailable in requested quantity..."
                      className="w-full px-3.5 py-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/30 resize-none"
                    />
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setRejectModalOrder(null)}
                      disabled={rejectSubmitting}
                      className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={rejectSubmitting}
                      className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-rose-600/25 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {rejectSubmitting && <FiLoader className="animate-spin text-xs" />}
                      <span>{rejectSubmitting ? 'Rejecting...' : 'Confirm Reject'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =========================================================================
          MODAL 4: DISPATCH PURCHASE ORDER (PATCH /purchase-orders/{id}/dispatch)
         ========================================================================= */}
      {dispatchModalOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 dark:bg-slate-950/60 backdrop-blur-lg animate-fade-in"
              onClick={() => !dispatchSubmitting && setDispatchModalOrder(null)}
            />
            <div className="relative bg-white/40 dark:bg-slate-950/25 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 z-10">
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-cyan-600/60 via-blue-600/50 to-indigo-600/50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-cyan-600 text-white shadow-md shadow-cyan-500/20 shrink-0">
                    <FiTruck size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Dispatch Purchase Order
                    </h3>
                    <p className="text-[11px] text-cyan-100 dark:text-cyan-200 mt-0.5">
                      Advance status from APPROVED to DISPATCHED.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDispatchModalOrder(null)}
                  disabled={dispatchSubmitting}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <form onSubmit={handleConfirmDispatch} className="space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Confirm shipment and dispatch of Purchase Order{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {dispatchModalOrder.poNumber || dispatchModalOrder.orderNumber || dispatchModalOrder._id}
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
                      placeholder="e.g. Courier tracking #TRK99241 via BlueDart Logistics..."
                      className="w-full px-3.5 py-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30 resize-none"
                    />
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setDispatchModalOrder(null)}
                      disabled={dispatchSubmitting}
                      className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={dispatchSubmitting}
                      className="flex-1 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-cyan-600/25 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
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
      {/* ================= BULK ACTION BAR ================= */}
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
            ...(canApproveOrders || canRejectOrders
              ? [
                  {
                    label: `Select Pending (${stats.pending})`,
                    onClick: selectAllPendingOrders
                  }
                ]
              : []),
            ...(canDispatchOrders
              ? [
                  {
                    label: `Select Approved (${stats.approved})`,
                    onClick: selectAllApprovedOrders
                  }
                ]
              : []),
            {
              label: 'Select Page',
              onClick: selectAllPageOrders
            }
          ]}
          actions={[
            ...(canApproveOrders
              ? [
                  {
                    label: 'Approve Selected',
                    icon: FiCheckCircle,
                    variant: 'primary',
                    onClick: () => {
                      if (selectedOrderIds.size === 0) return;
                      setBulkApproveRemarks('');
                      setBulkActionModal('approve');
                    }
                  }
                ]
              : []),
            ...(canDispatchOrders
              ? [
                  {
                    label: 'Dispatch Selected',
                    icon: FiTruck,
                    variant: 'success',
                    onClick: () => {
                      if (selectedOrderIds.size === 0) return;
                      setBulkActionModal('dispatch');
                    }
                  }
                ]
              : []),
            ...(canRejectOrders
              ? [
                  {
                    label: 'Reject Selected',
                    icon: FiXCircle,
                    variant: 'danger',
                    onClick: () => {
                      if (selectedOrderIds.size === 0) return;
                      setBulkRejectReason('');
                      setBulkActionModal('reject');
                    }
                  }
                ]
              : []),
            ...(isAdmin
              ? [
                  {
                    label: 'Move to Deleted',
                    icon: FiTrash2,
                    variant: 'danger',
                    onClick: executeBulkSoftDelete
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

      {/* ================= BATCH PROGRESS TRACKER ================= */}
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

      {/* ================= BULK APPROVE REMARKS MODAL ================= */}
      {bulkActionModal === 'approve' &&
        createPortal(
          <div className="fixed inset-0 z-[10002] flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in">
            <div className="bg-white/40 dark:bg-slate-950/25 border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-blue-600/60 via-indigo-600/50 to-purple-600/50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20 shrink-0">
                    <FiCheckCircle size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Bulk Approve Orders</h3>
                    <p className="text-[11px] text-blue-100 dark:text-blue-200 mt-0.5 font-mono">
                      {selectedOrderIds.size} order(s) selected
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkActionModal(null)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  You are about to approve <span className="font-bold font-mono text-blue-600">{selectedOrderIds.size}</span> selected order(s).
                  Only orders in PENDING status will be updated to APPROVED.
                </p>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Approval Notes / Remarks (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={bulkApproveRemarks}
                    onChange={(e) => setBulkApproveRemarks(e.target.value)}
                    placeholder="e.g. Bulk approved by procurement director."
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBulkActionModal(null)}
                    className="flex-1 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={executeBulkApprove}
                    className="flex-1 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
                  >
                    Confirm Approval
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ================= BULK DISPATCH MODAL ================= */}
      {bulkActionModal === 'dispatch' &&
        createPortal(
          <div className="fixed inset-0 z-[10002] flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in">
            <div className="bg-white/40 dark:bg-slate-950/25 border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-emerald-600/60 via-teal-600/50 to-cyan-600/50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-500/20 shrink-0">
                    <FiTruck size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Bulk Dispatch Orders</h3>
                    <p className="text-[11px] text-emerald-100 dark:text-emerald-200 mt-0.5 font-mono">
                      {selectedOrderIds.size} order(s) selected
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkActionModal(null)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Only orders in <span className="font-bold text-blue-500">APPROVED</span> status will be moved to <span className="font-bold text-emerald-500">DISPATCHED</span>.
                </p>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Logistics Carrier Partner
                    </label>
                    <input
                      type="text"
                      value={bulkDispatchData.carrier}
                      onChange={(e) => setBulkDispatchData((p) => ({ ...p, carrier: e.target.value }))}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Tracking Number Prefix
                    </label>
                    <input
                      type="text"
                      value={bulkDispatchData.trackingPrefix}
                      onChange={(e) => setBulkDispatchData((p) => ({ ...p, trackingPrefix: e.target.value }))}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Dispatch Notes
                    </label>
                    <input
                      type="text"
                      value={bulkDispatchData.notes}
                      onChange={(e) => setBulkDispatchData((p) => ({ ...p, notes: e.target.value }))}
                      placeholder="e.g. Dispatched from main warehouse"
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBulkActionModal(null)}
                    className="flex-1 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={executeBulkDispatch}
                    className="flex-1 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
                  >
                    Confirm Dispatch
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ================= BULK REJECT MODAL ================= */}
      {bulkActionModal === 'reject' &&
        createPortal(
          <div className="fixed inset-0 z-[10002] flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in">
            <div className="bg-white/40 dark:bg-slate-950/25 border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-rose-600/60 via-red-600/50 to-rose-700/50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-rose-600 text-white shadow-md shadow-rose-500/20 shrink-0">
                    <FiXCircle size={20} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Bulk Reject Orders</h3>
                    <p className="text-[11px] text-rose-100 dark:text-rose-200 mt-0.5 font-mono">
                      {selectedOrderIds.size} order(s) selected
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkActionModal(null)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  You are about to reject <span className="font-bold font-mono text-rose-600">{selectedOrderIds.size}</span> selected order(s). This is an irreversible status change.
                </p>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mandatory Rejection Reason *
                  </label>
                  <textarea
                    rows={3}
                    value={bulkRejectReason}
                    onChange={(e) => setBulkRejectReason(e.target.value)}
                    placeholder="State clear operational reason (e.g. inventory shortage, pricing issue)..."
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBulkActionModal(null)}
                    className="flex-1 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={executeBulkReject}
                    className="flex-1 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
                  >
                    Confirm Rejection
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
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
          fetchOrders?.(true);
        }}
      />

      {/* Modify Purchase Order Modal (PATCH /purchase-orders/{id}) */}
      {modifyOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4 dark:bg-black/60 backdrop-blur-lg">
            <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white/60 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Modify Purchase Order
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                    {modifyOrder.poNumber || modifyOrder._id} • Status: {modifyOrder.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModifyOrder(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                >
                  <FiX />
                </button>
              </div>

              <form onSubmit={handleConfirmModifyOrder} className="flex-1 overflow-y-auto p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Billing Company
                  </label>
                  <CustomDropdown
                    value={modifyForm.companyId}
                    onChange={(val) => setModifyForm((prev) => ({ ...prev, companyId: val }))}
                    options={companyCodes.map((c) => ({
                      value: c._id || c.id,
                      label: `${c.name} (${c.code || c.companyCode})`
                    }))}
                    placeholder="Keep current billing company..."
                    statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Line Items ({modifyForm.items.length})
                    </label>
                    <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                      Est. Total: ₹{modifyForm.items.reduce((sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {modifyForm.items.map((it, idx) => (
                      <div
                        key={`${it.productId}-${it.variantId || idx}`}
                        className="p-3 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-5 min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {it.productNameSnapshot}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono truncate">
                            {it.variantName ? `${it.variantName} • ` : ''}{it.skuSnapshot || it.productId}
                          </p>
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">Qty</label>
                          <input
                            type="number"
                            min="1"
                            value={it.quantity}
                            onChange={(e) => handleUpdateModifyItem(idx, 'quantity', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">Unit Price (₹)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={it.unitPrice}
                            onChange={(e) => handleUpdateModifyItem(idx, 'unitPrice', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end pt-3 sm:pt-0">
                          <button
                            type="button"
                            onClick={() => handleRemoveModifyItem(idx)}
                            disabled={modifyForm.items.length <= 1}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer"
                            title="Remove item"
                          >
                            <FiTrash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={modifyForm.notes}
                    onChange={(e) => setModifyForm((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder="Optional PO notes..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Modification Reason
                  </label>
                  <textarea
                    rows={2}
                    value={modifyForm.reason}
                    onChange={(e) => setModifyForm((prev) => ({ ...prev, reason: e.target.value }))}
                    placeholder="Explain why this PO is being modified (recorded in history)..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setModifyOrder(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modifySubmitting || modifyForm.items.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 cursor-pointer disabled:opacity-50"
                  >
                    {modifySubmitting && <FiLoader className="animate-spin" />}
                    <span>{modifySubmitting ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Switch Billing Company Modal (PATCH /purchase-orders/{id}/company) */}
      {switchCompanyOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4 dark:bg-black/60 backdrop-blur-lg">
            <div className="w-full max-w-md rounded-3xl bg-white/60 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Switch Billing Company
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    PO: {switchCompanyOrder.poNumber || switchCompanyOrder._id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSwitchCompanyOrder(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                >
                  <FiX />
                </button>
              </div>
              <form onSubmit={handleConfirmSwitchCompany} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Target Company <span className="text-rose-500">*</span>
                  </label>
                  {loadingCompanyCodes ? (
                    <div className="p-3 text-xs text-slate-500 flex items-center gap-2">
                      <FiLoader className="animate-spin text-blue-500" /> Loading company codes...
                    </div>
                  ) : (
                    <CustomDropdown
                      value={switchCompanyForm.companyId}
                      onChange={(val) => setSwitchCompanyForm((prev) => ({ ...prev, companyId: val }))}
                      options={companyCodes.map((c) => ({
                        value: c._id || c.id,
                        label: `${c.name} (${c.code || c.companyCode})`
                      }))}
                      placeholder="Select billing company..."
                      statusColor="!py-2.5 !px-3.5 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Reason (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={switchCompanyForm.reason}
                    onChange={(e) => setSwitchCompanyForm((prev) => ({ ...prev, reason: e.target.value }))}
                    placeholder="e.g., Stock available in Whatnot warehouse; switching for this PO"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSwitchCompanyOrder(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={switchCompanySubmitting || loadingCompanyCodes || !switchCompanyForm.companyId}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    {switchCompanySubmitting && <FiLoader className="animate-spin" />}
                    <span>{switchCompanySubmitting ? 'Switching...' : 'Switch Company'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Cancel Purchase Order Modal (POST /purchase-orders/{id}/cancel) */}
      {cancelOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4 dark:bg-black/60 backdrop-blur-lg">
            <div className="w-full max-w-md rounded-3xl bg-white/40 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Cancel Purchase Order
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    PO: {cancelOrder.poNumber || cancelOrder._id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCancelOrder(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                >
                  <FiX />
                </button>
              </div>
              <form onSubmit={handleConfirmCancelOrder} className="p-5 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Cancelling this order will record the cancellation reason and notify the relevant teams.
                </p>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Cancellation Reason
                  </label>
                  <textarea
                    rows={3}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g., Dealer requested order cancellation"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCancelOrder(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Keep PO
                  </button>
                  <button
                    type="submit"
                    disabled={cancelSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    {cancelSubmitting && <FiLoader className="animate-spin" />}
                    <span>{cancelSubmitting ? 'Cancelling...' : 'Confirm Cancel'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default PurchaseOrders;
