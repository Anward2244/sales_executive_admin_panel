import appIconImg from '../assets/whatnot_icon.png';
import {
  getWebPushConfigApi,
  getWebPushSubscriptionsApi,
  subscribeWebPushApi,
  unsubscribeWebPushApi,
  testWebPushApi
} from '@/api/axios';

/**
 * Utility for handling Web Push notifications (W3C VAPID / FCM Web APIs),
 * browser permissions, preferences, and audio feedback.
 */

const SETTINGS_KEY = 'whatnot_sales_notification_settings_v1';
const LEGACY_SETTINGS_KEY = 'Auric_notification_settings_v1';
const APP_VERSION = 'admin-web-1.0.0';

export const DEFAULT_NOTIFICATION_SETTINGS = {
  browserAlertsEnabled: true, // in-app master switch for desktop notifications
  toastAlertsEnabled: true,   // in-app master switch for floating toasts
  soundEnabled: true,         // in-app sound chime toggle
  soundType: 'chime',         // 'chime' | 'bell' | 'ping' | 'subtle'
  soundVolume: 0.8,           // 0.1 to 1.0
  toastDuration: 5000,        // toast auto-dismiss duration in ms
  toastPosition: 'top-right', // 'top-right' | 'top-center' | 'bottom-right'
  quietHoursEnabled: false,   // Do not disturb mode
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  categories: {
    orders: true,
    dashboard: true,
    users: true,
    firmOnboarding: true,
    firmAdminOnboarding: true,
    notifications: true,
    emailNotifications: true
  },
  pollingIntervals: {
    orders: 30,              // seconds (Purchase Orders & Dispatch)
    dashboard: 30,           // seconds (Dashboard Metrics)
    users: 15,               // seconds (Users List)
    firmOnboarding: 15,      // seconds (Firm Onboarding Requests)
    firmAdminOnboarding: 15, // seconds (Firm Admin Onboarding & Creators)
    notifications: 15,       // seconds (In-App Notifications)
    emailNotifications: 20   // seconds (Email Logs & Queues)
  }
};

export const getNotificationSettings = () => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...parsed,
      categories: {
        ...DEFAULT_NOTIFICATION_SETTINGS.categories,
        ...(parsed.categories || {})
      },
      pollingIntervals: {
        ...DEFAULT_NOTIFICATION_SETTINGS.pollingIntervals,
        ...(parsed.pollingIntervals || {})
      }
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
};

export const saveNotificationSettings = (settings) => {
  try {
    const current = getNotificationSettings();
    const updated = {
      ...current,
      ...settings,
      categories: {
        ...current.categories,
        ...(settings.categories || {})
      },
      pollingIntervals: {
        ...current.pollingIntervals,
        ...(settings.pollingIntervals || {})
      }
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('WhatnotSales:notification-settings-changed', { detail: updated }));
    window.dispatchEvent(new CustomEvent('Auric:notification-settings-changed', { detail: updated }));
    return updated;
  } catch (e) {
    console.error('Failed to save notification settings:', e);
    return getNotificationSettings();
  }
};

export const getPollingInterval = (categoryKey, fallbackSeconds = 30) => {
  const settings = getNotificationSettings();
  let val = settings.pollingIntervals?.[categoryKey];
  if (val === undefined && categoryKey === 'onboarding') {
    val = settings.pollingIntervals?.firmOnboarding;
  }
  return (typeof val === 'number' && val >= 5) ? val * 1000 : fallbackSeconds * 1000;
};

export const isPollingEnabled = (categoryKey) => {
  const settings = getNotificationSettings();
  if (!categoryKey) return true;
  if (settings.categories && settings.categories[categoryKey] === false) {
    return false;
  }
  if (categoryKey === 'onboarding' && settings.categories && settings.categories.firmOnboarding === false) {
    return false;
  }
  return true;
};

export const isBrowserAlertsEnabled = () => {
  const settings = getNotificationSettings();
  return settings.browserAlertsEnabled !== false;
};

