import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  FiBell,
  FiCheckCircle,
  FiAlertCircle,
  FiClock,
  FiSearch,
  FiRefreshCw,
  FiCheck,
  FiX,
  FiShoppingBag,
  FiFileText,
  FiSmartphone,
  FiArrowRight,
  FiChevronLeft,
  FiChevronRight,
  FiExternalLink,
  FiCode,
  FiSend,
  FiUsers,
  FiBellOff,
  FiLayers,
  FiLoader,
  FiMessageSquare
} from 'react-icons/fi';
import {
  MdDoneAll,
  MdNotificationsNone
} from 'react-icons/md';
import {
  getNotificationsApi,
  markNotificationAsReadApi,
  markAllNotificationsAsReadApi,
  registerDeviceTokenApi,
  updateDeviceStatusApi,
  getAdminDevicesStatusApi,
  broadcastNotificationApi,
  getUsersApi
} from '@/api/axios';
import { useAuth } from '@/context/AuthContext';
import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import CopyButton from '@/components/ui/CopyButton';
import CustomDropdown from '@/components/ui/CustomDropdown';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { useDisplayPreferences } from '@/utils/displayPreferences';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import { useToast } from '@/context/ToastContext';
import { getPollingInterval, isPollingEnabled } from '@/utils/browserNotifications';

const parseOptionalBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value > 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'enabled', 'active'].includes(normalized)) return true;
    if (['false', '0', 'no', 'disabled', 'inactive'].includes(normalized)) return false;
  }
  return undefined;
};

/**
 * Normalize a user device status record from /notifications/admin/devices-status,
 * supporting both flat and nested device/push subdocuments.
 */
const normalizeDeviceUser = (du = {}, activePushFilter = 'all') => {
  const deviceList = Array.isArray(du.devices)
    ? du.devices
    : Array.isArray(du.deviceStatuses)
      ? du.deviceStatuses
      : [];
  const primaryDevice =
    du.deviceStatus ||
    du.deviceInfo ||
    du.device ||
    du.pushStatus ||
    du.notificationStatus ||
    du.lastDevice ||
    deviceList.find((d) => d?.pushEnabled || d?.isPushEnabled || d?.fcmToken) ||
    deviceList[0] ||
    {};

  const permissionStatus =
    du.permissionStatus ??
    du.pushPermissionStatus ??
    du.permission ??
    du.notificationPermission ??
    primaryDevice.permissionStatus ??
    primaryDevice.pushPermissionStatus ??
    primaryDevice.permission ??
    primaryDevice.notificationPermission ??
    null;

  const deviceType =
    du.deviceType ??
    du.devicePlatform ??
    du.platform ??
    du.os ??
    primaryDevice.deviceType ??
    primaryDevice.devicePlatform ??
    primaryDevice.platform ??
    primaryDevice.os ??
    null;

  const deviceModel =
    du.deviceModel ??
    du.model ??
    du.deviceName ??
    primaryDevice.deviceModel ??
    primaryDevice.model ??
    primaryDevice.deviceName ??
    null;

  const appVersion =
    du.appVersion ??
    du.version ??
    primaryDevice.appVersion ??
    primaryDevice.version ??
    null;

  const buildNumber =
    du.buildNumber ??
    du.build ??
    primaryDevice.buildNumber ??
    primaryDevice.build ??
    null;

  const rawPushValues = [
    du.pushEnabled,
    du.isPushEnabled,
    du.pushNotificationEnabled,
    du.pushNotificationsEnabled,
    du.notificationsEnabled,
    du.hasPushEnabled,
    primaryDevice.pushEnabled,
    primaryDevice.isPushEnabled,
    primaryDevice.pushNotificationEnabled,
    primaryDevice.pushNotificationsEnabled,
    primaryDevice.notificationsEnabled,
    primaryDevice.enabled
  ];

  let pushEnabled;
  for (const candidate of rawPushValues) {
    const parsed = parseOptionalBoolean(candidate);
    if (parsed !== undefined) {
      pushEnabled = parsed;
      break;
    }
  }

  if (pushEnabled === undefined) {
    const activeTokenCount = Number(
      du.activeTokens ?? du.activeTokenCount ?? du.tokenCount ?? primaryDevice.activeTokens ?? 0
    );
    const hasToken =
      Boolean(du.hasFcmToken || du.fcmToken || primaryDevice.fcmToken) ||
      (Array.isArray(du.fcmTokens) && du.fcmTokens.length > 0) ||
      (Array.isArray(primaryDevice.fcmTokens) && primaryDevice.fcmTokens.length > 0) ||
      activeTokenCount > 0;

    if (hasToken) {
      pushEnabled = true;
    } else if (typeof permissionStatus === 'string' && permissionStatus.trim()) {
      const normalizedPerm = permissionStatus.trim().toUpperCase();
      pushEnabled = normalizedPerm === 'GRANTED' || normalizedPerm === 'AUTHORIZED';
    } else if (activePushFilter === 'true') {
      pushEnabled = true;
    } else if (activePushFilter === 'false') {
      pushEnabled = false;
    } else {
      pushEnabled = false;
    }
  }

  return {
    pushEnabled,
    permissionStatus,
    deviceType,
    deviceModel,
    appVersion,
    buildNumber
  };
};

