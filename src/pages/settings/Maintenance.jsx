import { useState, useEffect, useMemo } from 'react';
import {
  FiTool,
  FiRefreshCw,
  FiSave,
  FiRotateCcw,
  FiAlertTriangle,
  FiCheckCircle,
  FiSmartphone,
  FiShield,
  FiClock,
  FiBell,
  FiLoader,
  FiGlobe,
  FiExternalLink,
  FiAlertCircle
} from 'react-icons/fi';
import {
  getAppConfigApi,
  getAdminAppConfigApi,
  updateAdminAppConfigApi
} from '@/api/axios';
import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import CustomDatePicker from '@/components/ui/CustomDatePicker';
import CustomTimePicker from '@/components/ui/CustomTimePicker';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmationContext';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';

const DEFAULT_CONFIG = {
  maintenanceMode: false,
  maintenanceTitle: 'Scheduled Maintenance',
  maintenanceMessage:
    'We are upgrading the Whatnot Sales platform for a better experience. Please try again shortly.',
  maintenanceEndsAt: '',
  allowAdminBypass: true,
  latestAndroidVersion: '1.0.0',
  minAndroidVersion: '1.0.0',
  androidStoreUrl: '',
  latestIosVersion: '1.0.0',
  minIosVersion: '1.0.0',
  iosStoreUrl: '',
  forceUpdate: false,
  updateTitle: 'New App Update Available',
  updateMessage:
    'A newer version of Whatnot Sales is available with new features and performance improvements.',
  notifyUsers: false,
  notificationTitle: '',
  notificationMessage: ''
};

const toDatetimeLocalValue = (isoString) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
};

const toIsoOrNull = (localValue) => {
  if (!localValue || !String(localValue).trim()) return null;
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
};

const getFutureDatetimeLocal = (minutes) => {
  const target = new Date(Date.now() + minutes * 60 * 1000);
  return toDatetimeLocalValue(target.toISOString());
};

const normalizeAdminConfig = (raw = {}) => ({
  maintenanceMode: Boolean(raw.maintenanceMode),
  maintenanceTitle: raw.maintenanceTitle ?? DEFAULT_CONFIG.maintenanceTitle,
  maintenanceMessage: raw.maintenanceMessage ?? DEFAULT_CONFIG.maintenanceMessage,
  maintenanceEndsAt: toDatetimeLocalValue(raw.maintenanceEndsAt),
  allowAdminBypass: raw.allowAdminBypass !== undefined ? Boolean(raw.allowAdminBypass) : true,
  latestAndroidVersion: raw.latestAndroidVersion ?? '1.0.0',
  minAndroidVersion: raw.minAndroidVersion ?? '1.0.0',
  androidStoreUrl: raw.androidStoreUrl ?? '',
  latestIosVersion: raw.latestIosVersion ?? '1.0.0',
  minIosVersion: raw.minIosVersion ?? '1.0.0',
  iosStoreUrl: raw.iosStoreUrl ?? '',
  forceUpdate: Boolean(raw.forceUpdate),
  updateTitle: raw.updateTitle ?? DEFAULT_CONFIG.updateTitle,
  updateMessage: raw.updateMessage ?? DEFAULT_CONFIG.updateMessage,
  notifyUsers: false,
  notificationTitle: '',
  notificationMessage: ''
});

