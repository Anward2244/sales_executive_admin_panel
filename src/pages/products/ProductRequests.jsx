import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  FiInbox,
  FiSearch,
  FiRefreshCw,
  FiPlus,
  FiSend,
  FiClock,
  FiCheckCircle,
  FiXCircle,
  FiEye,
  FiUser,
  FiMail,
  FiPhone,
  FiTag,
  FiMessageSquare,
  FiChevronLeft,
  FiChevronRight,
  FiX,
  FiLoader,
  FiPackage,
  FiAlertCircle,
  FiArrowLeft,
  FiHash
} from 'react-icons/fi';
import {
  getProductRequestsApi,
  getMyProductRequestsApi,
  getProductRequestByIdApi,
  createProductRequestApi,
  sendProductRequestMessageApi,
  updateProductRequestStatusApi,
  getProductsApi
} from '@/api/axios';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useDisplayPreferences } from '@/utils/displayPreferences';
import { formatDateTimeDDMMYYYY, formatDateDDMMYYYY } from '@/utils/dateUtils';
import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import CustomDropdown from '@/components/ui/CustomDropdown';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import CopyButton from '@/components/ui/CopyButton';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_REVIEW', label: 'In Review' },
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'UNAVAILABLE', label: 'Unavailable' }
];

const SOURCE_OPTIONS = [
  { value: 'CATALOG_SEARCH', label: 'Catalog Search' },
  { value: 'PO_SEARCH', label: 'PO Search' },
  { value: 'MANUAL', label: 'Manual Request' }
];

const getStatusStyle = (status = '') => {
  const s = String(status).toUpperCase();
  if (s === 'AVAILABLE') {
    return {
      label: 'Available',
      badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20',
      icon: FiCheckCircle
    };
  }
  if (s === 'UNAVAILABLE') {
    return {
      label: 'Unavailable',
      badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20',
      icon: FiXCircle
    };
  }
  if (s === 'IN_REVIEW') {
    return {
      label: 'In Review',
      badge: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20',
      icon: FiEye
    };
  }
  return {
    label: 'Pending',
    badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20',
    icon: FiClock
  };
};

const formatRelativeTime = (dateInput) => {
  if (!dateInput) return '';
  const now = new Date();
  const date = new Date(dateInput);
  const diffMs = now - date;
  if (diffMs < 0) return 'Just now';
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);
  if (diffSec < 45) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDateDDMMYYYY(dateInput);
};

const getRequesterName = (req) => {
  const rb = req?.requestedBy;
  if (!rb) return 'Unknown User';
  if (typeof rb === 'string') return rb;
  const full = `${rb.firstName || ''} ${rb.lastName || ''}`.trim();
  return full || rb.email || 'Unknown User';
};

