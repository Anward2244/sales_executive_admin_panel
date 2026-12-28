import React, { useState, useEffect } from 'react';
import {
  FiSettings,
  FiSun,
  FiMoon,
  FiBell,
  FiBellOff,
  FiVolume2,
  FiVolumeX,
  FiVolume1,
  FiLayout,
  FiCheck,
  FiCheckCircle,
  FiAlertCircle,
  FiAlertTriangle,
  FiTrash2,
  FiMonitor,
  FiZap,
  FiSliders,
  FiClock,
  FiLayers,
  FiActivity,
  FiShield,
  FiHelpCircle,
  FiInfo,
  FiExternalLink,
  FiCompass,
  FiSmartphone,
  FiRefreshCw,
  FiChevronDown,
  FiChevronUp,
  FiCopy,
  FiEye,
  FiX,
  FiArrowRight,
  FiMessageSquare,
  FiShoppingBag,
  FiPackage,
  FiUsers,
  FiFileText,
  FiImage,
  FiLock,
  FiUnlock,
  FiGlobe,
  FiTerminal,
  FiBriefcase,
  FiUserCheck,
  FiMail,
  FiPlay,
  FiPause
} from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useConfirm } from '@/context/ConfirmationContext';
import CustomDropdown from '@/components/ui/CustomDropdown';
import PageHeader from '@/components/ui/PageHeader';
import {
  getNotificationSettings,
  saveNotificationSettings,
  isBrowserNotificationSupported,
  getNotificationPermission,
  fetchWebPushConfig,
  fetchWebPushSubscriptions,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  sendTestWebPushNotification,
  getCurrentPushSubscription,
  showBrowserNotification,
  playNotificationSound,
  isQuietHoursActive,
  isSecureOrigin,
  DEFAULT_NOTIFICATION_SETTINGS,
  isPollingEnabled,
  getPollingInterval
} from '@/utils/browserNotifications';
import {
  useDisplayPreferences,
  saveDisplayPreferences,
  DEFAULT_DISPLAY_PREFERENCES
} from '@/utils/displayPreferences';
import appIconImg from '@/assets/whatnot_icon.png';

const POLLING_CHANNELS = [
  {
    key: 'dashboard',
    label: 'Dashboard Metrics',
    moduleBadge: 'Dashboard',
    route: '/dashboard',
    desc: 'Real-time telemetry for revenue charts, order counts, company distributions, and sales executive rankings.',
    icon: FiActivity,
    color: 'text-purple-500 bg-purple-500/10 border-purple-500/20',
    defaultInterval: 30
  },
  {
    key: 'users',
    label: 'Users & Team Accounts',
    moduleBadge: 'Users',
    route: '/users',
    desc: 'Live tracking of user accounts, team member statuses, roles, and latest activity timestamps.',
    icon: FiUsers,
    color: 'text-blue-500 bg-blue-500/10 border-blue-500/20',
    defaultInterval: 15
  },
  {
    key: 'firmOnboarding',
    aliasKey: 'onboarding',
    label: 'Firm Onboarding Requests',
    moduleBadge: 'Firm Onboarding',
    route: '/firms/onboarding',
    desc: 'Monitors incoming onboarding requests, verification statuses, and pending action badges.',
    icon: FiBriefcase,
    color: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
    defaultInterval: 15
  },
  {
    key: 'firmAdminOnboarding',
    label: 'Admin Onboarding & Creators',
    moduleBadge: 'Admin Onboard',
    route: '/firms/admin-onboard',
    desc: 'Real-time telemetry for admin direct onboarding, company distributions, and sales creator analytics.',
    icon: FiUserCheck,
    color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
    defaultInterval: 15
  },
  {
    key: 'notifications',
    label: 'In-App Notifications',
    moduleBadge: 'Alerts',
    route: '/notifications',
    desc: 'Live delivery of system announcements, purchase order events, and unread bell badge counts.',
    icon: FiBell,
    color: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
    defaultInterval: 15
  },
  {
    key: 'emailNotifications',
    label: 'Email Logs & Dispatch Queues',
    moduleBadge: 'Email Logs',
    route: '/notifications/email',
    desc: 'Tracks sent, failed, and queued transactional emails, recipients, and dispatch diagnostics.',
    icon: FiMail,
    color: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
    defaultInterval: 20
  },
  {
    key: 'orders',
    label: 'Purchase Orders & Dispatch',
    moduleBadge: 'Orders',
    route: '/orders',
    desc: 'Real-time alerts when sales reps create POs or when dispatch approvals occur.',
    icon: FiShoppingBag,
    color: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
    defaultInterval: 30
  }
];

const POLLING_INTERVAL_OPTIONS = [
  { value: 10, label: '10s (High-Frequency)' },
  { value: 15, label: '15s (Realtime)' },
  { value: 20, label: '20s (Fast)' },
  { value: 30, label: '30s (Default)' },
  { value: 60, label: '60s (Standard)' },
  { value: 120, label: '2 mins (Eco)' }
];

const getInitialStorage = () => {
  try {
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        const val = localStorage.getItem(key) || '';
        totalBytes += (key.length + val.length) * 2;
      }
    }
    return {
      usedKb: (totalBytes / 1024).toFixed(1),
      itemsCount: localStorage.length
    };
  } catch {
    return { usedKb: '0', itemsCount: 0 };
  }
};

