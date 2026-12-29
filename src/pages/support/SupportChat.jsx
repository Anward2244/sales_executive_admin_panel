import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiMessageSquare,
  FiSearch,
  FiRefreshCw,
  FiSend,
  FiCheckCircle,
  FiClock,
  FiPaperclip,
  FiImage,
  FiX,
  FiArrowLeft,
  FiMail,
  FiPhone,
  FiExternalLink,
  FiUser,
  FiLoader,
  FiRotateCcw,
  FiCornerUpRight,
  FiPlus
} from 'react-icons/fi';
import {
  getSupportConversationsApi,
  getSupportConversationMessagesApi,
  sendSupportReplyApi,
  updateSupportConversationStatusApi,
  getMySupportChatApi,
  sendMySupportMessageApi,
  getMySupportUnreadApi,
  getSupportUnreadSummaryApi,
  sendSupportMessageToUserApi,
  transferSupportConversationApi,
  getUsersApi,
  getRolesApi
} from '@/api/axios';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import CustomDropdown from '@/components/ui/CustomDropdown';
import { formatDateTimeDDMMYYYY } from '@/utils/dateUtils';
import { getImageUrl } from '@/utils/imageUtils';

const getDisplayName = (userObj) => {
  if (!userObj || typeof userObj !== 'object') return 'Unknown User';
  const full = `${userObj.firstName || ''} ${userObj.lastName || ''}`.trim();
  return full || userObj.name || userObj.email || 'Unknown User';
};

const getInitials = (userObj) => {
  const name = getDisplayName(userObj);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
};

const formatRoleLabel = (role) => {
  if (!role) return '';
  return String(role)
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

const formatRelativeTime = (dateInput) => {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDateTimeDDMMYYYY(dateInput).split(',')[0];
};

const extractMessages = (response) => {
  const body = response?.data || {};
  const data = body.data ?? body;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.messages)) return data.messages;
  if (Array.isArray(data?.items)) return data.items;
  return [];
};

const extractConversations = (response) => {
  const body = response?.data || {};
  const data = body.data ?? body;
  const items = Array.isArray(data)
    ? data
    : Array.isArray(data?.conversations)
      ? data.conversations
      : [];
  const meta = body.meta || data?.meta || {
    total: items.length,
    page: 1,
    limit: 20,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false
  };
  return { items, meta };
};

const StatusPill = ({ status }) => {
  const isResolved = String(status || '').toUpperCase() === 'RESOLVED';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border shrink-0 ${
        isResolved
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25'
      }`}
    >
      {isResolved ? <FiCheckCircle className="w-2.5 h-2.5" /> : <FiClock className="w-2.5 h-2.5" />}
      {isResolved ? 'Resolved' : 'Open'}
    </span>
  );
};

const Avatar = ({ userObj, size = 'md' }) => {
  const [imgError, setImgError] = useState(false);
  const src = userObj?.profileImage || userObj?.avatar;
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-11 h-11 text-sm'
        : 'w-10 h-10 text-xs';

  if (src && !imgError) {
    return (
      <img
        src={getImageUrl(src, { width: 128, quality: 75 })}
        alt={getDisplayName(userObj)}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/20 font-bold flex items-center justify-center shrink-0`}
    >
      {getInitials(userObj)}
    </div>
  );
};

