import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiFileText,
  FiTruck,
  FiCheck,
  FiAlertCircle,
  FiRefreshCcw,
  FiArrowUpRight,
  FiBriefcase,
  FiClock,
  FiSearch,
  FiX,
  FiMail,
  FiPaperclip,
  FiPieChart
} from 'react-icons/fi';
import { BiRupee } from 'react-icons/bi';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { getBillingQueueApi, getDashboardMetricsApi } from '@/api/axios';
import PageHeader from '@/components/ui/PageHeader';
import { StatusBadge, SegmentedTabs, CopyButton, EmptyState } from '@/components/ui';
import { SkeletonPulse, TableRowSkeleton } from '@/components/ui/Skeleton';
import { formatDateDDMMYYYY, getDayName } from '@/utils/dateUtils';
import { formatCompactCurrency } from '@/utils/formatters';
import { getOrderInvoiceMeta } from '@/utils/poFilePreview';

const PIPELINE_STAGES = [
  {
    key: 'APPROVED',
    label: 'Ready to Bill',
    sublabel: 'Approved, awaiting invoice',
    color: '#f59e0b',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
  },
  {
    key: 'BILLED',
    label: 'Billed / Invoiced',
    sublabel: 'Invoice generated, ready to dispatch',
    color: '#8b5cf6',
    barClass: 'bg-violet-500',
    dotClass: 'bg-violet-500',
    badgeClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/20'
  },
  {
    key: 'DISPATCHED',
    label: 'Dispatched',
    sublabel: 'Shipped & notified',
    color: '#3b82f6',
    barClass: 'bg-blue-500',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
  }
];

