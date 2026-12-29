import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { FiUsers, FiX, FiLoader, FiCheck } from 'react-icons/fi';
import { updateUserTeamAssignmentApi, getWorkflowStagesApi } from '@/api/axios';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { useToast } from '@/context/ToastContext';

const PO_VISIBILITY_OPTIONS = [
  { value: 'AUTO', label: 'Auto' },
  { value: 'ASSIGNED_ONLY', label: 'Assigned Only' },
  { value: 'ALL', label: 'All Orders' }
];

const ROLE_OPTIONS = [
  { value: 'PROCUREMENT_TEAM', label: 'Procurement Team' },
  { value: 'ACCOUNTS_TEAM', label: 'Accounts Team' },
  { value: 'BILLING_TEAM', label: 'Billing Team' },
  { value: 'CHENNAI_BILLING_TEAM', label: 'Chennai Billing Team' },
  { value: 'WAREHOUSE_TEAM', label: 'Warehouse Team' },
  { value: 'ADMIN', label: 'Admin' }
];

const getUserDisplay = (u) => {
  if (!u) return 'User';
  return u.fullName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || 'User';
};

const TeamAssignmentModal = ({ isOpen, onClose, users = [], initialUserId = '', onSaved }) => {
  const { toast } = useToast();

  const [targetId, setTargetId] = useState(initialUserId || '');
  const [role, setRole] = useState('ACCOUNTS_TEAM');
  const [stageKey, setStageKey] = useState('');
  const [handlerUserId, setHandlerUserId] = useState('');
  const [handlerUserIds, setHandlerUserIds] = useState([]);
  const [assignedSalesExecutiveIds, setAssignedSalesExecutiveIds] = useState([]);
  const [poVisibilityScope, setPoVisibilityScope] = useState('AUTO');
  const [syncReverse, setSyncReverse] = useState(true);
  const [stages, setStages] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTargetId(initialUserId || users[0]?._id || '');
    setHandlerUserId('');
    setHandlerUserIds([]);
    setAssignedSalesExecutiveIds([]);
    setPoVisibilityScope('AUTO');
    setSyncReverse(true);
    getWorkflowStagesApi()
      .then((res) => {
        const list = res?.data?.data || res?.data;
        if (Array.isArray(list)) {
          setStages(list);
          if (list[0]?.key && !stageKey) setStageKey(list[0].key);
        }
      })
      .catch(() => {});
  }, [isOpen, initialUserId, users]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const userOptions = useMemo(
    () =>
      users.map((u) => ({
        value: u._id || u.id,
        label: `${getUserDisplay(u)} (${String(u.role || '').replace(/_/g, ' ')})`
      })),
    [users]
  );

  const stageOptions = useMemo(
    () => [
      { value: '', label: 'All / No specific stage' },
      ...stages.map((s) => ({ value: s.key, label: `${s.name} (${s.key})` }))
    ],
    [stages]
  );

  const salesExecs = useMemo(
    () => users.filter((u) => String(u.role || '').toUpperCase() === 'SALES_EXECUTIVE'),
    [users]
  );

  const toggleId = (setter, id) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!targetId) {
      toast.warning('Please select a target user.');
      return;
    }
    const payload = {
      role,
      ...(stageKey ? { stageKey } : {}),
      ...(handlerUserId ? { handlerUserId } : {}),
      ...(handlerUserIds.length > 0 ? { handlerUserIds } : {}),
      ...(assignedSalesExecutiveIds.length > 0 ? { assignedSalesExecutiveIds } : {}),
      poVisibilityScope,
      syncReverse: Boolean(syncReverse)
    };
    setSubmitting(true);
    try {
      const res = await updateUserTeamAssignmentApi(targetId, payload);
      toast.success(res?.data?.message || 'Team assignment updated successfully.');
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update team assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 dark:bg-slate-950/60 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white/60 dark:bg-slate-900/50 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-600 to-cyan-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <FiUsers className="w-5 h-5" />
            <div>
              <h2 className="text-base font-extrabold">Universal Team Assignment</h2>
              <p className="text-[11px] text-white/80">
                Link Sales Executives to team members from any role & sync reverse links
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs custom-scrollbar">
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
              Target Sales Exec / Team Member *
            </label>
            <CustomDropdown
              value={targetId}
              onChange={setTargetId}
              options={userOptions}
              searchable
              containerClassName="w-full"
              className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Role</label>
              <CustomDropdown
                value={role}
                onChange={setRole}
                options={ROLE_OPTIONS}
                searchable
                containerClassName="w-full"
                className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Workflow Stage Key</label>
              <CustomDropdown
                value={stageKey}
                onChange={setStageKey}
                options={stageOptions}
                containerClassName="w-full"
                className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                Primary Handler User (Optional)
              </label>
              <CustomDropdown
                value={handlerUserId}
                onChange={setHandlerUserId}
                options={[{ value: '', label: 'None' }, ...userOptions]}
                searchable
                containerClassName="w-full"
                className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                PO Visibility Scope
              </label>
              <CustomDropdown
                value={poVisibilityScope}
                onChange={setPoVisibilityScope}
                options={PO_VISIBILITY_OPTIONS}
                containerClassName="w-full"
                className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Handler Users ({handlerUserIds.length} selected)
            </label>
            <div className="max-h-32 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 gap-1 custom-scrollbar">
              {users.map((u) => {
                const uid = u._id || u.id;
                const checked = handlerUserIds.includes(uid);
                return (
                  <label key={uid} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId(setHandlerUserIds, uid)}
                      className="accent-indigo-600"
                    />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {getUserDisplay(u)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Assigned Sales Executives ({assignedSalesExecutiveIds.length} selected)
            </label>
            <div className="max-h-32 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 gap-1 custom-scrollbar">
              {(salesExecs.length > 0 ? salesExecs : users).map((u) => {
                const uid = u._id || u.id;
                const checked = assignedSalesExecutiveIds.includes(uid);
                return (
                  <label key={uid} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId(setAssignedSalesExecutiveIds, uid)}
                      className="accent-cyan-600"
                    />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                      {getUserDisplay(u)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={syncReverse}
              onChange={(e) => setSyncReverse(e.target.checked)}
              className="accent-indigo-600"
            />
            <span>Sync Reverse Links & Billing Assignments Automatically</span>
          </label>

          <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? <FiLoader className="animate-spin" /> : <FiCheck />}
              <span>Save Assignment</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default TeamAssignmentModal;
