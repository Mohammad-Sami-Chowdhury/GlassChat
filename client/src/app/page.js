"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/SessionProvider";
import { useSocket } from "@/app/providers/SocketProvider";
import { apiRequest } from "@/lib/auth";
import { GlassPanel } from "@/components/glass/GlassPanel";
import { useCalling } from "@/app/providers/CallingProvider";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
const tones = ["violet", "orange", "pink", "mint", "blue", "gold"];
const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "GC";
const timeLabel = value => value ? new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
const dateLabel = value => value ? new Date(value).toLocaleDateString([], { month: "short", day: "numeric" }) : "";

const iconPaths = {
  chats: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z",
  contacts: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6m3-3h-6",
  calls: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.9L7.1 10.3a16 16 0 0 0 6 6l1.9-1.9a2 2 0 0 1 1.9-.6l2.8.5a2 2 0 0 1 1.7 2Z",
  archive: "M3 4h18v4H3zM5 8v12h14V8m-9 4h4",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.9.2l-.1.1h-3.4l-.1-.2a1.7 1.7 0 0 0-1.6-1.1 1.7 1.7 0 0 0-1.6 1.1l-.1.2H5.7l-.1-.2a1.7 1.7 0 0 0-1.9-.2l-.2.1-1.7-2.9.1-.1a1.7 1.7 0 0 0 .3-1.9l-.1-.2v-3.4l.2-.1a1.7 1.7 0 0 0 1.1-1.6 1.7 1.7 0 0 0-1.1-1.6l-.2-.1 1.7-2.9.2.1a1.7 1.7 0 0 0 1.9-.2l.1-.1h3.4l.1.2a1.7 1.7 0 0 0 1.6 1.1 1.7 1.7 0 0 0 1.6-1.1l.1-.2h3.4l.1.2a1.7 1.7 0 0 0 1.9.2l.2-.1 1.7 2.9-.1.1a1.7 1.7 0 0 0-.3 1.9l.1.2v3.4l-.2.1a1.7 1.7 0 0 0-1.1 1.6",
  search: "m20 20-4.4-4.4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z",
  plus: "M12 5v14M5 12h14",
  video: "m15 10 5-3v10l-5-3v-4ZM3 6h12v12H3z",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.9L7.1 10.3a16 16 0 0 0 6 6l1.9-1.9a2 2 0 0 1 1.9-.6l2.8.5a2 2 0 0 1 1.7 2Z",
  info: "M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  smile: "M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  paperclip: "m21.4 11.6-8.5 8.5a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5",
  send: "m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13",
  back: "m15 18-6-6 6-6",
  close: "M18 6 6 18M6 6l12 12",
  check: "m5 12 4 4L19 6",
  shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5 5 5-5m-5 5V3",
  edit: "m16 4 4 4M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15l0 5Z",
  trash: "M3 6h18m-2 0-.9 14H5.9L5 6m4 0V4h6v2m-5 4v6m4-6v6",
};

