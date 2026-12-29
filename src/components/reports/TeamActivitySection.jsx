import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiActivity,
  FiRefreshCw,
  FiSearch,
  FiUsers,
  FiClock,
  FiExternalLink,
  FiAlertCircle,
  FiLoader
} from 'react-icons/fi';
import { getTeamActivityReportApi } from '@/api/axios';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import SegmentedTabs from '@/components/ui/SegmentedTabs';

const formatCurrencyINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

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

const TeamActivitySection = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('members');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchTeamActivity = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getTeamActivityReportApi();
      setData(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Failed to fetch team activity report:', err);
      setError(err.response?.data?.message || 'Failed to load team activity report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTeamActivity();
  }, [fetchTeamActivity]);

  const summary = data?.summary || {};
  const members = useMemo(() => (Array.isArray(data?.members) ? data.members : []), [data]);
  const recentActions = useMemo(() => (Array.isArray(data?.recentActions) ? data.recentActions : []), [data]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const full = `${m.fullName || ''} ${m.firstName || ''} ${m.lastName || ''} ${m.email || ''} ${m.roleDisplayName || ''} ${m.role || ''}`.toLowerCase();
      return full.includes(q);
    });
  }, [members, searchQuery]);

  const filteredActions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recentActions;
    return recentActions.filter((act) => {
      const actor = act.actor || {};
      const order = act.order || {};
      const hay = `${act.action || ''} ${act.reason || ''} ${actor.fullName || ''} ${actor.email || ''} ${order.poNumber || ''} ${order.displayOrderNumber || ''} ${order.firmName || ''} ${order.companyName || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [recentActions, searchQuery]);

  const summaryCards = [
    { label: 'Members', value: summary.totalMembers ?? 0, color: 'text-slate-900 dark:text-white' },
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
    <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FiActivity className="text-blue-500" />
            <span>Team Activity</span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 tabular-nums">
              {summary.totalActions ?? 0} actions
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Member-wise order processing metrics, billed amounts, and recent audit actions
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative w-full sm:w-64">
            <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === 'members' ? 'Search team member...' : 'Search order, actor, firm...'}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white/70 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
          <button
            type="button"
            onClick={fetchTeamActivity}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 space-y-6">
        {loading && !data ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-500 dark:text-slate-400">
            <FiLoader className="w-6 h-6 animate-spin text-blue-500" />
            <p className="text-xs font-medium">Loading team activity...</p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FiAlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={fetchTeamActivity}
              className="px-3 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 font-semibold transition-colors cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {summaryCards.map((item) => (
                <div
                  key={item.label}
                  className="bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 rounded-2xl p-3.5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {item.label}
                  </p>
                  <p className={`text-xl font-extrabold mt-1 tabular-nums ${item.color}`}>
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Sub-Tab Selector */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <SegmentedTabs
                tabs={[
                  { id: 'members', label: `Members (${filteredMembers.length})`, icon: FiUsers },
                  { id: 'actions', label: `Recent Actions (${filteredActions.length})`, icon: FiClock }
                ]}
                activeTab={activeTab}
                onChange={setActiveTab}
              />
            </div>

            {/* Tab Content */}
            {activeTab === 'members' ? (
              filteredMembers.length === 0 ? (
                <div className="text-center py-10 bg-slate-50/60 dark:bg-white/[0.02] rounded-2xl border border-slate-200/70 dark:border-white/10">
                  <FiUsers className="w-7 h-7 mx-auto mb-2 text-slate-400" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No team members found</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Try adjusting your search query.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/90 dark:bg-white/[0.04] border-b border-slate-200/80 dark:border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Member</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3 text-right">Approved</th>
                        <th className="py-3 px-3 text-right">Rejected</th>
                        <th className="py-3 px-3 text-right">Billed</th>
                        <th className="py-3 px-3 text-right">Invoices</th>
                        <th className="py-3 px-3 text-right">Dispatched</th>
                        <th className="py-3 px-3 text-right">Modified</th>
                        <th className="py-3 px-3 text-right">Total Actions</th>
                        <th className="py-3 px-3 text-right">Approved Amt</th>
                        <th className="py-3 px-4 text-right">Billed Amt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/5 text-xs">
                      {filteredMembers.map((member) => {
                        const counts = member.counts || {};
                        const roleColor = member.roleColor || '#3B82F6';
                        return (
                          <tr
                            key={member.userId}
                            className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                onClick={() => navigate(`/users/${encodeURIComponent(member.userId)}`)}
                                className="text-left group cursor-pointer"
                              >
                                <div className="font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 flex items-center gap-1">
                                  <span>{member.fullName || [member.firstName, member.lastName].filter(Boolean).join(' ') || member.email}</span>
                                  <FiExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{member.email}</div>
                                {member.lastActionAt && (
                                  <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                                    Last action: {formatDateTimeDDMMYYYY(member.lastActionAt)}
                                  </div>
                                )}
                              </button>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap border"
                                style={{
                                  backgroundColor: `${roleColor}18`,
                                  color: roleColor,
                                  borderColor: `${roleColor}35`
                                }}
                              >
                                {member.roleDisplayName || String(member.role || '').replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{counts.approved ?? 0}</td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-red-600 dark:text-red-400">{counts.rejected ?? 0}</td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-blue-600 dark:text-blue-400">{counts.billed ?? 0}</td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">{counts.invoiceUploaded ?? 0}</td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-purple-600 dark:text-purple-400">{counts.dispatched ?? 0}</td>
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">{counts.modified ?? 0}</td>
                            <td className="py-3 px-3 text-right font-extrabold tabular-nums text-slate-900 dark:text-white">{counts.totalActions ?? 0}</td>
                            <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {formatCurrencyINR(member.totalApprovedAmount)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400 whitespace-nowrap">
                              {formatCurrencyINR(member.totalBilledAmount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredActions.length === 0 ? (
              <div className="text-center py-10 bg-slate-50/60 dark:bg-white/[0.02] rounded-2xl border border-slate-200/70 dark:border-white/10">
                <FiClock className="w-7 h-7 mx-auto mb-2 text-slate-400" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No recent actions found</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Try adjusting your search query.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredActions.map((act) => {
                  const actor = act.actor || {};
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

                      <div className="flex items-center justify-between gap-2">
                        {order.poId ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/purchase-orders?orderId=${encodeURIComponent(order.poId)}`)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            <span>{orderLabel}</span>
                            <FiExternalLink className="w-3 h-3" />
                          </button>
                        ) : (
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{orderLabel}</span>
                        )}
                        {order.totalAmount !== undefined && (
                          <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                            {formatCurrencyINR(order.totalAmount)}
                          </span>
                        )}
                      </div>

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

                      {actor.fullName && (
                        <div className="pt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 border-t border-slate-200/50 dark:border-white/5">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {actor.fullName}
                            {actor.roleDisplayName ? ` (${actor.roleDisplayName})` : ''}
                          </span>
                          <span>{actor.email}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default TeamActivitySection;
