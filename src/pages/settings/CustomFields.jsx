import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  FiSliders,
  FiPlus,
  FiSearch,
  FiRefreshCw,
  FiEdit2,
  FiTrash2,
  FiArrowUp,
  FiArrowDown,
  FiSave,
  FiX,
  FiCheck,
  FiLoader,
  FiAlertCircle,
  FiList,
  FiSmartphone,
  FiFileText,
  FiChevronDown,
  FiChevronUp
} from 'react-icons/fi';
import {
  getCustomFieldsApi,
  getCustomFieldsSchemaApi,
  createCustomFieldApi,
  updateCustomFieldApi,
  deleteCustomFieldApi,
  reorderCustomFieldsApi
} from '@/api/axios';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmationContext';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';

const DEFAULT_ENTITY_TYPES = [
  'PRODUCT',
  'FIRM',
  'COMPANY',
  'USER',
  'PURCHASE_ORDER',
  'CATEGORY',
  'BRAND'
];

const DEFAULT_FIELD_TYPES = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'BOOLEAN',
  'SELECT',
  'MULTI_SELECT',
  'DATE',
  'EMAIL',
  'PHONE',
  'URL'
];

const formatLabel = (str) =>
  String(str || '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

const toFieldKey = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');

const FIELD_TYPE_BADGE = {
  TEXT: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  TEXTAREA: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20',
  NUMBER: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  BOOLEAN: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20',
  SELECT: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  MULTI_SELECT: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20',
  DATE: 'bg-pink-500/10 text-pink-700 dark:text-pink-400 border-pink-500/20',
  EMAIL: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20',
  PHONE: 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/20',
  URL: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/20'
};

const createEmptyForm = (entityType = 'PRODUCT') => ({
  entityType,
  fieldKey: '',
  label: '',
  fieldType: 'TEXT',
  placeholder: '',
  defaultValue: '',
  options: [{ label: '', value: '' }],
  validation: {
    min: '',
    max: '',
    minLength: '',
    maxLength: '',
    pattern: ''
  },
  isRequired: false,
  showInList: true,
  showInForm: true,
  showInMobile: false,
  isSearchable: false
});

const extractList = (response) => {
  const body = response?.data || {};
  const data = body.data ?? body;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.fields)) return data.fields;
  return [];
};