export const isToastAlertsEnabled = (categoryKey) => {
  const settings = getNotificationSettings();
  if (settings.toastAlertsEnabled === false) return false;
  if (categoryKey && settings.categories && settings.categories[categoryKey] === false) {
    return false;
  }
  return true;
};

export const isSoundEnabled = () => {
  const settings = getNotificationSettings();
  return settings.soundEnabled !== false;
};

export const isBrowserNotificationSupported = () => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

export const isWebPushSupported = () => {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
};

export const isSecureOrigin = () => {
  if (typeof window === 'undefined') return true;
  if (window.isSecureContext !== undefined) return Boolean(window.isSecureContext);
  return (
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );
};

export const getNotificationPermission = () => {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
};

/**
 * Convert a base64url VAPID public key into a Uint8Array for PushManager.subscribe
 */
export const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

/**
 * Build friendly browser / OS label for Web Push subscription metadata
 */
export const getClientDeviceMetadata = () => {
  if (typeof navigator === 'undefined') {
    return {
      browserName: 'Web Browser',
      deviceModel: 'Admin Web Desktop',
      userAgent: '',
      appVersion: APP_VERSION
    };
  }

  const ua = navigator.userAgent || '';
  let browser = 'Browser';
  const edg = ua.match(/Edg\/(\d+)/);
  const chrome = ua.match(/Chrome\/(\d+)/);
  const firefox = ua.match(/Firefox\/(\d+)/);
  const safari = ua.match(/Version\/(\d+).*Safari/);

  if (edg) browser = `Edge ${edg[1]}`;
  else if (chrome) browser = `Chrome ${chrome[1]}`;
  else if (firefox) browser = `Firefox ${firefox[1]}`;
  else if (safari) browser = `Safari ${safari[1]}`;

  let os = 'Desktop';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  return {
    browserName: `${browser} / ${os}`,
    deviceModel: `Admin ${browser.split(' ')[0]} ${isMobile ? 'Mobile' : 'Desktop'}`,
    userAgent: ua,
    appVersion: APP_VERSION
  };
};

const emitWebPushUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('WhatnotSales:web-push-updated'));
  }
};

/**
 * Fetch backend Web Push configuration (GET /notifications/web-push/config)
 */
export const fetchWebPushConfig = async () => {
  const response = await getWebPushConfigApi();
  return response?.data?.data || response?.data || null;
};

/**
 * Fetch active Web Push subscriptions for the current user (GET /notifications/web-push/subscriptions)
 */
export const fetchWebPushSubscriptions = async () => {
  const response = await getWebPushSubscriptionsApi();
  const data = response?.data?.data || response?.data || {};
  return {
    webPushSubscriptions: Array.isArray(data.webPushSubscriptions) ? data.webPushSubscriptions : [],
    fcmWebTokens: Array.isArray(data.fcmWebTokens) ? data.fcmWebTokens : []
  };
};

/**
 * Get the current browser's active PushSubscription from the Service Worker
 */
export const getCurrentPushSubscription = async () => {
  if (!isWebPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js') ||
      await navigator.serviceWorker.ready;
    if (!registration?.pushManager) return null;
    return await registration.pushManager.getSubscription();
  } catch (err) {
    console.warn('Unable to inspect push subscription:', err);
    return null;
  }
};

/**
 * Ensure the Service Worker is registered and ready
 */
const ensureServiceWorkerReady = async () => {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported in this browser.');
  }
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
};

/**
 * Request permission (if needed) and subscribe this browser using the backend Web Push APIs.
 * Uses:
 * - GET  /notifications/web-push/config
 * - POST /notifications/web-push/subscribe
 */