const Maintenance = () => {
  const { toast } = useToast();
  const { confirm } = useConfirm() || {};

  const [form, setForm] = useState(DEFAULT_CONFIG);
  const [savedSnapshot, setSavedSnapshot] = useState(DEFAULT_CONFIG);
  const [publicConfig, setPublicConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([getAdminAppConfigApi(), getAppConfigApi()])
      .then(([adminRes, publicRes]) => {
        if (cancelled) return;
        if (adminRes.status === 'fulfilled') {
          const adminData = adminRes.value?.data?.data || adminRes.value?.data || {};
          const normalized = normalizeAdminConfig(adminData);
          setForm(normalized);
          setSavedSnapshot(normalized);
        } else {
          const msg =
            adminRes.reason?.response?.data?.message ||
            adminRes.reason?.message ||
            'Failed to load admin app configuration.';
          setError(msg);
        }

        if (publicRes.status === 'fulfilled') {
          setPublicConfig(publicRes.value?.data?.data || publicRes.value?.data || null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      const [adminRes, publicRes] = await Promise.allSettled([
        getAdminAppConfigApi(),
        getAppConfigApi()
      ]);

      if (adminRes.status === 'fulfilled') {
        const adminData = adminRes.value?.data?.data || adminRes.value?.data || {};
        const normalized = normalizeAdminConfig(adminData);
        setForm(normalized);
        setSavedSnapshot(normalized);
      } else {
        throw adminRes.reason;
      }

      if (publicRes.status === 'fulfilled') {
        setPublicConfig(publicRes.value?.data?.data || publicRes.value?.data || null);
      }
      toast?.success('App configuration refreshed.');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to refresh configuration.';
      setError(msg);
      toast?.error(msg);
    } finally {
      setRefreshing(false);
    }
  };

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(savedSnapshot),
    [form, savedSnapshot]
  );

  const setEndsInMinutes = (minutes) => {
    setForm((prev) => ({ ...prev, maintenanceEndsAt: getFutureDatetimeLocal(minutes) }));
  };

  const handleResetChanges = () => {
    setForm(savedSnapshot);
    setError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');

    if (form.maintenanceMode && !form.maintenanceTitle.trim()) {
      setError('Maintenance Title is required when Maintenance Mode is enabled.');
      return;
    }

    if (form.notifyUsers && (!form.notificationTitle.trim() || !form.notificationMessage.trim())) {
      setError('Notification Title and Message are required when "Notify Users" is enabled.');
      return;
    }

    if ((form.maintenanceMode && !savedSnapshot.maintenanceMode) || (form.forceUpdate && !savedSnapshot.forceUpdate)) {
      const warnings = [];
      if (form.maintenanceMode && !savedSnapshot.maintenanceMode) warnings.push('enable Maintenance Mode');
      if (form.forceUpdate && !savedSnapshot.forceUpdate) warnings.push('enable Force Update');
      if (confirm) {
        const ok = await confirm(
          `Are you sure you want to ${warnings.join(' and ')}? This will affect live app users immediately.`
        );
        if (!ok) return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        maintenanceMode: Boolean(form.maintenanceMode),
        maintenanceTitle: form.maintenanceTitle.trim(),
        maintenanceMessage: form.maintenanceMessage.trim(),
        maintenanceEndsAt: toIsoOrNull(form.maintenanceEndsAt),
        allowAdminBypass: Boolean(form.allowAdminBypass),
        latestAndroidVersion: form.latestAndroidVersion.trim(),
        minAndroidVersion: form.minAndroidVersion.trim(),
        androidStoreUrl: form.androidStoreUrl.trim(),
        latestIosVersion: form.latestIosVersion.trim(),
        minIosVersion: form.minIosVersion.trim(),
        iosStoreUrl: form.iosStoreUrl.trim(),
        forceUpdate: Boolean(form.forceUpdate),
        updateTitle: form.updateTitle.trim(),
        updateMessage: form.updateMessage.trim(),
        notifyUsers: Boolean(form.notifyUsers),
        ...(form.notifyUsers
          ? {
              notificationTitle: form.notificationTitle.trim(),
              notificationMessage: form.notificationMessage.trim()
            }
          : {})
      };

      const res = await updateAdminAppConfigApi(payload);
      const updated = res.data?.data || payload;
      const normalized = normalizeAdminConfig(updated);
      setForm(normalized);
      setSavedSnapshot(normalized);

      // Refresh public /app-config view too
      try {
        const pubRes = await getAppConfigApi();
        setPublicConfig(pubRes.data?.data || pubRes.data || null);
      } catch {
        // Non-blocking
      }

      toast?.success(res.data?.message || 'App configuration updated successfully!');
    } catch (err) {
      console.error('Update app config error:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to update app configuration.';
      setError(msg);
      toast?.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative space-y-5 min-h-full w-full pb-10">
      <PageHeader
        title="Maintenance & App Control"
        icon={FiTool}
        description="Manage scheduled maintenance mode, minimum app versions, force updates, and client store links."
        badgeText={form.maintenanceMode ? 'Maintenance Active' : 'System Operational'}
        actions={
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="p-2.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-bold flex items-center transition-all cursor-pointer shadow-md disabled:opacity-50"
              title="Refresh configuration"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={handleResetChanges}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-all cursor-pointer shadow-md disabled:opacity-50"
              >
                <FiRotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}

            <button
              type="submit"
              form="maintenanceConfigForm"
              disabled={saving || loading || !hasUnsavedChanges}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-white disabled:text-slate-400 dark:disabled:text-slate-600 rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/20 cursor-pointer disabled:cursor-not-allowed"
            >
              {saving ? <FiLoader className="w-3.5 h-3.5 animate-spin" /> : <FiSave className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        }
      />

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2.5">
          <FiAlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Live Status Banner */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          form.maintenanceMode
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
            : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              form.maintenanceMode
                ? 'bg-amber-500 text-white'
                : 'bg-emerald-500 text-white'
            }`}
          >
            {form.maintenanceMode ? <FiAlertTriangle size={18} /> : <FiCheckCircle size={18} />}
          </div>
          <div>
            <p className="text-xs sm:text-sm font-bold">
              {form.maintenanceMode
                ? 'Maintenance Mode is ON — App clients will see the maintenance screen'
                : 'Platform is Live — Normal app access is enabled'}
            </p>
            <p className="text-[11px] opacity-85 mt-0.5">
              {form.maintenanceMode
                ? `Admin Bypass: ${form.allowAdminBypass ? 'Enabled (Admins can still access)' : 'Disabled'}${
                    form.maintenanceEndsAt ? ` • Ends: ${formatDateTimeDDMMYYYY(form.maintenanceEndsAt)}` : ''
                  }`
                : `Force Update: ${form.forceUpdate ? 'Enabled' : 'Disabled'} • Latest Android v${form.latestAndroidVersion} / iOS v${form.latestIosVersion}`}
            </p>
          </div>
        </div>

        {hasUnsavedChanges && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-600 text-white shrink-0 self-start sm:self-center">
            Unsaved Changes
          </span>
        )}
      </div>

      {loading ? (
        <Card className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
          <FiLoader className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
          Loading app control configuration...
        </Card>
      ) : (
        <form id="maintenanceConfigForm" onSubmit={handleSave} className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Maintenance Mode Control */}
            <Card className="p-5 bg-white/80 dark:bg-slate-900/65 border border-slate-200/80 dark:border-white/10 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl kpi-icon-amber text-amber-600 dark:text-amber-400">
                    <FiShield size={16} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">Maintenance Mode</h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Put mobile & client apps into scheduled maintenance.
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.maintenanceMode)}
                    onChange={(e) => setForm((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500" />
                </label>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block">Allow Admin Bypass</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Administrators can continue using the system during maintenance.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(form.allowAdminBypass)}
                  onChange={(e) => setForm((p) => ({ ...p, allowAdminBypass: e.target.checked }))}
                  className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
                />
              </label>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Maintenance Title
                </label>
                <input
                  type="text"
                  value={form.maintenanceTitle}
                  onChange={(e) => setForm((p) => ({ ...p, maintenanceTitle: e.target.value }))}
                  placeholder="Scheduled Server Maintenance"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Maintenance Message
                </label>
                <textarea
                  rows={3}
                  value={form.maintenanceMessage}
                  onChange={(e) => setForm((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                  placeholder="We are performing a quick upgrade. Please check back in 15 minutes."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1">
                    <FiClock className="text-blue-500" />
                    <span>Expected End Time (Optional)</span>
                  </label>
                  <div className="flex items-center gap-1">
                    {[
                      { label: '+15m', mins: 15 },
                      { label: '+30m', mins: 30 },
                      { label: '+1h', mins: 60 },
                      { label: '+2h', mins: 120 }
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setEndsInMinutes(preset.mins)}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                    {form.maintenanceEndsAt && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, maintenanceEndsAt: '' }))}
                        className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-bold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <CustomDatePicker
                    label="Date"
                    align="left"
                    value={form.maintenanceEndsAt ? form.maintenanceEndsAt.split('T')[0] || '' : ''}
                    onChange={(newDate) => {
                      setForm((prev) => {
                        const existingTime = prev.maintenanceEndsAt ? prev.maintenanceEndsAt.split('T')[1]?.slice(0, 5) : '';
                        const now = new Date();
                        const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                        return {
                          ...prev,
                          maintenanceEndsAt: newDate ? `${newDate}T${existingTime || defaultTime}` : ''
                        };
                      });
                    }}
                  />
                  <CustomTimePicker
                    label="Time"
                    align="right"
                    value={form.maintenanceEndsAt ? form.maintenanceEndsAt.split('T')[1]?.slice(0, 5) || '' : ''}
                    onChange={(newTime) => {
                      setForm((prev) => {
                        const existingDate = prev.maintenanceEndsAt ? prev.maintenanceEndsAt.split('T')[0] : '';
                        const todayDate = toDatetimeLocalValue(new Date().toISOString()).split('T')[0];
                        return {
                          ...prev,
                          maintenanceEndsAt: newTime ? `${existingDate || todayDate}T${newTime}` : ''
                        };
                      });
                    }}
                  />
                </div>
              </div>
            </Card>

            {/* 2. App Version & Force Update Control */}
            <Card className="p-5 bg-white/80 dark:bg-slate-900/65 border border-slate-200/80 dark:border-white/10 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl kpi-icon-blue text-blue-600 dark:text-blue-400">
                    <FiSmartphone size={16} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">App Version & Force Update</h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Control minimum supported versions and update prompts.
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer" title="Toggle Force Update">
                  <input
                    type="checkbox"
                    checked={Boolean(form.forceUpdate)}
                    onChange={(e) => setForm((p) => ({ ...p, forceUpdate: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600" />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Latest Android Version
                  </label>
                  <input
                    type="text"
                    value={form.latestAndroidVersion}
                    onChange={(e) => setForm((p) => ({ ...p, latestAndroidVersion: e.target.value }))}
                    placeholder="1.1.0"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Min Android Version
                  </label>
                  <input
                    type="text"
                    value={form.minAndroidVersion}
                    onChange={(e) => setForm((p) => ({ ...p, minAndroidVersion: e.target.value }))}
                    placeholder="1.0.0"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Android Play Store URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={form.androidStoreUrl}
                    onChange={(e) => setForm((p) => ({ ...p, androidStoreUrl: e.target.value }))}
                    placeholder="https://play.google.com/store/apps/details?id=com.whatnot.sales"
                    className="flex-1 px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                  />
                  {form.androidStoreUrl && (
                    <a
                      href={form.androidStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-white/5"
                      title="Open Play Store Link"
                    >
                      <FiExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Latest iOS Version
                  </label>
                  <input
                    type="text"
                    value={form.latestIosVersion}
                    onChange={(e) => setForm((p) => ({ ...p, latestIosVersion: e.target.value }))}
                    placeholder="1.1.0"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Min iOS Version
                  </label>
                  <input
                    type="text"
                    value={form.minIosVersion}
                    onChange={(e) => setForm((p) => ({ ...p, minIosVersion: e.target.value }))}
                    placeholder="1.0.0"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  iOS App Store URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={form.iosStoreUrl}
                    onChange={(e) => setForm((p) => ({ ...p, iosStoreUrl: e.target.value }))}
                    placeholder="https://apps.apple.com/app/id000000000"
                    className="flex-1 px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl font-mono"
                  />
                  {form.iosStoreUrl && (
                    <a
                      href={form.iosStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-white/5"
                      title="Open App Store Link"
                    >
                      <FiExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Update Prompt Title
                </label>
                <input
                  type="text"
                  value={form.updateTitle}
                  onChange={(e) => setForm((p) => ({ ...p, updateTitle: e.target.value }))}
                  placeholder="New App Update Available"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Update Prompt Message
                </label>
                <textarea
                  rows={2}
                  value={form.updateMessage}
                  onChange={(e) => setForm((p) => ({ ...p, updateMessage: e.target.value }))}
                  placeholder="Update now for faster billing invoice previews and push alerts."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl resize-none"
                />
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 3. Optional Push Notification on Save */}
            <Card className="p-5 bg-white/80 dark:bg-slate-900/65 border border-slate-200/80 dark:border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl kpi-icon-indigo text-indigo-600 dark:text-indigo-400">
                    <FiBell size={16} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">Notify Users on Save</h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Optionally broadcast an announcement when saving this configuration.
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.notifyUsers)}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        notifyUsers: e.target.checked,
                        notificationTitle:
                          e.target.checked && !p.notificationTitle
                            ? p.maintenanceMode
                              ? p.maintenanceTitle
                              : p.updateTitle
                            : p.notificationTitle,
                        notificationMessage:
                          e.target.checked && !p.notificationMessage
                            ? p.maintenanceMode
                              ? p.maintenanceMessage
                              : p.updateMessage
                            : p.notificationMessage
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
                </label>
              </div>

              {form.notifyUsers && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Notification Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.notificationTitle}
                      onChange={(e) => setForm((p) => ({ ...p, notificationTitle: e.target.value }))}
                      placeholder="Scheduled Maintenance / New Update"
                      className="w-full px-3.5 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                      Notification Message <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={form.notificationMessage}
                      onChange={(e) => setForm((p) => ({ ...p, notificationMessage: e.target.value }))}
                      placeholder="Enter push / in-app notification body..."
                      className="w-full px-3.5 py-2 bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 rounded-xl resize-none"
                    />
                  </div>
                </div>
              )}
            </Card>

            {/* 4. Public /app-config Live Snapshot */}
            <Card className="p-5 bg-white/80 dark:bg-slate-900/65 border border-slate-200/80 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl kpi-icon-emerald text-emerald-600 dark:text-emerald-400">
                    <FiGlobe size={16} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">Public Client Payload</h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      GET /app-config
                    </p>
                  </div>
                </div>
              </div>

              {publicConfig ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                    <span className="text-slate-400 uppercase font-bold block text-[10px]">Maintenance</span>
                    <span className={`font-bold ${publicConfig.maintenanceMode ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {publicConfig.maintenanceMode ? 'TRUE' : 'FALSE'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                    <span className="text-slate-400 uppercase font-bold block text-[10px]">Force Update</span>
                    <span className={`font-bold ${publicConfig.forceUpdate ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300'}`}>
                      {publicConfig.forceUpdate ? 'TRUE' : 'FALSE'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                    <span className="text-slate-400 uppercase font-bold block text-[10px]">Android</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {publicConfig.minAndroidVersion || '-'} → {publicConfig.latestAndroidVersion || '-'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                    <span className="text-slate-400 uppercase font-bold block text-[10px]">iOS</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {publicConfig.minIosVersion || '-'} → {publicConfig.latestIosVersion || '-'}
                    </span>
                  </div>
                  <div className="col-span-2 p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                    <span className="text-slate-400 uppercase font-bold block text-[10px]">Maintenance Ends</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {publicConfig.maintenanceEndsAt ? formatDateTimeDDMMYYYY(publicConfig.maintenanceEndsAt) : 'Not Scheduled'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">Public app configuration unavailable.</p>
              )}
            </Card>
          </div>
        </form>
      )}
    </div>
  );
};

export default Maintenance;
