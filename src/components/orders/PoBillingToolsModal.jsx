import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FiX,
  FiFileText,
  FiUsers,
  FiSend,
  FiLoader,
  FiAlertCircle,
  FiCheck,
  FiRefreshCw,
  FiSearch
} from 'react-icons/fi';
import {
  getPurchaseOrderBillingNotesApi,
  addPurchaseOrderBillingNoteApi,
  assignPurchaseOrderBillingApi,
  getCompanyCodesApi,
  getUsersApi,
  getRolesApi
} from '@/api/axios';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import CustomDropdown from '@/components/ui/CustomDropdown';

const PoBillingToolsModal = ({ isOpen, order, initialTab = 'notes', onClose, onUpdated }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = !user?.role || String(user.role).toLowerCase() === 'admin';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reference data
  const [companyCodes, setCompanyCodes] = useState([]);
  const [billingUsers, setBillingUsers] = useState([]);
  const [rolesList, setRolesList] = useState([]);

  // Billing Notes state (GET /billing-notes + POST /billing-note)
  const [notesData, setNotesData] = useState(null);
  const [noteForm, setNoteForm] = useState({
    note: '',
    targetBillingCompanyId: '',
    switchCompany: false,
    notifyBilling: true
  });
  const [submittingNote, setSubmittingNote] = useState(false);

  // Assign Billing state (PATCH /assign-billing)
  const [assignForm, setAssignForm] = useState({
    assignedBillingUserId: '',
    assignedBillingUserIds: [],
    assignedBillingRole: '',
    reason: ''
  });
  const [submittingAssign, setSubmittingAssign] = useState(false);
  const [billingUserSearch, setBillingUserSearch] = useState('');

  const poId = order?._id || order?.id;

  const loadData = useCallback(async () => {
    if (!poId) return;
    setLoading(true);
    setError('');
    try {
      const [notesRes, codesRes, usersRes, rolesRes] = await Promise.all([
        getPurchaseOrderBillingNotesApi(poId).catch(() => null),
        getCompanyCodesApi().catch(() => null),
        isAdmin ? getUsersApi({ limit: 200 }).catch(() => null) : Promise.resolve(null),
        isAdmin ? getRolesApi().catch(() => null) : Promise.resolve(null)
      ]);

      const notesBody = notesRes?.data?.data || notesRes?.data || null;
      setNotesData(notesBody);

      const codes = Array.isArray(codesRes?.data?.data) ? codesRes.data.data : [];
      setCompanyCodes(codes);

      if (usersRes) {
        const users = Array.isArray(usersRes?.data?.data) ? usersRes.data.data : (Array.isArray(usersRes?.data) ? usersRes.data : []);
        setBillingUsers(users.filter((u) => String(u.role || '').toUpperCase().includes('BILLING')));
      }
      if (rolesRes) {
        const roles = Array.isArray(rolesRes?.data?.data) ? rolesRes.data.data : (Array.isArray(rolesRes?.data) ? rolesRes.data : []);
        setRolesList(roles);
      }

      const curCompId =
        notesBody?.currentCompany?._id ||
        notesBody?.currentCompany?.id ||
        order?.companyId?._id ||
        order?.companyId?.id ||
        '';
      setNoteForm((prev) => ({
        ...prev,
        targetBillingCompanyId: prev.targetBillingCompanyId || curCompId
      }));

      const toIdList = (arr) =>
        Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' ? (x?._id || x?.id) : x)).filter(Boolean) : [];
      setAssignForm({
        assignedBillingUserId:
          typeof order?.assignedBillingUserId === 'object'
            ? (order.assignedBillingUserId?._id || order.assignedBillingUserId?.id || '')
            : (order?.assignedBillingUserId || ''),
        assignedBillingUserIds: toIdList(order?.assignedBillingUserIds),
        assignedBillingRole: order?.assignedBillingRole || '',
        reason: ''
      });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load billing tools.');
    } finally {
      setLoading(false);
    }
  }, [poId, isAdmin, order]);

  useEffect(() => {
    if (isOpen && poId) {
      setActiveTab(initialTab);
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, poId, initialTab]);

  if (!isOpen || !order) return null;

  const billingNotes = Array.isArray(notesData?.billingNotes) ? notesData.billingNotes : [];

  const handleSubmitNote = async (e) => {
    e.preventDefault();
    if (!noteForm.note.trim()) {
      toast?.error?.('Please enter a billing note.');
      return;
    }
    setSubmittingNote(true);
    setError('');
    try {
      const payload = {
        note: noteForm.note.trim(),
        ...(noteForm.targetBillingCompanyId ? { targetBillingCompanyId: noteForm.targetBillingCompanyId } : {}),
        switchCompany: Boolean(noteForm.switchCompany),
        notifyBilling: Boolean(noteForm.notifyBilling)
      };
      const res = await addPurchaseOrderBillingNoteApi(poId, payload);
      toast?.success?.(res?.data?.message || 'Billing note added successfully.');
      setNoteForm((prev) => ({ ...prev, note: '', switchCompany: false }));
      await loadData();
      onUpdated?.(res?.data?.data);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to add billing note.';
      setError(msg);
      toast?.error?.(msg);
    } finally {
      setSubmittingNote(false);
    }
  };

  const toggleBillingUserId = (id) => {
    setAssignForm((prev) => {
      const set = new Set(prev.assignedBillingUserIds || []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...prev, assignedBillingUserIds: Array.from(set) };
    });
  };

  const handleSubmitAssign = async (e) => {
    e.preventDefault();
    setSubmittingAssign(true);
    setError('');
    try {
      const payload = {
        ...(assignForm.assignedBillingUserId ? { assignedBillingUserId: assignForm.assignedBillingUserId } : {}),
        ...(assignForm.assignedBillingUserIds.length > 0 ? { assignedBillingUserIds: assignForm.assignedBillingUserIds } : {}),
        ...(assignForm.assignedBillingRole ? { assignedBillingRole: assignForm.assignedBillingRole } : {}),
        ...(assignForm.reason.trim() ? { reason: assignForm.reason.trim() } : {})
      };
      const res = await assignPurchaseOrderBillingApi(poId, payload);
      toast?.success?.(res?.data?.message || 'Billing desk assigned successfully.');
      setAssignForm((prev) => ({ ...prev, reason: '' }));
      onUpdated?.(res?.data?.data);
      onClose?.();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to assign billing desk.';
      setError(msg);
      toast?.error?.(msg);
    } finally {
      setSubmittingAssign(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[10006] flex items-center justify-center p-3 sm:p-6 dark:bg-black/60 backdrop-blur-lg">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white/60 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              PO Billing Notes &amp; Assignment
            </h3>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              {notesData?.poNumber || order.poNumber || poId}
              {notesData?.currentCompany?.name ? ` • ${notesData.currentCompany.name}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer disabled:opacity-50"
              title="Refresh"
            >
              <FiRefreshCw className={`text-sm ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
            >
              <FiX />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              activeTab === 'notes'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
          >
            <FiFileText className="text-xs" />
            <span>Billing Notes ({billingNotes.length})</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('assign')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                activeTab === 'assign'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <FiUsers className="text-xs" />
              <span>Assign Billing Desk</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <FiAlertCircle className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <FiLoader className="text-xl animate-spin text-blue-500" />
              <span>Loading billing notes...</span>
            </div>
          ) : activeTab === 'notes' ? (
            <div className="space-y-5">
              {/* Existing Notes Thread */}
              <div className="space-y-2.5">
                {billingNotes.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-white/10 rounded-2xl">
                    No internal billing notes yet for this PO.
                  </div>
                ) : (
                  billingNotes.map((item, idx) => (
                    <div
                      key={item._id || item.id || idx}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {item.authorName || item.createdByName || (typeof item.createdBy === 'object' ? `${item.createdBy?.firstName || ''} ${item.createdBy?.lastName || ''}`.trim() : '') || 'Staff'}
                          {(item.authorRole || item.team) && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold">
                              {item.authorRole || item.team}
                            </span>
                          )}
                        </span>
                        {item.createdAt && (
                          <span className="text-slate-400">{formatDateTimeDDMMYYYY(item.createdAt)}</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                        {item.note || item.message}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {/* Add Billing Note Form */}
              <form onSubmit={handleSubmitNote} className="space-y-3 pt-3 border-t border-slate-200/70 dark:border-white/10">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Add Internal Billing Instruction Note <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={noteForm.note}
                    onChange={(e) => setNoteForm((p) => ({ ...p, note: e.target.value }))}
                    placeholder="e.g., Bill from Whatnot HYD instead of Inizio because stock is ready at Whatnot warehouse."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Target Billing Company (Optional)
                  </label>
                  <CustomDropdown
                    value={noteForm.targetBillingCompanyId}
                    onChange={(val) => setNoteForm((p) => ({ ...p, targetBillingCompanyId: val }))}
                    options={[
                      { value: '', label: 'Keep current company' },
                      ...companyCodes.map((c) => ({
                        value: c._id || c.id,
                        label: `${c.name} (${c.code || c.companyCode})`
                      }))
                    ]}
                    statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-5">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noteForm.switchCompany}
                      onChange={(e) => setNoteForm((p) => ({ ...p, switchCompany: e.target.checked }))}
                      className="rounded"
                    />
                    Switch billing company automatically
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noteForm.notifyBilling}
                      onChange={(e) => setNoteForm((p) => ({ ...p, notifyBilling: e.target.checked }))}
                      className="rounded"
                    />
                    Notify Billing Team
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submittingNote || !noteForm.note.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    {submittingNote ? <FiLoader className="animate-spin" /> : <FiSend />}
                    <span>{submittingNote ? 'Sending...' : 'Save Note'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={handleSubmitAssign} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Primary Billing User
                  </label>
                  <CustomDropdown
                    value={assignForm.assignedBillingUserId}
                    onChange={(val) => setAssignForm((p) => ({ ...p, assignedBillingUserId: val }))}
                    options={[
                      { value: '', label: 'None / Unassigned' },
                      ...billingUsers.map((u) => ({
                        value: u._id || u.id,
                        label: `${`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email} (${u.role})`
                      }))
                    ]}
                    statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Billing Role
                  </label>
                  <CustomDropdown
                    value={assignForm.assignedBillingRole}
                    onChange={(val) => setAssignForm((p) => ({ ...p, assignedBillingRole: val }))}
                    options={[
                      { value: '', label: 'None' },
                      ...Array.from(
                        new Set([
                          ...rolesList.map((r) => r.name || r.code || r.slug).filter(Boolean),
                          'BILLING_TEAM',
                          'CHENNAI_BILLING_TEAM',
                          'HYD_BILLING_TEAM'
                        ])
                      ).map((r) => ({ value: r, label: r }))
                    ]}
                    allowCustom
                    statusColor="!py-2 !px-3 text-xs font-bold rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Assigned Billing Users ({assignForm.assignedBillingUserIds.length})
                  </label>
                  <div className="relative w-full sm:w-52">
                    <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                    <input
                      type="text"
                      value={billingUserSearch}
                      onChange={(e) => setBillingUserSearch(e.target.value)}
                      placeholder="Search billing users..."
                      className="w-full pl-7 pr-6 py-1 rounded-lg bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                    />
                    {billingUserSearch && (
                      <button
                        type="button"
                        onClick={() => setBillingUserSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <FiX size={12} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {(() => {
                    const q = billingUserSearch.trim().toLowerCase();
                    const filtered = billingUsers.filter((u) => {
                      if (!q) return true;
                      return `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''} ${u.phone || ''}`.toLowerCase().includes(q);
                    });
                    if (filtered.length === 0) {
                      return <p className="col-span-2 text-xs text-slate-400 p-2 text-center">No billing users found.</p>;
                    }
                    return filtered.map((u) => {
                      const uid = u._id || u.id;
                      const checked = assignForm.assignedBillingUserIds.includes(uid);
                      return (
                        <label key={uid} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-200/50 dark:hover:bg-white/5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBillingUserId(uid)}
                            className="rounded"
                          />
                          <span className="truncate">
                            {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                          </span>
                        </label>
                      );
                    });
                  })()}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Assignment Reason
                </label>
                <textarea
                  rows={2}
                  value={assignForm.reason}
                  onChange={(e) => setAssignForm((p) => ({ ...p, reason: e.target.value }))}
                  placeholder="e.g., Routed to Chennai Billing Desk"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAssign}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {submittingAssign ? <FiLoader className="animate-spin" /> : <FiCheck />}
                  <span>{submittingAssign ? 'Assigning...' : 'Assign Billing Desk'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PoBillingToolsModal;