export default function CustomFields() {
  const { toast } = useToast();
  const { confirm } = useConfirm();

  const [entityTypes, setEntityTypes] = useState(DEFAULT_ENTITY_TYPES);
  const [fieldTypes, setFieldTypes] = useState(DEFAULT_FIELD_TYPES);
  const [activeEntity, setActiveEntity] = useState('PRODUCT');

  const [allFields, setAllFields] = useState([]);
  const [orderedEntityFields, setOrderedEntityFields] = useState([]);
  const [hasOrderChanges, setHasOrderChanges] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingField, setEditingField] = useState(null);
  const [formData, setFormData] = useState(() => createEmptyForm('PRODUCT'));
  const [showValidation, setShowValidation] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deletingId, setDeletingId] = useState(null);

  const fetchSchemaAndFields = useCallback(
    async (entityType, { silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const [allRes, schemaRes] = await Promise.all([
          getCustomFieldsApi().catch(() => null),
          getCustomFieldsSchemaApi(entityType).catch(() => null)
        ]);

        const allList = allRes ? extractList(allRes) : [];
        if (allRes) setAllFields(allList);

        const schemaData = schemaRes?.data?.data || schemaRes?.data || {};
        if (Array.isArray(schemaData.supportedEntityTypes) && schemaData.supportedEntityTypes.length > 0) {
          setEntityTypes(schemaData.supportedEntityTypes);
        }
        if (Array.isArray(schemaData.supportedFieldTypes) && schemaData.supportedFieldTypes.length > 0) {
          setFieldTypes(schemaData.supportedFieldTypes);
        }

        const schemaFields = Array.isArray(schemaData.fields)
          ? schemaData.fields
          : allList.filter((f) => String(f.entityType || '').toUpperCase() === entityType);

        const sorted = [...schemaFields].sort((a, b) => {
          const oa = Number(a.sortOrder ?? a.order ?? 0);
          const ob = Number(b.sortOrder ?? b.order ?? 0);
          return oa - ob;
        });

        setOrderedEntityFields(sorted);
        setHasOrderChanges(false);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load custom fields');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    fetchSchemaAndFields(activeEntity);
  }, [activeEntity, fetchSchemaAndFields]);

  const entityCounts = useMemo(() => {
    const map = {};
    entityTypes.forEach((et) => {
      map[et] = 0;
    });
    allFields.forEach((f) => {
      const et = String(f.entityType || '').toUpperCase();
      map[et] = (map[et] || 0) + 1;
    });
    // Ensure active entity reflects live schema count
    map[activeEntity] = orderedEntityFields.length;
    return map;
  }, [entityTypes, allFields, activeEntity, orderedEntityFields.length]);

  const visibleFields = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orderedEntityFields;
    return orderedEntityFields.filter((f) => {
      return (
        String(f.label || '').toLowerCase().includes(q) ||
        String(f.fieldKey || '').toLowerCase().includes(q) ||
        String(f.fieldType || '').toLowerCase().includes(q) ||
        String(f.placeholder || '').toLowerCase().includes(q)
      );
    });
  }, [orderedEntityFields, searchQuery]);

  const moveField = (index, direction) => {
    if (searchQuery.trim()) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedEntityFields.length) return;
    setOrderedEntityFields((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
    setHasOrderChanges(true);
  };

  const handleSaveOrder = async () => {
    const orderedIds = orderedEntityFields.map((f) => f._id || f.id).filter(Boolean);
    if (orderedIds.length === 0) return;
    setSavingOrder(true);
    try {
      await reorderCustomFieldsApi(activeEntity, orderedIds);
      toast.success(`Field order saved for ${formatLabel(activeEntity)}`);
      setHasOrderChanges(false);
      await fetchSchemaAndFields(activeEntity, { silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reorder custom fields');
    } finally {
      setSavingOrder(false);
    }
  };

  const openCreateModal = () => {
    setEditingField(null);
    setFormData(createEmptyForm(activeEntity));
    setShowValidation(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (field) => {
    setEditingField(field);
    const v = field.validation || {};
    const hasValidation =
      v.min !== undefined ||
      v.max !== undefined ||
      v.minLength !== undefined ||
      v.maxLength !== undefined ||
      Boolean(v.pattern);

    setFormData({
      entityType: field.entityType || activeEntity,
      fieldKey: field.fieldKey || '',
      label: field.label || '',
      fieldType: field.fieldType || 'TEXT',
      placeholder: field.placeholder || '',
      defaultValue:
        field.defaultValue === undefined || field.defaultValue === null
          ? ''
          : String(field.defaultValue),
      options:
        Array.isArray(field.options) && field.options.length > 0
          ? field.options.map((opt) => ({
              label: opt.label ?? String(opt.value ?? ''),
              value: opt.value ?? String(opt.label ?? '')
            }))
          : [{ label: '', value: '' }],
      validation: {
        min: v.min !== undefined && v.min !== null ? String(v.min) : '',
        max: v.max !== undefined && v.max !== null ? String(v.max) : '',
        minLength: v.minLength !== undefined && v.minLength !== null ? String(v.minLength) : '',
        maxLength: v.maxLength !== undefined && v.maxLength !== null ? String(v.maxLength) : '',
        pattern: v.pattern || ''
      },
      isRequired: Boolean(field.isRequired),
      showInList: field.showInList !== false,
      showInForm: field.showInForm !== false,
      showInMobile: Boolean(field.showInMobile),
      isSearchable: Boolean(field.isSearchable)
    });
    setShowValidation(hasValidation);
    setFormError('');
    setModalOpen(true);
  };

  const handleOptionChange = (idx, key, val) => {
    setFormData((prev) => {
      const next = prev.options.map((opt, i) => (i === idx ? { ...opt, [key]: val } : opt));
      return { ...prev, options: next };
    });
  };

  const addOptionRow = () => {
    setFormData((prev) => ({
      ...prev,
      options: [...prev.options, { label: '', value: '' }]
    }));
  };

  const removeOptionRow = (idx) => {
    setFormData((prev) => ({
      ...prev,
      options:
        prev.options.length <= 1
          ? [{ label: '', value: '' }]
          : prev.options.filter((_, i) => i !== idx)
    }));
  };

  const buildPayload = () => {
    const isSelectType =
      formData.fieldType === 'SELECT' || formData.fieldType === 'MULTI_SELECT';
    const cleanedOptions = isSelectType
      ? formData.options
          .map((o) => ({
            label: String(o.label || '').trim(),
            value: String(o.value || o.label || '').trim()
          }))
          .filter((o) => o.label || o.value)
      : undefined;

    const validation = {};
    if (formData.validation.min !== '') validation.min = Number(formData.validation.min);
    if (formData.validation.max !== '') validation.max = Number(formData.validation.max);
    if (formData.validation.minLength !== '') {
      validation.minLength = Number(formData.validation.minLength);
    }
    if (formData.validation.maxLength !== '') {
      validation.maxLength = Number(formData.validation.maxLength);
    }
    if (formData.validation.pattern.trim()) {
      validation.pattern = formData.validation.pattern.trim();
    }

    let parsedDefault = formData.defaultValue;
    if (parsedDefault === '') {
      parsedDefault = undefined;
    } else if (formData.fieldType === 'NUMBER') {
      const num = Number(parsedDefault);
      parsedDefault = Number.isNaN(num) ? parsedDefault : num;
    } else if (formData.fieldType === 'BOOLEAN') {
      parsedDefault = parsedDefault === 'true' || parsedDefault === true;
    }

    const payload = {
      entityType: formData.entityType,
      fieldKey: toFieldKey(formData.fieldKey || formData.label),
      label: formData.label.trim(),
      fieldType: formData.fieldType,
      placeholder: formData.placeholder.trim(),
      isRequired: Boolean(formData.isRequired),
      showInList: Boolean(formData.showInList),
      showInForm: Boolean(formData.showInForm),
      showInMobile: Boolean(formData.showInMobile),
      isSearchable: Boolean(formData.isSearchable)
    };

    if (parsedDefault !== undefined) payload.defaultValue = parsedDefault;
    if (cleanedOptions && cleanedOptions.length > 0) payload.options = cleanedOptions;
    if (Object.keys(validation).length > 0) payload.validation = validation;

    return payload;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.label.trim()) {
      setFormError('Field label is required.');
      return;
    }
    const fieldKey = toFieldKey(formData.fieldKey || formData.label);
    if (!fieldKey) {
      setFormError('Field key is required.');
      return;
    }
    if (
      (formData.fieldType === 'SELECT' || formData.fieldType === 'MULTI_SELECT') &&
      !formData.options.some((o) => o.label.trim() || o.value.trim())
    ) {
      setFormError('Add at least one option for Select / Multi-Select fields.');
      return;
    }

    const payload = buildPayload();
    setSaving(true);
    try {
      if (editingField) {
        await updateCustomFieldApi(editingField._id || editingField.id, payload);
        toast.success(`Custom field "${payload.label}" updated`);
      } else {
        await createCustomFieldApi(payload);
        toast.success(`Custom field "${payload.label}" created`);
      }
      setModalOpen(false);
      await fetchSchemaAndFields(activeEntity, { silent: true });
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save custom field.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (field) => {
    const ok = await confirm(
      `Delete custom field "${field.label || field.fieldKey}" from ${formatLabel(field.entityType || activeEntity)}?`
    );
    if (!ok) return;
    const id = field._id || field.id;
    setDeletingId(id);
    try {
      await deleteCustomFieldApi(id);
      toast.success(`Custom field "${field.label || field.fieldKey}" deleted`);
      await fetchSchemaAndFields(activeEntity, { silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete custom field');
    } finally {
      setDeletingId(null);
    }
  };

  const isSelectType =
    formData.fieldType === 'SELECT' || formData.fieldType === 'MULTI_SELECT';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Custom Fields"
        icon={FiSliders}
        badgeText={`${orderedEntityFields.length} in ${formatLabel(activeEntity)}`}
        description="Define dynamic fields, validation rules, visibility toggles, and display order for each entity."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {hasOrderChanges && (
              <button
                type="button"
                onClick={handleSaveOrder}
                disabled={savingOrder}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingOrder ? (
                  <FiLoader className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FiSave className="w-3.5 h-3.5" />
                )}
                Save Order
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchSchemaAndFields(activeEntity, { silent: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
            >
              <FiPlus className="w-4 h-4" />
              Add Field
            </button>
          </div>
        }
      />

      {/* Entity Type Tabs */}
      <SegmentedTabs
        tabs={entityTypes.map((et) => ({
          id: et,
          label: formatLabel(et),
          count: entityCounts[et] ?? 0
        }))}
        activeTab={activeEntity}
        onChange={(et) => {
          setActiveEntity(et);
          setSearchQuery('');
          setHasOrderChanges(false);
        }}
      />

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${formatLabel(activeEntity)} fields...`}
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
        {hasOrderChanges && (
          <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
            Unsaved order changes — click &ldquo;Save Order&rdquo; to apply.
          </p>
        )}
      </div>

      {/* Fields List */}
      {loading ? (
        <div className="flex items-center justify-center py-20 gap-2 text-slate-400">
          <FiLoader className="w-5 h-5 animate-spin text-blue-500" />
          <span className="text-sm font-medium">Loading custom fields...</span>
        </div>
      ) : visibleFields.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60">
          <FiSliders className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
            No custom fields for {formatLabel(activeEntity)}
          </h3>
          <p className="text-xs text-slate-400 mt-1 mb-4">
            Create your first dynamic field to extend {formatLabel(activeEntity)} forms and tables.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
          >
            <FiPlus className="w-4 h-4" />
            Add First Field
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleFields.map((field, idx) => {
            const id = field._id || field.id;
            const badgeClass =
              FIELD_TYPE_BADGE[field.fieldType] ||
              'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20';
            const canReorder = !searchQuery.trim() && orderedEntityFields.length > 1;

            return (
              <div
                key={id || `${field.fieldKey}-${idx}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/75 backdrop-blur-sm shadow-sm hover:shadow-md transition-all"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {/* Order Controls */}
                  <div className="flex flex-col items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveField(idx, -1)}
                      disabled={!canReorder || idx === 0}
                      title="Move up"
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <FiArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-mono font-bold text-slate-400 leading-none">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => moveField(idx, 1)}
                      disabled={!canReorder || idx === visibleFields.length - 1}
                      title="Move down"
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <FiArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {field.label || field.fieldKey}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${badgeClass}`}
                      >
                        {field.fieldType}
                      </span>
                      {field.isRequired && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">
                          Required
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                      <span className="font-mono">{field.fieldKey}</span>
                      {field.placeholder && (
                        <span>Placeholder: &ldquo;{field.placeholder}&rdquo;</span>
                      )}
                      {field.defaultValue !== undefined && field.defaultValue !== '' && (
                        <span>Default: {String(field.defaultValue)}</span>
                      )}
                    </div>

                    {/* Visibility Flags */}
                    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                      {field.showInList && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          <FiList className="w-2.5 h-2.5" />
                          List
                        </span>
                      )}
                      {field.showInForm && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          <FiFileText className="w-2.5 h-2.5" />
                          Form
                        </span>
                      )}
                      {field.showInMobile && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-500/10 text-blue-700 dark:text-blue-400">
                          <FiSmartphone className="w-2.5 h-2.5" />
                          Mobile
                        </span>
                      )}
                      {field.isSearchable && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                          <FiSearch className="w-2.5 h-2.5" />
                          Searchable
                        </span>
                      )}
                      {Array.isArray(field.options) && field.options.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400">
                          {field.options.length} options
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => openEditModal(field)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-700 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 transition-colors cursor-pointer"
                  >
                    <FiEdit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(field)}
                    disabled={deletingId === id}
                    className="inline-flex items-center justify-center p-2 rounded-xl text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-40"
                    title="Delete field"
                  >
                    {deletingId === id ? (
                      <FiLoader className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FiTrash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] dark:bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => !saving && setModalOpen(false)}
          >
            <form
              onSubmit={handleSubmit}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col backdrop-blur-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/40 dark:bg-slate-900/50 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-blue-600/85 via-indigo-600/75 to-purple-600/80 backdrop-blur-md">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-2xl bg-white/20 text-white shadow-md shrink-0">
                    <FiSliders size={20} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-white truncate">
                      {editingField ? `Edit Field: ${editingField.label}` : 'Add Custom Field'}
                    </h2>
                    <p className="text-[11px] text-blue-100 mt-0.5 truncate">
                      Configure field schema, options, validation, and visibility.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <FiX size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {formError && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-400 text-xs font-medium">
                    <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Entity Type *
                    </label>
                    <select
                      value={formData.entityType}
                      disabled={Boolean(editingField)}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, entityType: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-60"
                    >
                      {entityTypes.map((et) => (
                        <option key={et} value={et}>
                          {formatLabel(et)} ({et})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Field Type *
                    </label>
                    <select
                      value={formData.fieldType}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, fieldType: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    >
                      {fieldTypes.map((ft) => (
                        <option key={ft} value={ft}>
                          {ft}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Label *
                    </label>
                    <input
                      type="text"
                      value={formData.label}
                      onChange={(e) => {
                        const label = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          label,
                          fieldKey: editingField ? prev.fieldKey : toFieldKey(label)
                        }));
                      }}
                      placeholder="e.g. GST Rate (%)"
                      required
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Field Key *
                    </label>
                    <input
                      type="text"
                      value={formData.fieldKey}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, fieldKey: toFieldKey(e.target.value) }))
                      }
                      disabled={Boolean(editingField)}
                      placeholder="e.g. gst_rate"
                      required
                      className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Placeholder
                    </label>
                    <input
                      type="text"
                      value={formData.placeholder}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, placeholder: e.target.value }))
                      }
                      placeholder="e.g. 18"
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Default Value
                    </label>
                    {formData.fieldType === 'BOOLEAN' ? (
                      <select
                        value={formData.defaultValue}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, defaultValue: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      >
                        <option value="">None</option>
                        <option value="true">True</option>
                        <option value="false">False</option>
                      </select>
                    ) : (
                      <input
                        type={formData.fieldType === 'NUMBER' ? 'number' : 'text'}
                        value={formData.defaultValue}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, defaultValue: e.target.value }))
                        }
                        placeholder="Optional default"
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    )}
                  </div>
                </div>

                {/* Options Editor for SELECT / MULTI_SELECT */}
                {isSelectType && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Dropdown Options
                      </span>
                      <button
                        type="button"
                        onClick={addOptionRow}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 cursor-pointer"
                      >
                        <FiPlus className="w-3 h-3" />
                        Add Option
                      </button>
                    </div>
                    <div className="space-y-2">
                      {formData.options.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) => handleOptionChange(idx, 'label', e.target.value)}
                            placeholder="Label (e.g. 18%)"
                            className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            value={opt.value}
                            onChange={(e) => handleOptionChange(idx, 'value', e.target.value)}
                            placeholder="Value (e.g. 18)"
                            className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => removeOptionRow(idx)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title="Remove option"
                          >
                            <FiTrash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Visibility & Behavior Toggles */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
                  {[
                    { key: 'isRequired', label: 'Required' },
                    { key: 'showInList', label: 'Show in List' },
                    { key: 'showInForm', label: 'Show in Form' },
                    { key: 'showInMobile', label: 'Show in Mobile' },
                    { key: 'isSearchable', label: 'Searchable' }
                  ].map((flag) => (
                    <label
                      key={flag.key}
                      className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(formData[flag.key])}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, [flag.key]: e.target.checked }))
                        }
                        className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500"
                      />
                      {flag.label}
                    </label>
                  ))}
                </div>

                {/* Collapsible Validation Rules */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowValidation((prev) => !prev)}
                    className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span>Validation Rules (Optional)</span>
                    {showValidation ? (
                      <FiChevronUp className="w-4 h-4" />
                    ) : (
                      <FiChevronDown className="w-4 h-4" />
                    )}
                  </button>
                  {showValidation && (
                    <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white dark:bg-slate-900/60">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Min
                        </label>
                        <input
                          type="number"
                          value={formData.validation.min}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              validation: { ...prev.validation, min: e.target.value }
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Max
                        </label>
                        <input
                          type="number"
                          value={formData.validation.max}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              validation: { ...prev.validation, max: e.target.value }
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Min Length
                        </label>
                        <input
                          type="number"
                          value={formData.validation.minLength}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              validation: { ...prev.validation, minLength: e.target.value }
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Max Length
                        </label>
                        <input
                          type="number"
                          value={formData.validation.maxLength}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              validation: { ...prev.validation, maxLength: e.target.value }
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-4">
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Regex Pattern
                        </label>
                        <input
                          type="text"
                          value={formData.validation.pattern}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              validation: { ...prev.validation, pattern: e.target.value }
                            }))
                          }
                          placeholder="e.g. ^[0-9]{1,2}$"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <FiLoader className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FiCheck className="w-3.5 h-3.5" />
                  )}
                  {editingField ? 'Save Changes' : 'Create Field'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