const BillingPipelineDonut = ({ stages, total, totalValue, isDark, hoveredKey, onHover }) => {
  const size = 168;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const activeStage = stages.find((s) => s.key === hoveredKey) || null;

  const segments = stages
    .filter((s) => s.count > 0 && total > 0)
    .reduce((acc, s) => {
      const fraction = s.count / total;
      const arcLength = fraction * circumference;
      const dashLength = Math.max(0, arcLength - 4);
      const prev = acc[acc.length - 1];
      const offset = prev ? prev.offset + prev.arcLength : 0;
      acc.push({ ...s, dashLength, offset, arcLength });
      return acc;
    }, []);

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)'}
          strokeWidth={strokeWidth}
        />
        {segments.map((seg) => {
          const isActive = hoveredKey === seg.key;
          const isDimmed = Boolean(hoveredKey) && !isActive;
          return (
            <circle
              key={seg.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={isActive ? strokeWidth + 4 : strokeWidth}
              strokeDasharray={`${seg.dashLength} ${circumference}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="round"
              opacity={isDimmed ? 0.35 : 1}
              className="transition-all duration-300 cursor-pointer"
              onMouseEnter={() => onHover(seg.key)}
              onMouseLeave={() => onHover(null)}
            />
          );
        })}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate max-w-full">
          {activeStage ? activeStage.label : 'Total Queue'}
        </span>
        <span className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums leading-tight mt-0.5">
          {activeStage ? activeStage.count : total}
        </span>
        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
          {formatCompactCurrency(activeStage ? activeStage.value : totalValue)}
        </span>
      </div>
    </div>
  );
};

const BillingDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isDark } = useTheme();

  const [queueOrders, setQueueOrders] = useState([]);
  const [dashboardMetrics, setDashboardMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredStage, setHoveredStage] = useState(null);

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
    let emailSent = 0;
    let invoicedCount = 0;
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

      if (getOrderInvoiceMeta(o)) {
        invoicedCount++;
      }

      const emailSt = (o.emailStatus?.status || (o.emailStatus?.isSent ? 'SENT' : 'PENDING')).toUpperCase();
      if (emailSt === 'FAILED') emailFailed++;
      if (emailSt === 'SENT') emailSent++;
    });

    const total = dashboardMetrics?.totalBillingQueue ?? queueOrders.length;
    const approvedCount = dashboardMetrics?.approvedCount ?? approved;
    const billedCount = dashboardMetrics?.billedCount ?? billed;
    const dispatchedCount = dashboardMetrics?.dispatchedCount ?? dispatched;

    return {
      total,
      approved: approvedCount,
      billed: billedCount,
      dispatched: dispatchedCount,
      emailFailed,
      emailSent,
      invoicedCount,
      totalValue,
      approvedValue,
      billedValue,
      dispatchedValue
    };
  }, [queueOrders, dashboardMetrics]);

  const pipelineData = useMemo(() => {
    const map = {
      APPROVED: { count: stats.approved, value: stats.approvedValue },
      BILLED: { count: stats.billed, value: stats.billedValue },
      DISPATCHED: { count: stats.dispatched, value: stats.dispatchedValue }
    };
    return PIPELINE_STAGES.map((stage) => ({
      ...stage,
      count: map[stage.key].count,
      value: map[stage.key].value,
      pct: stats.total > 0 ? Math.round((map[stage.key].count / stats.total) * 100) : 0
    }));
  }, [stats]);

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

  const maxCompanyValue = useMemo(
    () => companyBreakdown.reduce((max, c) => Math.max(max, c.value), 0),
    [companyBreakdown]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return queueOrders.filter((order) => {
      const st = (order.status || 'APPROVED').toUpperCase();
      const emailSt = (
        order.emailStatus?.status || (order.emailStatus?.isSent ? 'SENT' : 'PENDING')
      ).toUpperCase();

      if (statusFilter === 'FAILED' && emailSt !== 'FAILED') return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'FAILED' && st !== statusFilter) return false;

      if (!q) return true;
      const haystack = [
        order.poNumber,
        order._id,
        order.companyId?.name,
        order.companyName,
        order.firmId?.firmName,
        order.brand,
        order.state,
        getOrderInvoiceMeta(order)?.invoiceNumber
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [queueOrders, statusFilter, searchQuery]);

  const recentOrders = useMemo(() => filteredOrders.slice(0, 8), [filteredOrders]);

  const kpiCards = useMemo(() => {
    const pctOfTotal = (count) => (stats.total > 0 ? `${Math.round((count / stats.total) * 100)}%` : '0%');
    return [
      {
        id: 'total',
        title: 'Queue Orders',
        value: stats.total,
        sub: 'Active billing queue',
        delta: `${stats.invoicedCount} invoiced`,
        icon: FiFileText,
        kpiClass: 'kpi-icon-indigo',
        glow: 'from-indigo-500/10 via-transparent to-transparent',
        hoverBorder: 'hover:border-indigo-500/40',
        barClass: 'bg-indigo-500',
        barPct: stats.total > 0 ? 100 : 0,
        onClick: () => navigate('/purchase-orders/billing')
      },
      {
        id: 'approved',
        title: 'Ready to Bill',
        value: stats.approved,
        sub: formatCompactCurrency(stats.approvedValue),
        delta: pctOfTotal(stats.approved),
        icon: FiClock,
        kpiClass: 'kpi-icon-amber',
        glow: 'from-amber-500/10 via-transparent to-transparent',
        hoverBorder: 'hover:border-amber-500/40',
        barClass: 'bg-amber-500',
        barPct: stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0,
        onClick: () => setStatusFilter('APPROVED')
      },
      {
        id: 'billed',
        title: 'Billed',
        value: stats.billed,
        sub: formatCompactCurrency(stats.billedValue),
        delta: pctOfTotal(stats.billed),
        icon: FiCheck,
        kpiClass: 'kpi-icon-purple',
        glow: 'from-purple-500/10 via-transparent to-transparent',
        hoverBorder: 'hover:border-purple-500/40',
        barClass: 'bg-violet-500',
        barPct: stats.total > 0 ? Math.round((stats.billed / stats.total) * 100) : 0,
        onClick: () => setStatusFilter('BILLED')
      },
      {
        id: 'dispatched',
        title: 'Dispatched',
        value: stats.dispatched,
        sub: formatCompactCurrency(stats.dispatchedValue),
        delta: pctOfTotal(stats.dispatched),
        icon: FiTruck,
        kpiClass: 'kpi-icon-blue',
        glow: 'from-blue-500/10 via-transparent to-transparent',
        hoverBorder: 'hover:border-blue-500/40',
        barClass: 'bg-blue-500',
        barPct: stats.total > 0 ? Math.round((stats.dispatched / stats.total) * 100) : 0,
        onClick: () => setStatusFilter('DISPATCHED')
      },
      {
        id: 'emailFailed',
        title: 'Email Alerts',
        value: stats.emailFailed,
        sub: stats.emailFailed > 0 ? 'Failed dispatches' : `${stats.emailSent} emails sent`,
        delta: stats.emailFailed > 0 ? 'Attention' : 'Healthy',
        icon: FiAlertCircle,
        kpiClass: stats.emailFailed > 0 ? 'kpi-icon-rose' : 'kpi-icon-emerald',
        glow:
          stats.emailFailed > 0
            ? 'from-rose-500/10 via-transparent to-transparent'
            : 'from-emerald-500/10 via-transparent to-transparent',
        hoverBorder: stats.emailFailed > 0 ? 'hover:border-rose-500/40' : 'hover:border-emerald-500/40',
        barClass: stats.emailFailed > 0 ? 'bg-rose-500' : 'bg-emerald-500',
        barPct: stats.emailFailed > 0 && stats.total > 0 ? Math.min(100, Math.round((stats.emailFailed / stats.total) * 100)) : 100,
        onClick: () => setStatusFilter(stats.emailFailed > 0 ? 'FAILED' : 'ALL')
      },
      {
        id: 'value',
        title: 'Queue Value',
        value: formatCompactCurrency(stats.totalValue),
        rawValue: `₹${stats.totalValue.toLocaleString('en-IN')}`,
        sub: 'Cumulative amount',
        delta: 'INR',
        icon: BiRupee,
        kpiClass: 'kpi-icon-emerald',
        glow: 'from-emerald-500/10 via-transparent to-transparent',
        hoverBorder: 'hover:border-emerald-500/40',
        barClass: 'bg-emerald-500',
        barPct: stats.totalValue > 0 ? 100 : 0,
        onClick: () => navigate('/purchase-orders/billing')
      }
    ];
  }, [stats, navigate]);

  const filterTabs = useMemo(() => {
    const tabs = [
      { id: 'ALL', label: 'All', count: queueOrders.length },
      { id: 'APPROVED', label: 'Approved', count: stats.approved },
      { id: 'BILLED', label: 'Billed', count: stats.billed },
      { id: 'DISPATCHED', label: 'Dispatched', count: stats.dispatched }
    ];
    if (stats.emailFailed > 0) {
      tabs.push({ id: 'FAILED', label: 'Email Failed', count: stats.emailFailed });
    }
    return tabs;
  }, [queueOrders.length, stats.approved, stats.billed, stats.dispatched, stats.emailFailed]);

  return (
    <div className="space-y-6 w-full pb-12">
      <PageHeader
        title={`Welcome, ${displayName}`}
        subtitle="Billing queue overview, invoice readiness, and dispatch tracking."
        badgeText="Billing Team"
        badgeIcon={FiFileText}
        showBackButton={false}
        actions={
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 shadow-xs">
              <div className="flex flex-col text-left leading-tight">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 font-mono">
                  {formatDateDDMMYYYY(new Date())}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 capitalize">
                  {getDayName(new Date())}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/purchase-orders/billing')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer active:scale-95"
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
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/20 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <FiAlertCircle className="text-xl text-rose-600 dark:text-rose-400 shrink-0" />
            <span className="text-sm font-semibold">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchBillingData(false)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 1. KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.id}
            onClick={card.onClick}
            className={`group relative overflow-hidden bg-white/85 dark:bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-sm shadow-slate-900/[0.03] transition-all duration-300 flex flex-col justify-between cursor-pointer hover:-translate-y-1 hover:shadow-xl ${card.hoverBorder}`}
          >
            <div
              className={`absolute inset-0 bg-linear-to-br ${card.glow} opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none`}
            />

            <div className="relative z-10">
              <div className="flex items-center justify-between gap-1.5 mb-3 min-w-0">
                <div
                  className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-lg ${card.kpiClass} transition-transform group-hover:scale-105 duration-300`}
                >
                  <card.icon />
                </div>
                {card.delta && (
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider whitespace-nowrap shrink-0 ${card.kpiClass}`}
                  >
                    {card.delta}
                  </span>
                )}
              </div>

              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                {card.title}
              </p>
              <div
                className="text-xl xl:text-lg 2xl:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono tabular-nums"
                title={card.rawValue || String(card.value)}
              >
                {loading ? <SkeletonPulse className="h-7 w-20 inline-block my-0.5" /> : card.value}
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">{card.sub}</p>
            </div>

            <div className="relative z-10 pt-3 mt-3 border-t border-slate-100 dark:border-white/5">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full ${card.barClass} transition-all duration-500`}
                  style={{ width: `${loading ? 0 : card.barPct}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 2. Billing Pipeline & Company Volume */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pipeline Donut + Stage Breakdown */}
        <div className="lg:col-span-5 bg-white/75 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl shadow-slate-900/[0.04] p-6 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-40 h-40 bg-blue-500/10 dark:bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl kpi-icon-blue flex items-center justify-center text-base shrink-0">
                  <FiPieChart />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    Billing Pipeline
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Stage distribution &amp; invoice readiness
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10">
                {stats.total} Orders
              </span>
            </div>

            {loading ? (
              <div className="py-8 flex flex-col sm:flex-row items-center gap-6">
                <SkeletonPulse className="w-40 h-40 rounded-full shrink-0" />
                <div className="flex-1 w-full space-y-3">
                  <SkeletonPulse className="h-12 w-full rounded-xl" />
                  <SkeletonPulse className="h-12 w-full rounded-xl" />
                  <SkeletonPulse className="h-12 w-full rounded-xl" />
                </div>
              </div>
            ) : (
              <div className="pt-5 flex flex-col sm:flex-row items-center gap-6">
                <BillingPipelineDonut
                  stages={pipelineData}
                  total={stats.total}
                  totalValue={stats.totalValue}
                  isDark={isDark}
                  hoveredKey={hoveredStage}
                  onHover={setHoveredStage}
                />

                <div className="flex-1 w-full space-y-3">
                  {pipelineData.map((stage) => {
                    const isHovered = hoveredStage === stage.key;
                    return (
                      <div
                        key={stage.key}
                        onMouseEnter={() => setHoveredStage(stage.key)}
                        onMouseLeave={() => setHoveredStage(null)}
                        onClick={() => setStatusFilter(stage.key)}
                        className={`p-2.5 rounded-2xl border transition-all cursor-pointer ${
                          isHovered
                            ? 'bg-slate-50 dark:bg-white/[0.06] border-slate-300 dark:border-white/20 shadow-xs'
                            : 'bg-slate-50/60 dark:bg-white/[0.02] border-slate-200/60 dark:border-white/5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${stage.dotClass}`} />
                            <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                              {stage.label}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                            {stage.count}{' '}
                            <span className="text-slate-400 dark:text-slate-500 font-semibold">({stage.pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${stage.barClass} transition-all duration-500`}
                            style={{ width: `${stage.pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">{stage.sublabel}</span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0">
                            {formatCompactCurrency(stage.value)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 pt-3.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 text-xs flex-wrap">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <FiPaperclip className="text-violet-500 shrink-0" />
              <span className="font-semibold">
                Invoice Attached:{' '}
                <strong className="font-mono text-slate-900 dark:text-white">{stats.invoicedCount}</strong> /{' '}
                <span className="font-mono">{stats.total}</span>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <FiMail className={stats.emailFailed > 0 ? 'text-rose-500' : 'text-emerald-500'} />
              <span className="font-semibold">
                Emails Sent: <strong className="font-mono text-slate-900 dark:text-white">{stats.emailSent}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Queue Volume by Company */}
        <div className="lg:col-span-7 bg-white/75 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl shadow-slate-900/[0.04] p-6 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-40 h-40 bg-indigo-500/10 dark:bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl kpi-icon-indigo flex items-center justify-center text-base shrink-0">
                  <FiBriefcase />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    Queue Volume by Company
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Top companies ranked by pending billing value
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/purchase-orders/billing')}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1"
              >
                <span>View Queue</span>
                <FiArrowUpRight size={13} />
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <SkeletonPulse key={idx} className="h-20 w-full rounded-2xl" />
                ))}
              </div>
            ) : companyBreakdown.length === 0 ? (
              <EmptyState
                contained={false}
                icon={FiBriefcase}
                title="No company queue data"
                description="Approved purchase orders waiting for billing or dispatch will appear here."
                className="py-10"
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                {companyBreakdown.map((comp, idx) => {
                  const sharePct = stats.totalValue > 0 ? Math.round((comp.value / stats.totalValue) * 100) : 0;
                  const barWidth = maxCompanyValue > 0 ? Math.max(6, Math.round((comp.value / maxCompanyValue) * 100)) : 0;
                  const initial = (comp.name || 'C').charAt(0).toUpperCase();

                  return (
                    <div
                      key={comp.key}
                      onClick={() => setSearchQuery(comp.name)}
                      className="group p-3.5 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 hover:border-indigo-400/50 transition-all cursor-pointer space-y-2.5 shadow-2xs"
                      title={`Filter recent orders by ${comp.name}`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center text-xs font-black shrink-0">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {comp.name}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              #{idx + 1} • {comp.code || 'CO'} • {comp.count} {comp.count === 1 ? 'PO' : 'POs'}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400 block">
                            ₹{comp.value.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-slate-400 dark:text-slate-500">
                            {sharePct}% share
                          </span>
                        </div>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-indigo-500 to-blue-500 transition-all duration-500"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Recent Billing Queue Orders Table */}
      <div className="bg-white/75 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl shadow-slate-900/[0.04] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent Billing Queue Orders</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Filter by stage or click any PO to open it directly in the Billing Queue.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search PO, company, firm..."
                className="w-full sm:w-52 pl-8 pr-7 py-1.5 rounded-xl text-xs bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/50 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  title="Clear search"
                >
                  <FiX size={13} />
                </button>
              )}
            </div>

            <SegmentedTabs
              tabs={filterTabs}
              activeTab={statusFilter}
              onChange={setStatusFilter}
              size="sm"
            />
          </div>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
            <thead className="bg-slate-50/80 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
              <tr>
                <th className="py-3 px-4">PO Number</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4">Purchasing Firm</th>
                <th className="py-3 px-4">Brand / State</th>
                <th className="py-3 px-4 text-center">Invoice</th>
                <th className="py-3 px-4 text-center">Email</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Approved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => <TableRowSkeleton key={idx} columns={9} />)
              ) : recentOrders.length === 0 ? (
                <tr>
                  <td colSpan="9" className="p-4">
                    <EmptyState
                      contained={false}
                      icon={FiFileText}
                      title="No matching orders"
                      description="No billing queue purchase orders match your current filter or search query."
                      actionText={statusFilter !== 'ALL' || searchQuery ? 'Reset Filters' : undefined}
                      onReset={
                        statusFilter !== 'ALL' || searchQuery
                          ? () => {
                              setStatusFilter('ALL');
                              setSearchQuery('');
                            }
                          : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                recentOrders.map((order) => {
                  const invMeta = getOrderInvoiceMeta(order);
                  const emailStatus = (
                    order.emailStatus?.status || (order.emailStatus?.isSent ? 'SENT' : 'PENDING')
                  ).toUpperCase();

                  return (
                    <tr
                      key={order._id}
                      onClick={() => navigate(`/purchase-orders/billing?orderId=${encodeURIComponent(order._id)}`)}
                      className="hover:bg-slate-100/70 dark:hover:bg-white/[0.03] transition-colors cursor-pointer group"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-blue-600 dark:text-blue-400 group-hover:underline">
                            {order.poNumber || order._id}
                          </span>
                          <span onClick={(e) => e.stopPropagation()}>
                            <CopyButton text={order.poNumber || order._id} size="xs" />
                          </span>
                        </div>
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
                      <td className="py-3 px-4 text-center">
                        {invMeta ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-500/10 text-violet-700 dark:text-violet-400 border border-violet-500/20 font-mono">
                            <FiPaperclip size={11} />
                            <span>{invMeta.invoiceNumber || 'Attached'}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <StatusBadge status={emailStatus} size="xs" />
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        ₹{Number(order.totalAmount || order.subtotal || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <StatusBadge status={order.status} size="xs" />
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-slate-500 dark:text-slate-400">
                        {formatDateDDMMYYYY(order.approvedAt || order.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] flex items-center justify-between gap-3 flex-wrap text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">
            Showing <strong className="font-mono text-slate-800 dark:text-slate-200">{recentOrders.length}</strong> of{' '}
            <strong className="font-mono text-slate-800 dark:text-slate-200">{filteredOrders.length}</strong> matching
            orders
          </span>
          <button
            type="button"
            onClick={() => navigate('/purchase-orders/billing')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
          >
            <span>View Full Queue</span>
            <FiArrowUpRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default BillingDashboard;
