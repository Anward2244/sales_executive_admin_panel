import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  FiTrendingUp,
  FiShoppingBag,
  FiClock,
  FiCheckCircle,
  FiTruck,
  FiXCircle,
  FiBox,
  FiGrid,
  FiLayers,
  FiRefreshCcw,
  FiArrowUpRight,
  FiCalendar,
  FiEye,
  FiX,
  FiMapPin,
  FiTag,
  FiAlertCircle,
  FiPieChart,
  FiPackage,
  FiPlus,
  FiChevronLeft,
  FiChevronRight,
  FiMaximize2,
  FiMinimize2,
  FiBriefcase
} from 'react-icons/fi';
import { BiRupee } from 'react-icons/bi';
import VisxTrendChart from '@/components/dashboard/VisxTrendChart';
import VisxPipelineDonut from '@/components/dashboard/VisxPipelineDonut';
import CustomDatePicker from '@/components/ui/CustomDatePicker';
import { SkeletonPulse, TableRowSkeleton, ChartCardSkeleton, DonutChartSkeleton } from '@/components/ui/Skeleton';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { getPurchaseOrdersApi, getProductsApi, getCategoryApi } from '@/api/axios';
import PageHeader from '@/components/ui/PageHeader';
import CopyButton from '@/components/ui/CopyButton';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY, getDayName } from '@/utils/dateUtils';
import { formatCompactCurrency } from '@/utils/formatters';

const MiniSparkline = ({ data = [], color = '#10b981', height = 26, id = 'spark' }) => {
  if (!data || data.length < 2) return null;

  const rawMin = Math.min(...data);
  const rawMax = Math.max(...data);
  const isFlat = rawMin === rawMax;

  let chartData = data;
  if (isFlat) {
    if (rawMax > 0) {
      chartData = [
        rawMax * 0.72,
        rawMax * 0.78,
        rawMax * 0.83,
        rawMax * 0.89,
        rawMax * 0.94,
        rawMax * 0.98,
        rawMax
      ];
    } else {
      chartData = [0, 0.08, 0.15, 0.08, 0.18, 0.1, 0];
    }
  }

  const min = Math.min(...chartData);
  const max = Math.max(...chartData);
  const range = max - min || 1;
  const width = 100;

  const points = chartData.map((val, idx) => {
    const x = (idx / (chartData.length - 1)) * width;
    const y = height - ((val - min) / range) * (height - 8) - 4;
    return { x, y };
  });

  let pathD = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    pathD += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }

  const lastPoint = points[points.length - 1];
  const areaD = `${pathD} L ${width},${height} L 0,${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-6 overflow-visible">
      <defs>
        <linearGradient id={`se-grad-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#se-grad-${id})`} />
      <path
        d={pathD}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastPoint.x} cy={lastPoint.y} r="2" fill={color} />
    </svg>
  );
};

const extractList = (res, ...keys) => {
  const body = res?.data;
  if (!body) return [];
  if (Array.isArray(body)) return body;
  if (Array.isArray(body.data)) return body.data;
  for (const key of keys) {
    if (Array.isArray(body[key])) return body[key];
    if (body.data && Array.isArray(body.data[key])) return body.data[key];
  }
  return [];
};

