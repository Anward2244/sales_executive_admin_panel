import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  FiMessageCircle,
  FiSearch,
  FiRefreshCw,
  FiSend,
  FiPaperclip,
  FiTag,
  FiImage,
  FiX,
  FiArrowLeft,
  FiExternalLink,
  FiLoader,
  FiShield,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiUsers,
  FiArrowRight,
  FiRepeat,
  FiCheckCircle
} from 'react-icons/fi';
import {
  getInternalChatContactsApi,
  getInternalChatConversationsApi,
  getInternalChatUnreadSummaryApi,
  getInternalChatMessagesByUserApi,
  sendInternalChatMessageToUserApi,
  getInternalChatMessagesByConversationApi,
  replyInternalChatConversationApi,
  getInternalChatAccessRulesApi,
  createInternalChatAccessRuleApi,
  updateInternalChatAccessRuleApi,
  deleteInternalChatAccessRuleApi,
  getRolesApi,
  getUsersApi
} from '@/api/axios';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConfirm } from '@/context/ConfirmationContext';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import { getImageUrl } from '@/utils/imageUtils';

const RULE_TYPE_OPTIONS = [
  { value: 'ROLE_TO_ROLE', label: 'Role ↔ Role' },
  { value: 'ROLE_TO_USER', label: 'Role ↔ User' },
  { value: 'USER_TO_ROLE', label: 'User ↔ Role' },
  { value: 'USER_TO_USER', label: 'User ↔ User' }
];

const FALLBACK_ROLES = [
  'ADMIN',
  'PROCUREMENT_TEAM',
  'ACCOUNTS_TEAM',
  'BILLING_TEAM',
  'CHENNAI_BILLING_TEAM',
  'WAREHOUSE_TEAM',
  'SALES_EXECUTIVE'
];