export const subscribeToWebPush = async ({ forceRenew = false } = {}) => {
  if (!isBrowserNotificationSupported()) {
    return { success: false, permission: 'unsupported', error: 'Browser notifications are not supported.' };
  }

  let permission = Notification.permission;
  if (permission !== 'granted') {
    try {
      const p = Notification.requestPermission((status) => {
        if (status) permission = status;
      });
      if (p && typeof p.then === 'function') {
        permission = await p;
      }
    } catch {
      permission = await new Promise((resolve) => {
        Notification.requestPermission((status) => resolve(status));
      });
    }
    permission = permission || Notification.permission;
  }

  if (permission !== 'granted') {
    return {
      success: false,
      permission,
      error: permission === 'denied'
        ? 'Notifications are blocked in your browser settings.'
        : 'Notification permission request was dismissed.'
    };
  }

  saveNotificationSettings({ browserAlertsEnabled: true });

  if (!isWebPushSupported()) {
    return {
      success: false,
      permission: 'granted',
      error: 'Web Push (PushManager / Service Worker) is not supported in this browser.'
    };
  }

  try {
    const config = await fetchWebPushConfig();
    if (!config?.webPushEnabled) {
      return {
        success: false,
        permission: 'granted',
        config,
        error: 'Web Push is currently disabled on the server.'
      };
    }

    const vapidPublicKey = config.vapidPublicKey;
    if (!vapidPublicKey) {
      return {
        success: false,
        permission: 'granted',
        config,
        error: 'Server did not return a VAPID public key.'
      };
    }

    const registration = await ensureServiceWorkerReady();
    let subscription = await registration.pushManager.getSubscription();

    if (subscription && forceRenew) {
      try {
        await subscription.unsubscribe();
        subscription = null;
      } catch (unsubErr) {
        console.warn('Could not clear previous push subscription before renewing:', unsubErr);
      }
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
      });
    }

    const subJson = subscription.toJSON();
    const keys = {
      p256dh: subJson.keys?.p256dh || '',
      auth: subJson.keys?.auth || ''
    };
    const deviceMeta = getClientDeviceMetadata();

    const payload = {
      subscription: {
        endpoint: subJson.endpoint,
        expirationTime: subJson.expirationTime ?? 0,
        keys
      },
      endpoint: subJson.endpoint,
      keys,
      browserName: deviceMeta.browserName,
      deviceModel: deviceMeta.deviceModel,
      userAgent: deviceMeta.userAgent,
      appVersion: deviceMeta.appVersion
    };

    const response = await subscribeWebPushApi(payload);
    emitWebPushUpdated();

    return {
      success: true,
      permission: 'granted',
      subscription,
      config,
      response: response?.data
    };
  } catch (err) {
    console.error('Failed to subscribe to Web Push:', err);
    return {
      success: false,
      permission: 'granted',
      error: err.response?.data?.message || err.message || 'Failed to subscribe browser for Web Push.'
    };
  }
};

/**
 * Unsubscribe this browser (or a specific endpoint / all devices) using POST /notifications/web-push/unsubscribe
 */
export const unsubscribeFromWebPush = async ({ endpoint, fcmToken, all = false } = {}) => {
  let localSub = null;
  if (isWebPushSupported()) {
    try {
      localSub = await getCurrentPushSubscription();
    } catch {
      localSub = null;
    }
  }

  const targetEndpoint = endpoint ?? (all ? undefined : localSub?.endpoint);

  const payload = {
    ...(targetEndpoint ? { endpoint: targetEndpoint } : {}),
    ...(fcmToken ? { fcmToken } : {}),
    all: Boolean(all)
  };

  const response = await unsubscribeWebPushApi(payload);

  // Unsubscribe local PushManager if removing all or matching the current browser endpoint
  if (localSub && (all || !targetEndpoint || localSub.endpoint === targetEndpoint)) {
    try {
      await localSub.unsubscribe();
    } catch (unsubErr) {
      console.warn('Local PushManager unsubscribe warning:', unsubErr);
    }
  }

  emitWebPushUpdated();
  return response?.data;
};

/**
 * Dispatch a test Web Push notification via POST /notifications/web-push/test
 */
export const sendTestWebPushNotification = async ({
  title = 'Whatnot Admin Web Push Active',
  message = 'Browser alerts are connected for real-time PO updates.',
  url = '/purchase-orders'
} = {}) => {
  const response = await testWebPushApi({ title, message, url });
  return response?.data;
};

