import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useShop } from '../../context/ShopContext';
import { ContactMessage } from '../../types';
import {
  Mail,
  Search,
  Eye,
  Trash2,
  CheckCircle2,
  Clock,
  Send,
  RefreshCw,
  X,
  MessageSquare,
  AlertCircle,
  Copy,
  Check,
  Inbox,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AdminBadge } from './common/AdminBadge';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import {
  buildSafeMailtoHref,
  CONTACT_ADMIN_NOTES_MAX_LEN,
} from '../../utils/contactMessageValidation';

const PAGE_SIZE = 20;

function formatDhakaDateTime(
  value?: string,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-US', {
    timeZone: 'Asia/Dhaka',
    ...(options || {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  });
}

export interface ContactMessagesManagerProps {
  initialSelectedId?: string | null;
  onClearInitialSelectedId?: () => void;
}

export const ContactMessagesManager: React.FC<ContactMessagesManagerProps> = ({
  initialSelectedId,
  onClearInitialSelectedId,
}) => {
  const {
    contactMessages = [],
    unreadMessagesCount,
    fetchContactMessages,
    updateContactMessageStatus,
    deleteContactMessage,
    showToast,
    can,
  } = useShop();

  const canEdit = can('customers', 'edit');
  const canDelete = can('customers', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'read' | 'replied'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [adminNotesText, setAdminNotesText] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const isFetchingRef = useRef(false);
  const hasFetchedOnceRef = useRef(false);
  const handledInitialIdRef = useRef<string | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchMessagesRef = useRef(fetchContactMessages);
  fetchMessagesRef.current = fetchContactMessages;

  const safeFetchMessages = useCallback(async (): Promise<boolean> => {
    if (isFetchingRef.current) return true;
    isFetchingRef.current = true;
    try {
      const ok = await fetchMessagesRef.current();
      hasFetchedOnceRef.current = true;
      return ok;
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  // Fetch on mount & poll every 15s ONLY while tab is visible (INB-14)
  useEffect(() => {
    safeFetchMessages();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      safeFetchMessages();
    }, 15000);

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        safeFetchMessages();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clearInterval(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [safeFetchMessages]);

  // Cleanup copy timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  // Close detail modal on Escape key (when confirm dialog is not active)
  useEffect(() => {
    if (!selectedMessage || deleteConfirmId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedMessage(null);
        onClearInitialSelectedId?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMessage, deleteConfirmId, onClearInitialSelectedId]);

  // Open a message detail once when navigated from notification bell (INB-07: never clobber unsaved notes or re-mark read on poll)
  useEffect(() => {
    if (!initialSelectedId) {
      handledInitialIdRef.current = null;
      return;
    }
    if (handledInitialIdRef.current === initialSelectedId) return;

    const match = contactMessages.find(
      (m) =>
        m &&
        !m.isDeleted &&
        (m.id === initialSelectedId || m.id.toLowerCase() === initialSelectedId.toLowerCase())
    );

    if (match) {
      handledInitialIdRef.current = initialSelectedId;
      setSelectedMessage(match);
      setAdminNotesText(match.adminNotes || '');
      setCopiedEmail(false);
      onClearInitialSelectedId?.();

      if (match.status === 'unread' && canEdit) {
        updateContactMessageStatus(match.id, 'read').then((ok) => {
          if (ok) {
            setSelectedMessage((prev) =>
              prev && prev.id === match.id ? { ...prev, status: 'read', repliedAt: undefined } : prev
            );
          }
        });
      }
    } else if (hasFetchedOnceRef.current) {
      handledInitialIdRef.current = initialSelectedId;
      onClearInitialSelectedId?.();
    }
  }, [initialSelectedId, contactMessages, canEdit, onClearInitialSelectedId, updateContactMessageStatus]);

  // Reset pagination when search or filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  const handleCloseDetail = () => {
    setSelectedMessage(null);
    setCopiedEmail(false);
    onClearInitialSelectedId?.();
  };

  // Sync admin notes text when opening a message; auto-mark read only if staff has edit permission
  const handleOpenDetail = async (msg: ContactMessage) => {
    setSelectedMessage(msg);
    setAdminNotesText(msg.adminNotes || '');
    setCopiedEmail(false);
    if (msg.status === 'unread' && canEdit) {
      const ok = await updateContactMessageStatus(msg.id, 'read');
      if (ok) {
        setSelectedMessage((prev) =>
          prev && prev.id === msg.id ? { ...prev, status: 'read', repliedAt: undefined } : prev
        );
      }
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const ok = await safeFetchMessages();
      if (ok) {
        showToast('Messages refreshed successfully', 'success');
      } else {
        showToast('Failed to refresh messages', 'error');
      }
    } catch {
      showToast('Failed to refresh messages', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopyEmail = async (email: string) => {
    if (!email) return;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = setTimeout(() => setCopiedEmail(false), 2000);
      showToast('Email address copied to clipboard', 'info');
    } catch {
      showToast('Unable to copy email address automatically', 'error');
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedMessage || !canEdit || isSavingNotes) return;
    setIsSavingNotes(true);
    try {
      const trimmedNotes = adminNotesText.trim().slice(0, CONTACT_ADMIN_NOTES_MAX_LEN);
      const ok = await updateContactMessageStatus(selectedMessage.id, selectedMessage.status, trimmedNotes);
      if (ok) {
        setAdminNotesText(trimmedNotes);
        setSelectedMessage((prev) =>
          prev ? { ...prev, adminNotes: trimmedNotes || undefined } : null
        );
        showToast('Internal note saved successfully', 'success');
      }
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleQuickStatusChange = async (msgId: string, newStatus: 'unread' | 'read' | 'replied') => {
    if (!canEdit || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    try {
      const ok = await updateContactMessageStatus(msgId, newStatus);
      if (ok) {
        if (selectedMessage && selectedMessage.id === msgId) {
          setSelectedMessage((prev) =>
            prev
              ? {
                  ...prev,
                  status: newStatus,
                  repliedAt: newStatus === 'replied' ? prev.repliedAt || new Date().toISOString() : undefined,
                }
              : null
          );
        }
        showToast(`Status updated to ${newStatus}`, 'info');
      }
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const ok = await deleteContactMessage(id);
      if (ok) {
        if (selectedMessage && selectedMessage.id === id) {
          handleCloseDetail();
        }
        setDeleteConfirmId(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  // Metrics calculation
  const activeMessages = useMemo(
    () => contactMessages.filter((m) => m && !m.isDeleted),
    [contactMessages]
  );
  const totalInquiries = activeMessages.length;
  const readInquiries = useMemo(
    () => activeMessages.filter((m) => m.status === 'read').length,
    [activeMessages]
  );
  const repliedInquiries = useMemo(
    () => activeMessages.filter((m) => m.status === 'replied').length,
    [activeMessages]
  );

  // Filtered inquiries (null-safe search)
  const filteredMessages = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return activeMessages.filter((m) => {
      const matchesSearch =
        !q ||
        (m.name || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.subject || '').toLowerCase().includes(q) ||
        (m.message || '').toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [activeMessages, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredMessages.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedMessages = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMessages.slice(start, start + PAGE_SIZE);
  }, [filteredMessages, safePage]);

  const selectedEmailHref = selectedMessage ? buildSafeMailtoHref(selectedMessage.email) : null;
  const selectedReplyHref = selectedMessage
    ? buildSafeMailtoHref(selectedMessage.email, selectedMessage.subject || 'Customer Inquiry')
    : null;

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Inquiries &amp; Messages
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            title="Refresh list"
          >
            <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            </span>
            <span className="inline-flex items-center leading-none">Refresh</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Received</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Inbox className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 sm:mt-3">{totalInquiries}</p>
          <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block font-medium">All storefront submissions</span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Unread</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-rose-600 mt-2 sm:mt-3">{unreadMessagesCount}</p>
          <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block font-medium">Awaiting review</span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Read</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-indigo-600 mt-2 sm:mt-3">{readInquiries}</p>
          <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block font-medium">Reviewed by staff</span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Replied</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-emerald-600 mt-2 sm:mt-3">{repliedInquiries}</p>
          <span className="text-[11px] sm:text-xs text-slate-400 mt-1 block font-medium">Addressed to customer</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px] md:max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by sender name, email, subject, or message content..."
            className="w-full bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-9 pr-8 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
          />
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 ${
              statusFilter === 'all'
                ? 'bg-blue-600 text-white font-semibold border border-blue-600'
                : 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            All ({totalInquiries})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('unread')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 active:scale-95 ${
              statusFilter === 'unread'
                ? 'bg-rose-600 text-white font-semibold border border-rose-600'
                : 'bg-rose-50/80 text-rose-700 hover:bg-rose-100/80 border border-rose-200'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            Unread ({unreadMessagesCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('read')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 ${
              statusFilter === 'read'
                ? 'bg-blue-600 text-white font-semibold border border-blue-600'
                : 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            Read ({readInquiries})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('replied')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap active:scale-95 ${
              statusFilter === 'replied'
                ? 'bg-emerald-600 text-white font-semibold border border-emerald-600'
                : 'bg-emerald-50/80 text-emerald-700 hover:bg-emerald-100/80 border border-emerald-200'
            }`}
          >
            Replied ({repliedInquiries})
          </button>
        </div>
      </div>

      {/* Messages List / Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {filteredMessages.length === 0 ? (
          <div className="py-16 text-center px-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <MessageSquare className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-800">No contact messages found</h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm mx-auto">
              {searchQuery || statusFilter !== 'all'
                ? 'No inquiries match your current filters. Try resetting the search or filter.'
                : 'When customers fill out the Contact Us form on your storefront, their inquiries will appear here.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-600 text-xs uppercase tracking-wider font-bold">
                    <th className="py-3.5 px-4">Customer</th>
                    <th className="py-3.5 px-4">Subject &amp; Message</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Date / Time</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedMessages.map((msg) => {
                    const isUnread = msg.status === 'unread';
                    const dateStr = formatDhakaDateTime(msg.createdAt);
                    const replyHref = buildSafeMailtoHref(msg.email, msg.subject || 'Customer Inquiry');

                    return (
                      <tr
                        key={msg.id}
                        onClick={() => handleOpenDetail(msg)}
                        className={`hover:bg-slate-50/80 transition-colors cursor-pointer group ${
                          isUnread ? 'bg-blue-50/20 font-medium' : ''
                        }`}
                      >
                        {/* Sender */}
                        <td className="py-3.5 px-4 align-top">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                                isUnread
                                  ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {msg.name?.charAt(0)?.toUpperCase() || 'U'}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={`text-sm text-slate-900 truncate ${isUnread ? 'font-bold' : 'font-semibold'}`}>
                                  {msg.name || 'Customer'}
                                </span>
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="Unread" />
                                )}
                              </div>
                              <span className="text-xs text-slate-500 block truncate mt-0.5 font-medium">{msg.email}</span>
                            </div>
                          </div>
                        </td>

                        {/* Subject & Preview */}
                        <td className="py-3.5 px-4 align-top max-w-md">
                          <p className={`text-sm text-slate-900 truncate ${isUnread ? 'font-bold' : 'font-semibold'}`}>
                            {msg.subject || 'General Inquiry'}
                          </p>
                          <p className="text-xs text-slate-500 line-clamp-1 mt-0.5 leading-relaxed font-normal">
                            {msg.message}
                          </p>
                        </td>

                        {/* Date */}
                        <td className="py-3.5 px-4 align-top text-xs text-slate-500 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-slate-600 font-medium">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{dateStr}</span>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 align-top text-center whitespace-nowrap">
                          {msg.status === 'unread' && (
                            <AdminBadge variant="danger" size="sm" dot>
                              Unread
                            </AdminBadge>
                          )}
                          {msg.status === 'read' && (
                            <AdminBadge variant="info" size="sm">
                              Read
                            </AdminBadge>
                          )}
                          {msg.status === 'replied' && (
                            <AdminBadge variant="success" size="sm" dot>
                              Replied
                            </AdminBadge>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(msg)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                              title="View Message"
                              aria-label="View Message"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {replyHref && (
                              <a
                                href={replyHref}
                                onClick={() => {
                                  if (canEdit && msg.status !== 'replied') {
                                    handleQuickStatusChange(msg.id, 'replied');
                                  }
                                }}
                                className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                                title="Reply via Email Client"
                                aria-label="Reply via Email Client"
                              >
                                <Send className="w-4 h-4" />
                              </a>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(msg.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Delete Message"
                                aria-label="Delete Message"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3 text-xs sm:text-sm">
                <span className="text-slate-500 font-medium">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredMessages.length)} of{' '}
                  {filteredMessages.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="px-2 text-slate-600 font-semibold">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Message Detail Modal / Drawer */}
      {selectedMessage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inbox-detail-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={handleCloseDetail}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-start justify-between gap-4 bg-slate-50/50">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-base shrink-0 border border-blue-200">
                  {selectedMessage.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div>
                  <h3 id="inbox-detail-modal-title" className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {selectedMessage.name || 'Customer'}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    {selectedEmailHref ? (
                      <a
                        href={selectedEmailHref}
                        className="text-xs sm:text-sm text-blue-600 hover:underline font-medium break-all"
                      >
                        {selectedMessage.email}
                      </a>
                    ) : (
                      <span className="text-xs sm:text-sm text-slate-600 font-medium break-all">
                        {selectedMessage.email}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyEmail(selectedMessage.email)}
                      className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                      title="Copy email"
                      aria-label="Copy email"
                    >
                      {copiedEmail ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseDetail}
                aria-label="Close message details"
                className="w-8 h-8 rounded-xl bg-white hover:bg-slate-100 text-slate-400 hover:text-slate-700 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto flex-1">
              {/* Metadata Grid */}
              <div className={`grid ${selectedMessage.repliedAt ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'} gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs`}>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase tracking-wider text-[10px] sm:text-[11px]">
                    Date &amp; Time
                  </span>
                  <span className="font-semibold text-slate-700 mt-0.5 block text-xs sm:text-sm">
                    {formatDhakaDateTime(selectedMessage.createdAt, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase tracking-wider text-[10px] sm:text-[11px]">
                    Current Status
                  </span>
                  <div className="mt-1 flex items-center gap-1.5">
                    {selectedMessage.status === 'unread' && (
                      <AdminBadge variant="danger" size="sm" dot>
                        Unread
                      </AdminBadge>
                    )}
                    {selectedMessage.status === 'read' && (
                      <AdminBadge variant="info" size="sm">
                        Read
                      </AdminBadge>
                    )}
                    {selectedMessage.status === 'replied' && (
                      <AdminBadge variant="success" size="sm" dot>
                        Replied
                      </AdminBadge>
                    )}
                  </div>
                </div>
                {selectedMessage.repliedAt && (
                  <div>
                    <span className="text-slate-400 font-semibold block uppercase tracking-wider text-[10px] sm:text-[11px]">
                      Replied At
                    </span>
                    <span className="font-semibold text-emerald-700 mt-0.5 block text-xs sm:text-sm">
                      {formatDhakaDateTime(selectedMessage.repliedAt, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                )}
              </div>

              {/* Subject */}
              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1">Subject</span>
                <p className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                  {selectedMessage.subject || 'General Inquiry'}
                </p>
              </div>

              {/* Message Body */}
              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  Message Content
                </span>
                <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl text-sm text-slate-800 leading-relaxed whitespace-pre-wrap select-text font-normal">
                  {selectedMessage.message}
                </div>
              </div>

              {/* Status Toggles (RBAC gated to customers:edit) */}
              {canEdit && (
                <div>
                  <span className="block text-sm font-medium text-slate-700 mb-2">
                    Update Status
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleQuickStatusChange(selectedMessage.id, 'unread')}
                      className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl border transition-all cursor-pointer disabled:opacity-50 ${
                        selectedMessage.status === 'unread'
                          ? 'bg-rose-50 border-rose-300 text-rose-700 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Mark Unread
                    </button>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleQuickStatusChange(selectedMessage.id, 'read')}
                      className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl border transition-all cursor-pointer disabled:opacity-50 ${
                        selectedMessage.status === 'read'
                          ? 'bg-blue-50 border-blue-300 text-blue-700 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Mark Read
                    </button>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleQuickStatusChange(selectedMessage.id, 'replied')}
                      className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl border transition-all cursor-pointer disabled:opacity-50 ${
                        selectedMessage.status === 'replied'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Mark Replied
                    </button>
                  </div>
                </div>
              )}

              {/* Internal Notes */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="block text-sm font-medium text-slate-700">
                    Internal Staff Notes (Optional)
                  </span>
                  {canEdit && (
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-slate-400 font-medium">
                        {adminNotesText.length}/{CONTACT_ADMIN_NOTES_MAX_LEN}
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveNotes}
                        disabled={isSavingNotes}
                        className="text-xs sm:text-sm text-blue-600 hover:text-blue-700 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isSavingNotes ? 'Saving...' : 'Save Note'}
                      </button>
                    </div>
                  )}
                </div>
                {canEdit ? (
                  <textarea
                    rows={2}
                    maxLength={CONTACT_ADMIN_NOTES_MAX_LEN}
                    value={adminNotesText}
                    onChange={(e) => setAdminNotesText(e.target.value)}
                    placeholder="Notes about phone follow-up, customer issue resolution, etc..."
                    className="w-full p-3 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 placeholder:text-slate-400"
                  />
                ) : (
                  <div className="w-full p-3 text-sm text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl whitespace-pre-wrap">
                    {selectedMessage.adminNotes || 'No internal notes recorded.'}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
              <div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(selectedMessage.id)}
                    className="inline-flex items-center justify-center gap-1.5 min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-rose-600 hover:bg-rose-50 border border-transparent rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCloseDetail}
                  className="inline-flex items-center justify-center min-w-[80px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Close
                </button>
                {selectedReplyHref && (
                  <a
                    href={selectedReplyHref}
                    onClick={() => {
                      if (canEdit && selectedMessage.status !== 'replied') {
                        handleQuickStatusChange(selectedMessage.id, 'replied');
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] text-[13px] sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] rounded-xl transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Reply via Email</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {canDelete && (
        <AdminConfirmDialog
          isOpen={Boolean(deleteConfirmId)}
          title="Delete Contact Inquiry?"
          message="Are you sure you want to delete this message? This action cannot be undone."
          confirmText="Yes, Delete Message"
          cancelText="Cancel"
          variant="danger"
          isLoading={isDeleting}
          onConfirm={() => {
            if (deleteConfirmId) handleDelete(deleteConfirmId);
          }}
          onClose={() => !isDeleting && setDeleteConfirmId(null)}
        />
      )}
    </div>
  );
};
