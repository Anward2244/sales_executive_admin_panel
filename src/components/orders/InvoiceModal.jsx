import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FiFileText,
  FiUploadCloud,
  FiX,
  FiAlertCircle,
  FiLoader,
  FiCheckCircle,
  FiLink,
  FiTrash2
} from 'react-icons/fi';
import {
  uploadPurchaseOrderInvoiceApi,
  updatePurchaseOrderInvoiceApi
} from '@/api/axios';
import { getOrderInvoiceMeta } from '@/utils/poFilePreview';
import { useToast } from '@/context/ToastContext';
import { createFileDropHandlers } from '@/utils/fileDrop';

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15MB
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp'
];

const toDateInputValue = (dateVal) => {
  if (!dateVal) return new Date().toISOString().split('T')[0];
  const parsed = new Date(dateVal);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().split('T')[0];
  return parsed.toISOString().split('T')[0];
};

const InvoiceModalForm = ({ order, onClose, onSuccess }) => {
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const existingMeta = getOrderInvoiceMeta(order);
  const isEditMode = Boolean(existingMeta);
  const currentStatus = (order.status || '').toUpperCase();

  const [invoiceNumber, setInvoiceNumber] = useState(() => existingMeta?.invoiceNumber || '');
  const [invoiceDate, setInvoiceDate] = useState(() => toDateInputValue(existingMeta?.invoiceDate));
  const [invoiceAmount, setInvoiceAmount] = useState(() =>
    existingMeta?.invoiceAmount != null && existingMeta.invoiceAmount !== ''
      ? String(existingMeta.invoiceAmount)
      : order.totalAmount != null
        ? String(order.totalAmount)
        : order.subtotal != null
          ? String(order.subtotal)
          : ''
  );
  const [remarks, setRemarks] = useState(() => existingMeta?.remarks || '');
  const [markAsBilled, setMarkAsBilled] = useState(() => currentStatus === 'APPROVED' || currentStatus === 'BILLED');
  const [sourceMode, setSourceMode] = useState(() => (existingMeta?.fileUrl && !existingMeta?.fileName ? 'url' : 'file'));
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileUrl, setFileUrl] = useState(() => existingMeta?.fileUrl || '');
  const [submitting, setSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');

  const poNum = order.poNumber || order.orderNumber || order._id;

  const validateAndSetFile = (file) => {
    if (!file) return;
    const lowerName = (file.name || '').toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = !file.type || ALLOWED_MIME_TYPES.includes(file.type.toLowerCase());

    if (!hasValidExt && !hasValidMime) {
      setError('Unsupported file format. Please upload a PDF, JPG, PNG, or WEBP file.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('File exceeds the maximum allowed size of 15MB.');
      return;
    }
    setError('');
    setSelectedFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedNumber = invoiceNumber.trim();
    if (!trimmedNumber) {
      setError('Invoice number is required.');
      return;
    }

    const parsedAmount = invoiceAmount !== '' ? Number(invoiceAmount) : null;
    if (parsedAmount !== null && (Number.isNaN(parsedAmount) || parsedAmount < 0)) {
      setError('Invoice amount must be a valid non-negative number.');
      return;
    }

    if (!isEditMode) {
      if (sourceMode === 'file' && !selectedFile) {
        setError('Please select an invoice file (PDF, JPG, PNG, or WEBP).');
        return;
      }
      if (sourceMode === 'url' && !fileUrl.trim()) {
        setError('Please enter a pre-uploaded invoice file URL.');
        return;
      }
    }

    const isoDate = invoiceDate ? new Date(`${invoiceDate}T00:00:00.000Z`).toISOString() : undefined;
    setSubmitting(true);

    try {
      let payload;
      if (sourceMode === 'file' && selectedFile) {
        const formData = new FormData();
        formData.append('invoiceNumber', trimmedNumber);
        if (isoDate) formData.append('invoiceDate', isoDate);
        if (parsedAmount !== null) formData.append('invoiceAmount', String(parsedAmount));
        if (remarks.trim()) formData.append('remarks', remarks.trim());
        formData.append('markAsBilled', String(Boolean(markAsBilled)));
        formData.append('file', selectedFile);
        payload = formData;
      } else {
        payload = {
          invoiceNumber: trimmedNumber,
          ...(isoDate ? { invoiceDate: isoDate } : {}),
          ...(parsedAmount !== null ? { invoiceAmount: parsedAmount } : {}),
          ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
          markAsBilled: Boolean(markAsBilled),
          ...(sourceMode === 'url' && fileUrl.trim() ? { fileUrl: fileUrl.trim() } : {})
        };
      }

      const apiCall = isEditMode ? updatePurchaseOrderInvoiceApi : uploadPurchaseOrderInvoiceApi;
      const response = await apiCall(order._id, payload);
      const updatedData = response.data?.data || response.data || {};

      const mergedOrder = {
        ...order,
        ...(typeof updatedData === 'object' ? updatedData : {}),
        invoiceNumber: updatedData?.invoiceNumber || updatedData?.invoice?.invoiceNumber || trimmedNumber,
        invoice: {
          ...(order.invoice || {}),
          ...(updatedData?.invoice || {}),
          invoiceNumber: trimmedNumber,
          ...(isoDate ? { invoiceDate: isoDate } : {}),
          ...(parsedAmount !== null ? { invoiceAmount: parsedAmount } : {}),
          ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
          ...(sourceMode === 'url' && fileUrl.trim() ? { fileUrl: fileUrl.trim() } : {}),
          ...(selectedFile ? { fileName: selectedFile.name } : {})
        },
        status:
          updatedData?.status ||
          (markAsBilled && (order.status || '').toUpperCase() === 'APPROVED' ? 'BILLED' : order.status)
      };

      toast?.success(
        response.data?.message ||
          (isEditMode
            ? `Invoice "${trimmedNumber}" updated for ${poNum}.`
            : `Invoice "${trimmedNumber}" attached to ${poNum}.`)
      );
      onSuccess?.(mergedOrder, isEditMode);
      onClose?.();
    } catch (err) {
      console.error('Invoice save error:', err);
      setError(err.response?.data?.message || err.message || 'Failed to save purchase order invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 dark:bg-slate-950/50 backdrop-blur-lg"
        onClick={() => !submitting && onClose?.()}
      />
      <div className="relative bg-white/20 dark:bg-slate-950/25 border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col z-10 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-violet-600/85 via-indigo-600/80 to-blue-600/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-sm shrink-0">
              <FiFileText size={20} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                {isEditMode ? 'Update PO Invoice' : 'Upload PO Invoice'}
              </h3>
              <p className="text-[11px] font-mono text-indigo-100 mt-0.5">
                {poNum} • {isEditMode ? 'PUT /invoice' : 'POST /invoice'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
          >
            <FiX size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto custom-scrollbar space-y-4">
          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-semibold flex items-center gap-2">
              <FiAlertCircle className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                Invoice Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                disabled={submitting}
                placeholder="e.g. INV-2026-0042"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                Invoice Date
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                disabled={submitting}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              Invoice Amount (₹)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={invoiceAmount}
              onChange={(e) => setInvoiceAmount(e.target.value)}
              disabled={submitting}
              placeholder="e.g. 24300"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          {/* Attachment Mode Switch */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Invoice Attachment {!isEditMode && <span className="text-rose-500">*</span>}
              </label>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-white/5 p-0.5 border border-slate-200 dark:border-white/10 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setSourceMode('file')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    sourceMode === 'file'
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Upload File
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('url')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    sourceMode === 'url'
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  File URL
                </button>
              </div>
            </div>

            {sourceMode === 'file' ? (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    validateAndSetFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  disabled={submitting}
                  className="hidden"
                />
                {selectedFile ? (
                  <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FiCheckCircle className="text-emerald-600 dark:text-emerald-400 shrink-0 text-base" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{selectedFile.name}</p>
                        <p className="text-[10px] font-mono text-slate-500">
                          {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                      title="Remove file"
                    >
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    {...createFileDropHandlers({
                      onFileDrop: validateAndSetFile,
                      onDragChange: setIsDragging,
                      disabled: submitting
                    })}
                    onClick={() => fileInputRef.current?.click()}
                    disabled={submitting}
                    className={`w-full p-5 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer ${
                      isDragging
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 scale-[0.99]'
                        : 'border-slate-300 dark:border-white/15 hover:border-indigo-500/60 bg-slate-50/70 dark:bg-white/[0.02]'
                    }`}
                  >
                    <FiUploadCloud className="text-2xl text-indigo-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {isEditMode
                        ? 'Click or drag & drop a replacement invoice file (optional)'
                        : 'Click or drag & drop invoice file'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      PDF, JPG, PNG, or WEBP • Max 15MB
                    </span>
                    {isEditMode && (existingMeta?.fileName || existingMeta?.fileUrl) && (
                      <span className="mt-1 text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                        Current: {existingMeta.fileName || existingMeta.fileUrl}
                      </span>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="relative">
                <FiLink className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                <input
                  type="url"
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  disabled={submitting}
                  placeholder="https://..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              Billing Remarks
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              disabled={submitting}
              placeholder="e.g. GST tax invoice generated and attached..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-none"
            />
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-violet-500/5 border border-violet-500/20 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={markAsBilled}
              onChange={(e) => setMarkAsBilled(e.target.checked)}
              disabled={submitting}
              className="w-4 h-4 rounded text-violet-600 focus:ring-violet-500 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                Mark Purchase Order as BILLED
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Transitions APPROVED POs to BILLED and notifies the Sales Executive.
              </span>
            </div>
          </label>

          <div className="flex gap-3 pt-2 border-t border-slate-200/80 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md shadow-indigo-600/25 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting && <FiLoader className="animate-spin text-xs" />}
              <span>{submitting ? 'Saving...' : isEditMode ? 'Update Invoice' : 'Attach Invoice'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

const InvoiceModal = ({ isOpen, order, onClose, onSuccess }) => {
  if (!isOpen || !order) return null;
  return (
    <InvoiceModalForm
      key={order._id || order.id || 'invoice-modal'}
      order={order}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
};

export default InvoiceModal;