/**
 * Backward-compatible wrapper that requests permission and subscribes via Web Push APIs.
 * Returns the resulting Notification permission string.
 */
export const requestBrowserNotificationPermission = async () => {
  const result = await subscribeToWebPush();
  return result.permission || (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
};

/**
 * Check if quiet hours (Do Not Disturb) is currently active
 */
export const isQuietHoursActive = () => {
  const settings = getNotificationSettings();
  if (!settings.quietHoursEnabled) return false;
  try {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const [startH, startM] = (settings.quietHoursStart || '22:00').split(':').map(Number);
    const [endH, endM] = (settings.quietHoursEnd || '07:00').split(':').map(Number);
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (startMinutes <= endMinutes) {
      return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    } else {
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    }
  } catch {
    return false;
  }
};

/**
 * Play a notification audio chime via Web Audio API
 */
export const playNotificationSound = (customType, customVolume) => {
  if (!isSoundEnabled()) return;
  if (isQuietHoursActive() && !customType) return;

  const settings = getNotificationSettings();
  const tone = customType || settings.soundType || 'chime';
  const volumeMultiplier = typeof customVolume === 'number' ? customVolume : (settings.soundVolume ?? 0.8);

  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const now = ctx.currentTime;

    if (tone === 'chime') {
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(739.99, now);
      gain1.gain.setValueAtTime(0.08 * volumeMultiplier, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.start(now);
      osc1.stop(now + 0.35);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880.00, now + 0.12);
      gain2.gain.setValueAtTime(0.1 * volumeMultiplier, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.6);
    } else if (tone === 'bell') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(659.25, now);
      gain.gain.setValueAtTime(0.12 * volumeMultiplier, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      osc.start(now);
      osc.stop(now + 0.8);
    } else if (tone === 'ping') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, now);
      gain.gain.setValueAtTime(0.09 * volumeMultiplier, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (tone === 'subtle') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(392.0, now);
      gain.gain.setValueAtTime(0.06 * volumeMultiplier, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    if (navigator.vibrate) {
      navigator.vibrate([150, 80, 150]);
    }
  } catch {
    // Ignore audio context autoplay restrictions
  }
};

// In-memory deduplication cache to prevent duplicate alerts within short intervals (1.5s)
const recentNotifications = new Map();

/**
 * Show a native Desktop / Mobile Browser Notification with automatic deduplication
 * (used for foreground/in-tab alerts alongside backend Web Push).
 */
export const showBrowserNotification = ({
  title,
  body,
  icon = appIconImg,
  path = '/',
  tag,
  category,
  navigate
}) => {
  if (!isBrowserNotificationSupported()) return false;
  if (Notification.permission !== 'granted') return false;
  if (!isBrowserAlertsEnabled()) return false;

  const settings = getNotificationSettings();
  if (category && settings.categories && settings.categories[category] === false) {
    return false;
  }

  if (!tag?.includes('test') && isQuietHoursActive()) {
    return false;
  }

  const deterministicTag = tag || `WhatnotSales-${title.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  const notifKey = `${deterministicTag}::${body || ''}`;
  const now = Date.now();

  if (!tag?.includes('test') && recentNotifications.has(notifKey) && (now - recentNotifications.get(notifKey)) < 1500) {
    return false;
  }
  recentNotifications.set(notifKey, now);

  for (const [key, timestamp] of recentNotifications.entries()) {
    if (now - timestamp > 20000) recentNotifications.delete(key);
  }

  playNotificationSound();

  const options = {
    body: body || 'New alert from Whatnot Sales Admin Panel',
    icon: icon || appIconImg,
    badge: appIconImg,
    tag: deterministicTag,
    renotify: true,
    silent: false,
    requireInteraction: false,
    data: { url: path || '/' }
  };

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      if (typeof navigate === 'function' && path) {
        navigate(path);
      } else if (path && window.location.pathname !== path) {
        window.location.href = path;
      }
      notification.close();
    };
    return true;
  } catch {
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, options))
        .catch((e) => console.error('ServiceWorker showNotification failed:', e));
      return true;
    }
    return false;
  }
};