const ProductRequests = () => {
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const { preferences: displayPrefs } = useDisplayPreferences();

  const roleLower = String(user?.role || '').toLowerCase();
  const isAdmin = !user?.role || roleLower === 'admin';
  const canManageRequests = isAdmin || Boolean(hasPermission?.('MANAGE_PRODUCT_REQUESTS'));

  // Tabs: 'all' (admin/procurement) | 'my'
  const [activeTab, setActiveTab] = useState(canManageRequests ? 'all' : 'my');

  // List state
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const limit = displayPrefs?.rowsPerPage || 20;
  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false
  });

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Selected request / detail state
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Message reply state
  const [replyMessage, setReplyMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  // Status update state (admin/procurement)
  const [statusForm, setStatusForm] = useState({
    status: 'PENDING',
    adminReply: '',
    matchedProductId: ''
  });
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState([]);

  // Create Request Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    searchQuery: '',
    brand: '',
    requestedQty: '',
    source: 'CATALOG_SEARCH',
    notes: ''
  });

  const syncStatusFormFromRequest = useCallback((req) => {
    if (!req) return;
    setStatusForm({
      status: String(req.status || 'PENDING').toUpperCase(),
      adminReply: req.adminReply || '',
      matchedProductId:
        typeof req.matchedProductId === 'object' && req.matchedProductId
          ? (req.matchedProductId._id || req.matchedProductId.id || '')
          : (req.matchedProductId || '')
    });
  }, []);

  // Fetch list (GET /product-requests or GET /product-requests/my)
  const fetchRequests = useCallback(
    async (pageToLoad = page, isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const params = { page: pageToLoad, limit };
        if (statusFilter !== 'ALL') params.status = statusFilter;
        if (searchQuery.trim()) params.search = searchQuery.trim();

        const res = activeTab === 'my'
          ? await getMyProductRequestsApi(params)
          : await getProductRequestsApi(params);

        const body = res?.data || {};
        const list = Array.isArray(body.data)
          ? body.data
          : Array.isArray(body)
            ? body
            : [];

        setRequests(list);
        setMeta(
          body.meta || {
            total: list.length,
            page: pageToLoad,
            limit,
            totalPages: 1,
            hasNextPage: false,
            hasPrevPage: false
          }
        );

        if (list.length > 0) {
          setSelectedId((prev) => {
            const exists = prev && list.some((r) => (r._id || r.id) === prev);
            return exists ? prev : (list[0]._id || list[0].id);
          });
        } else {
          setSelectedId(null);
          setSelectedDetail(null);
        }
      } catch (err) {
        console.error('Failed to load product requests:', err);
        setError(err.response?.data?.message || err.message || 'Failed to load product requests.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeTab, page, limit, statusFilter, searchQuery]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRequests(page);
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchRequests, page]);

  // Fetch detail (GET /product-requests/{id})
  const fetchDetail = useCallback(
    async (id) => {
      if (!id) {
        setSelectedDetail(null);
        return;
      }
      setDetailLoading(true);
      try {
        const res = await getProductRequestByIdApi(id);
        const detail = res?.data?.data || res?.data || null;
        setSelectedDetail(detail);
        syncStatusFormFromRequest(detail);
      } catch (err) {
        console.error('Failed to fetch product request details:', err);
        const fallback = requests.find((r) => (r._id || r.id) === id) || null;
        setSelectedDetail(fallback);
        syncStatusFormFromRequest(fallback);
      } finally {
        setDetailLoading(false);
      }
    },
    [requests, syncStatusFormFromRequest]
  );

  useEffect(() => {
    if (selectedId) {
      fetchDetail(selectedId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // Load products catalog once for matchedProductId selector
  useEffect(() => {
    if (!canManageRequests) return;
    getProductsApi({ limit: 200 })
      .then((res) => {
        const list = Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data)
            ? res.data
            : [];
        setCatalogProducts(list);
      })
      .catch(() => {});
  }, [canManageRequests]);

  const productOptions = useMemo(() => {
    const opts = [{ value: '', label: 'None (No matched product)' }];
    catalogProducts.forEach((p) => {
      const id = p._id || p.id;
      if (!id) return;
      const label = p.sku ? `${p.name} (${p.sku})` : (p.name || id);
      opts.push({ value: id, label });
    });
    return opts;
  }, [catalogProducts]);

  // Local stats summary from loaded page
  const stats = useMemo(() => {
    const counts = { total: meta.total || requests.length, PENDING: 0, IN_REVIEW: 0, AVAILABLE: 0, UNAVAILABLE: 0 };
    requests.forEach((r) => {
      const s = String(r.status || 'PENDING').toUpperCase();
      if (counts[s] !== undefined) counts[s] += 1;
    });
    return counts;
  }, [requests, meta.total]);

  // Client-side filter safety net if backend ignores search/status query params
  const displayedRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'ALL' && String(r.status || 'PENDING').toUpperCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const hay = [
        r.searchQuery,
        r.normalizedQuery,
        r.brand,
        r.source,
        getRequesterName(r),
        r.requestedBy?.email
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [requests, statusFilter, searchQuery]);

  // Handle send message (POST /product-requests/{id}/messages)
  const handleSendMessage = async (e) => {
    e.preventDefault();
    const id = selectedDetail?._id || selectedDetail?.id || selectedId;
    const text = replyMessage.trim();
    if (!id || !text) return;

    setSendingMessage(true);
    try {
      const res = await sendProductRequestMessageApi(id, text);
      const updated = res?.data?.data;
      setReplyMessage('');
      if (updated && Array.isArray(updated.messages)) {
        setSelectedDetail(updated);
        setRequests((prev) =>
          prev.map((r) => ((r._id || r.id) === id ? { ...r, ...updated } : r))
        );
      } else {
        await fetchDetail(id);
      }
      toast.success(res?.data?.message || 'Message sent successfully.');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to send message.');
    } finally {
      setSendingMessage(false);
    }
  };

  // Handle status update (PATCH /product-requests/{id}/status)
  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    const id = selectedDetail?._id || selectedDetail?.id || selectedId;
    if (!id) return;

    setUpdatingStatus(true);
    try {
      const payload = {
        status: statusForm.status,
        ...(statusForm.adminReply.trim() ? { adminReply: statusForm.adminReply.trim() } : {}),
        ...(statusForm.matchedProductId.trim() ? { matchedProductId: statusForm.matchedProductId.trim() } : {})
      };
      const res = await updateProductRequestStatusApi(id, payload);
      const updated = res?.data?.data;
      if (updated && (updated._id || updated.id)) {
        setSelectedDetail(updated);
        setRequests((prev) =>
          prev.map((r) => ((r._id || r.id) === id ? { ...r, ...updated } : r))
        );
        syncStatusFormFromRequest(updated);
      } else {
        await fetchDetail(id);
      }
      toast.success(res?.data?.message || 'Product request status updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Handle create request (POST /product-requests)
  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!createForm.searchQuery.trim()) {
      toast.error('Please enter the product name or search query.');
      return;
    }

    setCreating(true);
    try {
      const payload = {
        searchQuery: createForm.searchQuery.trim(),
        ...(createForm.brand.trim() ? { brand: createForm.brand.trim() } : {}),
        ...(createForm.requestedQty ? { requestedQty: Number(createForm.requestedQty) } : {}),
        ...(createForm.notes.trim() ? { notes: createForm.notes.trim() } : {}),
        source: createForm.source || 'CATALOG_SEARCH'
      };
      const res = await createProductRequestApi(payload);
      toast.success(res?.data?.message || 'Product availability request submitted.');
      setIsCreateModalOpen(false);
      setCreateForm({
        searchQuery: '',
        brand: '',
        requestedQty: '',
        source: 'CATALOG_SEARCH',
        notes: ''
      });
      setPage(1);
      await fetchRequests(1, true);
      const createdId = res?.data?.data?._id || res?.data?.data?.id;
      if (createdId) {
        setSelectedId(createdId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to submit product request.');
    } finally {
      setCreating(false);
    }
  };

  const tabItems = useMemo(() => {
    const items = [];
    if (canManageRequests) {
      items.push({ id: 'all', label: 'All Requests' });
    }
    items.push({ id: 'my', label: 'My Requests' });
    return items;
  }, [canManageRequests]);

  const activeRequest = selectedDetail || displayedRequests.find((r) => (r._id || r.id) === selectedId) || null;
  const activeStatus = getStatusStyle(activeRequest?.status);
  const ActiveStatusIcon = activeStatus.icon;
  const messages = Array.isArray(activeRequest?.messages) ? activeRequest.messages : [];

  return (
    <div className="min-h-full pb-12 space-y-5">
      <PageHeader
        title="Product Requests"
        icon={FiInbox}
        description="Track unavailable product searches, review demand, reply to sales executives, and update availability status."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchRequests(page, true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiRefreshCw className={`text-sm ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/25 transition-all cursor-pointer"
            >
              <FiPlus className="text-sm" />
              <span>Request Product</span>
            </button>
          </div>
        }
      />

      {/* Tabs + Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {tabItems.length > 1 && (
          <SegmentedTabs
            tabs={tabItems}
            activeTab={activeTab}
            onChange={(val) => {
              setActiveTab(val);
              setPage(1);
              setMobileDetailOpen(false);
            }}
          />
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1 lg:max-w-3xl">
          {[
            { label: 'Total', value: stats.total, cls: 'text-slate-900 dark:text-white' },
            { label: 'Pending', value: stats.PENDING, cls: 'text-amber-600 dark:text-amber-400' },
            { label: 'In Review', value: stats.IN_REVIEW, cls: 'text-blue-600 dark:text-blue-400' },
            { label: 'Available', value: stats.AVAILABLE, cls: 'text-emerald-600 dark:text-emerald-400' },
            { label: 'Unavailable', value: stats.UNAVAILABLE, cls: 'text-rose-600 dark:text-rose-400' }
          ].map((stat) => (
            <div
              key={stat.label}
              className="px-3.5 py-2.5 rounded-2xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{stat.label}</p>
              <p className={`text-lg font-black ${stat.cls}`}>{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Filters Toolbar */}
      <Card className="!p-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by product query, brand, requester name, or email..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
          <div className="w-full sm:w-48 shrink-0">
            <CustomDropdown
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                ...STATUS_OPTIONS
              ]}
              statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
            />
          </div>
        </div>
      </Card>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <FiAlertCircle className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Master-Detail Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List Pane */}
        <div className={`lg:col-span-5 space-y-3 ${mobileDetailOpen ? 'hidden lg:block' : 'block'}`}>
          <Card className="!p-0 overflow-hidden">
            {loading ? (
              <div className="p-10 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                <FiLoader className="text-xl animate-spin text-blue-500" />
                <span>Loading product requests...</span>
              </div>
            ) : displayedRequests.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <FiInbox className="mx-auto text-3xl text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No product requests found</p>
                <p className="text-xs text-slate-500">
                  {activeTab === 'my'
                    ? 'You have not submitted any product availability requests yet.'
                    : 'No unavailable product requests match your current filters.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-white/5 max-h-[680px] overflow-y-auto">
                {displayedRequests.map((req) => {
                  const id = req._id || req.id;
                  const isSelected = id === selectedId;
                  const st = getStatusStyle(req.status);
                  const StIcon = st.icon;
                  const msgCount = Array.isArray(req.messages) ? req.messages.length : 0;

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedId(id);
                        setMobileDetailOpen(true);
                      }}
                      className={`w-full text-left p-4 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-500/10 border-l-4 border-l-blue-600'
                          : 'hover:bg-slate-50 dark:hover:bg-white/[0.03] border-l-4 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <p className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                          {req.searchQuery || 'Untitled Request'}
                        </p>
                        <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${st.badge}`}>
                          <StIcon className="text-[10px]" />
                          {st.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mb-2">
                        {req.brand && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                            <FiTag className="text-[9px]" /> {req.brand}
                          </span>
                        )}
                        {req.source && (
                          <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 text-[10px] font-semibold">
                            {req.source.replace(/_/g, ' ')}
                          </span>
                        )}
                        {typeof req.searchCount === 'number' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-bold">
                            <FiHash className="text-[9px]" /> {req.searchCount} searches
                          </span>
                        )}
                        {msgCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-400 text-[10px] font-semibold">
                            <FiMessageSquare className="text-[9px]" /> {msgCount}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate flex items-center gap-1">
                          <FiUser className="text-[10px] shrink-0" />
                          {getRequesterName(req)}
                        </span>
                        <span className="shrink-0 ml-2">
                          {formatRelativeTime(req.lastSearchedAt || req.updatedAt || req.createdAt)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            {meta.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/5 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!meta.hasPrevPage && page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <FiChevronLeft />
                  </button>
                  <button
                    type="button"
                    disabled={!meta.hasNextPage && page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <FiChevronRight />
                  </button>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right Detail Pane */}
        <div className={`lg:col-span-7 space-y-4 ${mobileDetailOpen ? 'block' : 'hidden lg:block'}`}>
          {!activeRequest ? (
            <Card className="!p-12 text-center">
              <FiPackage className="mx-auto text-4xl text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Select a product request</p>
              <p className="text-xs text-slate-500 mt-1">
                Choose a request from the list to view requester details, update availability status, or send messages.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {/* Mobile Back Button */}
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="lg:hidden inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 cursor-pointer"
              >
                <FiArrowLeft /> Back to list
              </button>

              {/* Request Details Card */}
              <Card className="!p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-black text-slate-900 dark:text-white break-words">
                        {activeRequest.searchQuery}
                      </h2>
                      <CopyButton text={activeRequest.searchQuery} label="Copy search query" />
                    </div>
                    {activeRequest.normalizedQuery && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Normalized: <span className="font-mono">{activeRequest.normalizedQuery}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {detailLoading && <FiLoader className="text-sm animate-spin text-blue-500" />}
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${activeStatus.badge}`}>
                      <ActiveStatusIcon className="text-xs" />
                      {activeStatus.label}
                    </span>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Brand</p>
                    <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeRequest.brand || '—'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Source</p>
                    <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeRequest.source ? activeRequest.source.replace(/_/g, ' ') : '—'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Search Count</p>
                    <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeRequest.searchCount ?? 1}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Last Searched</p>
                    <p className="text-[11px] font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeRequest.lastSearchedAt
                        ? formatDateTimeDDMMYYYY(activeRequest.lastSearchedAt)
                        : '—'}
                    </p>
                  </div>
                </div>

                {(activeRequest.requestedQty || activeRequest.notes || activeRequest.adminReply) && (
                  <div className="space-y-2">
                    {activeRequest.requestedQty && (
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-bold">Requested Qty:</span> {activeRequest.requestedQty}
                      </p>
                    )}
                    {activeRequest.notes && (
                      <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-bold text-amber-700 dark:text-amber-400">Notes: </span>
                        {activeRequest.notes}
                      </div>
                    )}
                    {activeRequest.adminReply && (
                      <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">Admin Reply: </span>
                        {activeRequest.adminReply}
                      </div>
                    )}
                  </div>
                )}

                {/* Requester Info */}
                {activeRequest.requestedBy && typeof activeRequest.requestedBy === 'object' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-black text-xs shrink-0">
                        {getRequesterName(activeRequest).charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {getRequesterName(activeRequest)}
                          </span>
                          {activeRequest.requestedBy.role && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px] font-bold">
                              {activeRequest.requestedBy.role.replace(/_/g, ' ')}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 mt-0.5 text-[11px] text-slate-500">
                          {activeRequest.requestedBy.email && (
                            <span className="inline-flex items-center gap-1">
                              <FiMail className="text-[10px]" /> {activeRequest.requestedBy.email}
                            </span>
                          )}
                          {activeRequest.requestedBy.phone && (
                            <span className="inline-flex items-center gap-1">
                              <FiPhone className="text-[10px]" /> {activeRequest.requestedBy.phone}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      Created {formatDateTimeDDMMYYYY(activeRequest.createdAt)}
                    </span>
                  </div>
                )}
              </Card>

              {/* Admin Status Update Card (PATCH /product-requests/{id}/status) */}
              {canManageRequests && (
                <Card className="!p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-3">
                    Update Request Status
                  </h3>
                  <form onSubmit={handleUpdateStatus} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Status
                        </label>
                        <CustomDropdown
                          value={statusForm.status}
                          onChange={(val) => setStatusForm((prev) => ({ ...prev, status: val }))}
                          options={STATUS_OPTIONS}
                          statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Matched Product (Optional)
                        </label>
                        <CustomDropdown
                          value={statusForm.matchedProductId}
                          onChange={(val) => setStatusForm((prev) => ({ ...prev, matchedProductId: val }))}
                          options={productOptions}
                          searchable
                          placeholder="Link a catalog product..."
                          statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Admin Reply (Notifies Sales Executive)
                      </label>
                      <textarea
                        rows={2}
                        value={statusForm.adminReply}
                        onChange={(e) => setStatusForm((prev) => ({ ...prev, adminReply: e.target.value }))}
                        placeholder="e.g., Added to catalog — now available for ordering."
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={updatingStatus}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
                      >
                        {updatingStatus ? <FiLoader className="animate-spin" /> : <FiCheckCircle />}
                        <span>{updatingStatus ? 'Updating...' : 'Save Status & Notify'}</span>
                      </button>
                    </div>
                  </form>
                </Card>
              )}

              {/* Messages Thread Card (POST /product-requests/{id}/messages) */}
              <Card className="!p-5 flex flex-col">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-3 flex items-center gap-2">
                  <FiMessageSquare className="text-blue-500" />
                  Conversation ({messages.length})
                </h3>

                <div className="space-y-3 max-h-72 overflow-y-auto pr-1 mb-4">
                  {messages.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-white/10 rounded-2xl">
                      No messages yet. Start a conversation about this product request.
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const isSelf =
                        (user?._id || user?.id) &&
                        String(msg.senderId) === String(user._id || user.id);
                      return (
                        <div
                          key={msg._id || idx}
                          className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                              isSelf
                                ? 'bg-blue-600 text-white rounded-br-sm'
                                : 'bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                            }`}
                          >
                            <div className={`flex items-center gap-2 mb-1 text-[10px] font-bold ${isSelf ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                              <span>{msg.senderName || 'User'}</span>
                              {msg.senderRole && (
                                <span className="opacity-75">• {msg.senderRole.replace(/_/g, ' ')}</span>
                              )}
                            </div>
                            <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                          </div>
                          {msg.createdAt && (
                            <span className="text-[10px] text-slate-400 mt-1 px-1">
                              {formatDateTimeDDMMYYYY(msg.createdAt)}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyMessage}
                    onChange={(e) => setReplyMessage(e.target.value)}
                    placeholder="Type a message (e.g., Stock is arriving Friday)..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <button
                    type="submit"
                    disabled={sendingMessage || !replyMessage.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer disabled:opacity-50"
                  >
                    {sendingMessage ? <FiLoader className="animate-spin" /> : <FiSend />}
                    <span>Send</span>
                  </button>
                </form>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* Create Product Request Modal (POST /product-requests) */}
      {isCreateModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 dark:bg-black/60 backdrop-blur-lg">
            <div className="w-full max-w-lg rounded-3xl bg-white/60 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    New Product Request
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Report an unavailable product search or request stock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                >
                  <FiX />
                </button>
              </div>

              <form onSubmit={handleCreateRequest} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Product Name / Search Query <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.searchQuery}
                    onChange={(e) => setCreateForm((p) => ({ ...p, searchQuery: e.target.value }))}
                    placeholder="e.g., Sony WH-1000XM5 Headphones"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Brand
                    </label>
                    <input
                      type="text"
                      value={createForm.brand}
                      onChange={(e) => setCreateForm((p) => ({ ...p, brand: e.target.value }))}
                      placeholder="e.g., Sony"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Requested Quantity
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={createForm.requestedQty}
                      onChange={(e) => setCreateForm((p) => ({ ...p, requestedQty: e.target.value }))}
                      placeholder="e.g., 25"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Source
                  </label>
                  <CustomDropdown
                    value={createForm.source}
                    onChange={(val) => setCreateForm((p) => ({ ...p, source: val }))}
                    options={SOURCE_OPTIONS}
                    statusColor="!py-2.5 !px-3.5 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={createForm.notes}
                    onChange={(e) => setCreateForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="e.g., Dealer in Banjara Hills requested stock for Q1"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/25 cursor-pointer disabled:opacity-50"
                  >
                    {creating ? <FiLoader className="animate-spin" /> : <FiPlus />}
                    <span>{creating ? 'Submitting...' : 'Submit Request'}</span>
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

export default ProductRequests;
