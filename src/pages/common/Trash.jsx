import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiTrash2,
  FiRotateCcw,
  FiRefreshCw,
  FiSearch,
  FiLoader,
  FiAlertTriangle,
  FiClock,
  FiUser,
  FiShoppingCart,
  FiServer,
  FiBriefcase,
  FiUsers,
  FiX
} from 'react-icons/fi';
import {
  getDeletedPurchaseOrdersApi,
  restorePurchaseOrderApi,
  permanentDeletePurchaseOrderApi,
  bulkPermanentDeletePurchaseOrdersApi,
  getDeletedFirmsApi,
  restoreFirmApi,
  permanentDeleteFirmApi,
  bulkPermanentDeleteFirmsApi,
  getDeletedCompaniesApi,
  restoreCompanyApi,
  permanentDeleteCompanyApi,
  bulkPermanentDeleteCompaniesApi,
  getDeletedUsersApi,
  restoreUserApi,
  permanentDeleteUserApi,
  bulkPermanentDeleteUsersApi
} from '@/api/axios';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmationContext';
import { useAuth } from '@/context/AuthContext';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';

const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

const getUserDisplayName = (u) =>
  u?.fullName || [u?.firstName, u?.lastName].filter(Boolean).join(' ') || u?.email || 'User';

const TAB_CONFIG = {
  orders: {
    id: 'orders',
    label: 'Purchase Orders',
    singular: 'purchase order',
    icon: FiShoppingCart,
    fetchFn: getDeletedPurchaseOrdersApi,
    restoreFn: (id) => restorePurchaseOrderApi(id, 'Restored from Trash'),
    deleteFn: permanentDeletePurchaseOrderApi,
    bulkDeleteFn: bulkPermanentDeletePurchaseOrdersApi,
    getTitle: (item) => item.poNumber || item._id,
    getSearchText: (item) =>
      `${item.poNumber || ''} ${item.companyName || item.companyId?.name || ''} ${item.brand || ''} ${item.state || ''} ${item.deletedByName || ''} ${item.deletionReason || ''}`
  },
  firms: {
    id: 'firms',
    label: 'Firms',
    singular: 'firm',
    icon: FiServer,
    fetchFn: getDeletedFirmsApi,
    restoreFn: (id) => restoreFirmApi(id, 'Restored from Trash'),
    deleteFn: permanentDeleteFirmApi,
    bulkDeleteFn: bulkPermanentDeleteFirmsApi,
    getTitle: (item) => item.firmName || item._id,
    getSearchText: (item) =>
      `${item.firmName || ''} ${item.firmCode || ''} ${item.companyName || item.companyId?.name || ''} ${item.city || ''} ${item.state || ''} ${item.deletedByName || ''} ${item.deletionReason || ''}`
  },
  companies: {
    id: 'companies',
    label: 'Companies',
    singular: 'company',
    icon: FiBriefcase,
    fetchFn: getDeletedCompaniesApi,
    restoreFn: (id) => restoreCompanyApi(id, 'Restored from Trash'),
    deleteFn: permanentDeleteCompanyApi,
    bulkDeleteFn: bulkPermanentDeleteCompaniesApi,
    getTitle: (item) => item.name || item._id,
    getSearchText: (item) =>
      `${item.name || ''} ${item.code || item.companyCode || ''} ${item.deletedByName || ''} ${item.deletionReason || ''}`
  },
  users: {
    id: 'users',
    label: 'Users',
    singular: 'user',
    icon: FiUsers,
    fetchFn: getDeletedUsersApi,
    restoreFn: (id) => restoreUserApi(id, 'Restored from Trash'),
    deleteFn: permanentDeleteUserApi,
    bulkDeleteFn: bulkPermanentDeleteUsersApi,
    getTitle: (item) => getUserDisplayName(item),
    getSearchText: (item) =>
      `${getUserDisplayName(item)} ${item.email || ''} ${item.role || ''} ${item.deletedByName || ''} ${item.deletionReason || ''}`
  }
};

const TAB_ORDER = ['orders', 'firms', 'companies', 'users'];