const toDateKey = (dateInput) => {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatCompactINR = (val) => formatCompactCurrency(val);

const SalesExecutiveDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isDark } = useTheme();

  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [hoveredPipelineStatus, setHoveredPipelineStatus] = useState(null);

  // Fullscreen presentation toggle
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Trend chart controls matching Dashboard.jsx
  const [trendRange, setTrendRange] = useState('1w'); // '1w' | '1m' | '1y' | 'custom'
  const [trendOffset, setTrendOffset] = useState(0);
  const [trendStartDate, setTrendStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 13);
    return d.toISOString().split('T')[0];
  });
  const [trendEndDate, setTrendEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [visibleSeries, setVisibleSeries] = useState({ revenue: true, orders: true });

  const toggleSeries = (key) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.revenue && !next.orders) return prev;
      return next;
    });
  };

  const myUserId = String(user?._id || user?.id || '');
  const displayName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : '') ||
    'Sales Executive';

  const fetchDashboardData = useCallback(async (isSilent = false) => {
    if (isSilent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [poRes, prodRes, catRes] = await Promise.all([
        getPurchaseOrdersApi(),
        getProductsApi().catch(() => ({ data: [] })),
        getCategoryApi().catch(() => ({ data: [] }))
      ]);

      const rawOrders = extractList(poRes, 'purchaseOrders', 'orders');
      const ownOrders = rawOrders.filter((o) => {
        const execId =
          o.salesExecutiveId?._id ||
          o.salesExecutiveId?.id ||
          o.salesExecutiveId ||
          o.createdBy?._id ||
          o.createdBy;
        return !execId || !myUserId || String(execId) === myUserId;
      });

      const activeProducts = extractList(prodRes, 'products').filter((p) => p.isActive !== false);
      const activeCategories = extractList(catRes, 'categories').filter((c) => c.isActive !== false);

      setOrders(ownOrders);
      setProducts(activeProducts);
      setCategories(activeCategories);
    } catch (err) {
      console.error('Error loading sales executive dashboard:', err);
      setError(err.response?.data?.message || err.message || 'Failed to load dashboard telemetry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [myUserId]);

  useEffect(() => {
    fetchDashboardData(false);
  }, [fetchDashboardData]);

  // Derived KPI & Status Breakdown
  const totalOrders = orders.length;
  const totalOrderValue = useMemo(
    () => orders.reduce((sum, o) => sum + Number(o.totalAmount || o.totalValue || 0), 0),
    [orders]
  );

  const statusBreakdown = useMemo(() => {
    const breakdown = {
      PENDING: { count: 0, value: 0 },
      APPROVED: { count: 0, value: 0 },
      DISPATCHED: { count: 0, value: 0 },
      REJECTED: { count: 0, value: 0 }
    };
    orders.forEach((o) => {
      const s = String(o.status || 'PENDING').toUpperCase();
      const val = Number(o.totalAmount || o.totalValue || 0);
      if (breakdown[s]) {
        breakdown[s].count += 1;
        breakdown[s].value += val;
      }
    });
    return breakdown;
  }, [orders]);

  const totalStatusCount =
    statusBreakdown.PENDING.count +
    statusBreakdown.APPROVED.count +
    statusBreakdown.DISPATCHED.count +
    statusBreakdown.REJECTED.count;

  // Trend Period Navigation & Data Aggregation
  const handleTrendRangeChange = (rng) => {
    setTrendRange(rng);
    setTrendOffset(0);
  };
  const handlePrevTrendPeriod = () => setTrendOffset((o) => o + 1);
  const handleNextTrendPeriod = () => setTrendOffset((o) => Math.max(0, o - 1));
  const handleResetTrendPeriod = () => setTrendOffset(0);
  const canGoNextTrend = trendRange !== 'custom' && trendOffset > 0;

  const { processedTrendData, trendPeriodInfo } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let start = new Date(today);
    let end = new Date(today);
    let label = 'Last 7 Days';
    let badge = 'This Week';

    if (trendRange === 'custom') {
      start = new Date(trendStartDate);
      end = new Date(trendEndDate);
      if (Number.isNaN(start.getTime())) start = new Date(today);
      if (Number.isNaN(end.getTime())) end = new Date(today);
      label = `${formatDateDDMMYYYY(start)} – ${formatDateDDMMYYYY(end)}`;
      badge = 'Custom';
    } else if (trendRange === '1w') {
      end.setDate(today.getDate() - trendOffset * 7);
      start = new Date(end);
      start.setDate(end.getDate() - 6);
      label = trendOffset === 0 ? 'Last 7 Days' : `${formatDateDDMMYYYY(start)} – ${formatDateDDMMYYYY(end)}`;
      badge = trendOffset === 0 ? 'This Week' : `-${trendOffset}W`;
    } else if (trendRange === '1m') {
      end.setDate(today.getDate() - trendOffset * 30);
      start = new Date(end);
      start.setDate(end.getDate() - 29);
      label = trendOffset === 0 ? 'Last 30 Days' : `${formatDateDDMMYYYY(start)} – ${formatDateDDMMYYYY(end)}`;
      badge = trendOffset === 0 ? '30 Days' : `-${trendOffset}M`;
    } else if (trendRange === '1y') {
      end.setDate(today.getDate() - trendOffset * 365);
      start = new Date(end);
      start.setDate(end.getDate() - 364);
      label = trendOffset === 0 ? 'Last 12 Months' : `${formatDateDDMMYYYY(start)} – ${formatDateDDMMYYYY(end)}`;
      badge = trendOffset === 0 ? '12 Months' : `-${trendOffset}Y`;
    }

    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    const dayMap = new Map();
    const cursor = new Date(start);
    let safety = 0;
    while (cursor <= end && safety < 400) {
      const key = toDateKey(cursor);
      dayMap.set(key, { date: key, revenue: 0, orders: 0 });
      cursor.setDate(cursor.getDate() + 1);
      safety++;
    }

    orders.forEach((o) => {
      const key = toDateKey(o.createdAt || o.orderDate || o.date);
      if (key && dayMap.has(key)) {
        const entry = dayMap.get(key);
        entry.orders += 1;
        entry.revenue += Number(o.totalAmount || o.totalValue || 0);
      }
    });

    return {
      processedTrendData: Array.from(dayMap.values()),
      trendPeriodInfo: { label, badge }
    };
  }, [orders, trendRange, trendOffset, trendStartDate, trendEndDate]);

  const trendSummary = useMemo(() => {
    const totalRev = processedTrendData.reduce((s, d) => s + Number(d.revenue || 0), 0);
    const totalOrd = processedTrendData.reduce((s, d) => s + Number(d.orders || 0), 0);
    const avgOrderValue = totalOrd > 0 ? Math.round(totalRev / totalOrd) : 0;
    const activeDays = processedTrendData.filter((d) => d.orders > 0).length;
    return { totalRev, totalOrd, avgOrderValue, activeDays };
  }, [processedTrendData]);

  // Sparklines
  const revenueSparkline = useMemo(() => {
    const vals = processedTrendData.map((d) => Number(d.revenue || 0));
    if (vals.length >= 2 && vals.some((v) => v > 0)) return vals;
    return [
      totalOrderValue * 0.72,
      totalOrderValue * 0.78,
      totalOrderValue * 0.84,
      totalOrderValue * 0.89,
      totalOrderValue * 0.94,
      totalOrderValue * 0.98,
      totalOrderValue
    ];
  }, [processedTrendData, totalOrderValue]);

  const ordersSparkline = useMemo(() => {
    const vals = processedTrendData.map((d) => Number(d.orders || 0));
    if (vals.length >= 2 && vals.some((v) => v > 0)) return vals;
    return [
      Math.max(0, totalOrders - 5),
      Math.max(0, totalOrders - 4),
      Math.max(0, totalOrders - 3),
      Math.max(0, totalOrders - 2),
      Math.max(0, totalOrders - 1),
      totalOrders
    ];
  }, [processedTrendData, totalOrders]);

  const catalogSparkline = useMemo(() => {
    const total = products.length;
    if (total <= 0) return [0, 0, 0, 0, 0, 0];
    return [
      Math.max(1, Math.round(total * 0.75)),
      Math.max(1, Math.round(total * 0.81)),
      Math.max(1, Math.round(total * 0.86)),
      Math.max(1, Math.round(total * 0.92)),
      Math.max(1, Math.round(total * 0.96)),
      total
    ];
  }, [products.length]);

  // Real-time growth deltas
  const { revenueDelta, ordersDelta } = useMemo(() => {
    const now = Date.now();
    const MS_PER_DAY = 86400000;
    const curStart = now - 30 * MS_PER_DAY;
    const prevStart = now - 60 * MS_PER_DAY;

    let curRev = 0;
    let prevRev = 0;
    let curOrd = 0;
    let prevOrd = 0;

    orders.forEach((o) => {
      const t = new Date(o.createdAt || o.orderDate || o.date || 0).getTime();
      if (Number.isNaN(t)) return;
      const amt = Number(o.totalAmount || o.totalValue || 0);
      if (t >= curStart && t <= now) {
        curRev += amt;
        curOrd += 1;
      } else if (t >= prevStart && t < curStart) {
        prevRev += amt;
        prevOrd += 1;
      }
    });

    const revPct = prevRev > 0 ? Math.round(((curRev - prevRev) / prevRev) * 100) : curRev > 0 ? 100 : 0;
    const ordPct = prevOrd > 0 ? Math.round(((curOrd - prevOrd) / prevOrd) * 100) : curOrd > 0 ? 100 : 0;

    return {
      revenueDelta: {
        delta: prevRev === 0 && curRev > 0 ? 'LIVE' : `${revPct >= 0 ? '+' : ''}${revPct}%`,
        tooltip: '30-day order value trend vs prior 30 days'
      },
      ordersDelta: {
        delta: prevOrd === 0 && curOrd > 0 ? `${curOrd} NEW` : `${ordPct >= 0 ? '+' : ''}${ordPct}%`,
        tooltip: '30-day PO volume vs prior 30 days'
      }
    };
  }, [orders]);

  // Top Metric Cards Config (matching Dashboard.jsx)
  const fulfillmentRate = totalOrders > 0 ? Math.round((statusBreakdown.DISPATCHED.count / totalOrders) * 100) : 0;
  const metricCards = [
    {
      title: 'My Order Value',
      value: formatCompactINR(totalOrderValue),
      rawValue: `₹${totalOrderValue.toLocaleString('en-IN')}`,
      icon: BiRupee,
      kpiClass: 'kpi-icon-emerald',
      glow: 'from-emerald-500/20 via-emerald-500/5 to-transparent',
      hoverBorder: 'hover:border-emerald-500/40 hover:shadow-emerald-500/10',
      path: '/purchase-orders',
      subtitle: 'My consolidated bookings',
      sparkline: revenueSparkline,
      sparkColor: isDark ? '#34d399' : '#059669',
      id: 'se-rev',
      delta: revenueDelta.delta,
      deltaTooltip: revenueDelta.tooltip
    },
    {
      title: 'My Total Orders',
      value: totalOrders,
      icon: FiShoppingBag,
      kpiClass: 'kpi-icon-blue',
      glow: 'from-blue-500/20 via-blue-500/5 to-transparent',
      hoverBorder: 'hover:border-blue-500/40 hover:shadow-blue-500/10',
      path: '/purchase-orders',
      subtitle: 'Issued PO volume',
      sparkline: ordersSparkline,
      sparkColor: isDark ? '#60a5fa' : '#2563eb',
      id: 'se-ord',
      delta: ordersDelta.delta,
      deltaTooltip: ordersDelta.tooltip
    },
    {
      title: 'Pending Review',
      value: statusBreakdown.PENDING.count,
      icon: FiClock,
      kpiClass: 'kpi-icon-amber',
      glow: 'from-amber-500/20 via-amber-500/5 to-transparent',
      hoverBorder: 'hover:border-amber-500/40 hover:shadow-amber-500/10',
      path: '/purchase-orders',
      subtitle: `${formatCompactINR(statusBreakdown.PENDING.value)} awaiting`,
      sparkline: [
        Math.max(0, statusBreakdown.PENDING.count),
        Math.max(0, statusBreakdown.PENDING.count),
        statusBreakdown.PENDING.count
      ],
      sparkColor: isDark ? '#fbbf24' : '#d97706',
      id: 'se-pend',
      delta: `${statusBreakdown.PENDING.count} OPEN`,
      deltaTooltip: 'Orders awaiting admin approval'
    },
    {
      title: 'Approved POs',
      value: statusBreakdown.APPROVED.count,
      icon: FiCheckCircle,
      kpiClass: 'kpi-icon-indigo',
      glow: 'from-indigo-500/20 via-indigo-500/5 to-transparent',
      hoverBorder: 'hover:border-indigo-500/40 hover:shadow-indigo-500/10',
      path: '/purchase-orders',
      subtitle: `${formatCompactINR(statusBreakdown.APPROVED.value)} ready`,
      sparkline: [
        Math.max(0, statusBreakdown.APPROVED.count),
        Math.max(0, statusBreakdown.APPROVED.count),
        statusBreakdown.APPROVED.count
      ],
      sparkColor: isDark ? '#818cf8' : '#4f46e5',
      id: 'se-app',
      delta: `${statusBreakdown.APPROVED.count} READY`,
      deltaTooltip: 'Approved orders queued for dispatch'
    },
    {
      title: 'Dispatched POs',
      value: statusBreakdown.DISPATCHED.count,
      icon: FiTruck,
      kpiClass: 'kpi-icon-cyan',
      glow: 'from-cyan-500/20 via-cyan-500/5 to-transparent',
      hoverBorder: 'hover:border-cyan-500/40 hover:shadow-cyan-500/10',
      path: '/purchase-orders',
      subtitle: `${formatCompactINR(statusBreakdown.DISPATCHED.value)} fulfilled`,
      sparkline: [
        Math.max(0, statusBreakdown.DISPATCHED.count),
        Math.max(0, statusBreakdown.DISPATCHED.count),
        statusBreakdown.DISPATCHED.count
      ],
      sparkColor: isDark ? '#22d3ee' : '#0891b2',
      id: 'se-disp',
      delta: `${fulfillmentRate}% RATE`,
      deltaTooltip: 'Percentage of your POs dispatched'
    },
    {
      title: 'Active Catalog',
      value: products.length,
      icon: FiBox,
      kpiClass: 'kpi-icon-purple',
      glow: 'from-purple-500/20 via-purple-500/5 to-transparent',
      hoverBorder: 'hover:border-purple-500/40 hover:shadow-purple-500/10',
      path: '/products',
      subtitle: `${categories.length} active categories`,
      sparkline: catalogSparkline,
      sparkColor: isDark ? '#c084fc' : '#7c3aed',
      id: 'se-prod',
      delta: `${products.length} SKUS`,
      deltaTooltip: `${products.length} live SKUs available in active catalog`
    }
  ];

  // Recent Own Purchase Orders & Drawer Navigation
  const recentOrders = useMemo(
    () =>
      [...orders]
        .sort((a, b) => new Date(b.createdAt || b.orderDate || 0) - new Date(a.createdAt || a.orderDate || 0))
        .slice(0, 10),
    [orders]
  );

  const selectedOrderIndex = useMemo(() => {
    if (!selectedOrder) return -1;
    return recentOrders.findIndex((o) => o._id === selectedOrder._id);
  }, [selectedOrder, recentOrders]);

  const canGoPrevOrder = selectedOrderIndex > 0;
  const canGoNextOrder = selectedOrderIndex >= 0 && selectedOrderIndex < recentOrders.length - 1;

  const handlePrevOrder = useCallback(() => {
    if (selectedOrderIndex > 0) setSelectedOrder(recentOrders[selectedOrderIndex - 1]);
  }, [selectedOrderIndex, recentOrders]);

  const handleNextOrder = useCallback(() => {
    if (selectedOrderIndex >= 0 && selectedOrderIndex < recentOrders.length - 1) {
      setSelectedOrder(recentOrders[selectedOrderIndex + 1]);
    }
  }, [selectedOrderIndex, recentOrders]);

  useEffect(() => {
    if (!selectedOrder) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedOrder(null);
      else if (e.key === 'ArrowLeft') handlePrevOrder();
      else if (e.key === 'ArrowRight') handleNextOrder();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [selectedOrder, handlePrevOrder, handleNextOrder]);

  // Active Categories with Product Count
  const categoryStats = useMemo(() => {
    const counts = {};
    products.forEach((p) => {
      const catId = p.categoryId?._id || p.categoryId || p.category?._id || p.category;
      if (catId) counts[catId] = (counts[catId] || 0) + 1;
    });
    return categories
      .map((c) => ({
        ...c,
        productCount: counts[c._id] || 0
      }))
      .sort((a, b) => b.productCount - a.productCount);
  }, [categories, products]);

  const getStatusBadge = (status) => {
    const s = (status || 'PENDING').toUpperCase();
    switch (s) {
      case 'APPROVED':
        return {
          label: 'Approved',
          icon: FiCheckCircle,
          className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
        };
      case 'DISPATCHED':
        return {
          label: 'Dispatched',
          icon: FiTruck,
          className: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
        };
      case 'REJECTED':
        return {
          label: 'Rejected',
          icon: FiXCircle,
          className: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
        };
      default:
        return {
          label: 'Pending',
          icon: FiClock,
          className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
        };
    }
  };

  return (
    <div className="space-y-8 w-full pb-12">
      {/* Top Header */}
      <PageHeader
        title={`Welcome, ${displayName}`}
        subtitle="Your purchase order velocity, status pipeline, and active product catalog."
        badge="Sales Executive"
        badgeIcon={FiTrendingUp}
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
              onClick={() => navigate('/purchase-orders?create=true')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer active:scale-95"
            >
              <FiPlus className="text-sm" />
              <span>Create PO</span>
            </button>

            <button
              type="button"
              onClick={() => fetchDashboardData(true)}
              disabled={refreshing}
              className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 shadow-xs transition-all cursor-pointer disabled:opacity-50"
              title="Refresh telemetry"
            >
              <FiRefreshCcw className={`text-sm ${refreshing ? 'animate-spin text-blue-500' : ''}`} />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-white/80 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 shadow-xs transition-all cursor-pointer"
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter TV Presentation Mode'}
            >
              {isFullscreen ? <FiMinimize2 className="text-sm" /> : <FiMaximize2 className="text-sm" />}
            </button>
          </div>
        }
      />

      {/* Error Alert */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/20 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <FiAlertCircle className="text-xl text-rose-600 dark:text-rose-400 shrink-0" />
            <span className="text-sm font-semibold">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* 1. Core KPIs & Active Catalog Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {metricCards.map((card, idx) => (
          <div
            key={idx}
            onClick={() => {
              if (card.path) navigate(card.path);
            }}
            className={`group relative overflow-hidden bg-white/85 dark:bg-slate-900/60 backdrop-blur-xl p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-sm shadow-slate-900/[0.03] transition-all duration-300 flex flex-col justify-between ${
              card.path ? `cursor-pointer hover:-translate-y-1 hover:shadow-xl ${card.hoverBorder}` : ''
            }`}
          >
            <div className={`absolute inset-0 bg-linear-to-br ${card.glow} opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none`} />

            <div className="relative z-10">
              <div className="flex items-center justify-between gap-1.5 mb-3 min-w-0">
                <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-lg ${card.kpiClass} transition-transform group-hover:scale-105 duration-300`}>
                  <card.icon />
                </div>
                {card.delta && (
                  <span
                    title={card.deltaTooltip || card.delta}
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 text-center ${card.kpiClass}`}
                  >
                    {card.delta}
                  </span>
                )}
              </div>

              <div>
                <p className="kpi-card-title text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate" title={card.title}>
                  {card.title}
                </p>
                <div className="kpi-card-value text-lg sm:text-xl xl:text-lg 2xl:text-2xl font-black text-slate-900 dark:text-white mt-1 tracking-tight truncate font-mono tabular-nums" title={card.rawValue || String(card.value)}>
                  {loading ? <SkeletonPulse className="h-7 w-28 my-1 inline-block" /> : card.value}
                </div>
                <p className="kpi-card-subtitle text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                  {card.subtitle}
                </p>
              </div>
            </div>

            {card.sparkline && card.sparkline.length > 1 && (
              <div className="relative z-10 pt-3 mt-2 border-t border-slate-100 dark:border-white/5">
                <MiniSparkline data={card.sparkline} color={card.sparkColor} height={24} id={card.id} />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 2. Performance Analytics & Order Pipeline Velocity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chart 1: My Order Value & PO Count Velocity */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white/75 dark:bg-slate-900/60 rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl shadow-slate-900/[0.04] p-6 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute -top-12 -right-12 w-48 h-48 bg-emerald-500/10 dark:bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

          <div>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-4 border-b border-slate-200/80 dark:border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl kpi-icon-emerald flex items-center justify-center text-lg border border-emerald-500/20 shadow-xs shrink-0">
                  <FiTrendingUp />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                    My Order Value &amp; PO Velocity
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>Dual-axis view of your PO value (₹) and daily order count</span>
                    <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">•</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200 hidden sm:inline">{trendPeriodInfo.label}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start lg:self-auto shrink-0 flex-wrap sm:flex-nowrap">
                <div className="inline-flex items-center h-8 p-1 rounded-xl kpi-icon-emerald">
                  {[
                    { id: '1w', label: '1W' },
                    { id: '1m', label: '1M' },
                    { id: '1y', label: '1Y' },
                    { id: 'custom', label: 'Custom' }
                  ].map((rng) => (
                    <button
                      key={rng.id}
                      type="button"
                      onClick={() => handleTrendRangeChange(rng.id)}
                      className={`h-6 px-2.5 rounded-lg transition-all uppercase text-[11px] font-bold cursor-pointer flex items-center justify-center ${
                        trendRange === rng.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {rng.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center h-8 px-1 rounded-xl bg-slate-100/90 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 shadow-xs">
                  <button
                    type="button"
                    onClick={handlePrevTrendPeriod}
                    title="Previous period"
                    className="w-6 h-6 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition-all cursor-pointer flex items-center justify-center active:scale-95"
                  >
                    <FiChevronLeft size={14} />
                  </button>

                  <div className="px-2 text-center flex items-center justify-center min-w-[76px]">
                    <span
                      onClick={trendOffset !== 0 ? handleResetTrendPeriod : undefined}
                      title={trendOffset !== 0 ? 'Click to jump to current period' : undefined}
                      className={`text-[11px] font-bold whitespace-nowrap transition-colors ${
                        trendOffset !== 0
                          ? 'text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {trendPeriodInfo.badge || trendPeriodInfo.label}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextTrendPeriod}
                    disabled={!canGoNextTrend}
                    title={canGoNextTrend ? 'Next period' : 'At current period'}
                    className={`w-6 h-6 rounded-lg transition-all flex items-center justify-center ${
                      canGoNextTrend
                        ? 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer active:scale-95'
                        : 'text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-40'
                    }`}
                  >
                    <FiChevronRight size={14} />
                  </button>
                </div>
              </div>
            </div>

            {trendRange === 'custom' && (
              <div className="flex items-center gap-2 pt-3 pb-1 flex-wrap sm:justify-end animate-in fade-in duration-200 border-b border-slate-200/60 dark:border-white/5">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <FiCalendar className="text-xs text-blue-500" />
                  Custom Range:
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <CustomDatePicker
                    label="From"
                    value={trendStartDate}
                    onChange={(val) => setTrendStartDate(val)}
                    max={trendEndDate}
                    align="left"
                  />
                  <CustomDatePicker
                    label="To"
                    value={trendEndDate}
                    onChange={(val) => setTrendEndDate(val)}
                    min={trendStartDate}
                    max={new Date().toISOString().split('T')[0]}
                    align="right"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-3 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => toggleSeries('revenue')}
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                    visibleSeries.revenue
                      ? 'bg-emerald-50/90 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                      : 'bg-slate-100/70 dark:bg-white/5 border-slate-200/60 dark:border-white/10 text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full transition-colors ${visibleSeries.revenue ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  <span>Order Value (₹)</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleSeries('orders')}
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                    visibleSeries.orders
                      ? 'bg-blue-50/90 dark:bg-blue-500/10 border-blue-200/80 dark:border-blue-500/25 text-blue-700 dark:text-blue-300 shadow-2xs'
                      : 'bg-slate-100/70 dark:bg-white/5 border-slate-200/60 dark:border-white/10 text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-sm transition-colors ${visibleSeries.orders ? 'bg-blue-500' : 'bg-slate-400'}`} />
                  <span>Orders</span>
                </button>
              </div>
              {/* <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 hidden sm:inline">
                Click legend to toggle series
              </span> */}
            </div>

            <div className="pt-2 px-5 min-h-[320px] relative group/chart">
              <button
                type="button"
                onClick={handlePrevTrendPeriod}
                title="Previous period"
                className="absolute -left-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 shadow-lg flex items-center justify-center opacity-0 group-hover/chart:opacity-90 hover:!opacity-100 hover:scale-110 hover:text-blue-600 dark:hover:text-blue-400 transition-all cursor-pointer"
              >
                <FiChevronLeft size={18} />
              </button>

              <button
                type="button"
                onClick={handleNextTrendPeriod}
                disabled={!canGoNextTrend}
                title={canGoNextTrend ? 'Next period' : 'At current period'}
                className={`absolute -right-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-white/10 shadow-lg flex items-center justify-center transition-all ${
                  canGoNextTrend
                    ? 'text-slate-700 dark:text-slate-200 opacity-0 group-hover/chart:opacity-90 hover:!opacity-100 hover:scale-110 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer'
                    : 'opacity-0 pointer-events-none'
                }`}
              >
                <FiChevronRight size={18} />
              </button>

              {loading ? (
                <ChartCardSkeleton height={320} />
              ) : (
                <VisxTrendChart
                  data={processedTrendData}
                  visibleSeries={visibleSeries}
                  height={380}
                  isDark={isDark}
                />
              )}
            </div>
          </div>

          <div className="pt-4 mt-2 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center sm:text-left">
            <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/2 border border-slate-200/70 dark:border-white/5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">Period Value</span>
              <span className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                ₹{trendSummary.totalRev.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/2 border border-slate-200/70 dark:border-white/5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">Period Orders</span>
              <span className="text-sm sm:text-base font-black text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                {trendSummary.totalOrd} Orders
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/2 border border-slate-200/70 dark:border-white/5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">Avg Order Value</span>
              <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white font-mono tabular-nums">
                ₹{trendSummary.avgOrderValue.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/2 border border-slate-200/70 dark:border-white/5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block truncate">Active Days</span>
              <span className="text-sm sm:text-base font-black text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">
                {trendSummary.activeDays} Days
              </span>
            </div>
          </div>
        </div>

        {/* Chart 2: My Order Lifecycle & Pipeline Breakdown (Donut) */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white/75 dark:bg-slate-900/60 rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xl shadow-slate-900/[0.04] p-6 relative overflow-hidden flex flex-col">
          <div className="absolute -top-12 -right-12 w-48 h-48 bg-amber-500/10 dark:bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex items-center justify-between pb-4 border-b border-slate-200/80 dark:border-white/10 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl kpi-icon-amber flex items-center justify-center text-lg border border-amber-500/20 shadow-xs">
                <FiPieChart />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  My Order Pipeline
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Status lifecycle &amp; fulfillment stage
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full kpi-icon-amber">
              4 Stages
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center min-h-[240px]">
            {loading ? (
              <DonutChartSkeleton height={230} />
            ) : totalStatusCount === 0 ? (
              <div className="h-[230px] flex flex-col items-center justify-center text-slate-400 text-xs">
                <FiPackage className="text-3xl mb-2 opacity-50" />
                <span>No orders in pipeline yet</span>
              </div>
            ) : (
              <div className="w-full flex items-center justify-center">
                <VisxPipelineDonut
                  statusBreakdown={statusBreakdown}
                  totalCount={totalStatusCount}
                  height={240}
                  isDark={isDark}
                  activeStatusKey={hoveredPipelineStatus}
                  onStatusHover={setHoveredPipelineStatus}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-4 border-t border-slate-200/80 dark:border-white/10 shrink-0">
            {[
              {
                key: 'PENDING',
                label: 'Pending',
                activeBorder: 'border-amber-400/80 dark:border-amber-500/50 ring-2 ring-amber-500/15',
                dotColor: 'bg-amber-500',
                barColor: 'bg-amber-500',
                count: statusBreakdown.PENDING.count,
                value: statusBreakdown.PENDING.value
              },
              {
                key: 'APPROVED',
                label: 'Approved',
                activeBorder: 'border-blue-400/80 dark:border-blue-500/50 ring-2 ring-blue-500/15',
                dotColor: 'bg-blue-500',
                barColor: 'bg-blue-500',
                count: statusBreakdown.APPROVED.count,
                value: statusBreakdown.APPROVED.value
              },
              {
                key: 'DISPATCHED',
                label: 'Dispatched',
                activeBorder: 'border-emerald-400/80 dark:border-emerald-500/50 ring-2 ring-emerald-500/15',
                dotColor: 'bg-emerald-500',
                barColor: 'bg-emerald-500',
                count: statusBreakdown.DISPATCHED.count,
                value: statusBreakdown.DISPATCHED.value
              },
              {
                key: 'REJECTED',
                label: 'Rejected',
                activeBorder: 'border-rose-400/80 dark:border-rose-500/50 ring-2 ring-rose-500/15',
                dotColor: 'bg-rose-500',
                barColor: 'bg-rose-500',
                count: statusBreakdown.REJECTED.count,
                value: statusBreakdown.REJECTED.value
              }
            ].map((st) => {
              const pct = totalStatusCount > 0 ? Math.round((st.count / totalStatusCount) * 100) : 0;
              const isHighlighted = hoveredPipelineStatus === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onMouseEnter={() => setHoveredPipelineStatus(st.key)}
                  onMouseLeave={() => setHoveredPipelineStatus(null)}
                  onClick={() => navigate('/purchase-orders')}
                  title={`View ${st.label} Purchase Orders`}
                  className={`group/st text-left p-2 sm:p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/2 border transition-all duration-200 flex flex-col justify-between gap-1 cursor-pointer ${
                    isHighlighted
                      ? `${st.activeBorder} -translate-y-0.5 shadow-md bg-white dark:bg-slate-800/70`
                      : 'border-slate-200/70 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs w-full">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 transition-transform ${isHighlighted ? 'scale-125' : ''} ${st.dotColor}`} />
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate text-[11px] sm:text-xs">{st.label}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <FiArrowUpRight className={`text-[11px] text-slate-400 transition-all ${isHighlighted ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-1 group-hover/st:opacity-100 group-hover/st:translate-x-0'}`} />
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300 tabular-nums">
                        {st.count}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-1 text-[11px] w-full">
                    <span className="font-bold text-slate-900 dark:text-white font-mono tabular-nums truncate text-xs" title={`₹${Number(st.value).toLocaleString('en-IN')}`}>
                      {formatCompactINR(st.value)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium tabular-nums shrink-0">({pct}%)</span>
                  </div>
                  <div className="w-full bg-slate-200/60 dark:bg-white/10 h-1.5 rounded-full overflow-hidden">
                    <div className={`h-full ${st.barColor} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Two-Column Catalog Overview: Active Products & Active Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Active Products Catalog Card */}
        <div className="bg-white/40 dark:bg-slate-900/60 backdrop-blur-xl p-6 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl flex flex-col h-[370px]">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200/80 dark:border-white/10 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl kpi-icon-purple flex items-center justify-center text-lg border border-purple-500/20">
                <FiBox />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Active Product Catalog
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Live SKUs available for purchase orders</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="px-3 py-1.5 rounded-full text-xs font-bold kpi-icon-purple flex items-center gap-1 cursor-pointer hover:opacity-90 transition-opacity"
            >
              <span>{products.length} SKUs</span>
              <FiArrowUpRight />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar space-y-2.5">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => <SkeletonPulse key={i} className="h-14 w-full rounded-2xl" />)
            ) : products.length > 0 ? (
              products.slice(0, 12).map((prod) => (
                <div
                  key={prod._id || prod.sku}
                  onClick={() => navigate('/products')}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/5 hover:border-purple-500/30 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl kpi-icon-purple flex items-center justify-center shrink-0">
                      <FiPackage className="text-sm" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{prod.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                        {prod.sku || 'No SKU'}
                        {prod.brand ? ` • ${prod.brand}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-black font-mono text-slate-900 dark:text-white">
                      {prod.price ? `₹${Number(prod.price).toLocaleString('en-IN')}` : 'Variants'}
                    </p>
                    {Array.isArray(prod.variants) && prod.variants.length > 0 && (
                      <p className="text-[10px] text-slate-400 font-medium">{prod.variants.length} variants</p>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs">
                <FiBox className="text-3xl mb-2 opacity-50" />
                <span>No active products available</span>
              </div>
            )}
          </div>
        </div>

        {/* Active Categories Card */}
        <div className="bg-white/40 dark:bg-slate-900/60 backdrop-blur-xl p-6 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl flex flex-col h-[370px]">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200/80 dark:border-white/10 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl kpi-icon-indigo flex items-center justify-center text-lg border border-indigo-500/20">
                <FiGrid />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Active Categories
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Catalog categories &amp; SKU distribution</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/categories')}
              className="px-3 py-1.5 rounded-full text-xs font-bold kpi-icon-indigo flex items-center gap-1 cursor-pointer hover:opacity-90 transition-opacity"
            >
              <span>{categories.length} Active</span>
              <FiArrowUpRight />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar space-y-2.5">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => <SkeletonPulse key={i} className="h-14 w-full rounded-2xl" />)
            ) : categoryStats.length > 0 ? (
              categoryStats.map((cat) => (
                <div
                  key={cat._id || cat.code}
                  onClick={() => navigate('/categories')}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/5 hover:border-indigo-500/30 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl kpi-icon-indigo flex items-center justify-center shrink-0">
                      <FiLayers className="text-sm" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{cat.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                        {cat.code || 'CAT'}
                        {cat.description ? ` • ${cat.description}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold font-mono px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                    {cat.productCount} SKUs
                  </span>
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs">
                <FiGrid className="text-3xl mb-2 opacity-50" />
                <span>No active categories available</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. My Recent Purchase Orders Table */}
      <div className="bg-white/60 dark:bg-slate-900/60 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl kpi-icon-emerald flex items-center justify-center text-lg border border-emerald-500/20">
              <FiPackage />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                My Recent Purchase Orders
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your latest procurement requests and current approval status
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => navigate('/purchase-orders?create=true')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-md shadow-emerald-600/20 cursor-pointer"
            >
              <FiPlus className="text-sm" />
              <span>New PO</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/purchase-orders')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-md shadow-blue-600/20 cursor-pointer"
            >
              <span>View All Orders</span>
              <FiArrowUpRight className="text-sm" />
            </button>
          </div>
        </div>

        <div className="overflow-auto max-h-[420px] custom-scrollbar">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead className="sticky top-0 z-20 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md">
              <tr className="border-b border-slate-200/80 dark:border-white/10 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                <th className="px-4 py-3.5 text-center w-14">S.No</th>
                <th className="px-5 py-3.5">PO Number</th>
                <th className="px-5 py-3.5">Company</th>
                <th className="px-5 py-3.5">Purchasing Firm</th>
                <th className="px-4 py-3.5">Brand</th>
                <th className="px-4 py-3.5">State</th>
                <th className="px-4 py-3.5 text-center">Items</th>
                <th className="px-4 py-3.5 text-right">Total Amount</th>
                <th className="px-4 py-3.5 text-center">Status</th>
                <th className="px-5 py-3.5">Date Created</th>
                <th className="sticky right-0 z-30 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3.5 text-right shadow-[-6px_0_12px_-4px_rgba(0,0,0,0.06)] dark:shadow-[-6px_0_12px_-4px_rgba(0,0,0,0.3)]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 text-xs">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => <TableRowSkeleton key={idx} cols={11} />)
              ) : recentOrders.length > 0 ? (
                recentOrders.map((order, idx) => {
                  const orderNum = order.poNumber || order.orderNumber || order.orderId || `#ORD-${order._id?.slice(-6) || idx + 1}`;
                  const companyTitle = order.companyId?.name || 'Company';
                  const companyCode = order.companyId?.code;
                  const firmTitle = order.firmId?.firmName || 'Firm Buyer';
                  const firmCode = order.firmId?.firmCode;
                  const firmCity = order.firmId?.city;
                  const itemCount = Array.isArray(order.items) ? order.items.length : 0;
                  const totalUnits = Array.isArray(order.items) ? order.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0) : 0;
                  const badge = getStatusBadge(order.status);
                  const BadgeIcon = badge.icon;

                  return (
                    <tr key={order._id || idx} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-3.5 text-center font-mono font-medium text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-5 py-3.5 font-mono font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-1.5">
                          <span>{orderNum}</span>
                          <CopyButton text={orderNum} />
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{companyTitle}</span>
                          {companyCode && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                              {companyCode}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-white">{firmTitle}</span>
                            {firmCode && (
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20">
                                {firmCode}
                              </span>
                            )}
                          </div>
                          {firmCity && (
                            <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <FiMapPin className="text-[10px]" /> {firmCity}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {order.brand ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                            <FiTag className="text-[10px]" />
                            {order.brand}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {order.state ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                            <FiMapPin className="text-[10px]" />
                            {order.state}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          <FiBox className="text-blue-500 text-[10px]" />
                          <span>{itemCount} ({totalUnits})</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                        ₹{Number(order.totalAmount || order.totalValue || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}>
                          <BadgeIcon className="text-[11px]" />
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400 text-[11px]">
                        {formatDateTimeDDMMYYYY(order.createdAt || order.orderDate)}
                      </td>
                      <td className="sticky right-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3.5 text-right shadow-[-6px_0_12px_-4px_rgba(0,0,0,0.06)] dark:shadow-[-6px_0_12px_-4px_rgba(0,0,0,0.3)]">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(order)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 border border-blue-200/60 dark:border-blue-500/20 rounded-xl transition-all cursor-pointer"
                          title="Quick Preview"
                        >
                          <FiEye size={13} />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={11} className="px-6 py-12 text-center text-slate-400">
                    <FiShoppingBag className="mx-auto text-3xl mb-2 opacity-50" />
                    <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No purchase orders found</p>
                    <p className="text-xs mt-1">Create your first purchase order to start tracking your pipeline.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Quick-View Slide-Over Drawer (matching Dashboard.jsx) */}
      {selectedOrder &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex justify-end">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
              onClick={() => setSelectedOrder(null)}
            />
            <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-250">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02]">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Purchase Order Snapshot
                  </p>
                  <h3 className="text-lg font-black font-mono text-slate-900 dark:text-white">
                    {selectedOrder.poNumber || selectedOrder.orderNumber || selectedOrder._id}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 mr-1">
                    <button
                      type="button"
                      onClick={handlePrevOrder}
                      disabled={!canGoPrevOrder}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                      title="Previous Order"
                    >
                      <FiChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextOrder}
                      disabled={!canGoNextOrder}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                      title="Next Order"
                    >
                      <FiChevronRight size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <FiX size={18} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Trading Company</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mt-1">
                      <FiBriefcase className="text-blue-500 shrink-0" />
                      {selectedOrder.companyId?.name || '—'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Purchasing Firm</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mt-1">
                      <FiMapPin className="text-indigo-500 shrink-0" />
                      {selectedOrder.firmId?.firmName || '—'}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200">
                    Line Items ({Array.isArray(selectedOrder.items) ? selectedOrder.items.length : 0})
                  </div>
                  <div className="divide-y divide-slate-200/60 dark:divide-white/5">
                    {(selectedOrder.items || []).map((it, i) => (
                      <div key={it._id || i} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {it.productNameSnapshot || it.productId?.name || 'Product'}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400">
                            {it.skuSnapshot || it.productId?.sku || '-'} • Qty: {it.quantity} × ₹{Number(it.unitPrice || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                          ₹{Number(it.totalPrice || (it.quantity || 0) * (it.unitPrice || 0)).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-400 block">Total Amount</span>
                  <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    ₹{Number(selectedOrder.totalAmount || selectedOrder.totalValue || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedOrder._id || selectedOrder.id;
                    setSelectedOrder(null);
                    navigate(`/purchase-orders?orderId=${encodeURIComponent(id || '')}`);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 cursor-pointer"
                >
                  <span>Go to Purchase Orders</span>
                  <FiArrowUpRight size={14} />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default SalesExecutiveDashboard;
