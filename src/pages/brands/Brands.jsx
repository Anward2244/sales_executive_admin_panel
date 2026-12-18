import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FiTag, FiSearch, FiRefreshCcw, FiX, FiLayers, FiPlus,
  FiLoader, FiAlertCircle, FiMove, FiArrowUp, FiArrowDown,
  FiSliders, FiSave, FiRefreshCw, FiEdit2, FiTrash2
} from 'react-icons/fi';
import {
  getBrandsApi,
  createBrandApi,
  getBrandByIdApi,
  updateBrandApi,
  patchBrandApi,
  deleteBrandApi,
  syncBrandsApi,
  reorderBrandsApi,
  patchReorderBrandsApi
} from '@/api/axios';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import CopyButton from '@/components/ui/CopyButton';
import PageHeader from '@/components/ui/PageHeader';
import { SegmentedTabs } from '@/components/ui';
import { useDisplayPreferences } from '@/utils/displayPreferences';
import { useDebounce } from '@/hooks/useDebounce';
import { formatEntityCode } from '@/utils/formatters';
import { validateEntityCode } from '@/utils/validators';
import { TableRowSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';

const INITIAL_FORM_STATE = {
  name: '',
  code: '',
  description: '',
  displayOrder: 0,
  isActive: true,
  syncProducts: true
};

const getBrandId = (brand) => brand?._id || brand?.id || '';

const sortBrandsByOrder = (list) => {
  return [...list].sort((a, b) => {
    const orderA = typeof a?.displayOrder === 'number' ? a.displayOrder : Number.MAX_SAFE_INTEGER;
    const orderB = typeof b?.displayOrder === 'number' ? b.displayOrder : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return String(a?.name || '').localeCompare(String(b?.name || ''));
  });
};

const Brands = () => {
  const { user, hasPermission } = useAuth() || {};
  const isAdmin = !user?.role || String(user.role).toLowerCase() === 'admin' || Boolean(hasPermission?.('MANAGE_BRANDS'));

  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Add / Edit Brand Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState('');
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);

  // Delete Confirmation Modal State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [brandToDelete, setBrandToDelete] = useState(null);
  const [typedConfirmName, setTypedConfirmName] = useState('');

  // Reorder Mode State
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [reorderList, setReorderList] = useState([]);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const tableContainerRef = useRef(null);
  const dragClientYRef = useRef(null);

  // Filter & Pagination State
  const { preferences: displayPrefs } = useDisplayPreferences();
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = displayPrefs.rowsPerPage || 10;

  const { toast } = useToast();

  // Auto-scroll page / scrollable container when dragging near top or bottom viewport edges
  useEffect(() => {
    if (!isReorderMode || draggedIndex === null) {
      dragClientYRef.current = null;
      return;
    }

    const findScrollParent = (el) => {
      let current = el?.parentElement;
      while (current) {
        const style = window.getComputedStyle(current);
        const overflowY = style.overflowY;
        if ((overflowY === 'auto' || overflowY === 'scroll') && current.scrollHeight > current.clientHeight) {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    };

    const handleDocumentDragOver = (e) => {
      dragClientYRef.current = e.clientY;
    };

    document.addEventListener('dragover', handleDocumentDragOver);

    let frameId = null;
    const stepScroll = () => {
      const y = dragClientYRef.current;
      if (typeof y === 'number') {
        const threshold = 110;
        const maxSpeed = 18;
        let delta = 0;

        if (y < threshold) {
          delta = -Math.max(4, Math.round(((threshold - y) / threshold) * maxSpeed));
        } else if (y > window.innerHeight - threshold) {
          delta = Math.max(4, Math.round(((y - (window.innerHeight - threshold)) / threshold) * maxSpeed));
        }

        if (delta !== 0) {
          const scrollParent = findScrollParent(tableContainerRef.current);
          if (scrollParent) {
            const prevTop = scrollParent.scrollTop;
            scrollParent.scrollTop += delta;
            if (scrollParent.scrollTop === prevTop) {
              window.scrollBy(0, delta);
            }
          } else {
            window.scrollBy(0, delta);
          }
        }
      }
      frameId = requestAnimationFrame(stepScroll);
    };

    frameId = requestAnimationFrame(stepScroll);

    return () => {
      document.removeEventListener('dragover', handleDocumentDragOver);
      if (frameId !== null) cancelAnimationFrame(frameId);
      dragClientYRef.current = null;
    };
  }, [isReorderMode, draggedIndex]);

  const fetchBrands = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await getBrandsApi();
      const resData = response?.data || {};
      const list = Array.isArray(resData.data)
        ? resData.data
        : Array.isArray(resData)
          ? resData
          : [];

      setBrands(sortBrandsByOrder(list));
    } catch (err) {
      console.error('Failed to load brands:', err);
      toast.error(err.response?.data?.message || 'Failed to load brands.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const response = await getBrandsApi();
        if (!active) return;
        const resData = response?.data || {};
        const list = Array.isArray(resData.data)
          ? resData.data
          : Array.isArray(resData)
            ? resData
            : [];
        setBrands(sortBrandsByOrder(list));
      } catch (err) {
        if (!active) return;
        console.error('Failed to load brands:', err);
        toast.error(err.response?.data?.message || 'Failed to load brands.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadInitial();
    return () => {
      active = false;
    };
  }, [toast]);

  // Form Helpers
  const resetForm = () => {
    setEditingId(null);
    setFormData({
      ...INITIAL_FORM_STATE,
      displayOrder: brands.length
    });
    setFormError('');
    setIsCodeManuallyEdited(false);
  };

  const openForm = (editBrand = null) => {
    if (isReorderMode) cancelReorderMode();
    if (!editBrand && editingId) {
      resetForm();
    } else if (!editBrand) {
      setFormData({
        ...INITIAL_FORM_STATE,
        displayOrder: brands.length
      });
      setFormError('');
      setIsCodeManuallyEdited(false);
    }
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    resetForm();
  };

  const toggleForm = () => {
    if (isFormOpen) {
      closeForm();
    } else {
      openForm();
    }
  };

  // Start editing a brand & fetch latest from GET /brands/{id}
  const handleEdit = async (brand) => {
    const targetId = getBrandId(brand);
    if (!targetId) return;

    openForm(brand);
    setEditingId(targetId);
    setFormError('');
    setIsCodeManuallyEdited(true);

    setFormData({
      name: brand.name || '',
      code: brand.code || '',
      description: brand.description || '',
      displayOrder: typeof brand.displayOrder === 'number' ? brand.displayOrder : 0,
      isActive: brand.isActive !== false,
      syncProducts: true
    });

    try {
      const response = await getBrandByIdApi(targetId);
      const brandData = response?.data?.data || response?.data;
      if (brandData) {
        setFormData({
          name: brandData.name || '',
          code: brandData.code || '',
          description: brandData.description || '',
          displayOrder: typeof brandData.displayOrder === 'number' ? brandData.displayOrder : 0,
          isActive: brandData.isActive !== false,
          syncProducts: true
        });
      }
    } catch (err) {
      console.warn('GET /brands/:id note, using row data:', err);
    }
  };

  const handleNameChange = (e) => {
    const val = e.target.value;
    if (!editingId && !isCodeManuallyEdited) {
      const autoCode = val
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      setFormData((prev) => ({ ...prev, name: val, code: autoCode }));
    } else {
      setFormData((prev) => ({ ...prev, name: val }));
    }
    if (formError) setFormError('');
  };

  const handleCodeChange = (e) => {
    setIsCodeManuallyEdited(true);
    setFormData((prev) => ({ ...prev, code: formatEntityCode(e.target.value) }));
    if (formError) setFormError('');
  };

  // POST /brands or PUT/PATCH /brands/{id}
  const handleSubmitBrand = async (e) => {
    e.preventDefault();

    const trimmedName = formData.name.trim();
    const trimmedCode = (formData.code || '').trim().toUpperCase();
    const trimmedDesc = (formData.description || '').trim();
    const parsedOrder = Number(formData.displayOrder);

    if (!trimmedName) {
      setFormError('Brand name is required.');
      return;
    }
    if (!editingId || trimmedCode) {
      const codeVal = validateEntityCode(trimmedCode);
      if (!codeVal.isValid) {
        setFormError(codeVal.error);
        return;
      }
    }

    setIsSubmitting(true);
    setFormError('');

    const basePayload = {
      name: trimmedName,
      code: trimmedCode,
      description: trimmedDesc,
      displayOrder: Number.isFinite(parsedOrder) ? parsedOrder : 0,
      isActive: Boolean(formData.isActive)
    };

    try {
      if (editingId) {
        const updatePayload = {
          ...basePayload,
          syncProducts: Boolean(formData.syncProducts)
        };
        try {
          await updateBrandApi(editingId, updatePayload);
        } catch (putErr) {
          if (putErr.response?.status === 405) {
            await patchBrandApi(editingId, updatePayload);
          } else {
            throw putErr;
          }
        }
        toast.success(`Brand "${trimmedName}" updated successfully.`);
      } else {
        await createBrandApi(basePayload);
        toast.success(`Brand "${trimmedName}" created successfully.`);
      }
      closeForm();
      await fetchBrands(true);
    } catch (err) {
      console.error('Failed to save brand:', err);
      const msg = err.response?.data?.message || err.response?.data?.error || err.message || 'Failed to save brand.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // DELETE /brands/{id}
  const handleDeleteBrand = async (id) => {
    if (!id) return;
    setActionLoadingId(id);
    try {
      await deleteBrandApi(id);
      setBrands((prev) => prev.filter((b) => getBrandId(b) !== id));
      toast.success('Brand deleted successfully.');
      if (editingId === id) {
        closeForm();
      }
    } catch (err) {
      console.error('Failed to delete brand:', err);
      toast.error(err.response?.data?.message || 'Failed to delete brand.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // POST /brands/sync
  const handleSyncBrands = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const response = await syncBrandsApi();
      toast.success(response?.data?.message || 'Brands synced successfully.');
      await fetchBrands(true);
    } catch (err) {
      console.error('Failed to sync brands:', err);
      toast.error(err.response?.data?.message || 'Failed to sync brands.');
    } finally {
      setIsSyncing(false);
    }
  };

  // Reorder Mode Handlers (PUT /brands/reorder & PATCH /brands/reorder)
  const enterReorderMode = () => {
    setIsFormOpen(false);
    setReorderList(sortBrandsByOrder(brands));
    setIsReorderMode(true);
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const cancelReorderMode = () => {
    setIsReorderMode(false);
    setReorderList([]);
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const moveBrandInOrder = (fromIndex, toIndex) => {
    setReorderList((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next.map((item, idx) => ({ ...item, displayOrder: idx }));
    });
  };

  const handleToggleReorderItemActive = (brandId) => {
    setReorderList((prev) =>
      prev.map((brand) =>
        getBrandId(brand) === brandId
          ? { ...brand, isActive: brand.isActive === false }
          : brand
      )
    );
  };

  // PUT /brands/reorder
  const handleSaveReorder = async () => {
    if (!reorderList.length) return;
    setIsSavingOrder(true);
    try {
      const orderedIds = reorderList.map((b) => getBrandId(b)).filter(Boolean);
      const orderedNames = reorderList.map((b) => b.name).filter(Boolean);
      const items = reorderList.map((b, idx) => ({
        id: getBrandId(b),
        displayOrder: idx,
        isActive: b.isActive !== false
      }));

      await reorderBrandsApi({ orderedIds, orderedNames, items });
      toast.success('Brand order updated successfully.');
      setIsReorderMode(false);
      setReorderList([]);
      await fetchBrands(true);
    } catch (err) {
      console.error('Failed to reorder brands:', err);
      toast.error(err.response?.data?.message || 'Failed to save brand order.');
    } finally {
      setIsSavingOrder(false);
    }
  };

  // PATCH /brands/reorder
  const handleQuickStatusToggle = async (brand) => {
    const targetId = getBrandId(brand);
    if (!targetId) return;

    const sorted = sortBrandsByOrder(brands);
    const currentIndex = sorted.findIndex((b) => getBrandId(b) === targetId);
    const nextIsActive = brand.isActive === false;
    const orderedIds = sorted.map((b) => getBrandId(b)).filter(Boolean);
    const orderedNames = sorted.map((b) => b.name).filter(Boolean);
    const items = [
      {
        id: targetId,
        displayOrder: typeof brand.displayOrder === 'number' ? brand.displayOrder : Math.max(currentIndex, 0),
        isActive: nextIsActive
      }
    ];

    setActionLoadingId(targetId);
    try {
      await patchReorderBrandsApi({ orderedIds, orderedNames, items });
      setBrands((prev) =>
        prev.map((b) =>
          getBrandId(b) === targetId ? { ...b, isActive: nextIsActive } : b
        )
      );
      toast.success(`Brand "${brand.name}" marked as ${nextIsActive ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      console.error('Failed to toggle brand status:', err);
      toast.error(err.response?.data?.message || 'Failed to update brand status.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredBrands = useMemo(() => {
    const query = debouncedSearchTerm.toLowerCase().trim();
    return brands.filter((brand) => {
      const brandId = String(getBrandId(brand)).toLowerCase();
      const matchSearch =
        query === '' ||
        (brand.name || '').toLowerCase().includes(query) ||
        (brand.code || '').toLowerCase().includes(query) ||
        (brand.description || '').toLowerCase().includes(query) ||
        brandId.includes(query);

      const matchStatus = isAdmin
        ? statusFilter === 'all' ||
          (statusFilter === 'active' && brand.isActive !== false) ||
          (statusFilter === 'inactive' && brand.isActive === false)
        : brand.isActive !== false;

      return matchSearch && matchStatus;
    });
  }, [brands, debouncedSearchTerm, statusFilter, isAdmin]);

  const countsByTab = useMemo(() => {
    let active = 0;
    let inactive = 0;
    brands.forEach((b) => {
      if (b.isActive !== false) active++;
      else inactive++;
    });
    return { all: brands.length, active, inactive };
  }, [brands]);

  const totalPages = Math.ceil(filteredBrands.length / itemsPerPage) || 1;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentBrands = filteredBrands.slice(indexOfFirstItem, indexOfLastItem);

  return (
    <div className="space-y-6 w-full pb-10">
      <PageHeader
        title="Brand Management"
        subtitle="Manage product brands, sync catalog brands, and customize display order."
        badgeIcon={FiTag}
        actions={
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <div className="relative w-full sm:w-80">
              <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
              <input
                type="text"
                placeholder="Search brand name, code, ID..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-10 pr-9 py-2.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-slate-900 dark:text-white placeholder-slate-400 font-medium shadow-xs"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                >
                  <FiX size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => fetchBrands(true)}
              disabled={refreshing || loading}
              className="p-2.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:border-blue-500/40 transition-all cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
              title="Refresh brands"
            >
              <FiRefreshCcw className={`text-base ${refreshing ? 'animate-spin text-blue-500' : ''}`} />
            </button>
          </div>
        }
      />

      {/* Main Container: Create Form (Left) & Brands List (Right) */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Column: Create Brand Form */}
        {isAdmin && (
          <div
            className={`w-full transition-all duration-300 ease-in-out ${
              isFormOpen
                ? 'max-h-[1400px] opacity-100 scale-100 overflow-visible lg:w-[380px] xl:w-[420px] shrink-0 mb-2 lg:mb-0'
                : 'max-h-0 opacity-0 scale-95 overflow-hidden hidden pointer-events-none lg:w-0 shrink-0 mb-0'
            }`}
          >
            <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 shadow-xl rounded-3xl p-6 transition-all min-w-[320px]">
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-200/80 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg ${
                      editingId
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                    }`}
                  >
                    {editingId ? <FiEdit2 /> : <FiPlus />}
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {editingId ? 'Edit Brand' : 'Add New Brand'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {editingId ? 'Modify brand properties' : 'Register a new product brand'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeForm}
                  className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 transition-all flex items-center gap-1 cursor-pointer"
                  title="Close form"
                >
                  <FiX size={14} />
                  <span>Close</span>
                </button>
              </div>

              {formError && (
                <div className="mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2.5">
                  <FiAlertCircle className="text-base shrink-0 mt-0.5 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitBrand} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Brand Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={handleNameChange}
                    placeholder="e.g. Sony, Apple, Fastrack"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-sm font-medium placeholder-slate-400 transition-all"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Brand Code {!editingId && <span className="text-rose-500">*</span>}
                    </label>
                    <span className="text-[10px] font-mono text-slate-400">UPPERCASE</span>
                  </div>
                  <div className="relative">
                    <FiTag className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
                    <input
                      type="text"
                      required={!editingId}
                      value={formData.code}
                      onChange={handleCodeChange}
                      placeholder="e.g. SONY, APPLE"
                      className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-mono text-sm uppercase placeholder-slate-400 transition-all font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Brief details about this brand..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-sm placeholder-slate-400 transition-all resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formData.displayOrder}
                    onChange={(e) => setFormData({ ...formData, displayOrder: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-sm font-mono font-bold transition-all"
                  />
                </div>

                <div className="pt-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                    Status
                  </label>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-white block">
                        {formData.isActive ? 'Active Brand' : 'Inactive Brand'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formData.isActive
                          ? 'Visible in catalog and brand filters'
                          : 'Hidden from active brand selections'}
                      </span>
                    </div>
                    <label className="inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={formData.isActive}
                        onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                      />
                      <div className="relative w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                    </label>
                  </div>
                </div>

                {editingId && (
                  <div className="pt-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                      Sync Products
                    </label>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                      <div>
                        <span className="text-xs font-bold text-slate-800 dark:text-white block">
                          {formData.syncProducts ? 'Sync Products Enabled' : 'Sync Products Disabled'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Propagate brand changes to linked products
                        </span>
                      </div>
                      <label className="inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={formData.syncProducts}
                          onChange={(e) => setFormData({ ...formData, syncProducts: e.target.checked })}
                        />
                        <div className="relative w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>
                  </div>
                )}

                <div className="pt-3 flex gap-2.5">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition-all shadow-lg shadow-blue-600/25 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:scale-95"
                  >
                    {isSubmitting ? (
                      <FiLoader className="animate-spin text-base" />
                    ) : editingId ? (
                      <FiSave className="text-base" />
                    ) : (
                      <FiPlus className="text-base" />
                    )}
                    <span>{isSubmitting ? 'Saving...' : editingId ? 'Update Brand' : 'Add Brand'}</span>
                  </button>

                  {editingId && (
                    <button
                      type="button"
                      onClick={closeForm}
                      disabled={isSubmitting}
                      className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-all text-sm cursor-pointer"
                      title="Cancel Edit"
                    >
                      <FiX size={16} />
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Right Column: Filter Toolbar & Brands Table */}
        <div className="flex-1 min-w-0 w-full space-y-4 transition-all duration-300 ease-in-out">
          {isAdmin && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-white/40 dark:bg-slate-900/60 backdrop-blur-xl p-2.5 sm:p-2 rounded-2xl sm:rounded-full border border-slate-200/80 dark:border-white/10 shadow-xs">
              <div className="w-full sm:w-auto min-w-0">
                <SegmentedTabs
                  tabs={[
                    {
                      id: 'all',
                      label: 'All',
                      count: countsByTab.all,
                      bg: 'bg-blue-600',
                      badgeClass: 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400',
                      activeBadgeClass: 'bg-blue-800'
                    },
                    {
                      id: 'active',
                      label: 'Active',
                      count: countsByTab.active,
                      bg: 'bg-emerald-600',
                      badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                      activeBadgeClass: 'bg-emerald-800'
                    },
                    {
                      id: 'inactive',
                      label: 'Inactive',
                      count: countsByTab.inactive,
                      bg: 'bg-rose-600',
                      badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
                      activeBadgeClass: 'bg-rose-800'
                    }
                  ]}
                  activeTab={statusFilter}
                  onChange={(tabId) => {
                    setStatusFilter(tabId);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={handleSyncBrands}
                  disabled={isSyncing || loading || isSavingOrder}
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-bold rounded-xl sm:rounded-full border bg-white/80 dark:bg-slate-900/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-emerald-600 hover:border-emerald-500/30 transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Sync brands from products"
                >
                  <FiRefreshCw className={`text-sm ${isSyncing ? 'animate-spin text-emerald-500' : ''}`} />
                  <span>{isSyncing ? 'Syncing...' : 'Sync Brands'}</span>
                </button>

                <button
                  type="button"
                  onClick={isReorderMode ? cancelReorderMode : enterReorderMode}
                  disabled={loading || brands.length === 0 || isSavingOrder}
                  className={`flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-bold rounded-xl sm:rounded-full border transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed ${
                    isReorderMode
                      ? 'bg-amber-600 text-white border-amber-600 shadow-amber-500/20'
                      : 'bg-white/80 dark:bg-slate-900/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-blue-600 hover:border-blue-500/30'
                  }`}
                  title={isReorderMode ? 'Exit reorder mode' : 'Reorder brands'}
                >
                  <FiSliders className="text-sm" />
                  <span>{isReorderMode ? 'Exit Reorder' : 'Reorder'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleForm}
                  className={`flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-bold rounded-xl sm:rounded-full border transition-all cursor-pointer shadow-xs shrink-0 ${
                    isFormOpen
                      ? editingId
                        ? 'bg-amber-600 text-white border-amber-600 shadow-amber-500/20'
                        : 'bg-blue-600 text-white border-blue-600 shadow-blue-500/20'
                      : 'bg-white/80 dark:bg-slate-900/80 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-blue-600 hover:border-blue-500/30'
                  }`}
                  title={isFormOpen ? 'Hide brand form' : editingId ? 'Edit brand form' : 'Open brand form'}
                >
                  {isFormOpen ? (
                    <>
                      <FiX className="text-sm" />
                      <span>Hide Form</span>
                    </>
                  ) : editingId ? (
                    <>
                      <FiEdit2 className="text-sm" />
                      <span>Edit Brand</span>
                    </>
                  ) : (
                    <>
                      <FiPlus className="text-sm" />
                      <span>New Brand</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Reorder Mode Banner */}
          {isAdmin && isReorderMode && (
            <div className="sticky top-2 z-20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-50/95 dark:bg-amber-950/85 backdrop-blur-md border border-amber-200/80 dark:border-amber-500/30 shadow-md">
              <div className="flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <FiMove className="text-base shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  <strong>Reorder Mode:</strong> Drag rows (auto-scrolls near top/bottom), use arrows, or type a position number, then save.
                </span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                <button
                  type="button"
                  onClick={cancelReorderMode}
                  disabled={isSavingOrder}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-all cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveReorder}
                  disabled={isSavingOrder}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSavingOrder ? (
                    <FiLoader className="animate-spin text-sm" />
                  ) : (
                    <FiSave className="text-sm" />
                  )}
                  <span>{isSavingOrder ? 'Saving Order...' : 'Save Order'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Brands Table */}
          <div
            ref={tableContainerRef}
            className="bg-white/40 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl overflow-hidden"
          >
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-white/2 border-b border-slate-200/80 dark:border-white/10">
                    <th className="px-4 py-3.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider w-12 text-center">
                      {isReorderMode ? 'Order' : 'S.No.'}
                    </th>
                    <th className="px-5 py-3.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                      Brand & Code
                    </th>
                    {/* <th className="px-4 py-3.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider text-center">
                      Display Order
                    </th> */}
                    <th className="px-4 py-3.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider text-center">
                      Products
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider text-center">
                      Status
                    </th>
                    <th className="px-4 py-3.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                      Timestamps
                    </th>
                    {isAdmin && (
                      <th className="px-4 py-3.5 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider text-right">
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 text-xs">
                  {loading ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <TableRowSkeleton key={idx} cols={isAdmin ? 7 : 6} />
                    ))
                  ) : (isReorderMode ? reorderList : currentBrands).length > 0 ? (
                    (isReorderMode ? reorderList : currentBrands).map((brand, index) => {
                      const brandId = getBrandId(brand);
                      const isRowEditing = editingId === brandId;
                      const isDragging = isReorderMode && draggedIndex === index;
                      const isDragOver = isReorderMode && dragOverIndex === index && draggedIndex !== index;

                      return (
                        <tr
                          key={brandId || index}
                          draggable={isReorderMode}
                          onDragStart={(e) => {
                            if (!isReorderMode) return;
                            setDraggedIndex(index);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => {
                            if (!isReorderMode) return;
                            e.preventDefault();
                            if (dragOverIndex !== index) {
                              setDragOverIndex(index);
                            }
                          }}
                          onDrop={(e) => {
                            if (!isReorderMode) return;
                            e.preventDefault();
                            if (draggedIndex !== null && draggedIndex !== index) {
                              moveBrandInOrder(draggedIndex, index);
                            }
                            setDraggedIndex(null);
                            setDragOverIndex(null);
                          }}
                          onDragEnd={() => {
                            setDraggedIndex(null);
                            setDragOverIndex(null);
                          }}
                          className={`hover:bg-slate-50/50 dark:hover:bg-white/[0.02] transition-colors ${
                            isRowEditing ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''
                          } ${isReorderMode ? 'cursor-grab active:cursor-grabbing' : ''} ${
                            isDragging ? 'opacity-40 bg-amber-50/50 dark:bg-amber-900/10' : ''
                          } ${isDragOver ? 'border-t-2 border-t-blue-500 bg-blue-50/30 dark:bg-blue-900/10' : ''}`}
                        >
                          <td className="px-4 py-3 text-center text-slate-500 dark:text-slate-400 font-mono font-medium">
                            {isReorderMode ? (
                              <div className="flex items-center justify-center gap-1.5">
                                <FiMove className="text-slate-400 shrink-0" title="Drag to reorder" />
                                <input
                                  key={`${brandId}-${index}`}
                                  type="number"
                                  min={1}
                                  max={reorderList.length}
                                  defaultValue={index + 1}
                                  disabled={isSavingOrder}
                                  onBlur={(e) => {
                                    const parsed = parseInt(e.target.value, 10);
                                    if (!Number.isNaN(parsed)) {
                                      const clamped = Math.max(1, Math.min(reorderList.length, parsed)) - 1;
                                      if (clamped !== index) {
                                        moveBrandInOrder(index, clamped);
                                      }
                                    } else {
                                      e.target.value = String(index + 1);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  className="w-11 px-1 py-0.5 text-center text-xs font-bold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                  title="Type position number and press Enter"
                                />
                                <div className="flex flex-col">
                                  <button
                                    type="button"
                                    onClick={() => moveBrandInOrder(index, index - 1)}
                                    disabled={index === 0 || isSavingOrder}
                                    className="p-0.5 text-slate-400 hover:text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    title="Move up"
                                  >
                                    <FiArrowUp size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveBrandInOrder(index, index + 1)}
                                    disabled={index === reorderList.length - 1 || isSavingOrder}
                                    className="p-0.5 text-slate-400 hover:text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    title="Move down"
                                  >
                                    <FiArrowDown size={12} />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              indexOfFirstItem + index + 1
                            )}
                          </td>

                          <td className="px-5 py-3">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-slate-900 dark:text-white">
                                  {brand.name}
                                </span>
                                {brand.code && (
                                  <span className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                                    {brand.code}
                                  </span>
                                )}
                              </div>
                              {brand.description && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs" title={brand.description}>
                                  {brand.description}
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                                <span>{brandId}</span>
                                {brandId && <CopyButton text={brandId} />}
                              </div>
                            </div>
                          </td>

                          {/* <td className="px-4 py-3 text-center">
                            <span className="inline-flex items-center justify-center min-w-7 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 font-mono font-bold text-slate-700 dark:text-slate-200">
                              {typeof brand.displayOrder === 'number' ? brand.displayOrder : '—'}
                            </span>
                          </td> */}

                          <td className="px-4 py-3 text-center">
                            <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-700 dark:text-slate-200 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200/60 dark:border-white/10">
                              <FiLayers className="text-blue-500 text-[11px]" />
                              <span>{brand.productCount ?? 0}</span>
                            </span>
                          </td>

                          <td className="px-4 py-3 text-center">
                            {isAdmin ? (
                              <button
                                type="button"
                                disabled={actionLoadingId === brandId || isSavingOrder}
                                onClick={() =>
                                  isReorderMode
                                    ? handleToggleReorderItemActive(brandId)
                                    : handleQuickStatusToggle(brand)
                                }
                                title={
                                  isReorderMode
                                    ? 'Toggle active status for reorder'
                                    : 'Click to toggle active status'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                                  brand.isActive !== false
                                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                                    : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/20 hover:bg-rose-100 dark:hover:bg-rose-500/20'
                                }`}
                              >
                                {actionLoadingId === brandId ? (
                                  <FiLoader className="w-2.5 h-2.5 animate-spin" />
                                ) : (
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      brand.isActive !== false ? 'bg-emerald-500' : 'bg-rose-500'
                                    }`}
                                  />
                                )}
                                <span>{brand.isActive !== false ? 'ACTIVE' : 'INACTIVE'}</span>
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                  brand.isActive !== false
                                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20'
                                    : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/20'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    brand.isActive !== false ? 'bg-emerald-500' : 'bg-rose-500'
                                  }`}
                                />
                                <span>{brand.isActive !== false ? 'ACTIVE' : 'INACTIVE'}</span>
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-[11px] text-slate-500 dark:text-slate-400">
                            <div>
                              <span className="font-semibold text-slate-700 dark:text-slate-300">Created:</span>{' '}
                              {formatDateTimeDDMMYYYY(brand.createdAt)}
                            </div>
                            {brand.updatedAt && brand.updatedAt !== brand.createdAt && (
                              <div className="text-[10px] text-slate-400">
                                <span className="font-semibold">Updated:</span>{' '}
                                {formatDateTimeDDMMYYYY(brand.updatedAt)}
                              </div>
                            )}
                          </td>

                          {isAdmin && (
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isReorderMode || isSavingOrder}
                                  onClick={() => handleEdit(brand)}
                                  className={`p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                    isRowEditing
                                      ? 'bg-blue-600 text-white'
                                      : 'text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10'
                                  }`}
                                  title="Edit Brand"
                                >
                                  <FiEdit2 className="text-sm" />
                                </button>

                                <button
                                  type="button"
                                  disabled={actionLoadingId === brandId || isReorderMode || isSavingOrder}
                                  onClick={() => {
                                    setBrandToDelete(brand);
                                    setTypedConfirmName('');
                                    setDeleteConfirmOpen(true);
                                  }}
                                  className="p-1.5 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  title="Delete Brand"
                                >
                                  {actionLoadingId === brandId ? (
                                    <FiLoader className="text-sm animate-spin text-rose-500" />
                                  ) : (
                                    <FiTrash2 className="text-sm" />
                                  )}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} className="px-6 py-14 text-center text-slate-500 dark:text-slate-400">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mx-auto mb-3 text-slate-400">
                          <FiTag className="text-xl" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800 dark:text-white">No brands found</p>
                        <p className="text-xs text-slate-400 mt-1">
                          {searchTerm || statusFilter !== 'all'
                            ? 'No brands match your filter criteria. Try clearing your search.'
                            : 'No brands have been returned by the server yet.'}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {!loading && !isReorderMode && filteredBrands.length > 0 && (
              <div className="p-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row justify-between items-center gap-3 bg-slate-50/50 dark:bg-white/[0.01]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Showing <strong className="text-slate-800 dark:text-white">{indexOfFirstItem + 1}</strong> to{' '}
                  <strong className="text-slate-800 dark:text-white">
                    {Math.min(indexOfLastItem, filteredBrands.length)}
                  </strong>{' '}
                  of <strong className="text-slate-800 dark:text-white">{filteredBrands.length}</strong> brands
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`min-w-8 h-8 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        currentPage === pageNum
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmOpen && brandToDelete && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 dark:bg-slate-950/50 backdrop-blur-lg animate-fade-in"
            onClick={() => {
              setDeleteConfirmOpen(false);
              setBrandToDelete(null);
              setTypedConfirmName('');
            }}
          />
          <div className="relative bg-white/40 dark:bg-slate-950/25 border border-red-200/80 dark:border-red-500/20 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-gradient-to-r from-rose-600/60 via-red-600/50 to-rose-700/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-600 text-white shadow-md shadow-rose-500/20 shrink-0">
                  <FiTrash2 size={20} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    Confirm Brand Deletion
                  </h3>
                  <p className="text-[11px] text-rose-100 dark:text-rose-200 mt-0.5 font-mono">
                    DELETE /brands/{brandToDelete.code || getBrandId(brandToDelete)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                  setBrandToDelete(null);
                  setTypedConfirmName('');
                }}
                className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                This action will permanently delete{' '}
                <strong className="text-slate-900 dark:text-white">"{brandToDelete.name}"</strong>
                {brandToDelete.code && (
                  <>
                    {' '}(<span className="font-mono text-blue-600 dark:text-blue-400 font-bold">{brandToDelete.code}</span>)
                  </>
                )}
                . To confirm, please type the brand name below:
              </p>

              <input
                type="text"
                placeholder={`Type "${brandToDelete.name}" to confirm`}
                value={typedConfirmName}
                onChange={(e) => setTypedConfirmName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/30 text-sm font-medium placeholder-slate-400"
              />

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmOpen(false);
                    setBrandToDelete(null);
                    setTypedConfirmName('');
                  }}
                  className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-sm transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={typedConfirmName !== brandToDelete.name || actionLoadingId === getBrandId(brandToDelete)}
                  onClick={() => {
                    const targetId = getBrandId(brandToDelete);
                    setDeleteConfirmOpen(false);
                    setBrandToDelete(null);
                    setTypedConfirmName('');
                    handleDeleteBrand(targetId);
                  }}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-sm transition-all shadow-lg shadow-rose-600/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  {actionLoadingId === getBrandId(brandToDelete) ? (
                    <FiLoader className="animate-spin text-base" />
                  ) : (
                    <FiTrash2 className="text-base" />
                  )}
                  <span>Delete Brand</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Brands;
