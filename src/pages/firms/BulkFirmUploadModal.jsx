import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import {
  FiX, FiUploadCloud, FiFileText, FiDownload, FiPlus,
  FiTrash2, FiCheckCircle, FiAlertCircle, FiLoader,
  FiLayers, FiCopy, FiEye
} from 'react-icons/fi';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { bulkUploadFirmsApi, bulkUploadFirmsFileApi } from '@/api/axios';
import { formatGSTIN, formatPhone, formatPincode } from '@/utils/formatters';
import { validateEmail, validateGSTIN, validatePhone, validatePincode } from '@/utils/validators';
import { useToast } from '@/context/ToastContext';

const createEmptyDealer = (companyCode = '', approvalStatus = 'PENDING') => ({
  dealerName: '',
  branchName: '',
  pocName: '',
  contactPerson: '',
  gstin: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  email: '',
  phone: '',
  creditDays: 30,
  creditLimit: 500000,
  companyCode,
  approvalStatus
});

const DEFAULT_APPROVAL_OPTIONS = [
  { value: 'APPROVED', label: 'APPROVED' },
  { value: 'PENDING', label: 'PENDING (Review Later)' }
];

const APPROVAL_OPTIONS = [
  { value: 'PENDING', label: 'PENDING (Review Later)' },
  { value: 'APPROVED', label: 'APPROVED' },
  { value: 'REJECTED', label: 'REJECTED' }
];

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

const normalizeHeaderKey = (key = '') =>
  String(key)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const HEADER_ALIASES = {
  dealername: 'dealerName',
  firmname: 'dealerName',
  name: 'dealerName',
  branchname: 'branchName',
  branch: 'branchName',
  pocname: 'pocName',
  poc: 'pocName',
  pointofcontact: 'pocName',
  contactperson: 'contactPerson',
  contactname: 'contactPerson',
  contact: 'contactPerson',
  gstin: 'gstin',
  gst: 'gstin',
  gstno: 'gstin',
  address: 'address',
  street: 'address',
  city: 'city',
  state: 'state',
  pincode: 'pincode',
  pin: 'pincode',
  zip: 'pincode',
  zipcode: 'pincode',
  email: 'email',
  emailid: 'email',
  phone: 'phone',
  mobile: 'phone',
  phonenumber: 'phone',
  contactnumber: 'phone',
  creditdays: 'creditDays',
  creditlimit: 'creditLimit',
  companycode: 'companyCode',
  company: 'companyCode',
  approvalstatus: 'approvalStatus',
  status: 'approvalStatus'
};

const mapSheetRowToDealer = (rawRow, fallbackCompanyCode = '', fallbackStatus = 'PENDING') => {
  const mapped = createEmptyDealer(fallbackCompanyCode, fallbackStatus);
  Object.entries(rawRow || {}).forEach(([rawKey, rawVal]) => {
    const targetField = HEADER_ALIASES[normalizeHeaderKey(rawKey)];
    if (!targetField) return;
    const val = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
    if (targetField === 'gstin') mapped.gstin = formatGSTIN(val);
    else if (targetField === 'phone') mapped.phone = formatPhone(val);
    else if (targetField === 'pincode') mapped.pincode = formatPincode(val);
    else if (targetField === 'companyCode') mapped.companyCode = val.toUpperCase();
    else if (targetField === 'approvalStatus') {
      const upper = val.toUpperCase();
      if (['APPROVED', 'PENDING', 'REJECTED'].includes(upper)) {
        mapped.approvalStatus = upper;
      }
    } else if (targetField === 'creditDays' || targetField === 'creditLimit') {
      const num = Number(val);
      mapped[targetField] = Number.isFinite(num) && val !== '' ? num : mapped[targetField];
    } else {
      mapped[targetField] = val;
    }
  });
  return mapped;
};

const buildDealerPayload = (d, fallbackCompanyCode = '', defaultApprovalStatus = 'PENDING') => ({
  dealerName: (d.dealerName || '').trim(),
  branchName: (d.branchName || '').trim(),
  pocName: (d.pocName || '').trim(),
  contactPerson: (d.contactPerson || '').trim(),
  gstin: (d.gstin || '').trim().toUpperCase(),
  address: (d.address || '').trim(),
  city: (d.city || '').trim(),
  state: (d.state || '').trim(),
  pincode: (d.pincode || '').trim(),
  email: (d.email || '').trim(),
  phone: (d.phone || '').trim(),
  creditDays: Number(d.creditDays) || 0,
  creditLimit: Number(d.creditLimit) || 0,
  companyCode: (d.companyCode || fallbackCompanyCode || '').trim().toUpperCase(),
  approvalStatus: d.approvalStatus || defaultApprovalStatus
});