export default function Trash() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const confirm = useConfirm();

  const isAdmin = !user?.role || String(user.role).toLowerCase() === 'admin';

  const initialTab = TAB_CONFIG[searchParams.get('tab')] ? searchParams.get('tab') : 'orders';
  const [activeTab, setActiveTab] = useState(initialTab);

  const [dataByTab, setDataByTab] = useState({
    orders: [],
    firms: [],
    companies: [],
    users: []
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setSelectedIds(new Set());
    setSearchQuery('');
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const fetchAllTrash = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const results = await Promise.all(
        TAB_ORDER.map((key) =>
          TAB_CONFIG[key]
            .fetchFn()
            .then((res) => {
              const d = res?.data?.data || res?.data;
              return Array.isArray(d) ? d : [];
            })
            .catch(() => [])
        )
      );
      setDataByTab({
        orders: results[0],
        firms: results[1],
        companies: results[2],
        users: results[3]
      });
      setSelectedIds(new Set());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllTrash();
  }, [fetchAllTrash]);

  const currentConfig = TAB_CONFIG[activeTab];
  const currentItems = dataByTab[activeTab] || [];

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return currentItems;
    return currentItems.filter((item) =>
      currentConfig.getSearchText(item).toLowerCase().includes(q)
    );
  }, [currentItems, searchQuery, currentConfig]);

  const totalTrashCount = TAB_ORDER.reduce((sum, key) => sum + (dataByTab[key]?.length || 0), 0);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i._id)));
    }
  };

  const handleRestore = async (item) => {
    const title = currentConfig.getTitle(item);
    const ok = await confirm(`Restore ${currentConfig.singular} "${title}" back to active records?`);
    if (!ok) return;
    setBusyId(item._id);
    try {
      const res = await currentConfig.restoreFn(item._id);
      toast.success(res?.data?.message || `"${title}" restored successfully.`);
      setDataByTab((prev) => ({
        ...prev,
        [activeTab]: prev[activeTab].filter((x) => x._id !== item._id)
      }));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item._id);
        return next;
      });
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to restore ${currentConfig.singular}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (item) => {
    const title = currentConfig.getTitle(item);
    const ok = await confirm(
      `PERMANENTLY delete ${currentConfig.singular} "${title}" from the database? This cannot be undone.`
    );
    if (!ok) return;
    setBusyId(item._id);
    try {
      const res = await currentConfig.deleteFn(item._id);
      toast.success(res?.data?.message || `"${title}" permanently deleted.`);
      setDataByTab((prev) => ({
        ...prev,
        [activeTab]: prev[activeTab].filter((x) => x._id !== item._id)
      }));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item._id);
        return next;
      });
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to permanently delete ${currentConfig.singular}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkPermanentDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const ok = await confirm(
      `PERMANENTLY delete ${ids.length} selected ${currentConfig.singular}(s)? This cannot be undone.`
    );
    if (!ok) return;
    setBulkBusy(true);
    try {
      const res = await currentConfig.bulkDeleteFn(ids);
      toast.success(res?.data?.message || `${ids.length} record(s) permanently deleted.`);
      setDataByTab((prev) => ({
        ...prev,
        [activeTab]: prev[activeTab].filter((x) => !selectedIds.has(x._id))
      }));
      setSelectedIds(new Set());
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to permanently delete selected records.');
    } finally {
      setBulkBusy(false);
    }
  };

  const renderDeletedInfo = (item) => (
    <div className="max-w-[240px]">
      <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
        <FiUser className="w-3 h-3 text-slate-400 shrink-0" />
        <span className="truncate">{item.deletedByName || item.deletedBy?.fullName || 'Admin'}</span>
      </div>
      {item.deletedAt && (
        <div className="flex items-center gap-1 text-[10px] font-mono text-slate-400">
          <FiClock className="w-2.5 h-2.5 shrink-0" />
          <span>{formatDateTimeDDMMYYYY(item.deletedAt)}</span>
        </div>
      )}
      {item.deletionReason && (
        <p className="text-[10px] text-rose-600/80 dark:text-rose-400/80 italic truncate mt-0.5" title={item.deletionReason}>
          {item.deletionReason}
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-5 p-1 sm:p-2 lg:p-4 max-w-[1600px] mx-auto pb-12">
      <PageHeader
        title="Trash"
        subtitle="Restore soft-deleted Purchase Orders, Firms, Companies, and Users or permanently remove them"
        icon={FiTrash2}
        badgeText={`${totalTrashCount} Deleted`}
        actions={
          <button
            type="button"
            onClick={() => fetchAllTrash(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/80 dark:bg-white/10 hover:bg-slate-100 dark:hover:bg-white/15 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh All</span>
          </button>
        }
      />

      {/* Category Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {TAB_ORDER.map((key) => {
          const cfg = TAB_CONFIG[key];
          const Icon = cfg.icon;
          const count = dataByTab[key]?.length || 0;
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleTabChange(key)}
              className={`text-left p-4 rounded-2xl border backdrop-blur-xl transition-all cursor-pointer ${
                isActive
                  ? 'bg-rose-500/10 border-rose-500/40 shadow-md shadow-rose-500/10'
                  : 'bg-white/60 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 hover:border-rose-400/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {cfg.label}
                </span>
                <Icon className={`w-4 h-4 ${isActive ? 'text-rose-500' : 'text-slate-400'}`} />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5 tabular-nums">
                {count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <SegmentedTabs
          tabs={TAB_ORDER.map((key) => {
            const cfg = TAB_CONFIG[key];
            const Icon = cfg.icon;
            return {
              id: key,
              label: cfg.label,
              icon: <Icon className="w-3.5 h-3.5" />,
              count: dataByTab[key]?.length || 0
            };
          })}
          activeTab={activeTab}
          onChange={handleTabChange}
        />

        <div className="flex items-center gap-2.5 flex-wrap">
          {isAdmin && selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleBulkPermanentDelete}
              disabled={bulkBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {bulkBusy ? <FiLoader className="animate-spin" /> : <FiAlertTriangle />}
              <span>Delete Permanently ({selectedIds.size})</span>
            </button>
          )}
          <div className="relative flex-1 sm:flex-none sm:w-72">
            <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search deleted ${currentConfig.label.toLowerCase()}...`}
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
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
        </div>
      </div>

      {/* Table */}
      <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
            <FiLoader className="w-6 h-6 animate-spin text-rose-500" />
            <span className="text-xs font-medium">Loading trash...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center text-slate-400">
            <FiTrash2 className="w-9 h-9 mx-auto mb-2 opacity-40" />
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
              No deleted {currentConfig.label.toLowerCase()}
            </p>
            <p className="text-xs mt-1">Soft-deleted records will appear here for restore or permanent cleanup.</p>
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-[820px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-white/[0.04] border-b border-slate-200 dark:border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isAdmin && (
                    <th className="py-3.5 px-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === filteredItems.length && filteredItems.length > 0}
                        onChange={toggleSelectAll}
                        className="accent-rose-600"
                      />
                    </th>
                  )}
                  <th className="py-3.5 px-4 whitespace-nowrap">
                    {activeTab === 'orders' ? 'PO Number' : activeTab === 'firms' ? 'Firm' : activeTab === 'companies' ? 'Company' : 'User'}
                  </th>
                  <th className="py-3.5 px-4 whitespace-nowrap">
                    {activeTab === 'orders' ? 'Company / Brand' : activeTab === 'firms' ? 'Company / Location' : activeTab === 'companies' ? 'Code' : 'Role'}
                  </th>
                  {activeTab === 'orders' && (
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Amount</th>
                  )}
                  {activeTab === 'firms' && (
                    <th className="py-3.5 px-4 whitespace-nowrap">Credit Terms</th>
                  )}
                  {(activeTab === 'orders' || activeTab === 'firms') && (
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">Prev Status</th>
                  )}
                  <th className="py-3.5 px-4 whitespace-nowrap">Deleted Info</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                {filteredItems.map((item) => {
                  const isBusy = busyId === item._id;
                  return (
                    <tr key={item._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      {isAdmin && (
                        <td className="py-3.5 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(item._id)}
                            onChange={() => toggleSelect(item._id)}
                            className="accent-rose-600"
                          />
                        </td>
                      )}

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className={`font-bold text-slate-900 dark:text-white ${activeTab === 'orders' ? 'font-mono' : ''}`}>
                          {currentConfig.getTitle(item)}
                        </p>
                        {activeTab === 'orders' && (
                          <p className="text-[10px] font-mono text-slate-400">
                            {Array.isArray(item.items) ? `${item.items.length} item(s)` : '-'}
                          </p>
                        )}
                        {activeTab === 'firms' && (
                          <p className="text-[10px] font-mono text-slate-400">{item.firmCode || '-'}</p>
                        )}
                        {activeTab === 'users' && (
                          <p className="text-[11px] text-slate-500">{item.email}</p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {activeTab === 'orders' && (
                          <>
                            <p className="font-semibold text-slate-800 dark:text-slate-100">{item.companyName || item.companyId?.name || '-'}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.brand || '-'}{item.state ? ` • ${item.state}` : ''}</p>
                          </>
                        )}
                        {activeTab === 'firms' && (
                          <>
                            <p className="font-semibold text-slate-800 dark:text-slate-100">{item.companyName || item.companyId?.name || '-'}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{[item.city, item.state].filter(Boolean).join(', ') || '-'}</p>
                          </>
                        )}
                        {activeTab === 'companies' && (
                          <span className="font-mono text-xs text-slate-600 dark:text-slate-300">{item.code || item.companyCode || '-'}</span>
                        )}
                        {activeTab === 'users' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-500/20 whitespace-nowrap">
                            {String(item.role || '').replace(/_/g, ' ')}
                          </span>
                        )}
                      </td>

                      {activeTab === 'orders' && (
                        <td className="py-3.5 px-4 text-right font-mono font-black text-slate-900 dark:text-white whitespace-nowrap">
                          {formatINR(item.totalAmount)}
                        </td>
                      )}

                      {activeTab === 'firms' && (
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            ₹{(Number(item.creditLimit) || 0).toLocaleString('en-IN')}
                          </span>
                          <div className="text-[10px] text-slate-400">{item.creditDays ?? 30} days</div>
                        </td>
                      )}

                      {(activeTab === 'orders' || activeTab === 'firms') && (
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <StatusBadge status={activeTab === 'orders' ? item.status : (item.approvalStatus || 'PENDING')} size="xs" />
                        </td>
                      )}

                      <td className="py-3.5 px-4">{renderDeletedInfo(item)}</td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRestore(item)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/10 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/25 cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? <FiLoader className="animate-spin" /> : <FiRotateCcw className="w-3 h-3" />}
                            <span>Restore</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handlePermanentDelete(item)}
                              disabled={isBusy}
                              title="Permanently Delete"
                              className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-500/25 cursor-pointer disabled:opacity-50"
                            >
                              <FiTrash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