const MessageBubble = ({ msg, isMine, onPreviewImage }) => {
  const text = msg.text || msg.message || msg.body || '';
  const attachmentUrl = msg.attachmentUrl || msg.attachment?.url || '';
  const attachmentType = (msg.attachmentType || msg.attachment?.type || '').toLowerCase();
  const attachmentName = msg.attachmentName || msg.attachment?.name || 'Attachment';
  const isImage =
    attachmentUrl &&
    (attachmentType === 'image' ||
      attachmentType.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?$/i.test(attachmentUrl));
  const resolvedAttachmentUrl = attachmentUrl
    ? getImageUrl(attachmentUrl, { isOriginal: true })
    : '';
  const timestamp = msg.createdAt || msg.sentAt || msg.updatedAt;
  const senderLabel =
    !isMine && msg.senderId && typeof msg.senderId === 'object'
      ? getDisplayName(msg.senderId)
      : !isMine && msg.senderRole
        ? formatRoleLabel(msg.senderRole)
        : '';

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 shadow-sm border ${
          isMine
            ? 'bg-blue-600 text-white border-blue-600 rounded-br-md'
            : 'bg-white dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 rounded-bl-md'
        }`}
      >
        {senderLabel && (
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
            {senderLabel}
          </p>
        )}

        {isImage && (
          <button
            type="button"
            onClick={() => onPreviewImage({ url: resolvedAttachmentUrl, name: attachmentName })}
            className="block mb-2 rounded-xl overflow-hidden border border-black/10 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
          >
            <img
              src={resolvedAttachmentUrl}
              alt={attachmentName}
              className="max-h-64 w-auto object-contain bg-slate-900/5 dark:bg-slate-900/40"
            />
          </button>
        )}

        {attachmentUrl && !isImage && (
          <a
            href={resolvedAttachmentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center gap-2 mb-2 px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
              isMine
                ? 'bg-blue-500/40 border-blue-400/50 text-white hover:bg-blue-500/60'
                : 'bg-slate-100 dark:bg-slate-700/60 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70'
            }`}
          >
            <FiPaperclip className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{attachmentName}</span>
            <FiExternalLink className="w-3 h-3 shrink-0 opacity-75" />
          </a>
        )}

        {text && (
          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{text}</p>
        )}

        {timestamp && (
          <p
            className={`text-[10px] mt-1.5 ${
              isMine ? 'text-blue-100/80 text-right' : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {formatDateTimeDDMMYYYY(timestamp)}
          </p>
        )}
      </div>
    </div>
  );
};

export default function SupportChat() {
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const initialConversationId = searchParams.get('conversationId');

  const canManageSupport = useMemo(() => {
    const role = String(user?.role || '').toLowerCase();
    return role === 'admin' || hasPermission('MANAGE_SUPPORT_CHAT');
  }, [user?.role, hasPermission]);

  const canTransferSupport = useMemo(() => {
    const role = String(user?.role || '').toLowerCase();
    return role === 'admin' || hasPermission('TRANSFER_SUPPORT_CHAT');
  }, [user?.role, hasPermission]);

  const currentUserId = user?._id || user?.id || '';

  const [activeMode, setActiveMode] = useState(canManageSupport ? 'inbox' : 'my');

  // Admin inbox state
  const [conversations, setConversations] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [selectedConversationId, setSelectedConversationId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [adminMessages, setAdminMessages] = useState([]);
  const [loadingAdminMessages, setLoadingAdminMessages] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // My support chat state (Sales Executive / personal thread)
  const [myConversation, setMyConversation] = useState(null);
  const [myMessages, setMyMessages] = useState([]);
  const [loadingMyChat, setLoadingMyChat] = useState(false);

  // Composer state
  const [messageText, setMessageText] = useState('');
  const [showAttachmentBar, setShowAttachmentBar] = useState(false);
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentType, setAttachmentType] = useState('image');
  const [attachmentName, setAttachmentName] = useState('');
  const [sending, setSending] = useState(false);

  // Image preview modal
  const [previewImage, setPreviewImage] = useState(null);

  // Unread summary & my unread
  const [unreadSummary, setUnreadSummary] = useState(null);
  const [myUnread, setMyUnread] = useState(null);

  // Users & Roles for direct message & transfer
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [directoryRoles, setDirectoryRoles] = useState([]);

  // Direct Message Modal (POST /support-chat/user/{userId}/messages)
  const [directMsgModalOpen, setDirectMsgModalOpen] = useState(false);
  const [directUserId, setDirectUserId] = useState('');
  const [directText, setDirectText] = useState('');
  const [directSending, setDirectSending] = useState(false);

  // Transfer Modal (POST /support-chat/{conversationId}/transfer)
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    targetUserId: '',
    targetRole: 'BILLING_TEAM',
    queryCategory: 'Billing & Invoice',
    priority: 'MEDIUM',
    reason: '',
    internalNote: ''
  });
  const [transferring, setTransferring] = useState(false);

  const messagesEndRef = useRef(null);

  const fetchUnreadSummary = useCallback(async () => {
    if (!canManageSupport) return;
    try {
      const res = await getSupportUnreadSummaryApi();
      setUnreadSummary(res?.data?.data || res?.data || null);
    } catch {
      // silent fallback
    }
  }, [canManageSupport]);

  const fetchMyUnread = useCallback(async () => {
    try {
      const res = await getMySupportUnreadApi();
      setMyUnread(res?.data?.data || res?.data || null);
    } catch {
      // silent fallback
    }
  }, []);

  useEffect(() => {
    fetchUnreadSummary();
    fetchMyUnread();
    if (canManageSupport || canTransferSupport) {
      Promise.all([
        getUsersApi().catch(() => null),
        getRolesApi().catch(() => null)
      ]).then(([uRes, rRes]) => {
        const uList = uRes?.data?.data || uRes?.data;
        const rList = rRes?.data?.data || rRes?.data;
        if (Array.isArray(uList)) setDirectoryUsers(uList);
        if (Array.isArray(rList)) setDirectoryRoles(rList);
      });
    }
  }, [fetchUnreadSummary, fetchMyUnread, canManageSupport, canTransferSupport]);

  const userDropdownOptions = useMemo(
    () =>
      directoryUsers.map((u) => {
        const uid = u._id || u.id;
        return {
          value: uid,
          label: `${getDisplayName(u)}${u.role ? ` (${formatRoleLabel(u.role)})` : ''}`
        };
      }),
    [directoryUsers]
  );

  const roleDropdownOptions = useMemo(() => {
    const defaults = [
      'ADMIN',
      'PROCUREMENT_TEAM',
      'ACCOUNTS_TEAM',
      'BILLING_TEAM',
      'CHENNAI_BILLING_TEAM',
      'WAREHOUSE_TEAM',
      'SALES_EXECUTIVE'
    ];
    const fromApi = directoryRoles
      .map((r) => (typeof r === 'string' ? r : (r.name || r.key || r.code || '')))
      .filter(Boolean);
    return Array.from(new Set([...fromApi, ...defaults])).map((r) => ({
      value: r,
      label: formatRoleLabel(r)
    }));
  }, [directoryRoles]);

  useEffect(() => {
    if (!canManageSupport) {
      setActiveMode('my');
    }
  }, [canManageSupport]);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  const fetchConversations = useCallback(
    async ({ silent = false } = {}) => {
      if (!canManageSupport) return;
      if (!silent) setLoadingConversations(true);
      try {
        const res = await getSupportConversationsApi({ page: 1, limit: 50 });
        const { items, meta: resMeta } = extractConversations(res);
        setConversations(items);
        setMeta(resMeta);
        setSelectedConversationId((prev) => {
          if (initialConversationId && items.some((c) => c._id === initialConversationId)) {
            return initialConversationId;
          }
          if (prev && items.some((c) => c._id === prev)) return prev;
          return items[0]?._id || null;
        });
      } catch (err) {
        if (!silent) {
          toast.error(
            err.response?.data?.message || 'Failed to load support conversations'
          );
        }
      } finally {
        if (!silent) setLoadingConversations(false);
      }
    },
    [canManageSupport, toast, initialConversationId]
  );

  const fetchAdminMessages = useCallback(
    async (conversationId, { silent = false } = {}) => {
      if (!conversationId) {
        setAdminMessages([]);
        return;
      }
      if (!silent) setLoadingAdminMessages(true);
      try {
        const res = await getSupportConversationMessagesApi(conversationId);
        const items = extractMessages(res);
        let shouldScroll = !silent;
        setAdminMessages((prev) => {
          if (silent) {
            const prevLastId = prev[prev.length - 1]?._id || prev[prev.length - 1]?.id;
            const nextLastId = items[items.length - 1]?._id || items[items.length - 1]?.id;
            if (items.length !== prev.length || prevLastId !== nextLastId) {
              shouldScroll = true;
            }
          }
          return items;
        });
        if (shouldScroll) scrollToBottom();
      } catch (err) {
        if (!silent) {
          toast.error(
            err.response?.data?.message || 'Failed to load conversation messages'
          );
        }
      } finally {
        if (!silent) setLoadingAdminMessages(false);
      }
    },
    [toast, scrollToBottom]
  );

  const fetchMyChat = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingMyChat(true);
      try {
        const res = await getMySupportChatApi();
        const body = res?.data || {};
        const data = body.data ?? body;
        const nextMessages = Array.isArray(data?.messages) ? data.messages : [];
        let shouldScroll = !silent;
        setMyConversation(data?.conversation || null);
        setMyMessages((prev) => {
          if (silent) {
            const prevLastId = prev[prev.length - 1]?._id || prev[prev.length - 1]?.id;
            const nextLastId = nextMessages[nextMessages.length - 1]?._id || nextMessages[nextMessages.length - 1]?.id;
            if (nextMessages.length !== prev.length || prevLastId !== nextLastId) {
              shouldScroll = true;
            }
          }
          return nextMessages;
        });
        if (shouldScroll) scrollToBottom();
      } catch (err) {
        if (!silent) {
          toast.error(err.response?.data?.message || 'Failed to load your support chat');
        }
      } finally {
        if (!silent) setLoadingMyChat(false);
      }
    },
    [toast, scrollToBottom]
  );

  useEffect(() => {
    if (activeMode === 'inbox' && canManageSupport) {
      fetchConversations();
    } else if (activeMode === 'my') {
      fetchMyChat();
    }
  }, [activeMode, canManageSupport, fetchConversations, fetchMyChat]);

  useEffect(() => {
    if (activeMode === 'inbox' && canManageSupport && selectedConversationId) {
      fetchAdminMessages(selectedConversationId);
    }
  }, [activeMode, canManageSupport, selectedConversationId, fetchAdminMessages]);

  // Fast silent polling for active messages (4s) and conversations list (8s)
  useEffect(() => {
    const MESSAGE_POLL_MS = 4000;
    const CONVERSATION_POLL_MS = 8000;

    const msgTimer = setInterval(() => {
      if (document.hidden) return;
      if (activeMode === 'inbox' && canManageSupport && selectedConversationId) {
        fetchAdminMessages(selectedConversationId, { silent: true });
      } else if (activeMode === 'my') {
        fetchMyChat({ silent: true });
      }
    }, MESSAGE_POLL_MS);

    const convTimer =
      activeMode === 'inbox' && canManageSupport
        ? setInterval(() => {
            if (document.hidden) return;
            fetchConversations({ silent: true });
          }, CONVERSATION_POLL_MS)
        : null;

    const handleFocus = () => {
      if (activeMode === 'inbox' && canManageSupport) {
        fetchConversations({ silent: true });
        if (selectedConversationId) {
          fetchAdminMessages(selectedConversationId, { silent: true });
        }
      } else if (activeMode === 'my') {
        fetchMyChat({ silent: true });
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(msgTimer);
      if (convTimer) clearInterval(convTimer);
      window.removeEventListener('focus', handleFocus);
    };
  }, [activeMode, canManageSupport, selectedConversationId, fetchAdminMessages, fetchConversations, fetchMyChat]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (statusFilter !== 'ALL' && String(conv.status || '').toUpperCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const u = conv.userId || {};
      const name = getDisplayName(u).toLowerCase();
      const email = String(u.email || '').toLowerCase();
      const phone = String(u.phone || '').toLowerCase();
      const role = String(u.role || '').toLowerCase();
      return name.includes(q) || email.includes(q) || phone.includes(q) || role.includes(q);
    });
  }, [conversations, statusFilter, searchQuery]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c._id === selectedConversationId) || null,
    [conversations, selectedConversationId]
  );

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + Number(c.unreadByAdminCount || 0), 0),
    [conversations]
  );

  const isMessageMine = useCallback(
    (msg) => {
      const senderRole = String(msg.senderRole || msg.sender?.role || '').toUpperCase();
      const senderId =
        typeof msg.senderId === 'object' ? msg.senderId?._id || msg.senderId?.id : msg.senderId;
      if (msg.isFromAdmin !== undefined) {
        return activeMode === 'inbox' ? Boolean(msg.isFromAdmin) : !msg.isFromAdmin;
      }
      if (senderId && currentUserId) {
        return String(senderId) === String(currentUserId);
      }
      if (activeMode === 'inbox') {
        return senderRole === 'ADMIN' || senderRole === 'SUPPORT';
      }
      return senderRole !== 'ADMIN' && senderRole !== 'SUPPORT';
    },
    [activeMode, currentUserId]
  );

  const handleSelectConversation = (conv) => {
    setSelectedConversationId(conv._id);
    setMobileShowThread(true);
    setConversations((prev) =>
      prev.map((c) => (c._id === conv._id ? { ...c, unreadByAdminCount: 0 } : c))
    );
  };

  const resetComposer = () => {
    setMessageText('');
    setAttachmentUrl('');
    setAttachmentName('');
    setShowAttachmentBar(false);
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    const trimmedText = messageText.trim();
    const trimmedUrl = attachmentUrl.trim();
    if (!trimmedText && !trimmedUrl) {
      toast.warning('Please enter a message or attachment URL');
      return;
    }

    const payload = {};
    if (trimmedText) payload.text = trimmedText;
    if (trimmedUrl) {
      payload.attachmentUrl = trimmedUrl;
      payload.attachmentType = attachmentType || 'image';
      if (attachmentName.trim()) payload.attachmentName = attachmentName.trim();
    }

    setSending(true);
    try {
      if (activeMode === 'inbox') {
        if (!selectedConversationId) return;
        await sendSupportReplyApi(selectedConversationId, payload);
        resetComposer();
        await Promise.all([
          fetchAdminMessages(selectedConversationId, { silent: true }),
          fetchConversations({ silent: true })
        ]);
        toast.success('Reply sent');
      } else {
        await sendMySupportMessageApi(payload);
        resetComposer();
        await fetchMyChat({ silent: true });
        toast.success('Message sent to support');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!selectedConversation) return;
    const isResolved = String(selectedConversation.status || '').toUpperCase() === 'RESOLVED';
    const nextStatus = isResolved ? 'OPEN' : 'RESOLVED';

    setUpdatingStatus(true);
    try {
      await updateSupportConversationStatusApi(selectedConversation._id, nextStatus);
      setConversations((prev) =>
        prev.map((c) =>
          c._id === selectedConversation._id ? { ...c, status: nextStatus } : c
        )
      );
      toast.success(`Conversation marked as ${nextStatus}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update conversation status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRefresh = () => {
    fetchUnreadSummary();
    fetchMyUnread();
    if (activeMode === 'inbox') {
      fetchConversations();
      if (selectedConversationId) {
        fetchAdminMessages(selectedConversationId);
      }
    } else {
      fetchMyChat();
    }
  };

  const handleSendDirectMessage = async (e) => {
    e.preventDefault();
    if (!directUserId) {
      toast.warning('Please select a user.');
      return;
    }
    if (!directText.trim()) {
      toast.warning('Please enter a message.');
      return;
    }
    setDirectSending(true);
    try {
      const res = await sendSupportMessageToUserApi(directUserId, { text: directText.trim() });
      const createdConvId =
        res?.data?.data?.conversationId ||
        res?.data?.data?.conversation?._id ||
        res?.data?.conversationId;
      toast.success('Direct message sent and user notified.');
      setDirectMsgModalOpen(false);
      setDirectUserId('');
      setDirectText('');
      await fetchConversations({ silent: true });
      fetchUnreadSummary();
      if (createdConvId) {
        setActiveMode('inbox');
        setSelectedConversationId(createdConvId);
        fetchAdminMessages(createdConvId, { silent: true });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send direct message');
    } finally {
      setDirectSending(false);
    }
  };

  const openTransferModal = () => {
    setTransferForm({
      targetUserId: '',
      targetRole: 'BILLING_TEAM',
      queryCategory: 'Billing & Invoice',
      priority: 'MEDIUM',
      reason: '',
      internalNote: ''
    });
    setTransferModalOpen(true);
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (!selectedConversationId) return;
    if (!transferForm.targetRole && !transferForm.targetUserId) {
      toast.warning('Select a target team role or agent.');
      return;
    }
    setTransferring(true);
    try {
      const payload = {
        ...(transferForm.targetUserId ? { targetUserId: transferForm.targetUserId } : {}),
        ...(transferForm.targetRole ? { targetRole: transferForm.targetRole } : {}),
        ...(transferForm.queryCategory ? { queryCategory: transferForm.queryCategory } : {}),
        ...(transferForm.priority ? { priority: transferForm.priority } : {}),
        ...(transferForm.reason.trim() ? { reason: transferForm.reason.trim() } : {}),
        ...(transferForm.internalNote.trim() ? { internalNote: transferForm.internalNote.trim() } : {})
      };
      await transferSupportConversationApi(selectedConversationId, payload);
      toast.success('Conversation transferred successfully.');
      setTransferModalOpen(false);
      await Promise.all([
        fetchConversations({ silent: true }),
        fetchAdminMessages(selectedConversationId, { silent: true })
      ]);
      fetchUnreadSummary();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to transfer conversation');
    } finally {
      setTransferring(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const renderComposer = (disabled = false) => (
    <form
      onSubmit={handleSendMessage}
      className="border-t border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm p-3 sm:p-4"
    >
      {showAttachmentBar && (
        <div className="mb-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <FiImage className="w-3.5 h-3.5 text-blue-500" />
              Attach Screenshot / File URL
            </span>
            <button
              type="button"
              onClick={() => setShowAttachmentBar(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700 cursor-pointer"
              aria-label="Close attachment panel"
            >
              <FiX className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="url"
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
              placeholder="http://.../uploads/images/screenshot.jpg"
              className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <select
              value={attachmentType}
              onChange={(e) => setAttachmentType(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              <option value="image">Image</option>
              <option value="file">File</option>
            </select>
          </div>
          <input
            type="text"
            value={attachmentName}
            onChange={(e) => setAttachmentName(e.target.value)}
            placeholder="Attachment name (optional)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
          {attachmentUrl.trim() && attachmentType === 'image' && (
            <div className="flex items-center gap-2 pt-1">
              <img
                src={getImageUrl(attachmentUrl.trim(), { isOriginal: true })}
                alt="Preview"
                className="h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {attachmentName.trim() || attachmentUrl.trim()}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => setShowAttachmentBar((prev) => !prev)}
          disabled={disabled || sending}
          title="Attach screenshot or file URL"
          className={`p-2.5 rounded-xl border transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
            showAttachmentBar || attachmentUrl.trim()
              ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700'
          }`}
        >
          <FiPaperclip className="w-4 h-4" />
        </button>

        <textarea
          rows={1}
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || sending}
          placeholder={
            activeMode === 'inbox'
              ? 'Write a reply to this user... (Enter to send)'
              : 'Describe your issue or message support... (Enter to send)'
          }
          className="flex-1 resize-none min-h-[42px] max-h-32 px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={disabled || sending || (!messageText.trim() && !attachmentUrl.trim())}
          className="inline-flex items-center justify-center gap-1.5 px-4 h-[42px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {sending ? <FiLoader className="w-4 h-4 animate-spin" /> : <FiSend className="w-4 h-4" />}
          <span className="hidden sm:inline">Send</span>
        </button>
      </div>
    </form>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Support Chat"
        icon={FiMessageSquare}
        badgeText={
          activeMode === 'inbox'
            ? totalUnread > 0
              ? `${totalUnread} Unread`
              : `${meta.total || conversations.length} Conversations`
            : myConversation?.status
              ? myConversation.status
              : undefined
        }
        description={
          canManageSupport
            ? 'Manage support threads from sales executives and reply directly with text or screenshots.'
            : 'Reach out to the Support Desk with questions or screenshots.'
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {canManageSupport && (
              <SegmentedTabs
                tabs={[
                  {
                    id: 'inbox',
                    label: 'All Chats',
                    icon: <FiMessageSquare className="w-3.5 h-3.5" />,
                    count: totalUnread > 0 ? totalUnread : undefined
                  },
                  {
                    id: 'my',
                    label: 'My Chat',
                    icon: <FiUser className="w-3.5 h-3.5" />,
                    count: myUnread?.unreadCount > 0 ? myUnread.unreadCount : undefined
                  }
                ]}
                activeTab={activeMode}
                onChange={(val) => {
                  setActiveMode(val);
                  setMobileShowThread(false);
                }}
              />
            )}
            {canManageSupport && (
              <button
                type="button"
                onClick={() => setDirectMsgModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                <FiPlus className="w-3.5 h-3.5" />
                <span>New Message</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <FiRefreshCw
                className={`w-3.5 h-3.5 ${
                  loadingConversations || loadingAdminMessages || loadingMyChat
                    ? 'animate-spin'
                    : ''
                }`}
              />
              Refresh
            </button>
          </div>
        }
      />

      {activeMode === 'inbox' && canManageSupport && unreadSummary && (
        <div className="grid grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unread Messages
            </p>
            <p className="text-xl font-black text-blue-600 dark:text-blue-400 mt-0.5 tabular-nums">
              {unreadSummary.totalUnreadMessages ?? 0}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unread Threads
            </p>
            <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
              {unreadSummary.unreadConversationsCount ?? 0}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Open Threads
            </p>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
              {unreadSummary.openConversationsCount ?? 0}
            </p>
          </div>
        </div>
      )}

      {activeMode === 'inbox' && canManageSupport ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm shadow-sm overflow-hidden min-h-[600px] h-[calc(100vh-220px)]">
          {/* Conversation List */}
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
                  placeholder="Search name, email, phone..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div className="flex items-center gap-1.5">
                {['ALL', 'OPEN', 'RESOLVED'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      statusFilter === status
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                    }`}
                  >
                    {status === 'ALL' ? 'All' : status === 'OPEN' ? 'Open' : 'Resolved'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {loadingConversations && conversations.length === 0 ? (
                <div className="p-6 flex flex-col items-center justify-center text-slate-400 gap-2">
                  <FiLoader className="w-5 h-5 animate-spin text-blue-500" />
                  <span className="text-xs font-medium">Loading conversations...</span>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="p-8 text-center">
                  <FiMessageSquare className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    No conversations found
                  </p>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const u = conv.userId || {};
                  const isActive = conv._id === selectedConversationId;
                  const unread = Number(conv.unreadByAdminCount || 0);
                  return (
                    <button
                      key={conv._id}
                      type="button"
                      onClick={() => handleSelectConversation(conv)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                        isActive
                          ? 'bg-blue-50/90 dark:bg-blue-500/10 border-l-2 border-l-blue-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <Avatar userObj={u} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {getDisplayName(u)}
                          </p>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatRelativeTime(conv.lastMessageAt || conv.updatedAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {u.email || u.phone || formatRoleLabel(u.role)}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <StatusPill status={conv.status} />
                            {u.role && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate">
                                {formatRoleLabel(u.role)}
                              </span>
                            )}
                          </div>
                          {unread > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Conversation Pane */}
          <div
            className={`lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 ${
              mobileShowThread ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {!selectedConversation ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
                  <FiMessageSquare className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Select a conversation
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                  Choose a thread from the left panel to view messages, send replies, or update status.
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
                      aria-label="Back to conversations"
                    >
                      <FiArrowLeft className="w-4 h-4" />
                    </button>
                    <Avatar userObj={selectedConversation.userId} size="lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                          {getDisplayName(selectedConversation.userId)}
                        </h2>
                        <StatusPill status={selectedConversation.status} />
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                        {selectedConversation.userId?.email && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <FiMail className="w-3 h-3 shrink-0" />
                            {selectedConversation.userId.email}
                          </span>
                        )}
                        {selectedConversation.userId?.phone && (
                          <span className="inline-flex items-center gap-1">
                            <FiPhone className="w-3 h-3 shrink-0" />
                            {selectedConversation.userId.phone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canTransferSupport && (
                      <button
                        type="button"
                        onClick={openTransferModal}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 transition-colors cursor-pointer shrink-0"
                        title="Transfer chat to another team or agent"
                      >
                        <FiCornerUpRight className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Transfer</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleStatus}
                      disabled={updatingStatus}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                        String(selectedConversation.status || '').toUpperCase() === 'RESOLVED'
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                      }`}
                    >
                      {updatingStatus ? (
                        <FiLoader className="w-3.5 h-3.5 animate-spin" />
                      ) : String(selectedConversation.status || '').toUpperCase() === 'RESOLVED' ? (
                        <FiRotateCcw className="w-3.5 h-3.5" />
                      ) : (
                        <FiCheckCircle className="w-3.5 h-3.5" />
                      )}
                      <span className="hidden sm:inline">
                        {String(selectedConversation.status || '').toUpperCase() === 'RESOLVED'
                          ? 'Reopen'
                          : 'Mark Resolved'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/70 dark:bg-slate-950/40">
                  {loadingAdminMessages ? (
                    <div className="h-full flex items-center justify-center gap-2 text-slate-400">
                      <FiLoader className="w-5 h-5 animate-spin text-blue-500" />
                      <span className="text-xs font-medium">Loading messages...</span>
                    </div>
                  ) : adminMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center">
                      <FiMessageSquare className="w-9 h-9 text-slate-300 dark:text-slate-600 mb-2" />
                      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                        No messages yet
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Send the first reply below to start helping this user.
                      </p>
                    </div>
                  ) : (
                    adminMessages.map((msg, idx) => (
                      <MessageBubble
                        key={msg._id || msg.id || idx}
                        msg={msg}
                        isMine={isMessageMine(msg)}
                        onPreviewImage={setPreviewImage}
                      />
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {renderComposer(!selectedConversation)}
              </>
            )}
          </div>
        </div>
      ) : (
        /* My Support Chat (Sales Executive / self view) */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm shadow-sm overflow-hidden flex flex-col min-h-[560px] h-[calc(100vh-220px)]">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center">
                <FiMessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Support Desk
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {myConversation?.lastMessageAt
                    ? `Last activity ${formatRelativeTime(myConversation.lastMessageAt)}`
                    : 'Messages trigger a notification to Admin & Procurement'}
                </p>
              </div>
            </div>
            {myConversation?.status && <StatusPill status={myConversation.status} />}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/70 dark:bg-slate-950/40">
            {loadingMyChat ? (
              <div className="h-full flex items-center justify-center gap-2 text-slate-400">
                <FiLoader className="w-5 h-5 animate-spin text-blue-500" />
                <span className="text-xs font-medium">Loading your support chat...</span>
              </div>
            ) : myMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <FiMessageSquare className="w-9 h-9 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  No messages yet
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Send a message or attach a screenshot URL below to reach the support team.
                </p>
              </div>
            ) : (
              myMessages.map((msg, idx) => (
                <MessageBubble
                  key={msg._id || msg.id || idx}
                  msg={msg}
                  isMine={isMessageMine(msg)}
                  onPreviewImage={setPreviewImage}
                />
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {renderComposer(false)}
        </div>
      )}

      {/* Direct Message Modal (POST /support-chat/user/{userId}/messages) */}
      {directMsgModalOpen && (
        <div
          className="fixed inset-0 z-[100] dark:bg-slate-950/55 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setDirectMsgModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white/40 dark:bg-slate-900/50 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <FiMessageSquare />
                <span>Send Direct Message</span>
              </h3>
              <button
                type="button"
                onClick={() => setDirectMsgModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSendDirectMessage} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Recipient User *
                </label>
                <CustomDropdown
                  value={directUserId}
                  onChange={setDirectUserId}
                  options={userDropdownOptions}
                  placeholder="Select approved user..."
                  searchable
                  containerClassName="w-full"
                  className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Message *
                </label>
                <textarea
                  rows={4}
                  required
                  value={directText}
                  onChange={(e) => setDirectText(e.target.value)}
                  placeholder="Write your message to this user..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setDirectMsgModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={directSending}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {directSending ? <FiLoader className="animate-spin" /> : <FiSend />}
                  <span>Send Message</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Support Chat Modal (POST /support-chat/{conversationId}/transfer) */}
      {transferModalOpen && (
        <div
          className="fixed inset-0 z-[100] dark:bg-slate-950/55 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setTransferModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white/40 dark:bg-slate-900/50 rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <FiCornerUpRight />
                <span>Transfer Support Chat</span>
              </h3>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTransferSubmit} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Target Team Role
                  </label>
                  <CustomDropdown
                    value={transferForm.targetRole}
                    onChange={(val) => setTransferForm((p) => ({ ...p, targetRole: val }))}
                    options={roleDropdownOptions}
                    searchable
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Named Agent (Optional)
                  </label>
                  <CustomDropdown
                    value={transferForm.targetUserId}
                    onChange={(val) => setTransferForm((p) => ({ ...p, targetUserId: val }))}
                    options={[{ value: '', label: 'Team Queue (Unassigned)' }, ...userDropdownOptions]}
                    searchable
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Query Category
                  </label>
                  <CustomDropdown
                    value={transferForm.queryCategory}
                    onChange={(val) => setTransferForm((p) => ({ ...p, queryCategory: val }))}
                    options={[
                      { value: 'Billing & Invoice', label: 'Billing & Invoice' },
                      { value: 'Order Issue', label: 'Order Issue' },
                      { value: 'Account & Credit', label: 'Account & Credit' },
                      { value: 'Product / Pricing', label: 'Product / Pricing' },
                      { value: 'Dispatch & Logistics', label: 'Dispatch & Logistics' },
                      { value: 'Technical Support', label: 'Technical Support' },
                      { value: 'General', label: 'General' }
                    ]}
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <CustomDropdown
                    value={transferForm.priority}
                    onChange={(val) => setTransferForm((p) => ({ ...p, priority: val }))}
                    options={[
                      { value: 'LOW', label: 'Low' },
                      { value: 'MEDIUM', label: 'Medium' },
                      { value: 'HIGH', label: 'High' },
                      { value: 'URGENT', label: 'Urgent' }
                    ]}
                    containerClassName="w-full"
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Transfer Reason
                </label>
                <textarea
                  rows={2}
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm((p) => ({ ...p, reason: e.target.value }))}
                  placeholder="Customer asking for revised GST invoice copy..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Private Internal Note (Team Only)
                </label>
                <textarea
                  rows={2}
                  value={transferForm.internalNote}
                  onChange={(e) => setTransferForm((p) => ({ ...p, internalNote: e.target.value }))}
                  placeholder="Private handoff note visible only to the target team..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-amber-50/50 dark:bg-amber-500/5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={transferring}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {transferring ? <FiLoader className="animate-spin" /> : <FiCornerUpRight />}
                  <span>Transfer Chat</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[100] dark:bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white/40 dark:bg-slate-900/50 rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-slate-800/90 via-blue-900/80 to-indigo-900/85 backdrop-blur-md">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-white/15 text-white shrink-0">
                  <FiImage size={16} />
                </div>
                <span className="text-sm font-bold text-white truncate">
                  {previewImage.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewImage.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/15 text-white hover:bg-white/25 transition-colors border border-white/15"
                >
                  <FiExternalLink className="w-3.5 h-3.5" />
                  Open
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close image preview"
                >
                  <FiX size={18} />
                </button>
              </div>
            </div>
            <div className="p-2 bg-slate-900/5 dark:bg-slate-950 flex items-center justify-center">
              <img
                src={previewImage.url}
                alt={previewImage.name}
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
