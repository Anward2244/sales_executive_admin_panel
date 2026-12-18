import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiFileText,
  FiCheckCircle,
  FiTruck,
  FiCheck,
  FiAlertCircle,
  FiRefreshCcw,
  FiArrowUpRight,
  FiBriefcase,
  FiActivity,
  FiClock
} from 'react-icons/fi';
import { useAuth } from '@/context/AuthContext';
import { getBillingQueueApi, getDashboardMetricsApi } from '@/api/axios';
import PageHeader from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui';
import { SkeletonPulse, TableRowSkeleton } from '@/components/ui/Skeleton';
import { formatDateDDMMYYYY, getDayName } from '@/utils/dateUtils';
import { formatCompactCurrency } from '@/utils/formatters';

const BillingDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [queueOrders, setQueueOrders] = useState([]);
  const [dashboardMetrics, setDashboardMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const displayName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : '') ||
    'Billing Team';

  const fetchBillingData = useCallback(async (isSilent = false) => {
    if (isSilent) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [queueRes, metricsRes] = await Promise.all([
        getBillingQueueApi(),
        getDashboardMetricsApi().catch(() => null)
      ]);

      const resData = queueRes?.data || {};
      const list = Array.isArray(resData.data)
        ? resData.data
        : Array.isArray(resData)
          ? resData
          : [];
      setQueueOrders(list);

      if (metricsRes?.data) {
        setDashboardMetrics(metricsRes.data?.data || metricsRes.data);
      }
    } catch (err) {
      console.error('Error loading billing dashboard:', err);
      setError(err.response?.data?.message || err.message || 'Failed to load billing dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      getBillingQueueApi(),
      getDashboardMetricsApi().catch(() => null)
    ])
      .then(([queueRes, metricsRes]) => {
        if (!isMounted) return;
        const resData = queueRes?.data || {};
        const list = Array.isArray(resData.data)
          ? resData.data
          : Array.isArray(resData)
            ? resData
            : [];
        setQueueOrders(list);
        if (metricsRes?.data) {
          setDashboardMetrics(metricsRes.data?.data || metricsRes.data);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Error loading billing dashboard:', err);
        setError(err.response?.data?.message || err.message || 'Failed to load billing dashboard.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const stats = useMemo(() => {
    let approved = 0;
    let billed = 0;
    let dispatched = 0;
    let emailFailed = 0;
    let totalValue = 0;
    let approvedValue = 0;
    let billedValue = 0;
    let dispatchedValue = 0;

    queueOrders.forEach((o) => {
      const st = (o.status || 'APPROVED').toUpperCase();
      const val = Number(o.totalAmount || o.subtotal || 0) || 0;
      totalValue += val;
      if (st === 'APPROVED') {
        approved++;
        approvedValue += val;
      } else if (st === 'BILLED') {
        billed++;
        billedValue += val;
      } else if (st === 'DISPATCHED') {
        dispatched++;
        dispatchedValue += val;
      }

      const emailSt = (o.emailStatus?.status || (o.emailStatus?.isSent ? 'SENT' : 'PENDING')).toUpperCase();
      if (emailSt === 'FAILED') emailFailed++;
    });

    return {
      total: dashboardMetrics?.totalBillingQueue ?? queueOrders.length,
      approved: dashboardMetrics?.approvedCount ?? approved,
      billed: dashboardMetrics?.billedCount ?? billed,
      dispatched: dashboardMetrics?.dispatchedCount ?? dispatched,
      emailFailed,
      totalValue,
      approvedValue,
      billedValue,
      dispatchedValue
    };
  }, [queueOrders, dashboardMetrics]);

  const companyBreakdown = useMemo(() => {
    const map = new Map();
    queueOrders.forEach((o) => {
      const name = o.companyId?.name || o.companyName || 'Company';
      const code = o.companyId?.code || o.companyCode || '';
      const key = o.companyId?._id || name;
      if (!map.has(key)) {
        map.set(key, { key, name, code, count: 0, value: 0 });
      }
      const entry = map.get(key);
      entry.count += 1;
      entry.value += Number(o.totalAmount || o.subtotal || 0) || 0;
    });
    return Array.from(map.values()).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [queueOrders]);

  const recentOrders = useMemo(() => queueOrders.slice(0, 8), [queueOrders]);

  return (
    <div className="space-y-6 w-full pb-12">
      <PageHeader
        title={`Welcome, ${displayName}`}
        subtitle="Billing queue overview, invoice readiness, and dispatch tracking."
        badge="Billing Team"
        badgeIcon={FiFileText}
        showBackButton={false}
        actions={
          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 shadow-xs">
              <div className="flex flex-col text-left leading-tight">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {formatDateDDMMYYYY(new Date())}
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 capitalize">
                  {getDayName(new Date())}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/purchase-orders/billing')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
            >
              <span>Open Billing Queue</span>
              <FiArrowUpRight size={14} />
            </button>

            <button
              type="button"
              onClick={() => fetchBillingData(true)}
              disabled={refreshing}
              className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 shadow-xs transition-all cursor-pointer disabled:opacity-50"
              title="Refresh metrics"
            >
              <FiRefreshCcw className={`text-sm ${refreshing ? 'animate-spin text-blue-500' : ''}`} />
            </button>
          </div>
        }
      />

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/20 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FiAlertCircle className="text-xl text-rose-600 dark:text-rose-400 shrink-0" />
            <span className="text-sm font-semibold">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchBillingData(false)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          {
            title: 'Queue Orders',
            value: stats.total,
            sub: 'Active billing queue',
            icon: FiFileText,
            kpiClass: 'kpi-icon-purple',
            onClick: () => navigate('/purchase-orders/billing')
          },
          {
            title: 'Approved',
            value: stats.approved,
            sub: formatCompactCurrency(stats.approvedValue),
            icon: FiCheckCircle,
            kpiClass: 'kpi-icon-emerald',
            onClick: () => navigate('/purchase-orders/billing')
          },
          {
            title: 'Billed',
            value: stats.billed,
            sub: formatCompactCurrency(stats.billedValue),
            icon: FiCheck,
            kpiClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
            onClick: () => navigate('/purchase-orders/billing')
          },
          {
            title: 'Dispatched',
            value: stats.dispatched,
            sub: formatCompactCurrency(stats.dispatchedValue),
            icon: FiTruck,
            kpiClass: 'kpi-icon-blue',
            onClick: () => navigate('/purchase-orders/billing')
          },
          {
            title: 'Email Alerts',
            value: stats.emailFailed,
            sub: 'Failed dispatches',
            icon: FiAlertCircle,
            kpiClass: 'kpi-icon-rose',
            onClick: () => navigate('/purchase-orders/billing')
          },
          {
            title: 'Queue Value',
            value: formatCompactCurrency(stats.totalValue),
            sub: 'Cumulative amount',
            icon: FiActivity,
            kpiClass: 'kpi-icon-emerald',
            onClick: () => navigate('/purchase-orders/billing')
          }
        ].map((card) => (
          <div
            key={card.title}
            onClick={card.onClick}
            className="group bg-white/85 dark:bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-sm hover:-translate-y-0.5 hover:shadow-lg transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg ${card.kpiClass}`}>
                <card.icon />
              </div>
            </div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
              {card.title}
            </p>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1 font-mono tabular-nums">
              {loading ? <SkeletonPulse className="h-7 w-20 inline-block" /> : card.value}
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Stage Breakdown & Company Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white/75 dark:bg-slate-900/60 rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 pb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FiClock className="text-blue-500" />
              <span>Billing Pipeline</span>
            </h2>
            <span className="text-xs font-mono font-bold text-slate-500">{stats.total} Orders</span>
          </div>

          <div className="space-y-4 pt-1">
            {[
              { label: 'Approved (Ready for Billing)', count: stats.approved, value: stats.approvedValue, bar: 'bg-emerald-500' },
              { label: 'Billed (Invoiced)', count: stats.billed, value: stats.billedValue, bar: 'bg-violet-500' },
              { label: 'Dispatched', count: stats.dispatched, value: stats.dispatchedValue, bar: 'bg-blue-500' }
            ].map((stage) => {
              const pct = stats.total > 0 ? Math.round((stage.count / stats.total) * 100) : 0;
              return (
                <div key={stage.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{stage.label}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {stage.count} ({pct}%) • {formatCompactCurrency(stage.value)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                    <div className={`h-full rounded-full ${stage.bar} transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white/75 dark:bg-slate-900/60 rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 pb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FiBriefcase className="text-indigo-500" />
              <span>Queue Volume by Company</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('/purchase-orders/billing')}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View Queue &rarr;
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {companyBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400 col-span-2 py-8 text-center">No company queue data yet.</p>
            ) : (
              companyBreakdown.map((comp) => (
                <div
                  key={comp.key}
                  className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{comp.name}</p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {comp.code || 'Company'} • {comp.count} {comp.count === 1 ? 'PO' : 'POs'}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                    ₹{comp.value.toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Queue Orders Table */}
      <div className="bg-white/75 dark:bg-slate-900/60 rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent Billing Queue Orders</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Click any PO to inspect it in the Billing Queue.</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/purchase-orders/billing')}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            View All
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
            <thead className="bg-slate-50/80 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
              <tr>
                <th className="py-3 px-4">PO Number</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4">Purchasing Firm</th>
                <th className="py-3 px-4">Brand / State</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Approved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
              {loading ? (
                <TableRowSkeleton columns={7} rows={5} />
              ) : recentOrders.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-slate-400">
                    No purchase orders in billing queue.
                  </td>
                </tr>
              ) : (
                recentOrders.map((order) => (
                  <tr
                    key={order._id}
                    onClick={() => navigate(`/purchase-orders/billing?orderId=${encodeURIComponent(order._id)}`)}
                    className="hover:bg-slate-100/70 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-blue-600 dark:text-blue-400">
                      {order.poNumber || order._id}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                      {order.companyId?.name || order.companyName || '-'}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {order.firmId?.firmName || <span className="text-slate-400 italic">Direct / No Firm</span>}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {[order.brand, order.state].filter(Boolean).join(' • ') || '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                      ₹{Number(order.totalAmount || order.subtotal || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <StatusBadge status={order.status} size="xs" />
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-slate-500">
                      {formatDateDDMMYYYY(order.approvedAt || order.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default BillingDashboard;