const getDealerRowErrors = (dealer, companyId, selectedCompanyCode) => {
  const errors = [];
  if (!dealer.dealerName?.trim()) {
    errors.push('Dealer Name is required');
  }
  if (!companyId && !dealer.companyCode?.trim() && !selectedCompanyCode) {
    errors.push('Company Code or Parent Company required');
  }
  if (dealer.gstin?.trim()) {
    const gstCheck = validateGSTIN(dealer.gstin);
    if (!gstCheck.isValid) errors.push(gstCheck.error);
  }
  if (dealer.phone?.trim()) {
    const phoneCheck = validatePhone(dealer.phone);
    if (!phoneCheck.isValid) errors.push(phoneCheck.error);
  }
  if (dealer.email?.trim()) {
    const emailCheck = validateEmail(dealer.email);
    if (!emailCheck.isValid) errors.push(emailCheck.error);
  }
  if (dealer.pincode?.trim()) {
    const pinCheck = validatePincode(dealer.pincode);
    if (!pinCheck.isValid) errors.push(pinCheck.error);
  }
  return errors;
};

const firstArray = (...candidates) => candidates.find(Array.isArray) || [];

const resolveNumericCount = (explicitCount, listVal) => {
  if (typeof explicitCount === 'number' && Number.isFinite(explicitCount)) return explicitCount;
  if (Array.isArray(listVal)) return listVal.length;
  return undefined;
};

const normalizeBreakdownEntry = (item) => {
  if (typeof item === 'string') {
    return { rowLabel: null, name: item, meta: '', reason: '' };
  }
  if (!item || typeof item !== 'object') {
    return { rowLabel: null, name: String(item ?? ''), meta: '', reason: '' };
  }

  const rowNum = item.row ?? item.rowNumber ?? item.line;
  const rowLabel =
    rowNum !== undefined && rowNum !== null && rowNum !== ''
      ? `Row ${rowNum}`
      : typeof item.index === 'number'
        ? `Row ${item.index + 1}`
        : null;

  const baseName = item.dealerName || item.firmName || item.name || item.dealer?.dealerName || item.dealer?.firmName || '';
  const branch = item.branchName || item.dealer?.branchName || '';
  const name = baseName && branch && !baseName.toLowerCase().includes(branch.toLowerCase())
    ? `${baseName} - ${branch}`
    : baseName;

  const meta = [
    item.firmCode || item.dealer?.firmCode,
    item.companyCode || item.dealer?.companyCode,
    item.phone || item.dealer?.phone,
    item.gstin || item.dealer?.gstin
  ]
    .filter(Boolean)
    .join(' • ');

  const reason = item.reason || item.skipReason || item.message || item.error || item.note || '';

  if (!name && !meta && !reason) {
    return { rowLabel, name: JSON.stringify(item), meta: '', reason: '' };
  }

  return { rowLabel, name, meta, reason };
};

const extractUploadBreakdown = (data = {}) => {
  const summary = data.summary || data.details || data.breakdown || {};
  const resultsList = Array.isArray(data.results) ? data.results : [];

  const createdList = firstArray(
    data.createdFirms,
    data.createdRows,
    data.createdDealers,
    Array.isArray(data.created) ? data.created : null,
    Array.isArray(summary.created) ? summary.created : null
  );
  const updatedList = firstArray(
    data.updatedFirms,
    data.updatedRows,
    data.updatedDealers,
    Array.isArray(data.updated) ? data.updated : null,
    Array.isArray(summary.updated) ? summary.updated : null
  );
  const skippedFromResults = resultsList.filter(
    (r) => String(r?.status || r?.action || '').toLowerCase() === 'skipped'
  );
  const skippedList = firstArray(
    data.skippedRows,
    data.skippedDealers,
    data.skippedFirms,
    data.skippedList,
    data.skippedItems,
    data.skippedRecords,
    Array.isArray(data.skipped) ? data.skipped : null,
    Array.isArray(summary.skipped) ? summary.skipped : null,
    skippedFromResults.length > 0 ? skippedFromResults : null
  );
  const failedFromResults = resultsList.filter((r) =>
    ['failed', 'error'].includes(String(r?.status || r?.action || '').toLowerCase())
  );
  const errorsList = firstArray(
    data.errors,
    data.failedRows,
    data.failedDealers,
    data.failedFirms,
    Array.isArray(data.failed) ? data.failed : null,
    Array.isArray(summary.errors) ? summary.errors : null,
    failedFromResults.length > 0 ? failedFromResults : null
  );

  return {
    created: resolveNumericCount(
      data.createdCount ?? data.insertedCount ?? summary.createdCount ?? (typeof data.created === 'number' ? data.created : undefined),
      createdList.length > 0 ? createdList : data.created
    ),
    updated: resolveNumericCount(
      data.updatedCount ?? summary.updatedCount ?? (typeof data.updated === 'number' ? data.updated : undefined),
      updatedList.length > 0 ? updatedList : data.updated
    ),
    skipped: resolveNumericCount(
      data.skippedCount ?? summary.skippedCount ?? (typeof data.skipped === 'number' ? data.skipped : undefined),
      skippedList.length > 0 ? skippedList : data.skipped
    ),
    failed: resolveNumericCount(
      data.failedCount ?? data.errorCount ?? summary.failedCount ?? (typeof data.failed === 'number' ? data.failed : undefined),
      errorsList.length > 0 ? errorsList : data.failed
    ),
    skippedList,
    errors: errorsList
  };
};