const Notifications = () => {
  const navigate = useNavigate();
  const searchInputRef = useRef(null);
  const { toast } = useToast();
  const { user, hasPermission } = useAuth();
  const isAdmin = !user?.role || String(user.role).toLowerCase() === 'admin';
  const canBroadcast = isAdmin || Boolean(hasPermission?.('BROADCAST_NOTIFICATIONS'));

  // Top-level View Tab ('inbox' | 'devices')
  const [activeView, setActiveView] = useState('inbox');

  // Notifications State
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [pollingConfigVersion, setPollingConfigVersion] = useState(0);

  useEffect(() => {
    const handleSettingsChange = () => setPollingConfigVersion((v) => v + 1);
    window.addEventListener('WhatnotSales:notification-settings-changed', handleSettingsChange);
    window.addEventListener('Auric:notification-settings-changed', handleSettingsChange);
    return () => {
      window.removeEventListener('WhatnotSales:notification-settings-changed', handleSettingsChange);
      window.removeEventListener('Auric:notification-settings-changed', handleSettingsChange);
    };
  }, []);

  // Pagination state
  const { preferences: displayPrefs } = useDisplayPreferences();
  const [currentPage, setCurrentPage] = useState(1);
  const limitPerPage = displayPrefs.rowsPerPage || 10;

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'unread' | 'read' | 'po' | 'alert'
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected Notification for Master-Detail View
  const [explicitSelectedId, setExplicitSelectedId] = useState(null);
  const [isMobileDetailOpen, setIsMobileDetailOpen] = useState(false);

  // Action states
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [showRawPayload, setShowRawPayload] = useState(false);

  // Device Token & Status Modal
  const [isDeviceTokenModalOpen, setIsDeviceTokenModalOpen] = useState(false);
  const [deviceModalTab, setDeviceModalTab] = useState('token'); // 'token' | 'status'
  const [deviceTokenForm, setDeviceTokenForm] = useState({
    fcmToken: '',
    deviceType: 'android'
  });
  const [deviceStatusForm, setDeviceStatusForm] = useState(() => {
    const browserPerm =
      typeof window !== 'undefined' && 'Notification' in window
        ? String(Notification.permission || 'default').toUpperCase()
        : 'DEFAULT';
    const mappedPerm =
      browserPerm === 'GRANTED' ? 'GRANTED' : browserPerm === 'DENIED' ? 'DENIED' : 'DEFAULT';
    return {
      pushEnabled: mappedPerm === 'GRANTED',
      permissionStatus: mappedPerm,
      appVersion: '1.0.0',
      buildNumber: '1',
      deviceType: 'web',
      deviceModel: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
      fcmToken: ''
    };
  });
  const [deviceTokenSubmitting, setDeviceTokenSubmitting] = useState(false);
  const [deviceTokenSuccess, setDeviceTokenSuccess] = useState(null);
  const [deviceTokenError, setDeviceTokenError] = useState(null);

  // Admin Device Push Status & Versions State (GET /notifications/admin/devices-status)
  const [devicesSummary, setDevicesSummary] = useState(null);
  const [deviceUsers, setDeviceUsers] = useState([]);
  const [devicesMeta, setDevicesMeta] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false
  });
  const [devicesPage, setDevicesPage] = useState(1);
  const [devicesSearch, setDevicesSearch] = useState('');
  const [devicesPlatformFilter, setDevicesPlatformFilter] = useState('all');
  const [devicesPushFilter, setDevicesPushFilter] = useState('all'); // 'all' | 'true' | 'false'
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState(null);

  // Admin Broadcast Notification Modal (POST /notifications/broadcast)
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [broadcastSubmitting, setBroadcastSubmitting] = useState(false);
  const [broadcastError, setBroadcastError] = useState(null);
  const [broadcastUsersList, setBroadcastUsersList] = useState([]);
  const [broadcastUsersSearch, setBroadcastUsersSearch] = useState('');
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    message: '',
    category: 'ANNOUNCEMENT',
    targetAudience: 'ALL',
    targetUserIds: [],
    platform: 'all',
    targetVersion: '',
    appVersion: '',
    storeUrl: '',
    sendPush: true,
    saveInApp: true
  });


  // Helper for human-friendly relative time
  const getRelativeTime = (dateInput) => {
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

  // Check if item is a Support Chat event
  const checkIsSupportChat = (notif) => {
    if (!notif) return false;
    const rawType = String(notif.type || '').toUpperCase();
    const relType = String(notif.relatedEntityType || '').toUpperCase();
    const titleText = String(notif.title || '').toUpperCase();
    return (
      rawType.includes('SUPPORT') ||
      rawType.includes('CHAT') ||
      relType.includes('SUPPORT') ||
      relType.includes('CHAT') ||
      relType.includes('CONVERSATION') ||
      titleText.includes('SUPPORT REPLY') ||
      titleText.includes('SUPPORT CHAT') ||
      titleText.includes('SUPPORT MESSAGE') ||
      Boolean(
        notif.conversationId ||
        notif.data?.conversationId ||
        notif.metadata?.conversationId
      )
    );
  };

  // Check if item is a Purchase Order event
  const checkIsPurchaseOrder = (notif) => {
    if (!notif || checkIsSupportChat(notif)) return false;
    const rawType = (notif.type || '').toUpperCase();
    const relType = (notif.relatedEntityType || '').toUpperCase();
    return (
      /\bPO\b|_PO\b|\bPO_/.test(rawType) ||
      rawType.includes('PURCHASE') ||
      /\bPO\b|_PO\b|\bPO_/.test(relType) ||
      relType.includes('PURCHASE') ||
      relType === 'ORDER' ||
      Boolean(notif.poNumber || notif.data?.poNumber || notif.metadata?.poNumber)
    );
  };

  const checkIsAlert = (notif) => {
    if (!notif) return false;
    const rawType = (notif.type || '').toUpperCase();
    return rawType.includes('ALERT') || rawType.includes('WARN') || rawType.includes('ERROR');
  };

  // Helper for Type styling & labels
  const getTypeConfig = (type, relatedEntityType, notif = null) => {
    const rawType = (type || relatedEntityType || '').toUpperCase();

    if (
      rawType.includes('SUPPORT') ||
      rawType.includes('CHAT') ||
      rawType.includes('CONVERSATION') ||
      (notif && checkIsSupportChat(notif))
    ) {
      return {
        label: 'Support Chat',
        icon: FiMessageSquare,
        badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20',
        activeRing: 'ring-indigo-500/30',
        accentBar: 'bg-indigo-500'
      };
    }

    if (
      /\bPO\b|_PO\b|\bPO_/.test(rawType) ||
      rawType.includes('PURCHASE') ||
      rawType === 'ORDER'
    ) {
      return {
        label: 'Purchase Order',
        icon: FiShoppingBag,
        badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20',
        activeRing: 'ring-emerald-500/30',
        accentBar: 'bg-emerald-500'
      };
    }
    if (rawType.includes('USER') || rawType.includes('CUSTOMER') || rawType.includes('AUTH')) {
      return {
        label: 'User Account',
        icon: FiFileText,
        badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20',
        activeRing: 'ring-indigo-500/30',
        accentBar: 'bg-indigo-500'
      };
    }

    // Default system notification
    return {
      label: type ? type.replace(/_/g, ' ') : 'System Notice',
      icon: FiBell,
      badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20',
      activeRing: 'ring-blue-500/30',
      accentBar: 'bg-blue-500'
    };
  };

  // Fetch Notifications API call
  const fetchNotifications = useCallback(async (isManual = false, isSilent = false) => {
    if (isManual) setRefreshing(true);
    setError(null);

    try {
      const response = await getNotificationsApi({ limit: 1000 });
      const resData = response.data || {};
      const list = Array.isArray(resData.data)
        ? resData.data
        : Array.isArray(resData)
          ? resData
          : Array.isArray(resData.notifications)
            ? resData.notifications
            : [];

      setNotifications(list);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
      if (!isSilent) {
        setError(err.response?.data?.message || err.message || 'Failed to load notifications.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const initialFetch = async () => {
      try {
        const response = await getNotificationsApi({ limit: 1000 });
        if (isCancelled) return;
        const resData = response.data || {};
        const list = Array.isArray(resData.data)
          ? resData.data
          : Array.isArray(resData)
            ? resData
            : Array.isArray(resData.notifications)
              ? resData.notifications
              : [];
        setNotifications(list);
      } catch (err) {
        if (!isCancelled) {
          setError(err.response?.data?.message || err.message || 'Failed to load notifications.');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    initialFetch();

    // Background polling with configured interval
    const pollInterval = getPollingInterval('notifications', 15);
    const pollTimer = setInterval(() => {
      if (document.hidden) return;
      if (isPollingEnabled('notifications')) {
        fetchNotifications(false, true);
      }
    }, pollInterval);

    const onFocus = () => {
      if (isPollingEnabled('notifications')) {
        fetchNotifications(false, true);
      }
    };
    window.addEventListener('focus', onFocus);

    return () => {
      isCancelled = true;
      clearInterval(pollTimer);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchNotifications, pollingConfigVersion]);

  // Mark Single Notification as Read
  const handleMarkAsRead = async (id, e) => {
    if (e) e.stopPropagation();
    if (!id) return;
    setActionLoadingId(id);
    try {
      await markNotificationAsReadApi(id);
      setNotifications((prev) =>
        prev.map((n) => {
          const nId = n._id || n.id;
          return nId === id ? { ...n, isRead: true } : n;
        })
      );
      toast.success('Notification marked as read.');
      window.dispatchEvent(new CustomEvent('notifications-updated'));
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to mark as read.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Mark All Notifications as Read
  const handleMarkAllAsRead = async () => {
    setMarkingAllRead(true);
    try {
      await markAllNotificationsAsReadApi();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true }))
      );
      toast.success('All notifications marked as read.');
      window.dispatchEvent(new CustomEvent('notifications-updated'));
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to mark all as read.');
    } finally {
      setMarkingAllRead(false);
    }
  };

  // Register Device Token (POST /notifications/device-token)
  const handleRegisterDeviceToken = async (e) => {
    e.preventDefault();
    if (!deviceTokenForm.fcmToken.trim()) {
      setDeviceTokenError('Please enter a valid FCM / Device Token.');
      return;
    }
    setDeviceTokenSubmitting(true);
    setDeviceTokenError(null);
    setDeviceTokenSuccess(null);
    try {
      const response = await registerDeviceTokenApi({
        fcmToken: deviceTokenForm.fcmToken.trim(),
        deviceType: deviceTokenForm.deviceType
      });
      const msg = response.data?.message || 'Device token registered successfully!';
      setDeviceTokenSuccess(msg);
      toast.success(msg);
      setTimeout(() => {
        setIsDeviceTokenModalOpen(false);
        setDeviceTokenSuccess(null);
      }, 1500);
    } catch (err) {
      console.error('Failed to register device token:', err);
      setDeviceTokenError(err.response?.data?.message || err.message || 'Failed to register device token.');
    } finally {
      setDeviceTokenSubmitting(false);
    }
  };

  // Report Device Push Status & App Version (POST /notifications/device-status)
  const handleSubmitDeviceStatus = async (e) => {
    e.preventDefault();
    setDeviceTokenSubmitting(true);
    setDeviceTokenError(null);
    setDeviceTokenSuccess(null);
    try {
      const payload = {
        pushEnabled: Boolean(deviceStatusForm.pushEnabled),
        permissionStatus: deviceStatusForm.permissionStatus || 'DEFAULT',
        appVersion: deviceStatusForm.appVersion.trim() || '1.0.0',
        buildNumber: deviceStatusForm.buildNumber.trim() || '1',
        deviceType: deviceStatusForm.deviceType || 'web',
        deviceModel: deviceStatusForm.deviceModel.trim() || 'Web Browser',
        ...(deviceStatusForm.fcmToken.trim() ? { fcmToken: deviceStatusForm.fcmToken.trim() } : {})
      };
      const response = await updateDeviceStatusApi(payload);
      const msg = response.data?.message || 'Device push status updated successfully!';
      setDeviceTokenSuccess(msg);
      toast.success(msg);
      if (canBroadcast && activeView === 'devices') {
        loadAdminDevicesStatus(devicesPage);
      }
      setTimeout(() => {
        setIsDeviceTokenModalOpen(false);
        setDeviceTokenSuccess(null);
      }, 1500);
    } catch (err) {
      console.error('Failed to update device status:', err);
      setDeviceTokenError(err.response?.data?.message || err.message || 'Failed to update device status.');
    } finally {
      setDeviceTokenSubmitting(false);
    }
  };

  // Load Admin Devices Push Status (GET /notifications/admin/devices-status)
  const loadAdminDevicesStatus = useCallback(
    async (pageToLoad = 1) => {
      if (!canBroadcast) return;
      setDevicesLoading(true);
      setDevicesError(null);
      try {
        const params = { page: pageToLoad, limit: 20 };
        if (devicesSearch.trim()) params.search = devicesSearch.trim();
        if (devicesPlatformFilter !== 'all') params.platform = devicesPlatformFilter;
        if (devicesPushFilter !== 'all') params.pushEnabled = devicesPushFilter;

        const res = await getAdminDevicesStatusApi(params);
        const resData = res.data?.data || {};
        setDevicesSummary(resData.summary || null);
        setDeviceUsers(Array.isArray(resData.users) ? resData.users : []);
        if (res.data?.meta) {
          setDevicesMeta(res.data.meta);
        }
      } catch (err) {
        console.error('Failed to fetch device statuses:', err);
        setDevicesError(err.response?.data?.message || err.message || 'Failed to load device statuses.');
      } finally {
        setDevicesLoading(false);
      }
    },
    [canBroadcast, devicesSearch, devicesPlatformFilter, devicesPushFilter]
  );

  useEffect(() => {
    if (!canBroadcast || activeView !== 'devices') return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      await loadAdminDevicesStatus(devicesPage);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canBroadcast, activeView, devicesPage, loadAdminDevicesStatus]);

  const handleOpenBroadcastModal = async (prefill = {}) => {
    setBroadcastError(null);
    setBroadcastUsersSearch('');
    setBroadcastForm({
      title: prefill.title || '',
      message: prefill.message || '',
      category: prefill.category || 'ANNOUNCEMENT',
      targetAudience: prefill.targetAudience || 'ALL',
      targetUserIds: Array.isArray(prefill.targetUserIds) ? prefill.targetUserIds : [],
      platform: prefill.platform || 'all',
      targetVersion: prefill.targetVersion || '',
      appVersion: prefill.appVersion || '',
      storeUrl: prefill.storeUrl || '',
      sendPush: prefill.sendPush !== undefined ? prefill.sendPush : true,
      saveInApp: prefill.saveInApp !== undefined ? prefill.saveInApp : true
    });
    setIsBroadcastModalOpen(true);

    if (broadcastUsersList.length === 0) {
      try {
        const res = await getUsersApi({ limit: 200 });
        const list = Array.isArray(res.data?.data) ? res.data.data : Array.isArray(res.data) ? res.data : [];
        setBroadcastUsersList(list);
      } catch (err) {
        console.error('Failed to load users for broadcast targeting:', err);
      }
    }
  };

  const handleSubmitBroadcast = async (e) => {
    e.preventDefault();
    if (!broadcastForm.title.trim() || !broadcastForm.message.trim()) {
      setBroadcastError('Title and message are required.');
      return;
    }
    if (broadcastForm.targetAudience === 'SPECIFIC_USERS' && broadcastForm.targetUserIds.length === 0) {
      setBroadcastError('Please select at least one target user.');
      return;
    }

    setBroadcastSubmitting(true);
    setBroadcastError(null);
    try {
      const payload = {
        title: broadcastForm.title.trim(),
        message: broadcastForm.message.trim(),
        category: broadcastForm.category || 'ANNOUNCEMENT',
        targetAudience: broadcastForm.targetAudience || 'ALL',
        ...(broadcastForm.targetAudience === 'SPECIFIC_USERS'
          ? { targetUserIds: broadcastForm.targetUserIds }
          : {}),
        platform: broadcastForm.platform || 'all',
        ...(broadcastForm.targetVersion.trim() ? { targetVersion: broadcastForm.targetVersion.trim() } : {}),
        ...(broadcastForm.appVersion.trim() ? { appVersion: broadcastForm.appVersion.trim() } : {}),
        ...(broadcastForm.storeUrl.trim() ? { storeUrl: broadcastForm.storeUrl.trim() } : {}),
        sendPush: Boolean(broadcastForm.sendPush),
        saveInApp: Boolean(broadcastForm.saveInApp)
      };

      const res = await broadcastNotificationApi(payload);
      toast.success(res.data?.message || 'Broadcast notification dispatched successfully!');
      setIsBroadcastModalOpen(false);
      fetchNotifications(true);
    } catch (err) {
      console.error('Broadcast notification error:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to send broadcast.';
      setBroadcastError(errMsg);
      toast.error(errMsg);
    } finally {
      setBroadcastSubmitting(false);
    }
  };

  // PO identification and navigation helpers
  const getNotificationOrderId = (notif) => {
    if (!notif) return null;
    return (
      notif.relatedEntityId ||
      notif.relatedEntity?._id ||
      notif.relatedEntity?.id ||
      notif.data?.purchaseOrderId ||
      notif.data?.orderId ||
      notif.data?._id ||
      notif.metadata?.purchaseOrderId ||
      notif.metadata?.orderId ||
      notif.metadata?._id ||
      notif.purchaseOrderId ||
      notif.orderId ||
      null
    );
  };

  const getNotificationPoNumber = (notif) => {
    if (!notif) return null;
    if (notif.poNumber) return notif.poNumber;
    if (notif.data?.poNumber) return notif.data.poNumber;
    if (notif.metadata?.poNumber) return notif.metadata.poNumber;
    const combinedText = `${notif.title || ''} ${notif.message || ''}`;
    const poMatch = combinedText.match(/\b(PO[-_A-Za-z0-9]+)\b/i);
    return poMatch ? poMatch[1] : null;
  };

  // Helper to parse key business entities (Firm name, full PO number, and Amount)
  const parseNotificationDetails = (notif) => {
    if (!notif) return {};
    const text = `${notif.title || ''} ${notif.message || ''}`;

    let poNumber = notif.poNumber || notif.data?.poNumber || notif.metadata?.poNumber;
    if (!poNumber) {
      const poMatch = text.match(/\b(PO[-_A-Za-z0-9]+)\b/i);
      if (poMatch) poNumber = poMatch[1];
    }

    let firmName = notif.firmName || notif.data?.firmName || notif.metadata?.firmName;
    if (!firmName) {
      const firmMatch = text.match(/for\s+([^()]+?)(?:\s*\((?:₹|INR)?[\d,]+\)|\s+submitted|\s*$)/i);
      if (firmMatch) firmName = firmMatch[1].trim();
    }

    let amount = notif.totalAmount || notif.data?.totalAmount || notif.metadata?.totalAmount;
    if (!amount) {
      const amtMatch = text.match(/(?:₹|INR|\$)\s?([\d,]+(?:\.\d{2})?)/i);
      if (amtMatch) amount = `₹${amtMatch[1]}`;
    } else if (typeof amount === 'number') {
      amount = `₹${amount.toLocaleString('en-IN')}`;
    }

    return { poNumber, firmName, amount };
  };

  const getNotificationConversationId = (notif) => {
    if (!notif) return null;
    return (
      notif.conversationId ||
      notif.data?.conversationId ||
      notif.metadata?.conversationId ||
      (String(notif.relatedEntityType || '').toUpperCase().includes('CONVERSATION') ||
      String(notif.relatedEntityType || '').toUpperCase().includes('SUPPORT')
        ? notif.relatedEntityId || notif.relatedEntity?._id || notif.relatedEntity?.id
        : null)
    );
  };

  const handleNavigateToSupportChat = (notif, e) => {
    if (e) e.stopPropagation();
    const conversationId = getNotificationConversationId(notif);
    navigate(
      conversationId
        ? `/support-chat?conversationId=${encodeURIComponent(conversationId)}`
        : '/support-chat'
    );
  };

  const handleNavigateToPO = (notif, e) => {
    if (e) e.stopPropagation();
    if (!notif) return;
    const targetId = getNotificationOrderId(notif);
    const targetPoNum = getNotificationPoNumber(notif);
    const navUrl = targetId
      ? `/purchase-orders?orderId=${encodeURIComponent(targetId)}`
      : targetPoNum
      ? `/purchase-orders?poNumber=${encodeURIComponent(targetPoNum)}`
      : '/purchase-orders';

    navigate(navUrl, {
      state: {
        highlightOrderId: targetId,
        orderId: targetId,
        poId: targetId,
        poNumber: targetPoNum,
        openDrawer: true
      }
    });
  };

  // Stats
  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);
  const readCount = useMemo(() => notifications.length - unreadCount, [notifications.length, unreadCount]);

  // Extract unique notification types for dropdown filter
  const availableTypes = useMemo(() => {
    const types = new Set();
    notifications.forEach((item) => {
      if (item.type) types.add(item.type);
    });
    return Array.from(types);
  }, [notifications]);

  // Filtered Notifications list
  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      // Status filter
      if (statusFilter === 'unread' && item.isRead) return false;
      if (statusFilter === 'read' && !item.isRead) return false;
      if (statusFilter === 'po' && !checkIsPurchaseOrder(item)) return false;
      if (statusFilter === 'alert' && !checkIsAlert(item)) return false;

      // Type filter
      if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTitle = String(item.title || '').toLowerCase().includes(q);
        const matchMessage = String(item.message || '').toLowerCase().includes(q);
        const matchType = String(item.type || '').toLowerCase().includes(q);
        const matchEntity = String(item.relatedEntityType || '').toLowerCase().includes(q);

        const orderId = getNotificationOrderId(item);
        const poNum = getNotificationPoNumber(item);

        const idCandidates = [
          item._id,
          item.id,
          item.relatedEntityId,
          item.relatedEntity?._id,
          item.relatedEntity?.id,
          item.purchaseOrderId,
          item.orderId,
          item.poNumber,
          item.userId,
          item.recipientId,
          item.recipient?._id,
          item.recipient?.id,
          orderId,
          poNum,
          item.data?.purchaseOrderId,
          item.data?.orderId,
          item.data?._id,
          item.data?.id,
          item.data?.userId,
          item.data?.poNumber,
          item.metadata?.purchaseOrderId,
          item.metadata?.orderId,
          item.metadata?._id,
          item.metadata?.id,
          item.metadata?.userId,
          item.metadata?.poNumber
        ];
        const matchId = idCandidates.some((val) => val && String(val).toLowerCase().includes(q));

        return matchTitle || matchMessage || matchType || matchEntity || matchId;
      }

      return true;
    });
  }, [notifications, statusFilter, typeFilter, searchQuery]);

  // Client-side pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredNotifications.length / limitPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const indexOfLastItem = safeCurrentPage * limitPerPage;
  const indexOfFirstItem = indexOfLastItem - limitPerPage;
  const currentNotifications = filteredNotifications.slice(indexOfFirstItem, indexOfLastItem);

  // Maintain active selection without causing cascading re-renders
  const selectedNotification = useMemo(() => {
    if (filteredNotifications.length === 0) return null;
    if (explicitSelectedId) {
      const found = filteredNotifications.find(
        (n) => (n._id || n.id) === explicitSelectedId
      );
      if (found) return found;
    }
    return filteredNotifications[0] || null;
  }, [filteredNotifications, explicitSelectedId]);

  const selectedNotificationId = selectedNotification ? (selectedNotification._id || selectedNotification.id) : null;

  // Stepper calculations for selected notification
  const selectedIndex = selectedNotification
    ? filteredNotifications.findIndex(
        (n) => (n._id || n.id) === selectedNotificationId
      )
    : -1;
  const hasPrev = selectedIndex > 0;
  const hasNext = selectedIndex >= 0 && selectedIndex < filteredNotifications.length - 1;

  const handlePrevNotification = useCallback(() => {
    if (hasPrev) {
      const prevItem = filteredNotifications[selectedIndex - 1];
      setExplicitSelectedId(prevItem._id || prevItem.id);
    }
  }, [hasPrev, filteredNotifications, selectedIndex]);

  const handleNextNotification = useCallback(() => {
    if (hasNext) {
      const nextItem = filteredNotifications[selectedIndex + 1];
      setExplicitSelectedId(nextItem._id || nextItem.id);
    }
  }, [hasNext, filteredNotifications, selectedIndex]);

  // Keyboard navigation: Up/Down arrow to cycle through notifications, Esc to clear
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) || isDeviceTokenModalOpen || isBroadcastModalOpen) {
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        handlePrevNotification();
      } else if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        handleNextNotification();
      } else if (e.key === 'Escape') {
        if (isMobileDetailOpen) {
          setIsMobileDetailOpen(false);
        }
      } else if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlePrevNotification, handleNextNotification, isDeviceTokenModalOpen, isBroadcastModalOpen, isMobileDetailOpen]);

  // Handlers that safely reset to page 1 on filter changes
  const handleSearchChange = (val) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (status) => {
    setStatusFilter(status);
    setCurrentPage(1);
  };

  const handleTypeFilterChange = (type) => {
    setTypeFilter(type);
    setCurrentPage(1);
  };

  const selectNotificationItem = (item) => {
    const id = item._id || item.id;
    setExplicitSelectedId(id);
    setIsMobileDetailOpen(true);
  };

  return (
    <div className="relative space-y-5 min-h-full w-full pb-10">
      {/* Page Header */}
      <PageHeader
        title="In-App Notifications"
        icon={FiBell}
        description="Real-time system alerts and order updates."
        badgeText={
          notifications.length > 0
            ? `${unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}`
            : null
        }
        actions={
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Live Sync Status Indicator */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-2 bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl shadow-md text-slate-600 dark:text-slate-300 text-xs font-semibold">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Live 15s
              </span>
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => (activeView === 'devices' ? loadAdminDevicesStatus(devicesPage) : fetchNotifications(true))}
              disabled={activeView === 'devices' ? devicesLoading : refreshing || loading}
              className="p-2.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-bold flex items-center transition-all cursor-pointer shadow-md disabled:opacity-50"
              title="Refresh"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${(activeView === 'devices' ? devicesLoading : refreshing) ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            {/* Register Device Token / Report Status Button */}
            <button
              type="button"
              onClick={() => {
                setDeviceTokenError(null);
                setDeviceTokenSuccess(null);
                setDeviceModalTab('token');
                setIsDeviceTokenModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 hover:border-blue-500/40 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-all cursor-pointer shadow-md"
            >
              <FiSmartphone className="text-xs text-blue-500" />
              <span>Device & Token</span>
            </button>

            {/* Broadcast Notification (Admin / BROADCAST_NOTIFICATIONS) */}
            {canBroadcast && (
              <button
                type="button"
                onClick={() => handleOpenBroadcastModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                <FiSend className="text-xs" />
                <span>Broadcast</span>
              </button>
            )}

            {/* Mark All As Read */}
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              disabled={markingAllRead || unreadCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-white disabled:text-slate-400 dark:disabled:text-slate-600 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer disabled:cursor-not-allowed"
            >
              <MdDoneAll className="text-sm" />
              <span>{markingAllRead ? 'Marking...' : 'Mark All Read'}</span>
            </button>
          </div>
        }
      />

      {/* Admin View Switcher (Inbox vs Device Push Status & Versions) */}
      {canBroadcast && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <SegmentedTabs
            tabs={[
              {
                id: 'inbox',
                label: 'Notifications Inbox',
                count: notifications.length
              },
              {
                id: 'devices',
                label: 'Devices & App Versions',
                count: devicesSummary?.totalUsers ?? undefined
              }
            ]}
            activeTab={activeView}
            onChange={(tab) => setActiveView(tab)}
          />
        </div>
      )}

      {activeView === 'devices' && canBroadcast ? (
        <div className="space-y-5">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl border border-blue-500/25 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Users</span>
                <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <FiUsers size={16} />
                </div>
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 font-mono">
                {devicesSummary?.totalUsers ?? 0}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl border border-emerald-500/25 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Push Enabled</span>
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <FiBell size={16} />
                </div>
              </div>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                {devicesSummary?.pushEnabledCount ?? 0}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl border border-rose-500/25 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Push Disabled</span>
                <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <FiBellOff size={16} />
                </div>
              </div>
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 font-mono">
                {devicesSummary?.pushDisabledCount ?? 0}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl border border-indigo-500/25 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Active Tokens</span>
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <FiSmartphone size={16} />
                </div>
              </div>
              <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 font-mono">
                {devicesSummary?.activeDeviceTokens ?? 0}
              </p>
            </div>
          </div>

          {/* Breakdown Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* App Versions Breakdown */}
            <Card className="p-4 sm:p-5 bg-white/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <FiLayers className="text-indigo-500" />
                  <span>App Version Breakdown</span>
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    handleOpenBroadcastModal({
                      title: 'New App Update v1.1.0 Available!',
                      message: 'Please update Whatnot Sales from Play Store / App Store for Billing Invoice & Push features.',
                      category: 'ANNOUNCEMENT',
                      appVersion: '1.1.0'
                    })
                  }
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
                >
                  <FiSend size={11} />
                  <span>Broadcast Update</span>
                </button>
              </div>
              {Array.isArray(devicesSummary?.versionBreakdown) && devicesSummary.versionBreakdown.length > 0 ? (
                <div className="space-y-2.5">
                  {devicesSummary.versionBreakdown.map((item, idx) => {
                    const total = devicesSummary?.totalUsers || 1;
                    const pct = Math.round(((item.count || 0) / total) * 100);
                    return (
                      <div key={item.version || idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                            {item.version || 'Unknown'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {item.count} ({pct}%)
                            </span>
                            {item.version && !item.version.toLowerCase().includes('unknown') && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenBroadcastModal({
                                    title: 'App Update Available',
                                    message: `Please update from version ${item.version} to the latest version.`,
                                    targetVersion: item.version,
                                    category: 'ANNOUNCEMENT'
                                  })
                                }
                                className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold hover:bg-indigo-500/20 cursor-pointer"
                              >
                                Notify
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-white/5 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500"
                            style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No version breakdown data available.</p>
              )}
            </Card>

            {/* Platform Breakdown */}
            <Card className="p-4 sm:p-5 bg-white/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2 mb-3">
                <FiSmartphone className="text-blue-500" />
                <span>Platform Breakdown</span>
              </h3>
              {Array.isArray(devicesSummary?.platformBreakdown) && devicesSummary.platformBreakdown.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {devicesSummary.platformBreakdown.map((plat, idx) => {
                    const total = devicesSummary?.totalUsers || 1;
                    const pct = Math.round(((plat.count || 0) / total) * 100);
                    return (
                      <div
                        key={plat.platform || idx}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 flex items-center justify-between"
                      >
                        <div>
                          <span className="text-xs font-bold uppercase text-slate-800 dark:text-slate-200 block">
                            {plat.platform || 'unknown'}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono">{pct}% of users</span>
                        </div>
                        <span className="text-lg font-black font-mono text-blue-600 dark:text-blue-400">
                          {plat.count ?? 0}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No platform breakdown data available.</p>
              )}
            </Card>
          </div>

          {/* Filter Bar & Users Device Table */}
          <Card className="overflow-hidden bg-white/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10">
            <div className="p-3.5 sm:p-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                <input
                  type="text"
                  value={devicesSearch}
                  onChange={(e) => {
                    setDevicesSearch(e.target.value);
                    setDevicesPage(1);
                  }}
                  placeholder="Search user name, email, model, version..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <CustomDropdown
                  value={devicesPlatformFilter}
                  onChange={(val) => {
                    setDevicesPlatformFilter(val);
                    setDevicesPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Platforms' },
                    { value: 'android', label: 'Android' },
                    { value: 'ios', label: 'iOS' },
                    { value: 'web', label: 'Web' },
                    { value: 'unknown', label: 'Unknown' }
                  ]}
                  triggerLabel={`Platform: ${devicesPlatformFilter}`}
                  className="min-w-[130px]"
                />
                <CustomDropdown
                  value={devicesPushFilter}
                  onChange={(val) => {
                    setDevicesPushFilter(val);
                    setDevicesPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Push States' },
                    { value: 'true', label: 'Push Enabled' },
                    { value: 'false', label: 'Push Disabled' }
                  ]}
                  triggerLabel={
                    devicesPushFilter === 'true'
                      ? 'Push: Enabled'
                      : devicesPushFilter === 'false'
                        ? 'Push: Disabled'
                        : 'All Push States'
                  }
                  className="min-w-[130px]"
                />
              </div>
            </div>

            {devicesError && (
              <div className="m-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
                <FiAlertCircle />
                <span>{devicesError}</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50/90 dark:bg-white/5 border-b border-slate-200/80 dark:border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Push Status</th>
                    <th className="px-4 py-3">Permission</th>
                    <th className="px-4 py-3">Platform / Model</th>
                    <th className="px-4 py-3">App Version</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                  {devicesLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                        Loading device push statuses...
                      </td>
                    </tr>
                  ) : deviceUsers.length > 0 ? (
                    deviceUsers.map((du, idx) => {
                      const uid = du._id || du.userId || idx;
                      const fullName =
                        [du.firstName, du.lastName].filter(Boolean).join(' ') || du.name || du.email || 'User';
                      const normalizedDevice = normalizeDeviceUser(du, devicesPushFilter);
                      return (
                        <tr key={uid} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03]">
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900 dark:text-white">{fullName}</p>
                            {du.email && <p className="text-[11px] text-slate-500">{du.email}</p>}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                normalizedDevice.pushEnabled
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                              }`}
                            >
                              {normalizedDevice.pushEnabled ? 'Enabled' : 'Disabled'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {normalizedDevice.permissionStatus || '-'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-bold uppercase text-[11px] text-slate-800 dark:text-slate-200">
                              {normalizedDevice.deviceType || 'unknown'}
                            </span>
                            {normalizedDevice.deviceModel && (
                              <span className="text-[11px] text-slate-500 block">{normalizedDevice.deviceModel}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                            {normalizedDevice.appVersion ? `v${normalizedDevice.appVersion}` : 'Unknown'}
                            {normalizedDevice.buildNumber ? ` (${normalizedDevice.buildNumber})` : ''}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {du._id || du.userId ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenBroadcastModal({
                                    targetAudience: 'SPECIFIC_USERS',
                                    targetUserIds: [du._id || du.userId],
                                    title: 'Action Required',
                                    message: ''
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold cursor-pointer"
                              >
                                <FiSend size={11} />
                                <span>Notify</span>
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                        No detailed user device records returned for the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {devicesMeta.totalPages > 1 && (
              <div className="p-3.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Page <strong>{devicesMeta.page}</strong> of <strong>{devicesMeta.totalPages}</strong> ({devicesMeta.total} records)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!devicesMeta.hasPrevPage}
                    onClick={() => setDevicesPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <FiChevronLeft />
                  </button>
                  <button
                    type="button"
                    disabled={!devicesMeta.hasNextPage}
                    onClick={() => setDevicesPage((p) => p + 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <FiChevronRight />
                  </button>
                </div>
              </div>
            )}
          </Card>
        </div>
      ) : (
      <>
      {/* Main Split-Screen Inbox Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:h-[calc(100vh-165px)] lg:min-h-[580px] lg:max-h-[calc(100vh-165px)]">
        {/* ================= LEFT COLUMN: MASTER LIST (5 cols) ================= */}
        <div className="lg:col-span-5 flex flex-col h-full min-h-0 space-y-2.5 bg-white/40 dark:bg-slate-900/25 rounded-2xl shadow-xl">
          {/* Search, Type Filter & Quick Controls (Sticky at top of left pane) */}
          <div className="shrink-0 p-3 sm:p-3.5 rounded-2xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 space-y-2.5 shadow-xs">
            <div className="relative w-full">
              <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search notifications (Press '/' to focus)..."
                className="w-full pl-9 pr-7 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-slate-900 dark:text-white placeholder-slate-400 text-xs font-medium transition-all shadow-inner"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer text-xs"
                >
                  &times;
                </button>
              )}
            </div>

            {/* Filter pills & Type selector */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {/* Status Segmented Tabs */}
              <SegmentedTabs
                tabs={[
                  {
                    id: 'all',
                    label: 'All',
                    count: notifications.length,
                    bg: 'bg-blue-600',
                    badgeClass: 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400',
                    activeBadgeClass: 'bg-blue-800'
                  },
                  {
                    id: 'unread',
                    label: 'Unread',
                    count: unreadCount,
                    bg: 'bg-rose-600',
                    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
                    activeBadgeClass: 'bg-rose-800'
                  },
                  {
                    id: 'read',
                    label: 'Read',
                    count: readCount,
                    bg: 'bg-emerald-600',
                    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                    activeBadgeClass: 'bg-emerald-800'
                  }
                ]}
                activeTab={statusFilter}
                onChange={handleStatusFilterChange}
              />

              {availableTypes.length > 0 && (
                <div className="min-w-[130px]">
                  <CustomDropdown
                    value={typeFilter}
                    onChange={(val) => handleTypeFilterChange(val)}
                    options={[
                      { value: 'ALL', label: 'All Types' },
                      ...availableTypes.map((t) => ({
                        value: t,
                        label: t.replace(/_/g, ' ')
                      }))
                    ]}
                    statusColor="!px-2.5 !py-1 text-[11px] rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-300"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="shrink-0 p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-2xl flex items-center justify-between text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2">
                <FiAlertCircle className="text-base shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchNotifications(true)}
                className="px-2.5 py-1 bg-rose-600 text-white rounded-lg font-bold hover:bg-rose-700 transition-colors cursor-pointer text-xs"
              >
                Retry
              </button>
            </div>
          )}

          {/* Master List Feed - Dedicated Scroll Container */}
          <div className="flex-1 px-2.5 min-h-0 overflow-y-auto custom-scrollbar space-y-2 pr-1">
            {loading && !refreshing ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Card key={i} className="p-3.5 animate-pulse space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-1/3"></div>
                      <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-16"></div>
                    </div>
                    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-4/5"></div>
                  </Card>
                ))}
              </div>
            ) : filteredNotifications.length === 0 ? (
              <Card className="p-8 text-center flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 flex items-center justify-center mb-2.5">
                  <MdNotificationsNone className="text-2xl" />
                </div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  No notifications match filter
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mt-1">
                  Try clearing your search keyword or switching filter pills.
                </p>
                {(searchQuery || statusFilter !== 'all' || typeFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSearchChange('');
                      handleStatusFilterChange('all');
                      handleTypeFilterChange('ALL');
                    }}
                    className="mt-3 px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-colors cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </Card>
            ) : (
              currentNotifications.map((item, idx) => {
                const itemId = item._id || item.id || `notif-${idx}`;
                const isSelected = selectedNotificationId === itemId;
                const isRead = Boolean(item.isRead);
                const typeConfig = getTypeConfig(item.type, item.relatedEntityType, item);
                const { poNumber, firmName, amount } = parseNotificationDetails(item);

                const displayTitle = firmName || item.title || 'Notification';

                return (
                  <div
                    key={itemId}
                    onClick={() => selectNotificationItem(item)}
                    className={`relative p-3.5 rounded-2xl border transition-all duration-150 cursor-pointer text-left group backdrop-blur-xl ${
                      isSelected
                        ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-500/80 ring-2 ring-blue-500/30 shadow-md'
                        : isRead
                        ? 'bg-white dark:bg-slate-900/40 border-slate-200/70 dark:border-white/5 shadow-md hover:border-slate-300 dark:hover:border-white/15 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 opacity-80 hover:opacity-100'
                        : 'bg-white dark:bg-slate-900 border-blue-200/80 dark:border-blue-500/30 shadow-sm hover:border-blue-300'
                    }`}
                  >
                    {/*Left Accent indicator for read & unread items */}
                    {!isRead ?
                      <span className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-blue-500" />
                      : <span className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-emerald-500" />
                    }

                    {/* Top Row: Primary Title & Time */}
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {!isRead && (
                          <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0" title="Unread" />
                        )}
                        <h4
                          className={`text-xs truncate leading-snug ${
                            !isRead
                              ? 'font-bold text-slate-900 dark:text-white'
                              : 'font-semibold text-slate-700 dark:text-slate-300'
                          } ${isSelected ? 'text-blue-700 dark:text-blue-300 font-bold' : ''}`}
                        >
                          {displayTitle}
                        </h4>
                      </div>

                      <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium shrink-0 whitespace-nowrap">
                        {getRelativeTime(item.createdAt)}
                      </span>
                    </div>

                    {/* Secondary Row: PO Number & Amount pill tags */}
                    <div className="flex items-center gap-2 flex-wrap mb-1 text-[11px]">
                      {poNumber && (
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-300 text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 shrink-0">
                          #{poNumber}
                        </span>
                      )}

                      {amount && (
                        <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 text-xs shrink-0">
                          {amount}
                        </span>
                      )}

                      {!poNumber && !amount && (
                        <span className="text-[10px] text-slate-400 font-medium">
                          {typeConfig.label}
                        </span>
                      )}
                    </div>

                    {/* Message snippet */}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 leading-normal">
                      {item.message || 'No additional details provided.'}
                    </p>

                    {/* Quick Mark Read button for unread items */}
                    {!isRead && (
                      <div className="flex justify-end pt-1.5 mt-1.5 border-t border-slate-100 dark:border-white/5">
                        <button
                          type="button"
                          onClick={(e) => handleMarkAsRead(itemId, e)}
                          disabled={actionLoadingId === itemId}
                          className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <FiCheck className="text-[10px]" />
                          <span>Mark read</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Master List Pagination (Pinned at bottom of left pane) */}
          {filteredNotifications.length > 0 && totalPages > 1 && (
            <div className="shrink-0 p-2.5 sm:p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 text-xs shadow-xs">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Page <strong className="text-slate-800 dark:text-white">{safeCurrentPage}</strong> of{' '}
                <strong className="text-slate-800 dark:text-white">{totalPages}</strong>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safeCurrentPage <= 1}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-bold border border-slate-200 dark:border-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                >
                  <FiChevronLeft className="inline text-xs mr-0.5" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safeCurrentPage >= totalPages}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-bold border border-slate-200 dark:border-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-xs"
                >
                  Next <FiChevronRight className="inline text-xs ml-0.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ================= RIGHT COLUMN: DETAIL INSPECTION PANE (7 cols) ================= */}
        <div className="hidden lg:flex lg:col-span-7 flex-col h-full min-h-0">
          <div className="flex flex-col h-full min-h-0 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl bg-white/60 dark:bg-slate-900/80 backdrop-blur-xl overflow-hidden">
            {selectedNotification ? (
              (() => {
                const selId = selectedNotification._id || selectedNotification.id;
                const isRead = Boolean(selectedNotification.isRead);
                const typeConfig = getTypeConfig(
                  selectedNotification.type,
                  selectedNotification.relatedEntityType,
                  selectedNotification
                );
                const TypeIcon = typeConfig.icon;
                const isSupportChat = checkIsSupportChat(selectedNotification);
                const isPO = checkIsPurchaseOrder(selectedNotification);
                const poNum = getNotificationPoNumber(selectedNotification);
                const { poNumber: parsedPo, firmName: parsedFirm, amount: parsedAmt } = parseNotificationDetails(selectedNotification);
                const rawData = selectedNotification.data || selectedNotification.metadata;

                const primaryTitle = parsedFirm || selectedNotification.title || 'Notification';
                const effectivePo = parsedPo || poNum;

                return (
                  <div className="flex flex-col h-full min-h-0">
                    {/* Detail Sticky Header */}
                    <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-white/10 dark:bg-black/20 flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-base border border-blue-500/20 shrink-0">
                          <TypeIcon />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${typeConfig.badgeClass}`}
                            >
                              <span>{typeConfig.label}</span>
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                isRead
                                  ? 'bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400'
                                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                              }`}
                            >
                              {isRead ? 'Read' : 'Unread'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Header Controls: Stepper & Mark Read */}
                      <div className="flex items-center gap-2 shrink-0">
                        {filteredNotifications.length > 1 && (
                          <div className="flex items-center bg-white dark:bg-slate-800 rounded-xl p-0.5 border border-slate-200/80 dark:border-white/10 shadow-xs">
                            <button
                              type="button"
                              onClick={handlePrevNotification}
                              disabled={!hasPrev}
                              title="Previous (k)"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-white/10 transition-all cursor-pointer"
                            >
                              <FiChevronLeft size={14} />
                            </button>
                            <span className="text-[10px] font-mono px-2 text-slate-500 font-bold select-none">
                              {selectedIndex >= 0 ? `${selectedIndex + 1}/${filteredNotifications.length}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={handleNextNotification}
                              disabled={!hasNext}
                              title="Next (j)"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-white/10 transition-all cursor-pointer"
                            >
                              <FiChevronRight size={14} />
                            </button>
                          </div>
                        )}

                        {!isRead && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAsRead(selId, e)}
                            disabled={actionLoadingId === selId}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <FiCheck className={`text-xs ${actionLoadingId === selId ? 'animate-spin' : ''}`} />
                            <span>{actionLoadingId === selId ? 'Marking...' : 'Mark Read'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Scrollable Detail Body */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar text-xs">
                      {/* Hero Section */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-400 dark:text-slate-500">
                          <span>
                            Delivered: {selectedNotification.createdAt ? formatDateTimeDDMMYYYY(selectedNotification.createdAt, true) : 'Recent'}
                          </span>
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {getRelativeTime(selectedNotification.createdAt)}
                          </span>
                        </div>
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                          {primaryTitle}
                        </h2>
                        {parsedFirm && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {selectedNotification.title}
                          </p>
                        )}
                      </div>

                      {/* Support Chat CTA Card */}
                      {isSupportChat && (
                        <div className="p-4 rounded-2xl bg-indigo-500/5 dark:bg-indigo-950/20 border border-indigo-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-lg font-bold shrink-0">
                              <FiMessageSquare />
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white text-sm block">
                                Support Conversation
                              </span>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Open the chat thread to view full history and reply.
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleNavigateToSupportChat(selectedNotification, e)}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <span>Open Support Chat</span>
                            <FiExternalLink className="text-xs" />
                          </button>
                        </div>
                      )}

                      {/* PO Primary Details & CTA Card (if PO) */}
                      {isPO && (
                        <div className="p-4 rounded-2xl bg-emerald-500/5 dark:bg-emerald-950/20 border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg font-bold shrink-0">
                              <FiShoppingBag />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                                  #{effectivePo || 'Order Reference'}
                                </span>
                                {effectivePo && <CopyButton text={effectivePo} />}
                              </div>
                              {parsedAmt && (
                                <p className="text-xs font-mono font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                  Amount: {parsedAmt}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleNavigateToPO(selectedNotification, e)}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <span>Open Purchase Order</span>
                            <FiExternalLink className="text-xs" />
                          </button>
                        </div>
                      )}

                      {/* Message Content */}
                      <div className="p-4 rounded-2xl bg-white/60 dark:bg-slate-900/40 border border-slate-200/80 dark:border-white/10 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Message Content
                        </span>
                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                          {selectedNotification.message || 'No additional details provided.'}
                        </p>
                      </div>

                      {/* Collapsible Technical Details */}
                      <div className="border border-slate-200/60 dark:border-white/10 rounded-2xl overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setShowRawPayload((prev) => !prev)}
                          className="w-full px-4 py-2.5 bg-slate-50/80 dark:bg-slate-900/40 flex items-center justify-between text-slate-600 dark:text-slate-400 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <FiCode className="text-slate-400" />
                            <span>Technical Details & Entity IDs</span>
                          </div>
                          <span className="text-[11px] text-blue-600 dark:text-blue-400 font-mono">
                            {showRawPayload ? 'Collapse' : 'Expand'}
                          </span>
                        </button>
                        {showRawPayload && (
                          <div className="p-4 space-y-3 bg-slate-50/50 dark:bg-black/30 border-t border-slate-200/60 dark:border-white/5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Notification ID</span>
                                <div className="flex items-center gap-1 font-mono text-slate-700 dark:text-slate-300">
                                  <span className="truncate">{selId}</span>
                                  <CopyButton text={selId} />
                                </div>
                              </div>
                              {selectedNotification.relatedEntityType && (
                                <div>
                                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Linked Entity</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-300">
                                    {selectedNotification.relatedEntityType} ({selectedNotification.relatedEntityId || 'N/A'})
                                  </span>
                                </div>
                              )}
                            </div>
                            {rawData && (
                              <div className="pt-2 border-t border-slate-200/40 dark:border-white/5">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Raw Payload JSON</span>
                                <div className="p-2.5 bg-slate-900 text-slate-200 font-mono text-[11px] rounded-xl overflow-x-auto max-h-48 custom-scrollbar">
                                  <pre>{JSON.stringify(rawData, null, 2)}</pre>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Detail Sticky Footer - Permanently Anchored at the Bottom */}
                    <div className="p-3.5 sm:p-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-black/30 flex items-center justify-between text-[11px] text-slate-400 shrink-0 mt-auto">
                      <span>
                        Use <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300">↑</kbd>{' '}
                        <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300">↓</kbd> or <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300">j</kbd>/<kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300">k</kbd> to step
                      </span>

                      {isSupportChat && (
                        <button
                          type="button"
                          onClick={(e) => handleNavigateToSupportChat(selectedNotification, e)}
                          className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>Go to Support Chat</span>
                          <FiArrowRight className="text-xs" />
                        </button>
                      )}
                      {isPO && (
                        <button
                          type="button"
                          onClick={(e) => handleNavigateToPO(selectedNotification, e)}
                          className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>Go to Purchase Orders</span>
                          <FiArrowRight className="text-xs" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              /* Empty selection placeholder */
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-16 h-16 rounded-3xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-3xl mb-4 border border-blue-500/20">
                  <MdNotificationsNone />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  No Notification Selected
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1.5 leading-relaxed">
                  Select any notification from the left feed to preview its complete message body, linked entity, and actions here.
                </p>
                <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400">
                  <span>Pro-tip: Press</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-slate-600 dark:text-slate-300">
                    /
                  </kbd>
                  <span>to jump into quick search</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= MOBILE DETAIL DRAWER MODAL (< lg screens) ================= */}
      {isMobileDetailOpen && selectedNotification && (
        <div className="lg:hidden fixed inset-0 z-[10000] overflow-hidden">
          <div
            className="fixed inset-0 dark:bg-slate-950/50 backdrop-blur-md transition-opacity"
            onClick={() => setIsMobileDetailOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-6 pointer-events-none">
            <div className="w-screen max-w-md bg-white/40 dark:bg-slate-950/25 border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col h-full pointer-events-auto animate-in slide-in-from-right duration-200">
              {/* Drawer Header */}
              <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-blue-600/70 via-indigo-600/60 to-purple-600/60 dark:from-blue-600/80 dark:via-indigo-600/70 dark:to-purple-600/70 backdrop-blur-md shrink-0">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-xl bg-blue-600 text-white shadow-sm flex items-center justify-center shrink-0">
                      <FiBell size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm sm:text-base font-bold text-white truncate tracking-tight">
                        Notification Details
                      </h3>
                      <p className="text-[11px] text-blue-100/80 truncate mt-0.5">
                        {selectedNotification.createdAt ? formatDateTimeDDMMYYYY(selectedNotification.createdAt) : 'Alert Overview'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsMobileDetailOpen(false)}
                      className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Close drawer"
                    >
                      <FiX size={18} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Title
                  </span>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedNotification.title || 'Untitled Notification'}
                  </h2>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Message
                  </span>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {selectedNotification.message || 'No additional details provided.'}
                  </p>
                </div>

                {checkIsSupportChat(selectedNotification) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      setIsMobileDetailOpen(false);
                      handleNavigateToSupportChat(selectedNotification, e);
                    }}
                    className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-indigo-600/20"
                  >
                    <FiMessageSquare className="text-sm" />
                    <span>Open Support Chat</span>
                    <FiArrowRight className="text-xs" />
                  </button>
                )}

                {checkIsPurchaseOrder(selectedNotification) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      setIsMobileDetailOpen(false);
                      handleNavigateToPO(selectedNotification, e);
                    }}
                    className="w-full py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-emerald-600/20"
                  >
                    <FiShoppingBag className="text-sm" />
                    <span>View Purchase Order</span>
                    <FiArrowRight className="text-xs" />
                  </button>
                )}

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 space-y-2 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Metadata
                  </span>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Status</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {selectedNotification.isRead ? 'Read' : 'Unread'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Delivered</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {getRelativeTime(selectedNotification.createdAt)}
                    </span>
                  </div>
                  {selectedNotification.relatedEntityType && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Entity</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {selectedNotification.relatedEntityType}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-3.5 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
                {!selectedNotification.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkAsRead(selectedNotification._id || selectedNotification.id)}
                    className="px-3.5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Mark as Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMobileDetailOpen(false)}
                  className="px-3.5 py-2 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer ml-auto"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </>
      )}

      {/* ================= Device Token & Status Modal ================= */}
      {isDeviceTokenModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 dark:bg-slate-950/50 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white/95 dark:bg-slate-950/90 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-blue-600/80 via-indigo-600/70 to-purple-600/70">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/20 shrink-0">
                  <FiSmartphone size={20} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">Device & Push Setup</h3>
                  <p className="text-[11px] text-blue-100 dark:text-blue-200 mt-0.5">
                    {deviceModalTab === 'token'
                      ? 'Register FCM push notification token'
                      : 'Report device push status & app version'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeviceTokenModalOpen(false)}
                className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            {/* Modal Mode Switcher */}
            <div className="px-5 pt-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setDeviceModalTab('token');
                    setDeviceTokenError(null);
                    setDeviceTokenSuccess(null);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    deviceModalTab === 'token'
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Register Token
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeviceModalTab('status');
                    setDeviceTokenError(null);
                    setDeviceTokenSuccess(null);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    deviceModalTab === 'status'
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Device Status
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {deviceTokenSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <FiCheckCircle className="text-sm shrink-0" />
                  <span>{deviceTokenSuccess}</span>
                </div>
              )}

              {deviceTokenError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <FiAlertCircle className="text-sm shrink-0" />
                  <span>{deviceTokenError}</span>
                </div>
              )}

              {deviceModalTab === 'token' ? (
                <form onSubmit={handleRegisterDeviceToken} className="space-y-4 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                      Device Platform
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {['android', 'ios', 'web'].map((dev) => (
                        <button
                          key={dev}
                          type="button"
                          onClick={() => setDeviceTokenForm((prev) => ({ ...prev, deviceType: dev }))}
                          className={`py-2 px-2 rounded-xl text-xs font-bold uppercase transition-all border cursor-pointer ${
                            deviceTokenForm.deviceType === dev
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-slate-50 dark:bg-black/20 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
                          }`}
                        >
                          {dev}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                        FCM Device Token
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDeviceTokenForm((prev) => ({
                            ...prev,
                            fcmToken: 'sample_fcm_token_' + Math.random().toString(36).substring(7)
                          }))
                        }
                        className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Sample Token
                      </button>
                    </div>
                    <textarea
                      required
                      rows={3}
                      value={deviceTokenForm.fcmToken}
                      onChange={(e) => setDeviceTokenForm((prev) => ({ ...prev, fcmToken: e.target.value }))}
                      placeholder="Paste your FCM registration token here..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 font-mono text-xs resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200/80 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsDeviceTokenModalOpen(false)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={deviceTokenSubmitting}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md shadow-blue-500/25 cursor-pointer disabled:opacity-50"
                    >
                      {deviceTokenSubmitting ? 'Registering...' : 'Save Token'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSubmitDeviceStatus} className="space-y-3.5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                        Platform
                      </label>
                      <CustomDropdown
                        value={deviceStatusForm.deviceType}
                        onChange={(val) => setDeviceStatusForm((p) => ({ ...p, deviceType: val }))}
                        options={[
                          { value: 'android', label: 'Android' },
                          { value: 'ios', label: 'iOS' },
                          { value: 'web', label: 'Web' }
                        ]}
                        triggerLabel={deviceStatusForm.deviceType}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                        Permission Status
                      </label>
                      <CustomDropdown
                        value={deviceStatusForm.permissionStatus}
                        onChange={(val) =>
                          setDeviceStatusForm((p) => ({
                            ...p,
                            permissionStatus: val,
                            pushEnabled: val === 'GRANTED'
                          }))
                        }
                        options={[
                          { value: 'GRANTED', label: 'GRANTED' },
                          { value: 'DENIED', label: 'DENIED' },
                          { value: 'DEFAULT', label: 'DEFAULT' }
                        ]}
                        triggerLabel={deviceStatusForm.permissionStatus}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                        App Version
                      </label>
                      <input
                        type="text"
                        value={deviceStatusForm.appVersion}
                        onChange={(e) => setDeviceStatusForm((p) => ({ ...p, appVersion: e.target.value }))}
                        placeholder="1.0.0"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                        Build Number
                      </label>
                      <input
                        type="text"
                        value={deviceStatusForm.buildNumber}
                        onChange={(e) => setDeviceStatusForm((p) => ({ ...p, buildNumber: e.target.value }))}
                        placeholder="5"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Device Model
                    </label>
                    <input
                      type="text"
                      value={deviceStatusForm.deviceModel}
                      onChange={(e) => setDeviceStatusForm((p) => ({ ...p, deviceModel: e.target.value }))}
                      placeholder="Pixel 8 / Web Browser"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      FCM Token (Optional)
                    </label>
                    <input
                      type="text"
                      value={deviceStatusForm.fcmToken}
                      onChange={(e) => setDeviceStatusForm((p) => ({ ...p, fcmToken: e.target.value }))}
                      placeholder="Optional FCM token"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(deviceStatusForm.pushEnabled)}
                      onChange={(e) => setDeviceStatusForm((p) => ({ ...p, pushEnabled: e.target.checked }))}
                      className="w-4 h-4 rounded accent-blue-600"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Push Notifications Enabled</span>
                  </label>

                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200/80 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsDeviceTokenModalOpen(false)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={deviceTokenSubmitting}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md shadow-blue-500/25 cursor-pointer disabled:opacity-50"
                    >
                      {deviceTokenSubmitting ? 'Updating...' : 'Save Device Status'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= Admin Broadcast Modal (POST /notifications/broadcast) ================= */}
      {isBroadcastModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 dark:bg-slate-950/60 backdrop-blur-md animate-in fade-in duration-200">
            <div
              className="absolute inset-0"
              onClick={() => !broadcastSubmitting && setIsBroadcastModalOpen(false)}
            />
            <div className="relative z-10 w-full max-w-xl max-h-[90vh] bg-white/95 dark:bg-slate-950/90 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-indigo-600/85 via-blue-600/80 to-indigo-700/80">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md shrink-0">
                    <FiSend size={19} />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">Broadcast Notification</h3>
                    <p className="text-[11px] text-indigo-100 mt-0.5">
                      Send an announcement, app update alert, or targeted push notification.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={broadcastSubmitting}
                  onClick={() => setIsBroadcastModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  <FiX size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmitBroadcast} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
                {broadcastError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                    <FiAlertCircle className="shrink-0" />
                    <span>{broadcastError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={broadcastForm.title}
                    onChange={(e) => setBroadcastForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="New App Update v1.1.0 Available!"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Message <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={broadcastForm.message}
                    onChange={(e) => setBroadcastForm((p) => ({ ...p, message: e.target.value }))}
                    placeholder="Please update Whatnot Sales from Play Store / App Store for Billing Invoice & Push features."
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Category
                    </label>
                    <CustomDropdown
                      value={broadcastForm.category}
                      onChange={(val) => setBroadcastForm((p) => ({ ...p, category: val }))}
                      options={[
                        { value: 'ANNOUNCEMENT', label: 'Announcement' },
                        { value: 'SYSTEM', label: 'System' },
                        { value: 'ALERT', label: 'Alert' }
                      ]}
                      triggerLabel={broadcastForm.category}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Target Audience
                    </label>
                    <CustomDropdown
                      value={broadcastForm.targetAudience}
                      onChange={(val) => setBroadcastForm((p) => ({ ...p, targetAudience: val }))}
                      options={[
                        { value: 'ALL', label: 'All Users' },
                        { value: 'SALES_EXECUTIVE', label: 'Sales Executives' },
                        { value: 'BILLING_TEAM', label: 'Billing Team' },
                        { value: 'PROCUREMENT_TEAM', label: 'Procurement Team' },
                        { value: 'ADMIN', label: 'Admins' },
                        { value: 'SPECIFIC_USERS', label: 'Specific Users' }
                      ]}
                      triggerLabel={broadcastForm.targetAudience}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Platform
                    </label>
                    <CustomDropdown
                      value={broadcastForm.platform}
                      onChange={(val) => setBroadcastForm((p) => ({ ...p, platform: val }))}
                      options={[
                        { value: 'all', label: 'All Platforms' },
                        { value: 'android', label: 'Android' },
                        { value: 'ios', label: 'iOS' },
                        { value: 'web', label: 'Web' }
                      ]}
                      triggerLabel={broadcastForm.platform}
                    />
                  </div>
                </div>

                {broadcastForm.targetAudience === 'SPECIFIC_USERS' && (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        Select Users ({broadcastForm.targetUserIds.length} selected)
                      </span>
                      <input
                        type="text"
                        value={broadcastUsersSearch}
                        onChange={(e) => setBroadcastUsersSearch(e.target.value)}
                        placeholder="Filter users..."
                        className="px-2.5 py-1 bg-white dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-lg text-[11px]"
                      />
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {broadcastUsersList
                        .filter((u) => {
                          const q = broadcastUsersSearch.trim().toLowerCase();
                          if (!q) return true;
                          const label = `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''}`.toLowerCase();
                          return label.includes(q);
                        })
                        .map((u) => {
                          const uid = u._id || u.id;
                          const checked = broadcastForm.targetUserIds.includes(uid);
                          return (
                            <label
                              key={uid}
                              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white dark:hover:bg-white/5 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setBroadcastForm((p) => ({
                                    ...p,
                                    targetUserIds: e.target.checked
                                      ? [...p.targetUserIds, uid]
                                      : p.targetUserIds.filter((id) => id !== uid)
                                  }));
                                }}
                                className="rounded accent-indigo-600"
                              />
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {[u.firstName, u.lastName].filter(Boolean).join(' ') || u.email}
                              </span>
                              <span className="text-[10px] text-slate-400 ml-auto">{u.role}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Target Old Version (Optional)
                    </label>
                    <input
                      type="text"
                      value={broadcastForm.targetVersion}
                      onChange={(e) => setBroadcastForm((p) => ({ ...p, targetVersion: e.target.value }))}
                      placeholder="e.g., 1.0.0"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      New App Version (Optional)
                    </label>
                    <input
                      type="text"
                      value={broadcastForm.appVersion}
                      onChange={(e) => setBroadcastForm((p) => ({ ...p, appVersion: e.target.value }))}
                      placeholder="e.g., 1.1.0"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Store / Update URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={broadcastForm.storeUrl}
                    onChange={(e) => setBroadcastForm((p) => ({ ...p, storeUrl: e.target.value }))}
                    placeholder="https://play.google.com/store/apps/details?id=com.whatnot.sales"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(broadcastForm.sendPush)}
                      onChange={(e) => setBroadcastForm((p) => ({ ...p, sendPush: e.target.checked }))}
                      className="w-4 h-4 rounded accent-indigo-600"
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Send Push Notification</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(broadcastForm.saveInApp)}
                      onChange={(e) => setBroadcastForm((p) => ({ ...p, saveInApp: e.target.checked }))}
                      className="w-4 h-4 rounded accent-indigo-600"
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Save in In-App Inbox</span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200/80 dark:border-white/10">
                  <button
                    type="button"
                    disabled={broadcastSubmitting}
                    onClick={() => setIsBroadcastModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl font-bold cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={broadcastSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-md shadow-indigo-600/20 cursor-pointer disabled:opacity-50"
                  >
                    {broadcastSubmitting ? <FiLoader className="animate-spin" /> : <FiSend />}
                    <span>{broadcastSubmitting ? 'Sending...' : 'Send Broadcast'}</span>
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

export default Notifications;