import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FiX,
  FiSave,
  FiRotateCcw,
  FiUploadCloud,
  FiLoader,
  FiFileText,
  FiCheck,
  FiAlertCircle
} from 'react-icons/fi';
import {
  getEmailTemplateApi,
  updateEmailTemplateApi,
  uploadEmailTemplateLogoApi,
  resetEmailTemplateApi,
  getCompanyCodesApi
} from '@/api/axios';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmationContext';
import CustomDropdown from '@/components/ui/CustomDropdown';

const TAX_MODES = [
  { value: 'NONE', label: 'None' },
  { value: 'AUTO_GST_BY_STATE', label: 'Auto GST by State (IGST / CGST+SGST)' },
  { value: 'IGST', label: 'Force IGST' },
  { value: 'CGST_SGST', label: 'Force CGST + SGST' }
];

const PoTemplateEditorModal = ({ isOpen, onClose }) => {
  const { toast } = useToast();
  const { confirm: confirmDialog } = useConfirm() || {};

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(null);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState('general'); // 'general' | 'columns' | 'tax' | 'companies'

  const [template, setTemplate] = useState(null);
  const [companyCodes, setCompanyCodes] = useState([]);
  const [selectedCompanyKey, setSelectedCompanyKey] = useState('WHATNOT');

  const loadTemplate = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tplRes, codesRes] = await Promise.all([
        getEmailTemplateApi(),
        getCompanyCodesApi().catch(() => null)
      ]);
      const data = tplRes?.data?.data || tplRes?.data || {};
      setTemplate(data);
      const codes = Array.isArray(codesRes?.data?.data) ? codesRes.data.data : [];
      setCompanyCodes(codes);

      const keys = Object.keys(data?.companies || {});
      if (keys.length > 0 && !keys.includes(selectedCompanyKey)) {
        setSelectedCompanyKey(keys[0]);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load PO PDF template.');
    } finally {
      setLoading(false);
    }
  }, [selectedCompanyKey]);

  useEffect(() => {
    if (isOpen) {
      loadTemplate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const updateField = (path, value) => {
    setTemplate((prev) => {
      if (!prev) return prev;
      const clone = { ...prev };
      let cursor = clone;
      for (let i = 0; i < path.length - 1; i++) {
        const key = path[i];
        cursor[key] = { ...(cursor[key] || {}) };
        cursor = cursor[key];
      }
      cursor[path[path.length - 1]] = value;
      return clone;
    });
  };

  const handleSave = async () => {
    if (!template) return;
    setSaving(true);
    setError('');
    try {
      const res = await updateEmailTemplateApi(template);
      const updated = res?.data?.data || template;
      setTemplate(updated);
      toast.success(res?.data?.message || 'PO PDF template saved successfully.');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to save PO template.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const ok = confirmDialog
      ? await confirmDialog('Reset the PO / Sales Order PDF template back to its default layout and branding?')
      : window.confirm('Reset PO template back to defaults?');
    if (!ok) return;

    setResetting(true);
    setError('');
    try {
      const res = await resetEmailTemplateApi();
      const updated = res?.data?.data;
      if (updated) {
        setTemplate(updated);
      } else {
        await loadTemplate();
      }
      toast.success(res?.data?.message || 'PO template reset to defaults.');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to reset template.';
      setError(msg);
      toast.error(msg);
    } finally {
      setResetting(false);
    }
  };

  const handleUploadAsset = async (file, assetType = 'logo') => {
    if (!file || !selectedCompanyKey) return;
    setUploadingAsset(assetType);
    setError('');
    try {
      const res = await uploadEmailTemplateLogoApi({
        file,
        companyKey: selectedCompanyKey,
        assetType
      });
      toast.success(res?.data?.message || `${assetType === 'stamp' ? 'Stamp' : 'Logo'} uploaded for ${selectedCompanyKey}.`);
      const uploadedUrl = res?.data?.data?.url || res?.data?.data?.logoUrl || res?.data?.data?.stampUrl;
      if (uploadedUrl) {
        updateField(['companies', selectedCompanyKey, assetType === 'stamp' ? 'stampUrl' : 'logoUrl'], uploadedUrl);
      } else {
        await loadTemplate();
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || `Failed to upload ${assetType}.`;
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingAsset(null);
    }
  };

  const companyKeyOptions = Array.from(
    new Set([
      ...Object.keys(template?.companies || {}),
      ...companyCodes.map((c) => c.code || c.companyCode).filter(Boolean)
    ])
  ).map((key) => ({ value: key, label: key }));

  const currentCompany = template?.companies?.[selectedCompanyKey] || {
    legalName: '',
    addressLines: [],
    gstin: '',
    stateName: '',
    stateCode: '',
    email: '',
    website: '',
    logoUrl: '',
    stampUrl: ''
  };

  return createPortal(
    <div className="fixed inset-0 z-[10005] flex items-center justify-center p-3 sm:p-6 dark:bg-black/60 backdrop-blur-md">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <FiFileText />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                PO / Sales Order PDF Template
              </h2>
              <p className="text-[11px] text-slate-500">
                Customize document titles, columns, GST calculations, and company branding.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
          >
            <FiX />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10 flex items-center gap-2 overflow-x-auto shrink-0">
          {[
            { id: 'general', label: 'General & Labels' },
            { id: 'columns', label: 'Table Columns' },
            { id: 'tax', label: 'Tax & GST' },
            { id: 'companies', label: 'Company Branding' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                activeSection === tab.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <FiAlertCircle className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading || !template ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <FiLoader className="text-xl animate-spin text-blue-500" />
              <span>Loading PO PDF template...</span>
            </div>
          ) : (
            <>
              {activeSection === 'general' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Document Title
                      </label>
                      <input
                        type="text"
                        value={template.documentTitle || ''}
                        onChange={(e) => updateField(['documentTitle'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Signatory Label
                      </label>
                      <input
                        type="text"
                        value={template.signatoryLabel || ''}
                        onChange={(e) => updateField(['signatoryLabel'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Footer Text
                      </label>
                      <input
                        type="text"
                        value={template.footerText || ''}
                        onChange={(e) => updateField(['footerText'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        E. &amp; O.E Text
                      </label>
                      <input
                        type="text"
                        value={template.eAndOeText || ''}
                        onChange={(e) => updateField(['eAndOeText'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 pt-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(template.showLogo)}
                        onChange={(e) => updateField(['showLogo'], e.target.checked)}
                        className="rounded"
                      />
                      Show Company Logo
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(template.showStamp)}
                        onChange={(e) => updateField(['showStamp'], e.target.checked)}
                        className="rounded"
                      />
                      Show Authorised Stamp
                    </label>
                  </div>
                </div>
              )}

              {activeSection === 'columns' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      ['descriptionLabel', 'Description Label'],
                      ['hsnLabel', 'HSN/SAC Label'],
                      ['dueOnLabel', 'Due On Label'],
                      ['qtyLabel', 'Quantity Label'],
                      ['rateLabel', 'Rate Label'],
                      ['defaultUnit', 'Default Unit'],
                      ['discLabel', 'Discount Label'],
                      ['amountLabel', 'Amount Label']
                    ].map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          {label}
                        </label>
                        <input
                          type="text"
                          value={template.columns?.[key] || ''}
                          onChange={(e) => updateField(['columns', key], e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-2">
                    {[
                      ['showHsn', 'Show HSN'],
                      ['showDueOn', 'Show Due On'],
                      ['showRate', 'Show Rate'],
                      ['showPer', 'Show Per'],
                      ['showDisc', 'Show Discount'],
                      ['showSkuSubline', 'Show SKU Subline'],
                      ['showBrandInSubline', 'Show Brand in Subline']
                    ].map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(template.columns?.[key])}
                          onChange={(e) => updateField(['columns', key], e.target.checked)}
                          className="rounded"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {activeSection === 'tax' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Tax Calculation Mode
                      </label>
                      <CustomDropdown
                        value={template.tax?.mode || 'NONE'}
                        onChange={(val) => updateField(['tax', 'mode'], val)}
                        options={TAX_MODES}
                        statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Default GST %
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={template.tax?.defaultGstPercent ?? 18}
                        onChange={(e) => updateField(['tax', 'defaultGstPercent'], Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        IGST Label
                      </label>
                      <input
                        type="text"
                        value={template.tax?.igstLabel || ''}
                        onChange={(e) => updateField(['tax', 'igstLabel'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        CGST Label
                      </label>
                      <input
                        type="text"
                        value={template.tax?.cgstLabel || ''}
                        onChange={(e) => updateField(['tax', 'cgstLabel'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        SGST Label
                      </label>
                      <input
                        type="text"
                        value={template.tax?.sgstLabel || ''}
                        onChange={(e) => updateField(['tax', 'sgstLabel'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Round Off Label
                      </label>
                      <input
                        type="text"
                        value={template.tax?.roundOffLabel || ''}
                        onChange={(e) => updateField(['tax', 'roundOffLabel'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(template.tax?.showRoundOff)}
                      onChange={(e) => updateField(['tax', 'showRoundOff'], e.target.checked)}
                      className="rounded"
                    />
                    Show Round Off Row
                  </label>
                </div>
              )}

              {activeSection === 'companies' && (
                <div className="space-y-4">
                  <div className="w-full sm:w-64">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Target Company Key
                    </label>
                    <CustomDropdown
                      value={selectedCompanyKey}
                      onChange={(val) => setSelectedCompanyKey(val)}
                      options={companyKeyOptions}
                      statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Legal Name
                      </label>
                      <input
                        type="text"
                        value={currentCompany.legalName || ''}
                        onChange={(e) => updateField(['companies', selectedCompanyKey, 'legalName'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        GSTIN
                      </label>
                      <input
                        type="text"
                        value={currentCompany.gstin || ''}
                        onChange={(e) => updateField(['companies', selectedCompanyKey, 'gstin'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        State Name
                      </label>
                      <input
                        type="text"
                        value={currentCompany.stateName || ''}
                        onChange={(e) => updateField(['companies', selectedCompanyKey, 'stateName'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        State Code
                      </label>
                      <input
                        type="text"
                        value={currentCompany.stateCode || ''}
                        onChange={(e) => updateField(['companies', selectedCompanyKey, 'stateCode'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={currentCompany.email || ''}
                        onChange={(e) => updateField(['companies', selectedCompanyKey, 'email'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Website
                      </label>
                      <input
                        type="text"
                        value={currentCompany.website || ''}
                        onChange={(e) => updateField(['companies', selectedCompanyKey, 'website'], e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Address Lines (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={(currentCompany.addressLines || []).join('\n')}
                      onChange={(e) =>
                        updateField(
                          ['companies', selectedCompanyKey, 'addressLines'],
                          e.target.value.split('\n').map((l) => l.trimEnd())
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* Logo & Stamp Upload (POST /emails/template/logo) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <label className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/15 hover:border-blue-500 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors">
                      {uploadingAsset === 'logo' ? (
                        <FiLoader className="text-lg animate-spin text-blue-500" />
                      ) : (
                        <FiUploadCloud className="text-lg text-blue-500" />
                      )}
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Upload Company Logo ({selectedCompanyKey})
                      </span>
                      <span className="text-[10px] text-slate-400">PNG / JPG / WEBP</span>
                      {currentCompany.logoUrl && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <FiCheck /> Logo configured
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadAsset(file, 'logo');
                          e.target.value = '';
                        }}
                      />
                    </label>

                    <label className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/15 hover:border-indigo-500 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors">
                      {uploadingAsset === 'stamp' ? (
                        <FiLoader className="text-lg animate-spin text-indigo-500" />
                      ) : (
                        <FiUploadCloud className="text-lg text-indigo-500" />
                      )}
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Upload Authorised Stamp ({selectedCompanyKey})
                      </span>
                      <span className="text-[10px] text-slate-400">PNG / JPG / WEBP</span>
                      {currentCompany.stampUrl && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <FiCheck /> Stamp configured
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadAsset(file, 'stamp');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 cursor-pointer disabled:opacity-50"
          >
            {resetting ? <FiLoader className="animate-spin" /> : <FiRotateCcw />}
            <span>Reset Defaults</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading || !template}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/25 cursor-pointer disabled:opacity-50"
            >
              {saving ? <FiLoader className="animate-spin" /> : <FiSave />}
              <span>{saving ? 'Saving...' : 'Save Template'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PoTemplateEditorModal;