function Icon({ name, size = 19, className = "" }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[name] || iconPaths.chats} /></svg>;
}
function GlassButton({ children, className = "", ...props }) {
  return <button className={"glass-action " + className} {...props}>{children}</button>;
}
function Avatar({ person, size = "md", online = false }) {
  const name = person?.name || "GlassChat";
  return <span className={"avatar avatar-" + (person?.tone || "blue") + " avatar-" + size}>
    {person?.image ? <img src={person.image} alt="" /> : initials(name)}
    {online && <i className="presence-dot" />}
  </span>;
}
function normalizeConversation(item, userId) {
  const members = item.members || [];
  const otherMembers = members.filter(member => member.userId !== userId).map(member => member.user || {});
  const other = otherMembers[0] || {};
  const latest = item.messages?.[0] || null;
  const title = item.title || (item.isGroup ? otherMembers.map(member => member.name).filter(Boolean).join(", ") : other.name) || "Conversation";
  return {
    ...item,
    name: title,
    initials: initials(title),
    image: item.isGroup ? null : other.image,
    tone: tones[Math.abs((title || "").length) % tones.length],
    group: Boolean(item.isGroup),
    members: otherMembers,
    latest,
    message: latest?.body || (latest?.attachments?.[0]?.originalName) || "Start a conversation",
    time: latest?.createdAt ? timeLabel(latest.createdAt) : dateLabel(item.updatedAt),
    unread: item.unreadCount || 0,
    status: "offline",
  };
}
function normalizeMessage(message, userId) {
  return {
    ...message,
    from: message.senderId === userId ? "me" : "them",
    text: message.body || (message.isEncrypted ? "Encrypted message" : ""),
    time: timeLabel(message.createdAt),
    read: Boolean(message.receipts?.some(receipt => (message.senderId === userId ? receipt.userId !== userId : receipt.userId === userId) && receipt.readAt)),
    delivered: Boolean(message.receipts?.some(receipt => (message.senderId === userId ? receipt.userId !== userId : receipt.userId === userId) && receipt.deliveredAt)),
    attachments: message.attachments || [],
  };
}

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const { startCall, openCallHistory } = useCalling();
  const [chats, setChats] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [mobileView, setMobileView] = useState("list");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [draft, setDraft] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatQuery, setNewChatQuery] = useState("");
  const [userResults, setUserResults] = useState([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});
  const [onlineUsers, setOnlineUsers] = useState({});
  const [editingMessage, setEditingMessage] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [error, setError] = useState("");
  const messageStageRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimerRef = useRef(null);
  const typingActiveRef = useRef(false);
  const typingConversationRef = useRef(null);
  const activeIdRef = useRef(activeId);
  const messageRequestRef = useRef(0);
  const chatIdsRef = useRef(new Set());
  activeIdRef.current = activeId;

  useEffect(() => { chatIdsRef.current = new Set(chats.map(chat => chat.id)); }, [chats]);

  const activeChat = chats.find(chat => chat.id === activeId) || null;
  const visibleChats = useMemo(() => chats.filter(chat => {
    const matches = (chat.name + " " + chat.message).toLowerCase().includes(query.toLowerCase());
    return matches && (filter === "All" || (filter === "Unread" && chat.unread > 0) || (filter === "Groups" && chat.group));
  }), [chats, query, filter]);

  const refreshConversations = useCallback(async (keepSelection = true) => {
    try {
      const result = await apiRequest("/conversations");
      const rows = (result.data?.conversations || []).map(item => normalizeConversation(item, user.id));
      setChats(rows);
      setActiveId(current => {
        if (keepSelection && current && rows.some(row => row.id === current)) return current;
        return rows[0]?.id || null;
      });
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingChats(false);
    }
  }, [user?.id]);

  const loadMessages = useCallback(async (conversationId, cursor = null, append = false) => {
    if (!conversationId) return;
    const requestId = ++messageRequestRef.current;
    setLoadingMessages(true);
    try {
      const suffix = cursor ? "&cursor=" + encodeURIComponent(cursor) : "";
      const result = await apiRequest("/conversations/" + encodeURIComponent(conversationId) + "/messages?limit=40" + suffix);
      const rows = (result.data?.messages || []).map(item => normalizeMessage(item, user.id));
      if (requestId === messageRequestRef.current) {
        setMessages(current => append ? [...rows, ...current] : rows);
        setNextCursor(result.data?.nextCursor || null);
        setHasMore(Boolean(result.data?.nextCursor));
        if (!append) requestAnimationFrame(() => {
          if (messageStageRef.current) messageStageRef.current.scrollTop = messageStageRef.current.scrollHeight;
        });
      }
      return rows;
    } catch (err) {
      if (requestId === messageRequestRef.current) setNotice(err.message);
      return [];
    } finally {
      if (requestId === messageRequestRef.current) setLoadingMessages(false);
    }
  }, [user?.id]);

  const markConversationRead = useCallback(async (conversationId) => {
    if (!conversationId || document.visibilityState !== "visible") return;
    let hasMore = true;
    while (hasMore) {
      const result = await apiRequest("/conversations/" + encodeURIComponent(conversationId) + "/read?limit=500", { method: "PUT" });
      hasMore = Boolean(result.data?.hasMore);
    }
    setMessages(current => current.map(message => message.from === "them" ? { ...message, read: true, delivered: true } : message));
    setChats(current => current.map(chat => chat.id === conversationId ? { ...chat, unread: 0 } : chat));
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && activeIdRef.current) {
        markConversationRead(activeIdRef.current).catch(err => setNotice(err.message));
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [markConversationRead]);

  useEffect(() => {
    const previousConversationId = typingConversationRef.current;
    if (previousConversationId && previousConversationId !== activeId) {
      clearTimeout(typingTimerRef.current);
      socket?.emit("typing:stop", { conversationId: previousConversationId });
      typingActiveRef.current = false;
      typingConversationRef.current = null;
    }
  }, [activeId, socket]);

  useEffect(() => { if (user?.id) refreshConversations(false); }, [user?.id, refreshConversations]);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    setMessages([]);
    setNextCursor(null);
    setHasMore(false);
    if (socket) socket.emit("conversation:join", { conversationId: activeId }, response => {
      if (cancelled) return;
      if (!response?.ok) {
        setNotice("Could not join this conversation. Refresh and try again.");
        return;
      }
      setOnlineUsers(current => {
        const next = { ...current };
        (response.onlineUsers || []).forEach(memberId => { next[memberId] = true; });
        return next;
      });
    });
    loadMessages(activeId).then(rows => {
      if (cancelled) return;
      if (document.visibilityState === "visible") {
        markConversationRead(activeId).catch(err => setNotice(err.message));
      }
    });
    return () => { cancelled = true; };
  }, [activeId, socket, loadMessages, markConversationRead]);

  useEffect(() => {
    if (!socket) return;
    const onNew = message => {
      const currentId = activeIdRef.current;
      if (message.senderId !== user.id) {
        apiRequest("/messages/" + encodeURIComponent(message.id) + "/delivered", { method: "PUT" }).catch(() => {});
        if (message.conversationId === currentId && document.visibilityState === "visible") {
          apiRequest("/messages/" + encodeURIComponent(message.id) + "/read", { method: "PUT" }).catch(() => {});
        }
      }
      if (message.conversationId === currentId) {
        setMessages(current => current.some(item => item.id === message.id) ? current : [...current, normalizeMessage(message, user.id)]);
        requestAnimationFrame(() => { if (messageStageRef.current) messageStageRef.current.scrollTop = messageStageRef.current.scrollHeight; });
      }
      setChats(current => {
        const found = current.some(chat => chat.id === message.conversationId);
        if (!found) return current;
        return current.map(chat => chat.id === message.conversationId ? {
          ...chat, latest: message, message: message.body || message.attachments?.[0]?.originalName || "Attachment",
          time: timeLabel(message.createdAt), updatedAt: message.createdAt,
          unread: message.senderId !== user.id && (currentId !== message.conversationId || document.visibilityState !== "visible") ? chat.unread + 1 : chat.unread,
        } : chat).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      });
      if (!chatIdsRef.current.has(message.conversationId)) refreshConversations();
    };
    const onUpdated = message => {
      setMessages(current => current.map(item => item.id === message.id ? normalizeMessage(message, user.id) : item));
      setChats(current => current.map(chat => chat.id === message.conversationId && chat.latest?.id === message.id
        ? { ...chat, latest: message, message: message.body || message.attachments?.[0]?.originalName || "Attachment" }
        : chat));
    };
    const onDeleted = payload => {
      setMessages(current => current.filter(item => item.id !== payload.messageId));
      refreshConversations();
    };
    const onReceipt = payload => setMessages(current => current.map(item => item.id === payload.messageId ? {
      ...item, delivered: item.delivered || Boolean(payload.deliveredAt), read: item.read || Boolean(payload.readAt),
    } : item));
    const onRead = payload => setMessages(current => current.map(item => payload.messageIds?.includes(item.id) ? { ...item, read: true, delivered: true } : item));
    const onTyping = payload => {
      if (payload.userId === user.id) return;
      setTypingUsers(current => ({ ...current, [payload.conversationId + ":" + payload.userId]: payload.isTyping }));
    };
    const onPresence = payload => setOnlineUsers(current => ({ ...current, [payload.userId]: payload.online }));
    socket.on("message:new", onNew);
    socket.on("message:updated", onUpdated);
    socket.on("message:deleted", onDeleted);
    socket.on("message:receipt", onReceipt);
    socket.on("messages:read", onRead);
    socket.on("typing:update", onTyping);
    socket.on("presence:update", onPresence);
    return () => {
      socket.off("message:new", onNew);
      socket.off("message:updated", onUpdated);
      socket.off("message:deleted", onDeleted);
      socket.off("message:receipt", onReceipt);
      socket.off("messages:read", onRead);
      socket.off("typing:update", onTyping);
      socket.off("presence:update", onPresence);
    };
  }, [socket, user?.id, refreshConversations]);

  useEffect(() => () => {
    clearTimeout(typingTimerRef.current);
    if (typingActiveRef.current && typingConversationRef.current) socket?.emit("typing:stop", { conversationId: typingConversationRef.current });
    typingActiveRef.current = false;
    typingConversationRef.current = null;
  }, [socket]);

  useEffect(() => {
    if (!showNewChat || newChatQuery.trim().length < 2) { setUserResults([]); return; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiRequest("/search?q=" + encodeURIComponent(newChatQuery.trim()) + "&limit=12", { signal: controller.signal })
        .then(result => setUserResults(result.data?.users || []))
        .catch(err => { if (err.name !== "AbortError") setNotice(err.message); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [showNewChat, newChatQuery]);

  async function openChat(id) {
    setActiveId(id);
    setMobileView("chat");
    setShowDetails(false);
  }

  function handleDraftChange(value) {
    setDraft(value);
    if (!socket || !activeId) return;
    if (typingConversationRef.current && typingConversationRef.current !== activeId) {
      socket.emit("typing:stop", { conversationId: typingConversationRef.current });
      typingActiveRef.current = false;
      typingConversationRef.current = null;
    }
    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      typingConversationRef.current = activeId;
      socket.emit("typing:start", { conversationId: activeId });
    }
    clearTimeout(typingTimerRef.current);
    const conversationId = activeId;
    typingTimerRef.current = setTimeout(() => {
      typingActiveRef.current = false;
      typingConversationRef.current = null;
      socket.emit("typing:stop", { conversationId });
    }, 1200);
  }

  async function sendMessage(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || busy) return;
    setBusy(true);
    const clientId = globalThis.crypto?.randomUUID?.() || "msg-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    try {
      const result = await apiRequest("/conversations/" + encodeURIComponent(activeId) + "/messages", {
        method: "POST", body: JSON.stringify({ body, clientId }),
      });
      const message = normalizeMessage(result.data.message, user.id);
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setDraft("");
      clearTimeout(typingTimerRef.current);
      typingActiveRef.current = false;
      typingConversationRef.current = null;
      socket?.emit("typing:stop", { conversationId: activeId });
      setChats(current => current.map(chat => chat.id === activeId ? { ...chat, message: body, time: timeLabel(message.createdAt), latest: message } : chat));
      requestAnimationFrame(() => { if (messageStageRef.current) messageStageRef.current.scrollTop = messageStageRef.current.scrollHeight; });
    } catch (err) { setNotice(err.message); }
    finally { setBusy(false); }
  }

  async function createConversation(person) {
    setBusy(true);
    try {
      const result = await apiRequest("/conversations", {
        method: "POST", body: JSON.stringify({ memberIds: [person.id] }),
      });
      setShowNewChat(false);
      setNewChatQuery("");
      await refreshConversations(false);
      setActiveId(result.data.conversation.id);
      setMobileView("chat");
    } catch (err) { setNotice(err.message); }
    finally { setBusy(false); }
  }

  async function uploadAttachment(file) {
    if (!file || !activeId || attachmentBusy) return;
    if (file.size > 15 * 1024 * 1024) { setNotice("Maximum file size is 15 MB."); return; }
    setAttachmentBusy(true);
    let messageId = null;
    const conversationId = activeId;
    try {
      const created = await apiRequest("/conversations/" + encodeURIComponent(conversationId) + "/messages", {
        method: "POST", body: JSON.stringify({ body: "📎 " + file.name.slice(0, 160), clientId: "file-" + (globalThis.crypto?.randomUUID?.() || Date.now()) }),
      });
      messageId = created.data.message.id;
      const form = new FormData();
      form.append("file", file);
      const uploaded = await fetch(API_BASE + "/attachments/messages/" + encodeURIComponent(messageId) + "/attachments", {
        method: "POST", credentials: "include", body: form,
      });
      const data = await uploaded.json().catch(() => ({}));
      if (!uploaded.ok) throw new Error(data.message || data.error?.message || "Attachment upload failed.");
      await loadMessages(activeId);
      setNotice("File uploaded successfully.");
    } catch (err) {
      if (messageId) {
        try { await apiRequest("/messages/" + encodeURIComponent(messageId), { method: "DELETE" }); }
        catch (cleanupError) { setNotice(err.message + " The temporary message could not be removed: " + cleanupError.message); return; }
      }
      setNotice(err.message);
    }
    finally { setAttachmentBusy(false); if (fileInputRef.current) fileInputRef.current.value = ""; }
  }

  async function downloadAttachment(attachmentId) {
    try {
      const result = await apiRequest("/attachments/" + encodeURIComponent(attachmentId) + "/download");
      if (result.data?.url) window.open(result.data.url, "_blank", "noopener,noreferrer");
    } catch (err) { setNotice(err.message); }
  }

  async function saveEdit(messageId) {
    const body = editDraft.trim();
    if (!body) return;
    try {
      const result = await apiRequest("/messages/" + encodeURIComponent(messageId), { method: "PATCH", body: JSON.stringify({ body }) });
      const updated = normalizeMessage(result.data.message, user.id);
      setMessages(current => current.map(item => item.id === messageId ? updated : item));
      setChats(current => current.map(chat => chat.id === activeId && chat.latest?.id === messageId
        ? { ...chat, latest: result.data.message, message: updated.text || updated.attachments?.[0]?.originalName || "Attachment" }
        : chat));
      setEditingMessage(null);
      setEditDraft("");
    } catch (err) { setNotice(err.message); }
  }

  async function deleteMessage(messageId) {
    if (!window.confirm("Delete this message for everyone?")) return;
    try {
      await apiRequest("/messages/" + encodeURIComponent(messageId), { method: "DELETE" });
      setMessages(current => current.filter(item => item.id !== messageId));
      await refreshConversations();
    } catch (err) { setNotice(err.message); }
  }

  async function loadOlder() {
    if (!nextCursor || !activeId || loadingMessages) return;
    const previousHeight = messageStageRef.current?.scrollHeight || 0;
    await loadMessages(activeId, nextCursor, true);
    requestAnimationFrame(() => {
      if (messageStageRef.current) messageStageRef.current.scrollTop = messageStageRef.current.scrollHeight - previousHeight;
    });
  }

  const activeTyping = activeChat && Object.entries(typingUsers).some(([key, value]) => key.startsWith(activeChat.id + ":") && value);
  const activeOnline = activeChat?.members?.some(member => onlineUsers[member.id] === true) || false;

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <div className="app-frame">
        <aside className="icon-rail">
          <div className="brand-mark" aria-label="GlassChat"><span className="brand-glyph"><i /><i /><i /></span></div>
          <div className="rail-links">
            <button className="rail-button active" aria-label="Chats"><Icon name="chats" /></button>
            <button className="rail-button" aria-label="Contacts" onClick={() => setShowNewChat(true)}><Icon name="contacts" /></button>
            <button className="rail-button" aria-label="Calls" onClick={openCallHistory}><Icon name="calls" /></button>
            <button className="rail-button" aria-label="Archive" onClick={() => setNotice("Archive management is not available yet.")}><Icon name="archive" /></button>
          </div>
          <div className="rail-bottom">
            <button className="rail-button" aria-label="Settings" onClick={() => router.push("/profile")}><Icon name="settings" /></button>
            <button className="rail-button profile-shortcut" aria-label="Open your profile" onClick={() => router.push("/profile")} title={user?.name || "Your profile"}>
              {user?.image ? <img src={user.image} alt="" /> : <span>{initials(user?.name)}</span>}
            </button>
          </div>
        </aside>

        <section className={"chat-sidebar " + (mobileView === "chat" ? "mobile-hidden" : "")}>
          <header className="sidebar-header">
            <div><p className="eyebrow">YOUR SPACE</p><h1>Messages <span className="count-pill">{chats.length}</span></h1></div>
            <div className="sidebar-head-actions">
              <GlassButton aria-label="Open profile" onClick={() => router.push("/profile")}><Icon name="settings" /></GlassButton>
              <GlassButton aria-label="New conversation" onClick={() => setShowNewChat(true)}><Icon name="plus" /></GlassButton>
            </div>
          </header>
          <label className="search-field"><Icon name="search" size={17} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" /><kbd>⌘ K</kbd></label>
          <div className="filter-row" role="tablist" aria-label="Conversation filters">
            {["All", "Unread", "Groups"].map(item => <button key={item} role="tab" aria-selected={filter === item} className={"filter-chip " + (filter === item ? "selected" : "")} onClick={() => setFilter(item)}>{item}{item === "Unread" && <span className="filter-count">{chats.filter(chat => chat.unread > 0).length}</span>}</button>)}
          </div>
          <div className="conversation-list">
            {loadingChats ? <div className="empty-list">Loading conversations…</div> : visibleChats.map(chat => (
              <button key={chat.id} className={"conversation-item " + (activeId === chat.id ? "selected" : "")} onClick={() => openChat(chat.id)}>
                <Avatar person={chat} online={chat.members?.some(member => onlineUsers[member.id])} />
                <span className="conversation-copy">
                  <span className="conversation-top"><strong>{chat.name}</strong><time>{chat.time}</time></span>
                  <span className="conversation-bottom"><span>{chat.message}</span>{chat.unread > 0 && <b className="unread-count">{chat.unread}</b>}</span>
                </span>
              </button>
            ))}
            {!loadingChats && !visibleChats.length && <div className="empty-list">{error || "No conversations yet. Start a new chat."}</div>}
          </div>
          <footer className="sidebar-footer"><span className={"sync-indicator " + (!connected ? "sync-offline" : "")} /><span>{connected ? "Live connection" : "Reconnecting…"}</span><span className="footer-spacer" /><span className="encrypted-label"><Icon name="shield" size={13} /> Private by design</span></footer>
        </section>

        <section className={"conversation-panel " + (mobileView === "list" ? "mobile-hidden" : "")}>
          {activeChat ? <>
            <header className="conversation-header">
              <div className="mobile-back-wrap"><GlassButton className="mobile-back" aria-label="Back to conversations" onClick={() => setMobileView("list")}><Icon name="back" /></GlassButton></div>
              <Avatar person={activeChat} online={activeOnline} />
              <div className="person-heading"><strong>{activeChat.name}</strong><span>{activeTyping ? "Typing…" : activeOnline ? "Active now" : activeChat.group ? "Group conversation" : "Offline"}</span></div>
              <div className="header-actions">
                <GlassButton aria-label="Audio call" disabled={activeChat.group} onClick={() => startCall(activeChat.id, activeChat.members?.[0], "audio")}><Icon name="phone" /></GlassButton>
                <GlassButton aria-label="Video call" disabled={activeChat.group} onClick={() => startCall(activeChat.id, activeChat.members?.[0], "video")}><Icon name="video" /></GlassButton>
                <span className="action-divider" />
                <GlassButton aria-label="Conversation details" className={showDetails ? "action-active" : ""} onClick={() => setShowDetails(value => !value)}><Icon name="info" /></GlassButton>
              </div>
            </header>
            <div className="message-stage" ref={messageStageRef}>
              <div className="date-divider"><span />{messages[0]?.createdAt ? dateLabel(messages[0].createdAt) : "START OF CONVERSATION"}<span /></div>
              {hasMore && <button className="load-older" onClick={loadOlder} disabled={loadingMessages}>{loadingMessages ? "Loading…" : "Load older messages"}</button>}
              {loadingMessages && !messages.length && <div className="empty-list">Loading messages…</div>}
              <div className="message-stream">
                {messages.map(message => (
                  <div key={message.id} className={"message-row " + (message.from === "me" ? "message-outgoing" : "message-incoming")}>
                    {message.from === "them" && activeChat.group && <span className="message-author">{message.sender?.name || activeChat.name}</span>}
                    <div className="message-bubble">
                      {editingMessage === message.id ? <div className="edit-message-form"><textarea value={editDraft} onChange={event => setEditDraft(event.target.value)} rows={2} /><div><button onClick={() => saveEdit(message.id)}>Save</button><button onClick={() => setEditingMessage(null)}>Cancel</button></div></div> : <p>{message.text}</p>}
                      {message.attachments.map(file => <button key={file.id} className="attachment-chip" onClick={() => downloadAttachment(file.id)}><Icon name="download" size={14} /><span>{file.originalName}</span><small>{Math.max(1, Math.round(file.sizeBytes / 1024))} KB</small></button>)}
                      <span className="message-meta">{message.time}{message.from === "me" && <><Icon name="check" size={13} className={message.read ? "read-check" : ""} /><span>{message.read ? "Read" : message.delivered ? "Delivered" : "Sent"}</span></>}</span>
                    </div>
                    {message.from === "me" && <div className="message-tools"><button aria-label="Edit message" onClick={() => { setEditingMessage(message.id); setEditDraft(message.text); }}><Icon name="edit" size={13} /></button><button aria-label="Delete message" onClick={() => deleteMessage(message.id)}><Icon name="trash" size={13} /></button></div>}
                  </div>
                ))}
              </div>
              {activeTyping && <div className="typing-indicator"><span className="typing-dots"><i /><i /><i /></span><span>{activeChat.name.split(" ")[0]} is typing</span></div>}
            </div>
            <div className="composer-wrap">
              <form className="message-composer" onSubmit={sendMessage}>
                <GlassButton type="button" aria-label="Attach a file" onClick={() => fileInputRef.current?.click()} disabled={attachmentBusy}><Icon name="paperclip" /></GlassButton>
                <input value={draft} onChange={event => handleDraftChange(event.target.value)} placeholder={"Message " + activeChat.name.split(" ")[0] + "…"} aria-label="Write a message" />
                <GlassButton type="button" aria-label="Add emoji" onClick={() => handleDraftChange(draft + " 😊")}><Icon name="smile" /></GlassButton>
                <button className="send-button" type="submit" disabled={!draft.trim() || busy} aria-label="Send message"><Icon name="send" size={18} /></button>
                <input ref={fileInputRef} type="file" hidden onChange={event => uploadAttachment(event.target.files?.[0])} />
              </form>
              <p className="composer-hint"><Icon name="shield" size={12} /> {attachmentBusy ? "Uploading securely…" : connected ? "Connected · Messages sync in real time" : "Waiting for live connection · Messages can still send"}</p>
            </div>
          </> : <div className="empty-conversation"><span className="brand-mark"><span className="brand-glyph"><i /><i /><i /></span></span><h2>Your conversations, in one place.</h2><p>Choose a conversation or start a new one.</p><button className="modal-submit" onClick={() => setShowNewChat(true)}>Start a conversation <Icon name="plus" size={17} /></button></div>}
        </section>

        {showDetails && activeChat && <aside className="details-panel">
          <div className="details-top"><span>CONVERSATION DETAILS</span><GlassButton aria-label="Close details" onClick={() => setShowDetails(false)}><Icon name="close" size={17} /></GlassButton></div>
          <div className="details-person"><Avatar person={activeChat} size="xl" online={activeOnline} /><h2>{activeChat.name}</h2><p>{activeChat.group ? "Group conversation" : activeOnline ? "Active now" : "Offline"}</p></div>
          <div className="details-section"><span className="details-label">MEMBERS</span>{activeChat.members?.map(member => <div className="member-row" key={member.id}><Avatar person={member} size="sm" online={onlineUsers[member.id]} /><span>{member.name}</span><small>{onlineUsers[member.id] ? "Online" : "Offline"}</small></div>)}</div>
          <div className="details-section"><span className="details-label">PRIVACY</span><div className="privacy-row"><Icon name="shield" size={17} /><span>Conversation transport secured</span></div></div>
        </aside>}
      </div>

      {showNewChat && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowNewChat(false); }}>
        <GlassPanel className="new-chat-modal" variant="card" preset="prominent">
          <div className="modal-heading"><div><p className="eyebrow">NEW CONVERSATION</p><h2>Find someone</h2></div><GlassButton aria-label="Close dialog" onClick={() => setShowNewChat(false)}><Icon name="close" /></GlassButton></div>
          <label className="modal-label" htmlFor="new-chat-search">Search by name or username</label>
          <input id="new-chat-search" autoFocus value={newChatQuery} onChange={event => setNewChatQuery(event.target.value)} placeholder="Type at least 2 characters" />
          <div className="user-search-results">{userResults.map(person => <button key={person.id} className="user-result" onClick={() => createConversation(person)} disabled={busy}><Avatar person={{...person,tone:"blue"}} size="sm" /><span><strong>{person.name}</strong><small>{person.username ? "@" + person.username : person.bio || "GlassChat user"}</small></span><Icon name="plus" size={16} /></button>)}{newChatQuery.trim().length >= 2 && !userResults.length && <p className="empty-list">No users found.</p>}</div>
        </GlassPanel>
      </div>}

      {notice && <div className="notice-toast" role="status"><span className="sync-indicator" /><span>{notice}</span><button aria-label="Dismiss notice" onClick={() => setNotice("")}><Icon name="close" size={15} /></button></div>}
    </main>
  );
}