const formatRoleLabel = (role) =>
  String(role || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const getContactName = (c) => {
  if (!c) return 'Teammate';
  return c.fullName || [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || c.email || 'Teammate';
};

const getInitials = (c) => {
  const name = getContactName(c);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
};

const formatRelative = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const diffMins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h`;
  return formatDateTimeDDMMYYYY(dateInput).split(',')[0];
};

const ContactAvatar = ({ contact, size = 'md' }) => {
  const [imgErr, setImgErr] = useState(false);
  const src = contact?.profileImage || contact?.avatar;
  const cls = size === 'lg' ? 'w-11 h-11 text-sm' : 'w-10 h-10 text-xs';
  if (src && !imgErr) {
    return (
      <img
        src={getImageUrl(src, { width: 128, quality: 75 })}
        alt={getContactName(contact)}
        onError={() => setImgErr(true)}
        className={`${cls} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${cls} rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 font-bold flex items-center justify-center shrink-0`}
    >
      {getInitials(contact)}
    </div>
  );
};

const getInitialRuleForm = () => ({
  ruleType: 'ROLE_TO_ROLE',
  sourceRole: 'BILLING_TEAM',
  sourceUserId: '',
  targetRole: 'PROCUREMENT_TEAM',
  targetUserId: '',
  bidirectional: true,
  allowAttachments: true,
  notes: ''
});

export default function InternalChat() {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const confirm = useConfirm();

  const currentUserId = user?._id || user?.id || '';
  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';
  const canManageRules = isAdmin || hasPermission('MANAGE_INTERNAL_CHAT_ACCESS');

  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'rules'
  const [sidebarMode, setSidebarMode] = useState('contacts'); // 'contacts' | 'conversations'

  // Chat state
  const [contacts, setContacts] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [unreadSummary, setUnreadSummary] = useState({ unreadCount: 0, unreadConversations: 0 });
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedContact, setSelectedContact] = useState(null);
  const [selectedConversationId, setSelectedConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Composer state
  const [text, setText] = useState('');
  const [showAttach, setShowAttach] = useState(false);
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentType, setAttachmentType] = useState('image');
  const [showOrderTag, setShowOrderTag] = useState(false);
  const [relatedOrderNumber, setRelatedOrderNumber] = useState('');
  const [relatedOrderId, setRelatedOrderId] = useState('');
  const [sending, setSending] = useState(false);

  // Access rules state
  const [rules, setRules] = useState([]);
  const [loadingRules, setLoadingRules] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [ruleForm, setRuleForm] = useState(getInitialRuleForm());
  const [ruleSaving, setRuleSaving] = useState(false);

  const [roles, setRoles] = useState([]);
  const [allUsers, setAllUsers] = useState([]);

  const messagesEndRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  const fetchChatData = useCallback(async (silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const [contactsRes, convsRes, summaryRes] = await Promise.all([
        getInternalChatContactsApi().catch(() => null),
        getInternalChatConversationsApi().catch(() => null),
        getInternalChatUnreadSummaryApi().catch(() => null)
      ]);
      const cList = contactsRes?.data?.data || contactsRes?.data;
      setContacts(Array.isArray(cList) ? cList : []);

      const convBody = convsRes?.data?.data || convsRes?.data || {};
      setConversations(Array.isArray(convBody.conversations) ? convBody.conversations : (Array.isArray(convBody) ? convBody : []));

      const sBody = summaryRes?.data?.data || summaryRes?.data;
      if (sBody && typeof sBody === 'object') {
        setUnreadSummary({
          unreadCount: Number(sBody.unreadCount ?? convBody.totalUnread ?? 0),
          unreadConversations: Number(sBody.unreadConversations ?? 0)
        });
      }
    } catch (err) {
      console.error('Failed to load internal chat data:', err);
      toast.error(err.response?.data?.message || 'Failed to load internal chat.');
    } finally {
      setLoadingList(false);
    }
  }, [toast]);

  const fetchRules = useCallback(async () => {
    if (!canManageRules) return;
    setLoadingRules(true);
    try {
      const res = await getInternalChatAccessRulesApi();
      const data = res?.data?.data || res?.data;
      setRules(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load access rules:', err);
      toast.error(err.response?.data?.message || 'Failed to load access rules.');
    } finally {
      setLoadingRules(false);
    }
  }, [canManageRules, toast]);

  useEffect(() => {
    fetchChatData();
    if (canManageRules) {
      fetchRules();
      Promise.all([
        getRolesApi().catch(() => null),
        getUsersApi().catch(() => null)
      ]).then(([rRes, uRes]) => {
        const rList = rRes?.data?.data || rRes?.data;
        const uList = uRes?.data?.data || uRes?.data;
        if (Array.isArray(rList)) setRoles(rList);
        if (Array.isArray(uList)) setAllUsers(uList);
      });
    }
  }, [fetchChatData, fetchRules, canManageRules]);

  const roleDropdownOptions = useMemo(() => {
    const fromApi = roles
      .map((r) => (typeof r === 'string' ? r : (r.name || r.key || r.code || '')))
      .filter(Boolean);
    return Array.from(new Set([...fromApi, ...FALLBACK_ROLES])).map((r) => ({
      value: r,
      label: formatRoleLabel(r)
    }));
  }, [roles]);

  const userDropdownOptions = useMemo(
    () =>
      allUsers.map((u) => ({
        value: u._id || u.id,
        label: `${getContactName(u)}${u.role ? ` (${formatRoleLabel(u.role)})` : ''}`
      })),
    [allUsers]
  );

  const loadMessagesForContact = useCallback(async (contact, convIdOverride = null) => {
    const convId = convIdOverride || contact?.conversationId || null;
    setLoadingMessages(true);
    try {
      const res = convId
        ? await getInternalChatMessagesByConversationApi(convId)
        : await getInternalChatMessagesByUserApi(contact.userId);
      const body = res?.data?.data || res?.data || {};
      const list = Array.isArray(body)
        ? body
        : Array.isArray(body.messages)
          ? body.messages
          : Array.isArray(body.items)
            ? body.items
            : [];
      const resolvedConvId =
        body.conversationId ||
        body.conversation?._id ||
        convId ||
        null;
      setMessages(list);
      if (resolvedConvId) setSelectedConversationId(resolvedConvId);
      scrollToBottom();
    } catch (err) {
      console.error('Failed to load internal messages:', err);
      toast.error(err.response?.data?.message || 'Failed to load messages.');
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, [scrollToBottom, toast]);

  const handleSelectContact = (contact) => {
    setSelectedContact(contact);
    setSelectedConversationId(contact.conversationId || null);
    setMobileShowThread(true);
    loadMessagesForContact(contact);
  };

  const handleSelectConversation = (conv) => {
    const peer =
      conv.peer ||
      conv.otherUser ||
      (Array.isArray(conv.participants)
        ? conv.participants.find((p) => String(p._id || p.userId || p.id) !== String(currentUserId))
        : null) ||
      conv.user ||
      {};
    const normalizedContact = {
      userId: peer.userId || peer._id || peer.id || '',
      fullName: getContactName(peer),
      email: peer.email || '',
      role: peer.role || '',
      roleDisplayName: peer.roleDisplayName || formatRoleLabel(peer.role),
      profileImage: peer.profileImage || '',
      conversationId: conv._id || conv.id,
      allowAttachments: peer.allowAttachments !== false
    };
    setSelectedContact(normalizedContact);
    setSelectedConversationId(conv._id || conv.id);
    setMobileShowThread(true);
    loadMessagesForContact(normalizedContact, conv._id || conv.id);
  };

  const handleSend = async (e) => {
    if (e) e.preventDefault();
    if (!selectedContact) return;
    const trimmedText = text.trim();
    const trimmedUrl = attachmentUrl.trim();
    if (!trimmedText && !trimmedUrl) return;

    const payload = {
      ...(trimmedText ? { text: trimmedText } : {}),
      ...(trimmedUrl ? { attachmentUrl: trimmedUrl, attachmentType } : {}),
      ...(relatedOrderId.trim() ? { relatedOrderId: relatedOrderId.trim() } : {}),
      ...(relatedOrderNumber.trim() ? { relatedOrderNumber: relatedOrderNumber.trim().toUpperCase() } : {})
    };

    setSending(true);
    try {
      const res = selectedConversationId
        ? await replyInternalChatConversationApi(selectedConversationId, payload)
        : await sendInternalChatMessageToUserApi(selectedContact.userId, payload);
      const resData = res?.data?.data || res?.data || {};
      const newConvId =
        resData.conversationId ||
        resData.conversation?._id ||
        selectedConversationId;

      setText('');
      setAttachmentUrl('');
      setRelatedOrderNumber('');
      setRelatedOrderId('');
      setShowAttach(false);
      setShowOrderTag(false);

      if (newConvId) setSelectedConversationId(newConvId);
      await Promise.all([
        loadMessagesForContact(selectedContact, newConvId),
        fetchChatData(true)
      ]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      `${getContactName(c)} ${c.email || ''} ${c.roleDisplayName || ''} ${c.role || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [contacts, searchQuery]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const hay = JSON.stringify(conv.peer || conv.otherUser || conv.participants || conv.lastMessageText || '').toLowerCase();
      return hay.includes(q);
    });
  }, [conversations, searchQuery]);

  // Access Rule Modal Handlers
  const openCreateRule = () => {
    setEditingRule(null);
    setRuleForm(getInitialRuleForm());
    setRuleModalOpen(true);
  };

  const openEditRule = (rule) => {
    setEditingRule(rule);
    setRuleForm({
      ruleType: rule.ruleType || 'ROLE_TO_ROLE',
      sourceRole: rule.sourceRole || '',
      sourceUserId: typeof rule.sourceUserId === 'object' ? (rule.sourceUserId?._id || '') : (rule.sourceUserId || ''),
      targetRole: rule.targetRole || '',
      targetUserId: typeof rule.targetUserId === 'object' ? (rule.targetUserId?._id || '') : (rule.targetUserId || ''),
      bidirectional: rule.bidirectional !== false,
      allowAttachments: rule.allowAttachments !== false,
      notes: rule.notes || ''
    });
    setRuleModalOpen(true);
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    const isSourceUser = ruleForm.ruleType.startsWith('USER_');
    const isTargetUser = ruleForm.ruleType.endsWith('_USER');
    const payload = {
      ruleType: ruleForm.ruleType,
      ...(isSourceUser
        ? { sourceUserId: ruleForm.sourceUserId }
        : { sourceRole: ruleForm.sourceRole }),
      ...(isTargetUser
        ? { targetUserId: ruleForm.targetUserId }
        : { targetRole: ruleForm.targetRole }),
      bidirectional: Boolean(ruleForm.bidirectional),
      allowAttachments: Boolean(ruleForm.allowAttachments),
      ...(ruleForm.notes.trim() ? { notes: ruleForm.notes.trim() } : {})
    };
    setRuleSaving(true);
    try {
      if (editingRule) {
        await updateInternalChatAccessRuleApi(editingRule._id || editingRule.id, payload);
        toast.success('Access rule updated.');
      } else {
        await createInternalChatAccessRuleApi(payload);
        toast.success('Access rule created.');
      }
      setRuleModalOpen(false);
      await Promise.all([fetchRules(), fetchChatData(true)]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save access rule.');
    } finally {
      setRuleSaving(false);
    }
  };

  const handleDeleteRule = async (rule) => {
    const ok = await confirm('Delete this internal chat access rule?');
    if (!ok) return;
    try {
      await deleteInternalChatAccessRuleApi(rule._id || rule.id);
      toast.success('Access rule deleted.');
      await Promise.all([fetchRules(), fetchChatData(true)]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete access rule.');
    }
  };

  const isSourceUserRule = ruleForm.ruleType.startsWith('USER_');
  const isTargetUserRule = ruleForm.ruleType.endsWith('_USER');

  const isMessageMine = (msg) => {
    const sid = typeof msg.senderId === 'object' ? (msg.senderId?._id || msg.senderId?.id) : msg.senderId;
    return String(sid || '') === String(currentUserId);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Internal Chat"
        icon={FiMessageCircle}
        badgeText={unreadSummary.unreadCount > 0 ? `${unreadSummary.unreadCount} Unread` : `${contacts.length} Contacts`}
        description="Team-to-team internal messaging with order tagging, attachments, and who-can-chat access rules."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {canManageRules && (
              <SegmentedTabs
                tabs={[
                  {
                    id: 'chat',
                    label: 'Team Chat',
                    icon: <FiMessageCircle className="w-3.5 h-3.5" />,
                    count: unreadSummary.unreadCount > 0 ? unreadSummary.unreadCount : undefined
                  },
                  {
                    id: 'rules',
                    label: 'Access Rules',
                    icon: <FiShield className="w-3.5 h-3.5" />,
                    count: rules.length > 0 ? rules.length : undefined
                  }
                ]}
                activeTab={activeTab}
                onChange={setActiveTab}
              />
            )}
            <button
              type="button"
              onClick={() => (activeTab === 'chat' ? fetchChatData() : fetchRules())}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <FiRefreshCw className={`w-3.5 h-3.5 ${(loadingList || loadingRules) ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {activeTab === 'rules' && canManageRules && (
              <button
                type="button"
                onClick={openCreateRule}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer"
              >
                <FiPlus className="w-3.5 h-3.5" />
                <span>Add Rule</span>
              </button>
            )}
          </div>
        }
      />

      {activeTab === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm shadow-sm overflow-hidden min-h-[600px] h-[calc(100vh-220px)]">
          {/* Sidebar */}
          <div
            className={`lg:col-span-4 xl:col-span-3 border-r border-slate-200 dark:border-slate-700/80 flex flex-col min-h-0 ${
              mobileShowThread ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="p-3 border-b border-slate-200 dark:border-slate-700/80 space-y-2.5">
              <div className="relative">
                <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search teammate, role..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSidebarMode('contacts')}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    sidebarMode === 'contacts'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Contacts ({contacts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarMode('conversations')}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    sidebarMode === 'conversations'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Active ({conversations.length})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 custom-scrollbar">
              {loadingList ? (
                <div className="p-8 flex flex-col items-center gap-2 text-slate-400">
                  <FiLoader className="w-5 h-5 animate-spin text-indigo-500" />
                  <span className="text-xs">Loading contacts...</span>
                </div>
              ) : sidebarMode === 'contacts' ? (
                filteredContacts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    <FiUsers className="w-7 h-7 mx-auto mb-2 opacity-50" />
                    No eligible contacts found.
                  </div>
                ) : (
                  filteredContacts.map((c) => {
                    const isSelected = selectedContact?.userId === c.userId;
                    return (
                      <button
                        key={c.userId}
                        type="button"
                        onClick={() => handleSelectContact(c)}
                        className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50/90 dark:bg-indigo-500/10 border-l-2 border-l-indigo-600'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <ContactAvatar contact={c} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {getContactName(c)}
                            </p>
                            {c.lastMessageAt && (
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {formatRelative(c.lastMessageAt)}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {c.lastMessageText || c.email}
                          </p>
                          <div className="flex items-center justify-between gap-2 mt-1.5">
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate">
                              {c.roleDisplayName || formatRoleLabel(c.role)}
                            </span>
                            {Number(c.unreadCount) > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-indigo-600 text-white flex items-center justify-center">
                                {c.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )
              ) : filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  <FiMessageCircle className="w-7 h-7 mx-auto mb-2 opacity-50" />
                  No active conversations yet.
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const peer = conv.peer || conv.otherUser || conv.user || {};
                  const isSelected = selectedConversationId === (conv._id || conv.id);
                  return (
                    <button
                      key={conv._id || conv.id}
                      type="button"
                      onClick={() => handleSelectConversation(conv)}
                      className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/90 dark:bg-indigo-500/10 border-l-2 border-l-indigo-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <ContactAvatar contact={peer} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {getContactName(peer)}
                          </p>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatRelative(conv.lastMessageAt || conv.updatedAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {conv.lastMessageText || peer.email || ''}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Thread Pane */}
          <div
            className={`lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 ${
              mobileShowThread ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {!selectedContact ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
                  <FiMessageCircle className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Select a teammate to chat
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                  Coordinate directly with Billing, Procurement, Accounts, or Sales with optional SO/PO order tags.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <FiArrowLeft className="w-4 h-4" />
                    </button>
                    <ContactAvatar contact={selectedContact} size="lg" />
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                        {getContactName(selectedContact)}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {selectedContact.roleDisplayName || formatRoleLabel(selectedContact.role)}
                        {selectedContact.email ? ` • ${selectedContact.email}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/70 dark:bg-slate-950/40 custom-scrollbar">
                  {loadingMessages ? (
                    <div className="h-full flex items-center justify-center gap-2 text-slate-400">
                      <FiLoader className="w-5 h-5 animate-spin text-indigo-500" />
                      <span className="text-xs">Loading conversation...</span>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center">
                      <FiMessageCircle className="w-9 h-9 text-slate-300 dark:text-slate-600 mb-2" />
                      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No messages yet</p>
                      <p className="text-xs text-slate-400 mt-1">Start a conversation below.</p>
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const mine = isMessageMine(msg);
                      const msgText = msg.text || msg.message || msg.body || '';
                      const attUrl = msg.attachmentUrl || msg.attachment?.url || '';
                      const isImg = attUrl && (msg.attachmentType === 'image' || /\.(png|jpe?g|gif|webp)(\?.*)?$/i.test(attUrl));
                      return (
                        <div key={msg._id || msg.id || idx} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 shadow-sm border ${
                              mine
                                ? 'bg-indigo-600 text-white border-indigo-600 rounded-br-md'
                                : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 rounded-bl-md'
                            }`}
                          >
                            {msg.relatedOrderNumber && (
                              <button
                                type="button"
                                onClick={() =>
                                  msg.relatedOrderId
                                    ? navigate(`/purchase-orders?orderId=${encodeURIComponent(msg.relatedOrderId)}`)
                                    : navigate(`/purchase-orders?poNumber=${encodeURIComponent(msg.relatedOrderNumber)}`)
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold mb-1.5 cursor-pointer ${
                                  mine
                                    ? 'bg-white/20 text-white hover:bg-white/30'
                                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20'
                                }`}
                              >
                                <FiTag className="w-2.5 h-2.5" />
                                <span>{msg.relatedOrderNumber}</span>
                                <FiExternalLink className="w-2.5 h-2.5" />
                              </button>
                            )}
                            {isImg && (
                              <img
                                src={getImageUrl(attUrl, { isOriginal: true })}
                                alt="attachment"
                                className="max-h-60 rounded-xl mb-2 object-contain"
                              />
                            )}
                            {attUrl && !isImg && (
                              <a
                                href={getImageUrl(attUrl, { isOriginal: true })}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs underline mb-1.5"
                              >
                                <FiPaperclip className="w-3 h-3" /> Attachment
                              </a>
                            )}
                            {msgText && <p className="text-sm whitespace-pre-wrap break-words">{msgText}</p>}
                            {(msg.createdAt || msg.sentAt) && (
                              <p className={`text-[10px] mt-1 ${mine ? 'text-indigo-100/80 text-right' : 'text-slate-400'}`}>
                                {formatDateTimeDDMMYYYY(msg.createdAt || msg.sentAt)}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Composer */}
                <form
                  onSubmit={handleSend}
                  className="border-t border-slate-200 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90 p-3 sm:p-4 space-y-2.5"
                >
                  {showAttach && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <input
                        type="url"
                        value={attachmentUrl}
                        onChange={(e) => setAttachmentUrl(e.target.value)}
                        placeholder="https://.../screenshot.png"
                        className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                      <CustomDropdown
                        value={attachmentType}
                        onChange={setAttachmentType}
                        options={[
                          { value: 'image', label: 'Image' },
                          { value: 'file', label: 'File' }
                        ]}
                        containerClassName="w-full"
                        className="w-full py-1.5 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  )}

                  {showOrderTag && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-blue-50/60 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20">
                      <input
                        type="text"
                        value={relatedOrderNumber}
                        onChange={(e) => setRelatedOrderNumber(e.target.value)}
                        placeholder="Order Number (e.g. SO-2026-000131)"
                        className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                      <input
                        type="text"
                        value={relatedOrderId}
                        onChange={(e) => setRelatedOrderId(e.target.value)}
                        placeholder="Order ID (optional)"
                        className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                  )}

                  <div className="flex items-end gap-2">
                    {selectedContact.allowAttachments !== false && (
                      <button
                        type="button"
                        onClick={() => setShowAttach((v) => !v)}
                        title="Attach URL"
                        className={`p-2.5 rounded-xl border cursor-pointer shrink-0 ${
                          showAttach
                            ? 'bg-indigo-500/10 text-indigo-600 border-indigo-500/30'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <FiImage className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowOrderTag((v) => !v)}
                      title="Tag SO/PO Order"
                      className={`p-2.5 rounded-xl border cursor-pointer shrink-0 ${
                        showOrderTag || relatedOrderNumber
                          ? 'bg-blue-500/10 text-blue-600 border-blue-500/30'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <FiTag className="w-4 h-4" />
                    </button>
                    <textarea
                      rows={1}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="Write a message to teammate... (Enter to send)"
                      className="flex-1 resize-none min-h-[42px] max-h-32 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                    <button
                      type="submit"
                      disabled={sending || (!text.trim() && !attachmentUrl.trim())}
                      className="inline-flex items-center justify-center gap-1.5 px-4 h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {sending ? <FiLoader className="w-4 h-4 animate-spin" /> : <FiSend className="w-4 h-4" />}
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      ) : (
        /* ACCESS RULES TAB */
        <div className="bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-sm overflow-hidden">
          {loadingRules ? (
            <div className="p-14 flex flex-col items-center gap-2 text-slate-400">
              <FiLoader className="w-6 h-6 animate-spin text-indigo-500" />
              <span className="text-xs">Loading access rules...</span>
            </div>
          ) : rules.length === 0 ? (
            <div className="p-14 text-center">
              <FiShield className="w-9 h-9 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No access rules configured</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Create rules defining which roles or users can chat internally with one another.
              </p>
              <button
                type="button"
                onClick={openCreateRule}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                <FiPlus /> Create First Rule
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/5">
              {rules.map((rule) => {
                const srcLabel = rule.sourceRole
                  ? formatRoleLabel(rule.sourceRole)
                  : getContactName(rule.sourceUser || rule.sourceUserId);
                const tgtLabel = rule.targetRole
                  ? formatRoleLabel(rule.targetRole)
                  : getContactName(rule.targetUser || rule.targetUserId);
                return (
                  <div
                    key={rule._id || rule.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                          {srcLabel}
                        </span>
                        {rule.bidirectional ? (
                          <FiRepeat className="w-3.5 h-3.5 text-slate-400" title="Bidirectional" />
                        ) : (
                          <FiArrowRight className="w-3.5 h-3.5 text-slate-400" title="One-way" />
                        )}
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                          {tgtLabel}
                        </span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300">
                          {rule.ruleType}
                        </span>
                        {rule.allowAttachments && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <FiCheckCircle className="w-2.5 h-2.5" /> Attachments
                          </span>
                        )}
                      </div>
                      {rule.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{rule.notes}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditRule(rule)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FiEdit2 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(rule)}
                        className="p-2 rounded-xl border border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="Delete Rule"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT ACCESS RULE MODAL */}
      {ruleModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
          onClick={() => setRuleModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <FiShield />
                <span>{editingRule ? 'Edit Access Rule' : 'Create Access Rule'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRule} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Rule Type</label>
                <CustomDropdown
                  value={ruleForm.ruleType}
                  onChange={(val) => setRuleForm((p) => ({ ...p, ruleType: val }))}
                  options={RULE_TYPE_OPTIONS}
                  containerClassName="w-full"
                  className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isSourceUserRule ? 'Source User' : 'Source Role'}
                  </label>
                  <CustomDropdown
                    value={isSourceUserRule ? ruleForm.sourceUserId : ruleForm.sourceRole}
                    onChange={(val) =>
                      setRuleForm((p) =>
                        isSourceUserRule ? { ...p, sourceUserId: val } : { ...p, sourceRole: val }
                      )
                    }
                    options={isSourceUserRule ? userDropdownOptions : roleDropdownOptions}
                    searchable
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isTargetUserRule ? 'Target User' : 'Target Role'}
                  </label>
                  <CustomDropdown
                    value={isTargetUserRule ? ruleForm.targetUserId : ruleForm.targetRole}
                    onChange={(val) =>
                      setRuleForm((p) =>
                        isTargetUserRule ? { ...p, targetUserId: val } : { ...p, targetRole: val }
                      )
                    }
                    options={isTargetUserRule ? userDropdownOptions : roleDropdownOptions}
                    searchable
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={ruleForm.bidirectional}
                    onChange={(e) => setRuleForm((p) => ({ ...p, bidirectional: e.target.checked }))}
                    className="accent-indigo-600"
                  />
                  <span>Bidirectional (Both ways)</span>
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={ruleForm.allowAttachments}
                    onChange={(e) => setRuleForm((p) => ({ ...p, allowAttachments: e.target.checked }))}
                    className="accent-indigo-600"
                  />
                  <span>Allow Attachments</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={ruleForm.notes}
                  onChange={(e) => setRuleForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Allow Billing & Procurement coordination on SO stock/company changes"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setRuleModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={ruleSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {ruleSaving && <FiLoader className="animate-spin" />}
                  <span>{editingRule ? 'Save Changes' : 'Create Rule'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