const extractUploadedFirmIds = (data = {}) => {
  const directIds = [
    ...(Array.isArray(data.firmIds) ? data.firmIds : []),
    ...(Array.isArray(data.createdFirmIds) ? data.createdFirmIds : []),
    ...(Array.isArray(data.updatedFirmIds) ? data.updatedFirmIds : []),
    ...(Array.isArray(data.ids) ? data.ids : [])
  ];
  const objectLists = [
    ...(Array.isArray(data.firms) ? data.firms : []),
    ...(Array.isArray(data.createdFirms) ? data.createdFirms : []),
    ...(Array.isArray(data.created) ? data.created : []),
    ...(Array.isArray(data.results) ? data.results : [])
  ];
  const collected = new Set();
  directIds.forEach((id) => {
    if (typeof id === 'string' && id.trim()) collected.add(id.trim());
  });
  objectLists.forEach((item) => {
    const id = item?._id || item?.id || item?.firmId;
    if (typeof id === 'string' && id.trim()) collected.add(id.trim());
  });
  return Array.from(collected);
};

const BulkFirmUploadModal = ({
  isOpen,
  onClose,
  companyOptions = [],
  onDownloadTemplate,
  downloadingTemplate = false,
  onSuccess,
  onReviewUploaded
}) => {
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [mode, setMode] = useState('file'); // 'file' | 'manual'
  const [companyId, setCompanyId] = useState('');
  const [defaultApprovalStatus, setDefaultApprovalStatus] = useState('APPROVED');
  const [updateExisting, setUpdateExisting] = useState(false);

  // File upload & pre-upload preview state
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [fileEdited, setFileEdited] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);

  // Manual dealers state
  const [dealers, setDealers] = useState(() => [createEmptyDealer('', 'APPROVED')]);

  // Submit & result state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [uploadResult, setUploadResult] = useState(null);

  const selectedCompany = companyOptions.find((c) => c.id === companyId);

  const previewValidation = useMemo(() => {
    const rowErrors = previewRows.map((row) =>
      getDealerRowErrors(row, companyId, selectedCompany?.code)
    );
    const invalidCount = rowErrors.filter((errs) => errs.length > 0).length;
    return {
      rowErrors,
      invalidCount,
      validCount: previewRows.length - invalidCount
    };
  }, [previewRows, companyId, selectedCompany?.code]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const resetState = () => {
    setSelectedFile(null);
    setPreviewRows([]);
    setFileEdited(false);
    setDealers([createEmptyDealer(selectedCompany?.code || '', defaultApprovalStatus)]);
    setErrorMsg('');
    setUploadResult(null);
  };

  const handleClose = () => {
    if (submitting) return;
    resetState();
    onClose();
  };

  const handleCompanyChange = (newCompanyId) => {
    setCompanyId(newCompanyId);
    const comp = companyOptions.find((c) => c.id === newCompanyId);
    if (comp?.code) {
      setDealers((prev) =>
        prev.map((d) => (d.companyCode ? d : { ...d, companyCode: comp.code }))
      );
      setPreviewRows((prev) =>
        prev.map((d) => (d.companyCode ? d : { ...d, companyCode: comp.code }))
      );
    }
  };

  const validateAndSetFile = async (file) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const isValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!isValidExt) {
      setErrorMsg('Please select a valid CSV, XLSX, or XLS dealer sheet.');
      return;
    }
    setErrorMsg('');
    setUploadResult(null);
    setSelectedFile(file);
    setFileEdited(false);
    setParsingFile(true);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        setPreviewRows([]);
        setErrorMsg('The selected spreadsheet has no sheets.');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
      const parsed = rawRows
        .map((r) => mapSheetRowToDealer(r, selectedCompany?.code || '', defaultApprovalStatus))
        .filter((d) => d.dealerName || d.gstin || d.phone || d.email);

      setPreviewRows(parsed);
      if (parsed.length === 0) {
        setErrorMsg('No dealer rows found in the selected file.');
      }
    } catch {
      setPreviewRows([]);
      setErrorMsg('Could not parse the spreadsheet for preview. Please check the file format.');
    } finally {
      setParsingFile(false);
    }
  };

  const updatePreviewField = (idx, field, value) => {
    setFileEdited(true);
    setPreviewRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const removePreviewRow = (idx) => {
    setFileEdited(true);
    setPreviewRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFileUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please choose a CSV, XLSX, or XLS file to upload.');
      return;
    }
    if (previewRows.length === 0) {
      setErrorMsg('There are no valid dealer rows to upload.');
      return;
    }
    if (previewValidation.invalidCount > 0) {
      setErrorMsg(
        `Please fix or remove ${previewValidation.invalidCount} row(s) with validation errors before uploading.`
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setUploadResult(null);

    try {
      let res;
      if (fileEdited) {
        // Submit the edited/filtered preview rows as structured JSON so user changes are preserved
        res = await bulkUploadFirmsApi({
          ...(companyId ? { companyId } : {}),
          defaultApprovalStatus,
          updateExisting,
          dealers: previewRows.map((d) =>
            buildDealerPayload(d, selectedCompany?.code, defaultApprovalStatus)
          )
        });
      } else {
        res = await bulkUploadFirmsFileApi(selectedFile, {
          companyId,
          defaultApprovalStatus,
          updateExisting
        });
      }
      const data = res?.data?.data || res?.data || {};
      const uploadedFirmIds = extractUploadedFirmIds(data);
      setUploadResult({ ...data, message: data.message || res?.data?.message, uploadedFirmIds });
      toast.success(res?.data?.message || 'Dealer sheet uploaded successfully.');
      if (typeof onSuccess === 'function') {
        await onSuccess({ uploadedFirmIds, defaultApprovalStatus, result: data });
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to upload dealer sheet.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const updateDealerField = (idx, field, value) => {
    setDealers((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const handleManualUploadSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setUploadResult(null);

    const activeRows = dealers.filter((d) =>
      d.dealerName.trim() || d.gstin.trim() || d.phone.trim() || d.email.trim()
    );

    if (activeRows.length === 0) {
      setErrorMsg('Please enter at least one dealer record.');
      return;
    }

    for (let i = 0; i < activeRows.length; i++) {
      const d = activeRows[i];
      const rowLabel = `Dealer #${i + 1}`;
      if (!d.dealerName.trim()) {
        setErrorMsg(`${rowLabel}: Dealer Name is required.`);
        return;
      }
      if (!companyId && !d.companyCode.trim() && !selectedCompany?.code) {
        setErrorMsg(`${rowLabel}: Select a Parent Company or enter a Company Code.`);
        return;
      }
      if (d.gstin.trim()) {
        const gstCheck = validateGSTIN(d.gstin);
        if (!gstCheck.isValid) {
          setErrorMsg(`${rowLabel}: ${gstCheck.error}`);
          return;
        }
      }
      if (d.phone.trim()) {
        const phoneCheck = validatePhone(d.phone);
        if (!phoneCheck.isValid) {
          setErrorMsg(`${rowLabel}: ${phoneCheck.error}`);
          return;
        }
      }
      if (d.email.trim()) {
        const emailCheck = validateEmail(d.email);
        if (!emailCheck.isValid) {
          setErrorMsg(`${rowLabel}: ${emailCheck.error}`);
          return;
        }
      }
      if (d.pincode.trim()) {
        const pinCheck = validatePincode(d.pincode);
        if (!pinCheck.isValid) {
          setErrorMsg(`${rowLabel}: ${pinCheck.error}`);
          return;
        }
      }
    }

    const payload = {
      ...(companyId ? { companyId } : {}),
      defaultApprovalStatus,
      updateExisting,
      dealers: activeRows.map((d) =>
        buildDealerPayload(d, selectedCompany?.code, defaultApprovalStatus)
      )
    };

    setSubmitting(true);
    try {
      const res = await bulkUploadFirmsApi(payload);
      const data = res?.data?.data || res?.data || {};
      const uploadedFirmIds = extractUploadedFirmIds(data);
      setUploadResult({ ...data, message: data.message || res?.data?.message, uploadedFirmIds });
      toast.success(res?.data?.message || `Bulk uploaded ${activeRows.length} dealer(s).`);
      if (typeof onSuccess === 'function') {
        await onSuccess({ uploadedFirmIds, defaultApprovalStatus, result: data });
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to bulk upload dealers.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const resultStats = uploadResult ? extractUploadBreakdown(uploadResult) : null;

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 dark:bg-slate-950/60 backdrop-blur-lg transition-opacity"
        onClick={handleClose}
      />

      <div className="relative w-full max-w-4xl bg-white/95 dark:bg-slate-950/90 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] z-10 animate-in fade-in zoom-in-95 duration-200 backdrop-blur-xl">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 bg-gradient-to-r from-emerald-600/80 via-teal-600/75 to-blue-600/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md shrink-0">
              <FiUploadCloud size={20} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Bulk Upload Firms &amp; Dealers
              </h3>
              <p className="text-[11px] text-emerald-50/90 mt-0.5">
                Import via CSV/Excel sheet or submit structured dealer records in batch.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-end sm:self-center">
            <div className="flex items-center gap-1 p-1 bg-black/25 rounded-2xl border border-white/15">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode('file');
                  setErrorMsg('');
                  setUploadResult(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'file'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <FiFileText className="text-xs" />
                <span>Upload Sheet</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode('manual');
                  setErrorMsg('');
                  setUploadResult(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'manual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <FiLayers className="text-xs" />
                <span>Batch Dealers</span>
              </button>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className="p-2 text-white/85 hover:text-white hover:bg-white/15 rounded-xl transition-colors cursor-pointer disabled:opacity-40"
              title="Close modal (Esc)"
            >
              <FiX size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <form
          onSubmit={mode === 'file' ? handleFileUploadSubmit : handleManualUploadSubmit}
          className="flex flex-col flex-1 overflow-hidden"
        >
          <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar space-y-5 flex-1">
            {/* Template Download Banner */}
            <div className="p-4 rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <FiFileText className="text-emerald-600 dark:text-emerald-400" />
                  <span>Need the official bulk dealer template?</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Download the template spreadsheet formatted for bulk dealer import.
                </p>
              </div>
              {onDownloadTemplate && (
                <button
                  type="button"
                  onClick={onDownloadTemplate}
                  disabled={downloadingTemplate}
                  className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-emerald-600/20 cursor-pointer shrink-0 disabled:opacity-60"
                >
                  {downloadingTemplate ? (
                    <FiLoader className="text-sm animate-spin" />
                  ) : (
                    <FiDownload className="text-sm" />
                  )}
                  <span>{downloadingTemplate ? 'Downloading...' : 'Download Template'}</span>
                </button>
              )}
            </div>

            {/* Shared Options */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Parent Company
                </label>
                <CustomDropdown
                  value={companyId}
                  onChange={handleCompanyChange}
                  defaultLabel="-- Optional / Auto by Code --"
                  searchable={true}
                  options={[
                    { value: '', label: '-- Optional / Auto by Code --' },
                    ...companyOptions.map((c) => ({
                      value: c.id,
                      label: `${c.name}${c.code ? ` (${c.code})` : ''}`
                    }))
                  ]}
                  statusColor="!px-3 !py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Default Approval Status
                </label>
                <CustomDropdown
                  value={defaultApprovalStatus}
                  onChange={(val) => setDefaultApprovalStatus(val)}
                  options={DEFAULT_APPROVAL_OPTIONS}
                  statusColor="!px-3 !py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setUpdateExisting((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 cursor-pointer"
                >
                  <div className="text-left">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Update Existing
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {updateExisting ? 'Overwrite matching firms' : 'Skip duplicates'}
                    </span>
                  </div>
                  <div
                    className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors shrink-0 ${
                      updateExisting ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${
                        updateExisting ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </div>
                </button>
              </div>
            </div>

            {/* Error Banner */}
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-600 dark:text-rose-400 font-medium">
                <FiAlertCircle className="text-base shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Result Summary Banner */}
            {uploadResult && (
              <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <FiCheckCircle className="text-base shrink-0" />
                    <span>{uploadResult.message || 'Bulk upload completed.'}</span>
                  </div>
                  {typeof onReviewUploaded === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        const ids = uploadResult.uploadedFirmIds || [];
                        resetState();
                        onReviewUploaded(ids);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      <FiEye className="text-xs" />
                      <span>Review Uploaded Firms</span>
                    </button>
                  )}
                </div>
                {(resultStats.created !== undefined ||
                  resultStats.updated !== undefined ||
                  resultStats.skipped !== undefined ||
                  resultStats.failed !== undefined) && (
                  <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                    {resultStats.created !== undefined && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                        Created: {resultStats.created}
                      </span>
                    )}
                    {resultStats.updated !== undefined && (
                      <span className="px-2.5 py-1 rounded-lg bg-blue-600/15 text-blue-700 dark:text-blue-300">
                        Updated: {resultStats.updated}
                      </span>
                    )}
                    {resultStats.skipped !== undefined && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        Skipped: {resultStats.skipped}
                      </span>
                    )}
                    {resultStats.failed !== undefined && (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-600/15 text-rose-700 dark:text-rose-300">
                        Failed: {resultStats.failed}
                      </span>
                    )}
                  </div>
                )}
                {resultStats.skippedList.length > 0 ? (
                  <div className="pt-2 border-t border-emerald-500/20 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      <span>Skipped Firms / Dealers ({resultStats.skippedList.length})</span>
                      {!updateExisting && (
                        <span className="text-[10px] font-medium text-amber-600/90 dark:text-amber-400/90">
                          Enable &ldquo;Update Existing&rdquo; to overwrite duplicates
                        </span>
                      )}
                    </div>
                    <div className="max-h-48 overflow-y-auto custom-scrollbar rounded-xl bg-amber-500/10 border border-amber-500/20 divide-y divide-amber-500/15">
                      {resultStats.skippedList.map((skipItem, idx) => {
                        const entry = normalizeBreakdownEntry(skipItem);
                        return (
                          <div
                            key={idx}
                            className="px-3 py-2 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {entry.rowLabel && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 font-mono text-[10px] font-bold shrink-0">
                                    {entry.rowLabel}
                                  </span>
                                )}
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {entry.name || `Dealer #${idx + 1}`}
                                </span>
                              </div>
                              {entry.meta && (
                                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                  {entry.meta}
                                </p>
                              )}
                            </div>
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 shrink-0">
                              {entry.reason || 'Skipped (duplicate / already exists)'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  Number(resultStats.skipped) > 0 && (
                    <div className="pt-2 border-t border-emerald-500/20 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {resultStats.skipped} matching/duplicate dealer(s) were skipped.
                      {!updateExisting ? ' Enable "Update Existing" to overwrite matching firms.' : ''}
                    </div>
                  )
                )}
                {resultStats.errors.length > 0 && (
                  <div className="max-h-32 overflow-y-auto text-[11px] text-rose-600 dark:text-rose-400 space-y-1 pt-1 border-t border-emerald-500/20">
                    {resultStats.errors.map((errItem, idx) => {
                      const entry = normalizeBreakdownEntry(errItem);
                      return (
                        <div key={idx}>
                          • {entry.rowLabel ? `${entry.rowLabel}: ` : ''}
                          {[entry.name, entry.meta, entry.reason].filter(Boolean).join(' — ')}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Mode 1: File Dropzone + Pre-Upload Review Table */}
            {mode === 'file' ? (
              <div className="space-y-4">
                {!selectedFile ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      validateAndSetFile(e.dataTransfer?.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-3xl p-10 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${
                      isDragging
                        ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/25 scale-[0.99]'
                        : 'border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.03] hover:border-emerald-500/60 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/10'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      onChange={(e) => {
                        validateAndSetFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />

                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-2xl">
                      <FiUploadCloud />
                    </div>

                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        Drag &amp; drop dealer sheet here, or{' '}
                        <span className="text-emerald-600 dark:text-emerald-400 underline">browse</span>
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Supported formats: CSV, XLSX, XLS — rows will be previewed before upload
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 rounded-xl bg-emerald-600 text-white shrink-0">
                          <FiFileText size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {selectedFile.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatFileSize(selectedFile.size)}
                            {fileEdited ? ' • Edited in preview' : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setPreviewRows([]);
                          setFileEdited(false);
                          setErrorMsg('');
                        }}
                        disabled={submitting}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Remove file"
                      >
                        <FiTrash2 size={14} />
                        <span>Change File</span>
                      </button>
                    </div>

                    {parsingFile ? (
                      <div className="p-8 rounded-2xl border border-slate-200/80 dark:border-white/10 flex items-center justify-center gap-2.5 text-xs font-bold text-slate-500">
                        <FiLoader className="animate-spin text-base text-emerald-600" />
                        <span>Parsing spreadsheet for review...</span>
                      </div>
                    ) : previewRows.length > 0 && (
                      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-white dark:bg-slate-900/60">
                        <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                            <FiEye className="text-emerald-600 dark:text-emerald-400" />
                            <span>Pre-Upload Review ({previewRows.length} row{previewRows.length === 1 ? '' : 's'})</span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] font-bold">
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Valid: {previewValidation.validCount}
                            </span>
                            {previewValidation.invalidCount > 0 && (
                              <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300">
                                Needs Fix: {previewValidation.invalidCount}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="max-h-72 overflow-auto custom-scrollbar">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              <tr>
                                <th className="px-3 py-2">#</th>
                                <th className="px-3 py-2 min-w-[160px]">Dealer Name</th>
                                <th className="px-3 py-2 min-w-[130px]">POC Name</th>
                                <th className="px-3 py-2 min-w-[130px]">Contact Person</th>
                                <th className="px-3 py-2 min-w-[110px]">Company Code</th>
                                <th className="px-3 py-2 min-w-[140px]">GSTIN</th>
                                <th className="px-3 py-2 min-w-[115px]">Phone</th>
                                <th className="px-3 py-2 min-w-[150px]">Email</th>
                                <th className="px-3 py-2 min-w-[100px]">City</th>
                                <th className="px-3 py-2 min-w-[170px]">Validation</th>
                                <th className="px-2 py-2 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                              {previewRows.map((row, idx) => {
                                const errs = previewValidation.rowErrors[idx] || [];
                                const hasErr = errs.length > 0;
                                return (
                                  <tr
                                    key={idx}
                                    className={
                                      hasErr
                                        ? 'bg-rose-50/60 dark:bg-rose-950/20'
                                        : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.02]'
                                    }
                                  >
                                    <td className="px-3 py-2 font-mono text-[11px] text-slate-400">
                                      {idx + 1}
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <input
                                        type="text"
                                        value={row.dealerName}
                                        onChange={(e) => updatePreviewField(idx, 'dealerName', e.target.value)}
                                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                                      />
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <input
                                        type="text"
                                        value={row.pocName}
                                        onChange={(e) => updatePreviewField(idx, 'pocName', e.target.value)}
                                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                                      />
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <input
                                        type="text"
                                        value={row.contactPerson}
                                        onChange={(e) => updatePreviewField(idx, 'contactPerson', e.target.value)}
                                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                                      />
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <input
                                        type="text"
                                        value={row.companyCode}
                                        onChange={(e) =>
                                          updatePreviewField(idx, 'companyCode', e.target.value.toUpperCase())
                                        }
                                        placeholder={selectedCompany?.code || ''}
                                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                                      />
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <input
                                        type="text"
                                        value={row.gstin}
                                        maxLength={15}
                                        onChange={(e) =>
                                          updatePreviewField(idx, 'gstin', formatGSTIN(e.target.value))
                                        }
                                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                                      />
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <input
                                        type="text"
                                        value={row.phone}
                                        onChange={(e) =>
                                          updatePreviewField(idx, 'phone', formatPhone(e.target.value))
                                        }
                                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                                      />
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <input
                                        type="email"
                                        value={row.email}
                                        onChange={(e) => updatePreviewField(idx, 'email', e.target.value)}
                                        className="w-full px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                                      />
                                    </td>
                                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300 truncate max-w-[120px]">
                                      {row.city || '-'}
                                    </td>
                                    <td className="px-3 py-2">
                                      {hasErr ? (
                                        <div className="space-y-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                          {errs.map((errText, errIdx) => (
                                            <div key={errIdx}>• {errText}</div>
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                          <FiCheckCircle size={12} /> Ready
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-2 py-2 text-right">
                                      <button
                                        type="button"
                                        onClick={() => removePreviewRow(idx)}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                        title="Remove row"
                                      >
                                        <FiTrash2 size={13} />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              /* Mode 2: Structured Dealer Rows */
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Dealers ({dealers.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDealers((prev) => [
                        ...prev,
                        createEmptyDealer(selectedCompany?.code || '', defaultApprovalStatus)
                      ])
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    <FiPlus size={13} />
                    <span>Add Dealer</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {dealers.map((dealer, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-3"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-white/10">
                        <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                          Dealer #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDealers((prev) => [
                                ...prev.slice(0, idx + 1),
                                { ...dealer },
                                ...prev.slice(idx + 1)
                              ])
                            }
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-500/10 transition-colors cursor-pointer"
                            title="Duplicate dealer row"
                          >
                            <FiCopy size={13} />
                          </button>
                          {dealers.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDealers((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Remove dealer row"
                            >
                              <FiTrash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Dealer Name <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={dealer.dealerName}
                            onChange={(e) => updateDealerField(idx, 'dealerName', e.target.value)}
                            placeholder="Bajaj Electronics"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Branch Name
                          </label>
                          <input
                            type="text"
                            value={dealer.branchName}
                            onChange={(e) => updateDealerField(idx, 'branchName', e.target.value)}
                            placeholder="Himayathnagar"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            POC Name
                          </label>
                          <input
                            type="text"
                            value={dealer.pocName}
                            onChange={(e) => updateDealerField(idx, 'pocName', e.target.value)}
                            placeholder="Ramesh Reddy"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Contact Person
                          </label>
                          <input
                            type="text"
                            value={dealer.contactPerson}
                            onChange={(e) => updateDealerField(idx, 'contactPerson', e.target.value)}
                            placeholder="Ramesh Reddy"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            GSTIN
                          </label>
                          <input
                            type="text"
                            value={dealer.gstin}
                            onChange={(e) =>
                              updateDealerField(idx, 'gstin', formatGSTIN(e.target.value))
                            }
                            placeholder="36AAACB1234F1Z5"
                            maxLength={15}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Company Code
                          </label>
                          <input
                            type="text"
                            value={dealer.companyCode}
                            onChange={(e) =>
                              updateDealerField(idx, 'companyCode', e.target.value.toUpperCase())
                            }
                            placeholder={selectedCompany?.code || 'WHATNOTHYD'}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Phone
                          </label>
                          <input
                            type="text"
                            value={dealer.phone}
                            onChange={(e) =>
                              updateDealerField(idx, 'phone', formatPhone(e.target.value))
                            }
                            placeholder="9849012345"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Email
                          </label>
                          <input
                            type="email"
                            value={dealer.email}
                            onChange={(e) => updateDealerField(idx, 'email', e.target.value)}
                            placeholder="dealer@example.in"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            City
                          </label>
                          <input
                            type="text"
                            value={dealer.city}
                            onChange={(e) => updateDealerField(idx, 'city', e.target.value)}
                            placeholder="Hyderabad"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            State
                          </label>
                          <input
                            type="text"
                            value={dealer.state}
                            onChange={(e) => updateDealerField(idx, 'state', e.target.value)}
                            placeholder="Telangana"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Address
                          </label>
                          <input
                            type="text"
                            value={dealer.address}
                            onChange={(e) => updateDealerField(idx, 'address', e.target.value)}
                            placeholder="H.No 3-6-123, Main Road"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Pincode
                          </label>
                          <input
                            type="text"
                            value={dealer.pincode}
                            onChange={(e) =>
                              updateDealerField(idx, 'pincode', formatPincode(e.target.value))
                            }
                            placeholder="500029"
                            maxLength={6}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Approval Status
                          </label>
                          <CustomDropdown
                            value={dealer.approvalStatus}
                            onChange={(val) => updateDealerField(idx, 'approvalStatus', val)}
                            options={APPROVAL_OPTIONS}
                            statusColor="!px-3 !py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Credit Days
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={dealer.creditDays}
                            onChange={(e) => updateDealerField(idx, 'creditDays', e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                            Credit Limit (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={dealer.creditLimit}
                            onChange={(e) => updateDealerField(idx, 'creditLimit', e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 sm:p-5 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-black/20 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className="px-4 py-2 bg-slate-200/80 hover:bg-slate-300/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                (mode === 'file' &&
                  (!selectedFile ||
                    parsingFile ||
                    previewRows.length === 0 ||
                    previewValidation.invalidCount > 0))
              }
              className="flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-emerald-600/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? <FiLoader className="animate-spin text-sm" /> : <FiUploadCloud className="text-sm" />}
              <span>
                {submitting
                  ? 'Uploading...'
                  : mode === 'file'
                    ? previewRows.length > 0
                      ? `Confirm & Upload (${previewRows.length})`
                      : 'Upload Dealer Sheet'
                    : `Upload ${dealers.length} Dealer${dealers.length === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default BulkFirmUploadModal;