const Settings = () => {
  const navigate = useNavigate();
  const { setTheme, toggleTheme, isDark } = useTheme();
  const { user } = useAuth();
  const confirmModal = useConfirm();

  // Active Tab
  const [activeTab, setActiveTab] = useState('appearance'); // 'appearance', 'notifications', 'display', 'system'

  // Notification / Toast Feedback banner
  const [feedback, setFeedback] = useState(null);

  // Notification Settings State
  const [notificationConfig, setNotificationConfig] = useState(() => getNotificationSettings());
  const [browserPermission, setBrowserPermission] = useState(() => getNotificationPermission());
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [webPushConfig, setWebPushConfig] = useState(null);
  const [webPushSubscriptions, setWebPushSubscriptions] = useState([]);
  const [fcmWebTokens, setFcmWebTokens] = useState([]);
  const [currentEndpoint, setCurrentEndpoint] = useState('');
  const [webPushLoading, setWebPushLoading] = useState(false);
  const [webPushError, setWebPushError] = useState(null);
  const [isTestingPush, setIsTestingPush] = useState(false);
  const [unsubscribingKey, setUnsubscribingKey] = useState(null);
  const [previewTab, setPreviewTab] = useState('os'); // 'os' | 'toast'

  // Load Web Push config & active subscriptions from backend APIs
  const loadWebPushState = async () => {
    setWebPushLoading(true);
    setWebPushError(null);
    try {
      const [config, subs, localSub] = await Promise.all([
        fetchWebPushConfig().catch(() => null),
        fetchWebPushSubscriptions().catch(() => ({ webPushSubscriptions: [], fcmWebTokens: [] })),
        getCurrentPushSubscription().catch(() => null)
      ]);
      setWebPushConfig(config);
      setWebPushSubscriptions(subs.webPushSubscriptions || []);
      setFcmWebTokens(subs.fcmWebTokens || []);
      setCurrentEndpoint(localSub?.endpoint || '');
      setBrowserPermission(getNotificationPermission());
    } catch (err) {
      setWebPushError(err.response?.data?.message || err.message || 'Failed to load Web Push status.');
    } finally {
      setWebPushLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'notifications') {
      loadWebPushState();
    }
  }, [activeTab]);

  useEffect(() => {
    const onWebPushUpdated = () => {
      if (activeTab === 'notifications') {
        loadWebPushState();
      }
    };
    window.addEventListener('WhatnotSales:web-push-updated', onWebPushUpdated);
    return () => window.removeEventListener('WhatnotSales:web-push-updated', onWebPushUpdated);
  }, [activeTab]);

  // Display Preferences State (Managed globally via useDisplayPreferences)
  const { preferences: displayPrefs, updatePreference: updateDisplayPrefState, setPreferences: setDisplayPrefs } = useDisplayPreferences();

  // Local Storage Usage calculation initialized lazily
  const [storageUsage, setStorageUsage] = useState(getInitialStorage);

  const refreshStorage = () => {
    setStorageUsage(getInitialStorage());
  };

  const triggerFeedback = (msg, type = 'success') => {
    setFeedback({ msg, type });
    setTimeout(() => {
      setFeedback(null);
    }, 3500);
  };

  // Sync display preferences
  const updateDisplayPref = (key, value) => {
    updateDisplayPrefState(key, value);
    triggerFeedback('Display preference updated');
  };

  // Handle Notification master switch updates
  const handleNotificationToggle = (key) => {
    const updated = {
      ...notificationConfig,
      [key]: !notificationConfig[key]
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(
      `${key === 'browserAlertsEnabled' ? 'Desktop alerts' : key === 'soundEnabled' ? 'Sound alerts' : 'Toast alerts'} ${updated[key] ? 'enabled' : 'disabled'
      }`
    );
  };

  // Handle category notification toggles
  const handleCategoryToggle = (categoryKey) => {
    const updated = {
      ...notificationConfig,
      categories: {
        ...notificationConfig.categories,
        [categoryKey]: !notificationConfig.categories?.[categoryKey]
      }
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(`Alerts for ${categoryKey} updated`);
  };

  // Handle Polling interval change
  const handleIntervalChange = (categoryKey, seconds) => {
    const updatedIntervals = {
      ...notificationConfig.pollingIntervals,
      [categoryKey]: Number(seconds)
    };
    // Also sync alias if present (e.g. firmOnboarding -> onboarding)
    const channel = POLLING_CHANNELS.find((c) => c.key === categoryKey);
    if (channel?.aliasKey) {
      updatedIntervals[channel.aliasKey] = Number(seconds);
    }

    const updated = {
      ...notificationConfig,
      pollingIntervals: updatedIntervals
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(`Refresh interval for ${categoryKey} set to ${seconds}s`);
  };

  // Bulk set all polling intervals via presets (e.g., 10s, 15s, 30s, 60s)
  const handleBulkPollingPreset = (presetSec) => {
    const updatedIntervals = { ...notificationConfig.pollingIntervals };
    POLLING_CHANNELS.forEach((ch) => {
      updatedIntervals[ch.key] = Number(presetSec);
      if (ch.aliasKey) {
        updatedIntervals[ch.aliasKey] = Number(presetSec);
      }
    });
    const updated = {
      ...notificationConfig,
      pollingIntervals: updatedIntervals
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(`All polling intervals set to ${presetSec}s preset`);
  };

  // Toggle all polling channels on or off simultaneously
  const handleToggleAllPolling = (enable) => {
    const updatedCategories = { ...notificationConfig.categories };
    POLLING_CHANNELS.forEach((ch) => {
      updatedCategories[ch.key] = enable;
      if (ch.aliasKey) {
        updatedCategories[ch.aliasKey] = enable;
      }
    });
    const updated = {
      ...notificationConfig,
      categories: updatedCategories
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(`All background data polling ${enable ? 'resumed' : 'paused'}`);
  };

  // Reset polling channels to recommended factory defaults
  const handleResetPollingDefaults = () => {
    const updatedIntervals = { ...notificationConfig.pollingIntervals };
    const updatedCategories = { ...notificationConfig.categories };
    POLLING_CHANNELS.forEach((ch) => {
      updatedIntervals[ch.key] = ch.defaultInterval;
      if (ch.aliasKey) {
        updatedIntervals[ch.aliasKey] = ch.defaultInterval;
      }
      updatedCategories[ch.key] = true;
      if (ch.aliasKey) {
        updatedCategories[ch.aliasKey] = true;
      }
    });
    const updated = {
      ...notificationConfig,
      categories: updatedCategories,
      pollingIntervals: updatedIntervals
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback('Polling channels reset to default intervals');
  };

  // Refresh browser permission status and backend Web Push state
  const handleRefreshPermission = () => {
    const perm = getNotificationPermission();
    setBrowserPermission(perm);
    loadWebPushState();
    triggerFeedback(`Browser permission: ${perm}. Web Push status synced.`);
  };

  // Sound type change
  const handleSoundTypeChange = (tone) => {
    const updated = {
      ...notificationConfig,
      soundType: tone
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    playNotificationSound(tone, notificationConfig.soundVolume);
    triggerFeedback(`Chime tone set to ${tone.toUpperCase()}`);
  };

  // Sound volume change
  const handleSoundVolumeChange = (vol) => {
    const volume = Number(vol);
    const updated = {
      ...notificationConfig,
      soundVolume: volume
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    playNotificationSound(notificationConfig.soundType, volume);
    triggerFeedback(`Volume set to ${Math.round(volume * 100)}%`);
  };

  // Toast duration change
  const handleToastDurationChange = (durationMs) => {
    const ms = Number(durationMs);
    const updated = {
      ...notificationConfig,
      toastDuration: ms
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(`Toast auto-dismiss set to ${ms === 0 ? 'Manual Dismiss' : ms / 1000 + 's'}`);
  };

  // Toast position change
  const handleToastPositionChange = (position) => {
    const updated = {
      ...notificationConfig,
      toastPosition: position
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(`Toast placement set to ${position}`);
  };

  // Quiet hours toggle & time
  const handleQuietHoursToggle = () => {
    const updated = {
      ...notificationConfig,
      quietHoursEnabled: !notificationConfig.quietHoursEnabled
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
    triggerFeedback(`Quiet Hours (Do Not Disturb) ${updated.quietHoursEnabled ? 'enabled' : 'disabled'}`);
  };

  const handleQuietHoursTimeChange = (field, val) => {
    const updated = {
      ...notificationConfig,
      [field]: val
    };
    const saved = saveNotificationSettings(updated);
    setNotificationConfig(saved);
  };

  // Request native permission and subscribe browser via Web Push APIs
  const handleRequestPermission = async (forceRenew = false) => {
    setIsRequestingPermission(true);
    setWebPushError(null);
    try {
      const isSec = isSecureOrigin();
      const result = await subscribeToWebPush({ forceRenew });
      const currentPerm = result.permission || getNotificationPermission();
      setBrowserPermission(currentPerm);

      if (result.success) {
        triggerFeedback('Web Push subscribed! This browser is now registered for real-time alerts.');
        await loadWebPushState();
      } else if (currentPerm === 'denied' || !isSec) {
        const msg = !isSec
          ? 'Web Push requires HTTPS (or localhost). Please open the admin panel over a secure origin.'
          : (result.error || 'Notifications are blocked in your browser site settings.');
        setWebPushError(msg);
        triggerFeedback(msg, 'error');
      } else {
        setWebPushError(result.error || null);
        triggerFeedback(result.error || 'Notification request was dismissed or unsupported.', currentPerm === 'granted' ? 'error' : 'info');
      }
    } finally {
      setIsRequestingPermission(false);
    }
  };

  // Unsubscribe a specific endpoint / FCM token or all devices
  const handleUnsubscribeWebPush = async ({ endpoint, fcmToken, all = false } = {}) => {
    const key = all ? 'ALL' : (endpoint || fcmToken || 'CURRENT');
    setUnsubscribingKey(key);
    setWebPushError(null);
    try {
      await unsubscribeFromWebPush({ endpoint, fcmToken, all });
      triggerFeedback(all ? 'Unsubscribed all Web Push devices.' : 'Web Push subscription removed.');
      await loadWebPushState();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to unsubscribe.';
      setWebPushError(msg);
      triggerFeedback(msg, 'error');
    } finally {
      setUnsubscribingKey(null);
    }
  };

  // Test sound
  const handleTestSound = (customTone) => {
    const tone = customTone || notificationConfig.soundType || 'chime';
    playNotificationSound(tone, notificationConfig.soundVolume);
    triggerFeedback(`Auditioning "${tone}" sound chime`);
  };

  // Test Web Push notification via POST /notifications/web-push/test
  const handleTestNotification = async () => {
    if (!isBrowserNotificationSupported()) {
      triggerFeedback('Notifications are not supported in this browser.', 'error');
      return;
    }
    if (browserPermission !== 'granted') {
      triggerFeedback(`Browser permission is "${browserPermission}". Please click "Enable Desktop Alerts" or unblock in your browser.`, 'error');
      return;
    }

    setIsTestingPush(true);
    try {
      const res = await sendTestWebPushNotification({
        title: 'Whatnot Admin Web Push Active',
        message: 'Browser alerts are connected for real-time PO updates.',
        url: '/purchase-orders'
      });
      playNotificationSound(notificationConfig.soundType, notificationConfig.soundVolume);
      triggerFeedback(res?.message || 'Test Web Push alert sent via server!');
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message || 'Failed to send test Web Push.';
      setWebPushError(errMsg);
      triggerFeedback(errMsg, 'error');
      // Still show local alert fallback so user can verify OS notification rendering
      showBrowserNotification({
        title: 'Whatnot Admin Web Push Active',
        body: 'Browser alerts are connected for real-time PO updates.',
        path: '/purchase-orders',
        tag: `test-whatnot-alert-${Date.now()}`
      });
    } finally {
      setIsTestingPush(false);
    }
  };

  // Reset all preferences
  const handleResetPreferences = async () => {
    if (confirmModal?.confirm) {
      const confirmed = await confirmModal.confirm(
        'Are you sure you want to reset all panel settings and theme preferences back to default (Light Mode)?'
      );
      if (!confirmed) return;
    } else if (!window.confirm('Reset all panel settings to default (Light Mode)?')) {
      return;
    }

    // Set theme to light
    setTheme('light');

    // Reset notifications
    saveNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
    setNotificationConfig(DEFAULT_NOTIFICATION_SETTINGS);

    // Reset display prefs
    saveDisplayPreferences(DEFAULT_DISPLAY_PREFERENCES);
    setDisplayPrefs(DEFAULT_DISPLAY_PREFERENCES);

    refreshStorage();
    triggerFeedback('All settings successfully reset to defaults');
  };

  return (
    <div className="min-h-full pb-16 relative">
      {/* Page Header */}
      <PageHeader
        title="Panel Settings"
        icon={FiSettings}
        description="Manage theme, notifications, and panel preferences."
      />

      {/* Floating Status / Feedback Toast */}
      {feedback && (
        <div
          className={`fixed z-50 animate-in fade-in slide-in-from-top-3 duration-200 pointer-events-auto ${
            notificationConfig.toastPosition === 'bottom-right'
              ? 'bottom-6 right-6'
              : notificationConfig.toastPosition === 'top-center'
                ? 'top-20 left-1/2 -translate-x-1/2'
                : 'top-20 right-6'
          }`}
        >
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border backdrop-blur-xl ${
              feedback.type === 'error'
                ? 'bg-rose-500/95 text-white border-rose-400/30 shadow-rose-500/20'
                : 'bg-emerald-600/95 text-white border-emerald-400/30 shadow-emerald-500/20'
            }`}
          >
            {feedback.type === 'error' ? (
              <FiAlertCircle className="text-lg shrink-0" />
            ) : (
              <FiCheckCircle className="text-lg shrink-0" />
            )}
            <span className="text-xs sm:text-sm font-semibold tracking-wide">{feedback.msg}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 hover:bg-white/20 rounded-lg transition-colors cursor-pointer text-white/80 hover:text-white -mr-1"
            >
              <FiX className="text-sm" />
            </button>
          </div>
        </div>
      )}

      {/* Primary Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-6 border-b border-slate-200/80 dark:border-white/10">
        <button
          type="button"
          onClick={() => setActiveTab('appearance')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'appearance'
            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
            : 'bg-white/60 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/70 dark:border-transparent'
            }`}
        >
          {isDark ? <FiMoon className="text-sm" /> : <FiSun className="text-sm" />}
          Theme & Appearance
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'notifications'
            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
            : 'bg-white/60 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/70 dark:border-transparent'
            }`}
        >
          <FiBell className="text-sm" />
          Notifications & Alerts
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('display')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'display'
            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
            : 'bg-white/60 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/70 dark:border-transparent'
            }`}
        >
          <FiLayout className="text-sm" />
          Display & Layout
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('system')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${activeTab === 'system'
            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
            : 'bg-white/60 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/70 dark:border-transparent'
            }`}
        >
          <FiMonitor className="text-sm" />
          System & Storage
        </button>
      </div>

      {/* ========================================================
          TAB 1: THEME & APPEARANCE (PRIMARY FOCUS)
          ======================================================== */}
      {activeTab === 'appearance' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Main Interactive Theme Toggle Banner */}
          <div
            className={`p-6 sm:p-7 rounded-3xl border transition-all relative overflow-hidden backdrop-blur-xl ${isDark
              ? 'bg-slate-900/60 border-white/10 shadow-2xl shadow-black/40'
              : 'bg-white/80 border-slate-200/80 shadow-xl shadow-slate-900/5'
              }`}
          >
            {/* Ambient Background Decorative Glow */}
            <div
              className={`absolute -right-16 -top-16 w-64 h-64 rounded-full pointer-events-none filter blur-3xl opacity-30 ${isDark ? 'bg-blue-600' : 'bg-amber-400'
                }`}
            />

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
              <div className="flex items-center gap-4">
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shrink-0 transition-transform duration-300 shadow-md ${isDark
                    ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-blue-500/10'
                    : 'bg-amber-500/15 text-amber-500 border border-amber-400/40 shadow-amber-500/10'
                    }`}
                >
                  {isDark ? <FiMoon /> : <FiSun />}
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                      Theme Mode: {isDark ? 'Dark Theme' : 'Light Theme (Preferred)'}
                    </h2>
                    <span
                      className={`text-[10px] uppercase font-black px-2 py-0.5 rounded-full border ${!isDark
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                        : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                        }`}
                    >
                      {!isDark ? 'Active Default' : 'Active'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl">
                    Toggle instantly between crisp daylight light mode and low-glare dark mode.
                    Changes apply immediately across all navigation, cards, tables, and dialogs.
                  </p>
                </div>
              </div>

              {/* Master Theme Toggle Switch */}
              <div className="flex items-center gap-3 self-end sm:self-center">
                <span
                  className={`text-xs font-bold transition-colors ${!isDark ? 'text-amber-600 dark:text-amber-400 font-extrabold' : 'text-slate-400'
                    }`}
                >
                  Light
                </span>

                <button
                  type="button"
                  id="theme-toggle-master"
                  onClick={() => {
                    toggleTheme();
                    triggerFeedback(`Switched to ${isDark ? 'Light' : 'Dark'} theme`);
                  }}
                  className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out focus:outline-none shadow-inner ${isDark ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  role="switch"
                  aria-checked={isDark}
                  title={`Click to switch to ${isDark ? 'Light' : 'Dark'} Mode`}
                >
                  <span className="sr-only">Toggle Theme</span>
                  <span
                    className={`pointer-events-none inline-flex h-7 w-7 transform items-center justify-center rounded-full bg-white text-xs shadow-md ring-0 transition duration-300 ease-in-out ${isDark ? 'translate-x-8 text-blue-600' : 'translate-x-0 text-amber-500'
                      }`}
                  >
                    {isDark ? <FiMoon /> : <FiSun />}
                  </span>
                </button>

                <span
                  className={`text-xs font-bold transition-colors ${isDark ? 'text-blue-400 font-extrabold' : 'text-slate-500'
                    }`}
                >
                  Dark
                </span>
              </div>
            </div>
          </div>

          {/* Visual Theme Selection Cards */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <FiLayers className="text-blue-500" /> Theme Palettes
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click a card below to switch themes
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* LIGHT THEME CARD */}
              <div
                onClick={() => {
                  setTheme('light');
                  triggerFeedback('Light Theme selected');
                }}
                className={`p-5 rounded-3xl border-2 transition-all duration-300 cursor-pointer relative overflow-hidden group ${!isDark
                  ? 'border-blue-600 bg-white shadow-xl shadow-blue-500/10 ring-4 ring-blue-500/10'
                  : 'border-slate-200/50 dark:border-white/10 bg-white/40 dark:bg-slate-900/30 hover:border-blue-400/50'
                  }`}
              >
                {!isDark && (
                  <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider shadow-md shadow-blue-600/30">
                    <FiCheck className="text-sm stroke-[3]" /> Active Theme
                  </div>
                )}

                {/* Mock UI Preview (Light) */}
                <div className="w-full h-32 rounded-2xl bg-linear-to-br from-white via-sky-50 to-blue-100 border border-slate-200 p-3 flex flex-col justify-between overflow-hidden shadow-inner mb-4">
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    </div>
                    <div className="w-24 h-2 bg-slate-200 rounded-full" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-14 rounded-xl bg-white border border-slate-200/80 p-2 shadow-xs flex flex-col justify-between">
                      <div className="w-6 h-1.5 bg-blue-500 rounded-full" />
                      <div className="w-10 h-3 bg-slate-800 rounded-sm font-bold text-[9px] flex items-center justify-center text-white">
                        $48.2k
                      </div>
                    </div>
                    <div className="h-14 rounded-xl bg-white border border-slate-200/80 p-2 shadow-xs flex flex-col justify-between">
                      <div className="w-6 h-1.5 bg-emerald-500 rounded-full" />
                      <div className="w-8 h-3 bg-emerald-600 rounded-sm font-bold text-[9px] flex items-center justify-center text-white">
                        +14%
                      </div>
                    </div>
                    <div className="h-14 rounded-xl bg-white border border-slate-200/80 p-2 shadow-xs flex flex-col justify-between">
                      <div className="w-6 h-1.5 bg-indigo-500 rounded-full" />
                      <div className="w-9 h-3 bg-slate-400 rounded-sm" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-black text-base text-slate-900 dark:text-white">
                        Light Mode
                      </h4>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                        Default
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Crisp, modern daylight palette tailored for high-contrast viewing and long working hours.
                    </p>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${!isDark
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-600'
                      }`}
                  >
                    {!isDark && <FiCheck className="text-xs stroke-[3]" />}
                  </div>
                </div>
              </div>

              {/* DARK THEME CARD */}
              <div
                onClick={() => {
                  setTheme('dark');
                  triggerFeedback('Dark Theme selected');
                }}
                className={`p-5 rounded-3xl border-2 transition-all duration-300 cursor-pointer relative overflow-hidden group ${isDark
                  ? 'border-blue-500 bg-slate-900 shadow-xl shadow-blue-500/10 ring-4 ring-blue-500/10'
                  : 'border-slate-200/50 dark:border-white/10 bg-white/80 dark:bg-slate-900/30 hover:border-blue-400/50'
                  }`}
              >
                {isDark && (
                  <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider shadow-md shadow-blue-600/30">
                    <FiCheck className="text-sm stroke-[3]" /> Active Theme
                  </div>
                )}

                {/* Mock UI Preview (Dark) */}
                <div className="w-full h-32 rounded-2xl bg-linear-to-br from-slate-950 via-slate-900 to-blue-950 border border-white/10 p-3 flex flex-col justify-between overflow-hidden shadow-inner mb-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    </div>
                    <div className="w-24 h-2 bg-white/10 rounded-full" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-14 rounded-xl bg-slate-900/80 border border-white/10 p-2 shadow-xs flex flex-col justify-between">
                      <div className="w-6 h-1.5 bg-blue-400 rounded-full" />
                      <div className="w-10 h-3 bg-blue-600 rounded-sm font-bold text-[9px] flex items-center justify-center text-white">
                        $48.2k
                      </div>
                    </div>
                    <div className="h-14 rounded-xl bg-slate-900/80 border border-white/10 p-2 shadow-xs flex flex-col justify-between">
                      <div className="w-6 h-1.5 bg-emerald-400 rounded-full" />
                      <div className="w-8 h-3 bg-emerald-600 rounded-sm font-bold text-[9px] flex items-center justify-center text-white">
                        +14%
                      </div>
                    </div>
                    <div className="h-14 rounded-xl bg-slate-900/80 border border-white/10 p-2 shadow-xs flex flex-col justify-between">
                      <div className="w-6 h-1.5 bg-indigo-400 rounded-full" />
                      <div className="w-9 h-3 bg-white/20 rounded-sm" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-black text-base text-slate-900 dark:text-white">
                      Dark Space Mode
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Deep slate, dark cobalt accents and low-light styling for night usage and minimal eye strain.
                    </p>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${isDark
                      ? 'border-blue-500 bg-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-600'
                      }`}
                  >
                    {isDark && <FiCheck className="text-xs stroke-[3]" />}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Additional Visual Polish Preferences */}
          <div
            className={`p-6 rounded-3xl border backdrop-blur-xl ${isDark
              ? 'bg-slate-900/50 border-white/10'
              : 'bg-white/40 border-slate-200/80 shadow-xl shadow-slate-500/30'
              }`}
          >
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
              <FiZap className="text-amber-500" /> Visual & Motion Accents
            </h3>

            <div className="space-y-4">
              {/* Ambient Glow Animations */}
              <div className="flex items-center justify-between py-2 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Ambient Glow Fluid Animation
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Renders dynamic background color orbs that gently drift and illuminate sidebar cards.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateDisplayPref('ambientGlow', !displayPrefs.ambientGlow)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${displayPrefs.ambientGlow ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  role="switch"
                  aria-checked={displayPrefs.ambientGlow}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${displayPrefs.ambientGlow ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>

              {/* Auto Scroll to Top */}
              <div className="flex items-center justify-between py-2">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Floating 'Back to Top' Button
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Displays a quick smooth-scroll trigger when reviewing long tables and catalog lists.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateDisplayPref('autoScrollToTop', !displayPrefs.autoScrollToTop)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${displayPrefs.autoScrollToTop ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  role="switch"
                  aria-checked={displayPrefs.autoScrollToTop}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${displayPrefs.autoScrollToTop ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 2: NOTIFICATIONS, CUSTOMIZATION & BROWSER GUIDE
          ======================================================== */}
      {activeTab === 'notifications' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* 1. Hero Permission Status & Quick Action Card */}
          <div
            className={`p-6 sm:p-7 rounded-3xl border transition-all relative overflow-hidden backdrop-blur-xl ${isDark
              ? 'bg-slate-900/60 border-white/10 shadow-2xl'
              : 'bg-white/80 border-slate-200/80 shadow-xl shadow-slate-900/5'
              }`}
          >
            {/* Ambient Background Glow */}
            <div
              className={`absolute -right-16 -top-16 w-64 h-64 rounded-full pointer-events-none filter blur-3xl opacity-20 ${browserPermission === 'granted'
                ? 'bg-emerald-500'
                : browserPermission === 'denied'
                  ? 'bg-rose-500'
                  : 'bg-amber-500'
                }`}
            />

            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
              <div className="flex items-start sm:items-center gap-4">
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shrink-0 border shadow-md transition-transform duration-300 ${browserPermission === 'granted'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                    : browserPermission === 'denied'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    }`}
                >
                  {browserPermission === 'granted' ? (
                    <FiBell className="animate-pulse" />
                  ) : browserPermission === 'denied' ? (
                    <FiBellOff />
                  ) : (
                    <FiAlertCircle />
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                      Browser Desktop Push Notifications
                    </h2>
                    <span
                      className={`text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1.5 ${browserPermission === 'granted'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                        : browserPermission === 'denied'
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                        }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${browserPermission === 'granted'
                          ? 'bg-emerald-500 animate-ping'
                          : browserPermission === 'denied'
                            ? 'bg-rose-500'
                            : 'bg-amber-500 animate-pulse'
                          }`}
                      />
                      <span>
                        {browserPermission === 'granted'
                          ? 'Permission Granted (Active)'
                          : browserPermission === 'denied'
                            ? 'Permission Blocked / Denied'
                            : 'Permission Required'}
                      </span>
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    {browserPermission === 'granted'
                      ? 'Your browser is authorized to display OS-level push notifications. You will receive immediate alerts for incoming purchase orders and dispatch approvals even when working in other tabs.'
                      : browserPermission === 'denied'
                        ? 'Notifications are currently blocked by your browser settings. Unblock notifications in your browser address bar to receive desktop push alerts.'
                        : 'Enable desktop push notifications so sales managers and admins receive real-time alerts when new procurement orders are placed by sales executives.'}
                  </p>

                  {!isSecureOrigin() && (
                    <div className="mt-3.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2.5 text-xs text-amber-700 dark:text-amber-300">
                      <FiAlertTriangle className="text-amber-500 text-base shrink-0" />
                      <span>
                        <strong>Insecure Origin Detected (HTTP):</strong> Web Push requires HTTPS or localhost to subscribe this browser.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
                {isBrowserNotificationSupported() && (
                  <button
                    type="button"
                    disabled={isRequestingPermission}
                    onClick={() => handleRequestPermission(browserPermission === 'granted')}
                    className="flex-1 lg:flex-none px-4 py-2.5 text-xs font-extrabold rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <FiBell className="text-sm" />
                    <span>
                      {isRequestingPermission
                        ? 'Subscribing...'
                        : browserPermission === 'granted'
                          ? 'Sync Subscription'
                          : 'Enable Desktop Alerts'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isTestingPush}
                  onClick={handleTestNotification}
                  className="flex-1 lg:flex-none px-4 py-2.5 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <FiZap className="text-amber-500" />
                  <span>{isTestingPush ? 'Sending...' : 'Send Test Push'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRefreshPermission}
                  disabled={webPushLoading}
                  title="Sync Web Push config and subscriptions"
                  className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 transition-all cursor-pointer disabled:opacity-50"
                >
                  <FiRefreshCw className={`text-sm ${webPushLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
          </div>

          {/* 2. Web Push Server Config & Active Subscriptions */}
          <div
            className={`p-6 rounded-3xl border backdrop-blur-xl ${isDark
              ? 'bg-slate-900/50 border-white/10'
              : 'bg-white/60 border-slate-200/80 shadow-lg shadow-slate-500/5'
              }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <FiGlobe className="text-blue-500" /> Web Push Subscriptions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Server-managed W3C VAPID / FCM Web push endpoints connected to your admin account.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {webPushConfig && (
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full border ${webPushConfig.webPushEnabled
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                      }`}
                  >
                    {webPushConfig.webPushEnabled ? 'Server Enabled' : 'Server Disabled'}
                  </span>
                )}
                {Array.isArray(webPushConfig?.supportedModes) &&
                  webPushConfig.supportedModes.map((mode) => (
                    <span
                      key={mode}
                      className="text-[10px] font-bold uppercase px-2 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                    >
                      {mode}
                    </span>
                  ))}
                {(webPushSubscriptions.length > 0 || fcmWebTokens.length > 0) && (
                  <button
                    type="button"
                    disabled={unsubscribingKey === 'ALL'}
                    onClick={() => handleUnsubscribeWebPush({ all: true })}
                    className="px-3 py-1 rounded-xl text-[11px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {unsubscribingKey === 'ALL' ? 'Removing...' : 'Unsubscribe All'}
                  </button>
                )}
              </div>
            </div>

            {webPushError && (
              <div className="mb-4 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <FiAlertCircle className="shrink-0" />
                <span>{webPushError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">W3C VAPID Devices</p>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {webPushLoading ? '...' : webPushSubscriptions.length}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">FCM Web Tokens</p>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {webPushLoading ? '...' : fcmWebTokens.length}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">This Browser</p>
                <p className="text-xs font-extrabold mt-1.5 flex items-center gap-1.5">
                  {currentEndpoint ? (
                    <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <FiCheckCircle /> Subscribed
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <FiAlertCircle /> Not Subscribed
                    </span>
                  )}
                </p>
              </div>
            </div>

            {webPushSubscriptions.length === 0 && fcmWebTokens.length === 0 ? (
              <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/10 text-center text-xs text-slate-500 dark:text-slate-400">
                No active Web Push subscriptions registered yet. Click{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {browserPermission === 'granted' ? 'Sync Subscription' : 'Enable Desktop Alerts'}
                </strong>{' '}
                above to connect this browser.
              </div>
            ) : (
              <div className="space-y-2.5">
                {webPushSubscriptions.map((sub, idx) => {
                  const ep = sub?.endpoint || sub?.subscription?.endpoint || '';
                  const isCurrent = Boolean(ep && currentEndpoint && ep === currentEndpoint);
                  const subKey = ep || `sub-${idx}`;
                  return (
                    <div
                      key={subKey}
                      className="p-3.5 rounded-2xl bg-white/70 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {sub?.browserName || sub?.deviceModel || 'Web Browser Subscription'}
                          </span>
                          {sub?.deviceModel && sub?.browserName && (
                            <span className="text-[10px] font-semibold text-slate-500">
                              • {sub.deviceModel}
                            </span>
                          )}
                          {isCurrent && (
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              This Device
                            </span>
                          )}
                        </div>
                        {ep && (
                          <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-1 max-w-xl">
                            {ep}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={unsubscribingKey === ep}
                        onClick={() => handleUnsubscribeWebPush({ endpoint: ep })}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-rose-500/10 text-slate-600 hover:text-rose-600 dark:bg-white/10 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {unsubscribingKey === ep ? 'Removing...' : 'Unsubscribe'}
                      </button>
                    </div>
                  );
                })}

                {fcmWebTokens.map((item, idx) => {
                  const token = typeof item === 'string' ? item : (item?.fcmToken || item?.token || '');
                  const tokenKey = token || `fcm-${idx}`;
                  return (
                    <div
                      key={tokenKey}
                      className="p-3.5 rounded-2xl bg-white/70 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            FCM Web Token
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                            FCM_WEB
                          </span>
                        </div>
                        {token && (
                          <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-1 max-w-xl">
                            {token}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={unsubscribingKey === token}
                        onClick={() => handleUnsubscribeWebPush({ fcmToken: token })}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-rose-500/10 text-slate-600 hover:text-rose-600 dark:bg-white/10 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {unsubscribingKey === token ? 'Removing...' : 'Unsubscribe'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Master Alert Channels */}
          <div
            className={`p-6 rounded-3xl border backdrop-blur-xl ${isDark
              ? 'bg-slate-900/50 border-white/10'
              : 'bg-white/40 border-slate-200/80 shadow-lg shadow-slate-500/50'
              }`}
          >
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
              <FiSliders className="text-blue-500" /> Master Notification Channels
            </h3>

            <div className="space-y-4">
              {/* Browser Desktop Push */}
              <div className="flex items-center justify-between py-2 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Desktop System Push Banners
                    </p>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      OS Level
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Deliver native popups through Windows / macOS notification centers even when tab is backgrounded.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleNotificationToggle('browserAlertsEnabled')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${notificationConfig.browserAlertsEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  role="switch"
                  aria-checked={notificationConfig.browserAlertsEnabled}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${notificationConfig.browserAlertsEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>

              {/* Sound Chimes */}
              <div className="flex items-center justify-between py-2 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Audio Notification Chimes
                    </p>
                    <button
                      type="button"
                      onClick={() => handleTestSound()}
                      className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <FiVolume2 /> Test Chime
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Play a gentle audible ping on newly incoming purchase orders and urgent alerts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleNotificationToggle('soundEnabled')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${notificationConfig.soundEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  role="switch"
                  aria-checked={notificationConfig.soundEnabled}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${notificationConfig.soundEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>

              {/* Toast Alerts Master */}
              <div className="flex items-center justify-between py-2 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    In-App Floating Toast Banners
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Render real-time floating status banners inside the top corner of the admin portal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleNotificationToggle('toastAlertsEnabled')}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${notificationConfig.toastAlertsEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  role="switch"
                  aria-checked={notificationConfig.toastAlertsEnabled}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${notificationConfig.toastAlertsEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>

              {/* Quiet Hours / Do Not Disturb */}
              <div className="flex items-center justify-between py-2">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Do Not Disturb (Quiet Hours)
                    </p>
                    {notificationConfig.quietHoursEnabled && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isQuietHoursActive()
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-500'
                          }`}
                      >
                        {isQuietHoursActive() ? 'Currently Active' : 'Scheduled'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Automatically mute audible chimes and suppress desktop popups during off-hours or focus windows.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleQuietHoursToggle}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${notificationConfig.quietHoursEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  role="switch"
                  aria-checked={notificationConfig.quietHoursEnabled}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${notificationConfig.quietHoursEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* 4. Audio & In-App Customization Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Audio Tone & Volume Customization */}
            <div
              className={`p-6 rounded-3xl border backdrop-blur-xl flex flex-col justify-between ${isDark
                ? 'bg-slate-900/50 border-white/10'
                : 'bg-white/40 border-slate-200/80 shadow-lg shadow-slate-500/30'
                }`}
            >
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-2">
                  <FiVolume2 className="text-blue-500" /> Audio Tone & Volume
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Select synthesizer tone style and listening volume level
                </p>

                {/* Tone Options */}
                <div className="space-y-2 mb-4">
                  {[
                    { key: 'chime', label: 'Chime', desc: 'Pleasant two-tone melody (F#5 & A5)' },
                    { key: 'bell', label: 'Bell Ping', desc: 'Resonant harmonic bell (E5)' },
                    { key: 'ping', label: 'Crisp Ping', desc: 'High-frequency alert ping (C6)' },
                    { key: 'subtle', label: 'Subtle Tap', desc: 'Soft wooden click (G4)' }
                  ].map((t) => {
                    const isSelected = (notificationConfig.soundType || 'chime') === t.key;
                    return (
                      <div
                        key={t.key}
                        onClick={() => handleSoundTypeChange(t.key)}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${isSelected
                          ? 'border-blue-500 bg-white dark:bg-blue-950/80'
                          : 'border-slate-200/80 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/15 bg-white/40 dark:bg-blue-400/5'
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                              }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-900 dark:text-white block">
                              {t.label}
                            </span>
                            <span className="text-[11px] text-slate-400 block">{t.desc}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTestSound(t.key);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <FiVolume1 className="text-xs" />
                          <span>Audition</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Volume selector */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Volume Level:</span>
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 text-xs font-semibold">
                  {[
                    { val: 0.3, label: '30% Soft' },
                    { val: 0.6, label: '60% Mid' },
                    { val: 1.0, label: '100% Full' }
                  ].map((v) => (
                    <button
                      key={v.val}
                      type="button"
                      onClick={() => handleSoundVolumeChange(v.val)}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${notificationConfig.soundVolume === v.val
                        ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs font-bold'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* In-App Toast & Quiet Hours Settings */}
            <div
              className={`p-6 rounded-3xl border backdrop-blur-xl flex flex-col justify-between ${isDark
                ? 'bg-slate-900/50 border-white/10'
                : 'bg-white/40 border-slate-200/80 shadow-lg shadow-slate-500/30'
                }`}
            >
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-2">
                  <FiLayout className="text-blue-500" /> Toast Duration & Quiet Hours
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Configure on-screen banner persistence and scheduled mute windows
                </p>

                {/* Toast Duration Selector */}
                <div className="space-y-3 mb-5">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    Toast Auto-Dismiss Duration:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { ms: 3000, label: '3 Seconds' },
                      { ms: 5000, label: '5 Seconds' },
                      { ms: 8000, label: '8 Seconds' },
                      { ms: 12000, label: '12 Seconds' },
                      { ms: 0, label: 'Manual Dismiss' }
                    ].map((dur) => (
                      <button
                        key={dur.ms}
                        type="button"
                        onClick={() => handleToastDurationChange(dur.ms)}
                        className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${notificationConfig.toastDuration === dur.ms
                          ? 'border-blue-600 bg-white dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'border-slate-200/80 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:border-slate-300 bg-white/40 dark:bg-blue-400/5'
                          }`}
                      >
                        {dur.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quiet Hours Schedule Configuration */}
                {notificationConfig.quietHoursEnabled && (
                  <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-3 animate-in fade-in duration-150">
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-400 block">
                      Scheduled Quiet Window (24h format):
                    </span>
                    <div className="flex items-center gap-3">
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block mb-1">Mute from:</span>
                        <input
                          type="time"
                          value={notificationConfig.quietHoursStart || '22:00'}
                          onChange={(e) => handleQuietHoursTimeChange('quietHoursStart', e.target.value)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white"
                        />
                      </div>
                      <span className="text-slate-400 font-bold mt-4">&rarr;</span>
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 block mb-1">Until:</span>
                        <input
                          type="time"
                          value={notificationConfig.quietHoursEnd || '07:00'}
                          onChange={(e) => handleQuietHoursTimeChange('quietHoursEnd', e.target.value)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Placement selector */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Screen Position:</span>
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 text-xs font-semibold">
                  {['top-right', 'top-center', 'bottom-right'].map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => handleToastPositionChange(pos)}
                      className={`px-2.5 py-1 rounded-lg capitalize transition-all cursor-pointer ${(notificationConfig.toastPosition || 'top-right') === pos
                        ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs font-bold'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      {pos.replace('-', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 5. Notification Categories & Polling Intervals */}
          <div
            className={`p-6 rounded-3xl border backdrop-blur-xl ${isDark
              ? 'bg-slate-900/50 border-white/10'
              : 'bg-white/40 border-slate-200/80 shadow-lg shadow-slate-500/30'
              }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <FiClock className="text-blue-500" /> Module Auto-Polling & Data Channels
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Granularly configure background check frequencies and toggle auto-refresh for each module
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span>
                    {POLLING_CHANNELS.filter(c => notificationConfig.categories?.[c.key] !== false).length} / {POLLING_CHANNELS.length} Active
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleResetPollingDefaults}
                  className="px-2.5 py-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white font-semibold text-xs transition-colors cursor-pointer"
                  title="Reset polling channels to default intervals"
                >
                  Reset Defaults
                </button>
              </div>
            </div>

            {/* Quick Global Preset Pills */}
            <div className="flex items-center gap-2 flex-wrap mb-4 pb-3 border-b border-slate-200/60 dark:border-white/5 text-xs">
              <span className="text-[11px] font-bold uppercase text-slate-400">Quick Presets:</span>
              {[
                { label: '10s (Fast)', sec: 10 },
                { label: '15s (Realtime)', sec: 15 },
                { label: '30s (Default)', sec: 30 },
                { label: '60s (Eco)', sec: 60 }
              ].map((p) => (
                <button
                  key={p.sec}
                  type="button"
                  onClick={() => handleBulkPollingPreset(p.sec)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-semibold text-[11px] transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleAllPolling(true)}
                  className="px-2.5 py-1 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 font-bold text-[11px] transition-colors cursor-pointer"
                >
                  Enable All
                </button>
                <span className="text-slate-300 dark:text-white/20">|</span>
                <button
                  type="button"
                  onClick={() => handleToggleAllPolling(false)}
                  className="px-2.5 py-1 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 font-bold text-[11px] transition-colors cursor-pointer"
                >
                  Pause All
                </button>
              </div>
            </div>

            {/* 7 Channels Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {POLLING_CHANNELS.map((cat) => {
                const isEnabled = notificationConfig.categories?.[cat.key] !== false;
                const interval = notificationConfig.pollingIntervals?.[cat.key] || cat.defaultInterval;
                const IconComponent = cat.icon;

                return (
                  <div
                    key={cat.key}
                    className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${isEnabled
                      ? isDark
                        ? 'bg-white/[0.02] border-white/10 shadow-xs'
                        : 'bg-slate-50/80 border-slate-200/80 shadow-xs'
                      : 'opacity-55 bg-transparent border-dashed border-slate-300 dark:border-white/5'
                      }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`p-2 rounded-xl border shrink-0 ${cat.color}`}>
                            <IconComponent className="text-base" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block truncate">
                              {cat.label}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <button
                                type="button"
                                onClick={() => navigate(cat.route)}
                                className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                                title={`Navigate to ${cat.pageName}`}
                              >
                                <span>{cat.moduleBadge}</span>
                                <FiExternalLink className="text-[9px]" />
                              </button>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCategoryToggle(cat.key)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          role="switch"
                          aria-checked={isEnabled}
                          title={isEnabled ? 'Click to pause auto-polling' : 'Click to enable auto-polling'}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${isEnabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                          />
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3 leading-snug">
                        {cat.desc}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-200/60 dark:border-white/5 gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="relative flex h-2 w-2 shrink-0">
                          {isEnabled && (
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          )}
                          <span
                            className={`relative inline-flex rounded-full h-2 w-2 ${isEnabled ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                          ></span>
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                          {isEnabled ? `${interval}s` : 'Paused'}
                        </span>
                      </div>

                      <div className="w-[140px] shrink-0">
                        <CustomDropdown
                          value={interval}
                          disabled={!isEnabled}
                          onChange={(val) => handleIntervalChange(cat.key, Number(val))}
                          options={POLLING_INTERVAL_OPTIONS}
                          statusColor="!py-1 !px-2.5 text-xs font-bold rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* ========================================================
          TAB 3: DISPLAY & LAYOUT PREFERENCES
          ======================================================== */}
      {activeTab === 'display' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div
            className={`p-6 rounded-3xl border backdrop-blur-xl ${isDark
              ? 'bg-slate-900/50 border-white/10'
              : 'bg-white/40 border-slate-200/80 shadow-lg shadow-slate-500/30'
              }`}
          >
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
              <FiLayout className="text-blue-500" /> Data Density & Tables
            </h3>

            <div className="space-y-5">
              {/* Density selector */}
              <div>
                <label className="block text-sm font-bold text-slate-900 dark:text-white mb-2">
                  Table & Card Spacing Density
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl">
                  <div
                    onClick={() => updateDisplayPref('density', 'comfortable')}
                    className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${displayPrefs.density === 'comfortable'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                      }`}
                  >
                    <div>
                      <p className={`text-xs font-bold text-slate-900 dark:text-white ${displayPrefs.density === 'comfortable' ? 'text-white' : ''}`}>Comfortable</p>
                      <p className={`text-[11px] text-slate-500 dark:text-slate-400 ${displayPrefs.density === 'comfortable' ? 'text-white' : ''}`}>
                        Generous padding for reading
                      </p>
                    </div>
                    {displayPrefs.density === 'comfortable' && (
                      <FiCheck className="text-white font-bold" />
                    )}
                  </div>

                  <div
                    onClick={() => updateDisplayPref('density', 'compact')}
                    className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${displayPrefs.density === 'compact'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                      }`}
                  >
                    <div>
                      <p className={`text-xs font-bold text-slate-900 dark:text-white ${displayPrefs.density === 'compact' ? 'text-white' : ''}`}>Compact</p>
                      <p className={`text-[11px] text-slate-500 dark:text-slate-400 ${displayPrefs.density === 'compact' ? 'text-white' : ''}`}>
                        Balanced spacing
                      </p>
                    </div>
                    {displayPrefs.density === 'compact' && (
                      <FiCheck className="text-white font-bold" />
                    )}
                  </div>

                  <div
                    onClick={() => updateDisplayPref('density', 'dense')}
                    className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${displayPrefs.density === 'dense'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                      }`}
                  >
                    <div>
                      <p className={`text-xs font-bold text-slate-900 dark:text-white ${displayPrefs.density === 'dense' ? 'text-white' : ''}`}>Dense</p>
                      <p className={`text-[11px] text-slate-500 dark:text-slate-400 ${displayPrefs.density === 'dense' ? 'text-white' : ''}`}>
                        Reduced py-2 px-3 for 13-14" laptops
                      </p>
                    </div>
                    {displayPrefs.density === 'dense' && (
                      <FiCheck className="text-white font-bold" />
                    )}
                  </div>
                </div>
              </div>

              {/* Time Format */}
              <div className="pt-4 border-t border-slate-200/80 dark:border-white/10">
                <label className="block text-sm font-bold text-slate-900 dark:text-white mb-2">
                  Time Display Format
                </label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => updateDisplayPref('timeFormat', '12h')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${displayPrefs.timeFormat === '12h'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                      }`}
                  >
                    12-Hour (e.g. 02:30 PM)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDisplayPref('timeFormat', '24h')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${displayPrefs.timeFormat === '24h'
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                      }`}
                  >
                    24-Hour (e.g. 14:30)
                  </button>
                </div>
              </div>

              {/* Default Table & List Rows Per Page */}
              <div className="pt-4 border-t border-slate-200/80 dark:border-white/10">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="block text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <FiSliders className="text-blue-500" />
                      Default Table Rows Per Page
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Sets the global pagination rows limit across all data tables (Products, Firms, Users, Reports, Orders, Notifications)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[5, 10, 20, 50, 100].map((count) => {
                      const isSelected = (displayPrefs.rowsPerPage || 10) === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => {
                            updateDisplayPref('rowsPerPage', count);
                            triggerFeedback(`Default pagination set to ${count} rows per page`);
                          }}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${isSelected
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20 ring-2 ring-blue-500/30'
                            : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                        >
                          {count} rows
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 4: SYSTEM & STORAGE DIAGNOSTICS
          ======================================================== */}
      {activeTab === 'system' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Panel Telemetry Overview */}
          <div
            className={`p-6 rounded-3xl border backdrop-blur-xl ${isDark
              ? 'bg-slate-900/50 border-white/10'
              : 'bg-white/40 border-slate-200/80 shadow-lg shadow-slate-500/30'
              }`}
          >
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
              <FiActivity className="text-blue-500" /> Admin Environment Telemetry
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Panel Build
                </p>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-1">
                  v2.4.0 (Enterprise)
                </p>
                <p className="text-[11px] text-emerald-500 font-semibold mt-1 flex items-center gap-1">
                  <FiCheckCircle /> Up to date
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Active Operator
                </p>
                <p className="text-base font-black text-slate-900 dark:text-white mt-1 truncate">
                  {user?.email || 'admin@whatnotsales.in'}
                </p>
                <p className="text-[11px] text-blue-500 font-semibold mt-1 uppercase">
                  {user?.role || 'ADMIN'} Privileges
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Framework Stack
                </p>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-1">
                  React 19 & Vite 8
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Tailwind CSS v4 Engine
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Client Cache Usage
                </p>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-1">
                  ~{storageUsage.usedKb} KB
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {storageUsage.itemsCount} stored keys
                </p>
              </div>
            </div>
          </div>

          {/* Reset Preferences Card */}
          <div
            className={`p-6 rounded-3xl border border-rose-500/20 backdrop-blur-xl shadow-xl ${isDark ? 'bg-rose-950/10' : 'bg-rose-50/40'
              }`}
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                  <FiTrash2 /> Reset All Panel Preferences
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-xl">
                  Restore panel theme back to default <strong>Light Mode</strong>, reset notification intervals,
                  and clear cached UI layout preferences. Your user account and database data will not be affected.
                </p>
              </div>

              <button
                type="button"
                onClick={handleResetPreferences}
                className="px-5 py-2.5 rounded-2xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/20 transition-all cursor-pointer shrink-0"
              >
                Reset to Defaults
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
