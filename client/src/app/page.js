"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/SessionProvider";
import { GlassPanel } from "@/components/glass/GlassPanel";

const initialChats = [
  {
    id: "maya",
    name: "Maya Chen",
    initials: "MC",
    tone: "violet",
    status: "online",
    time: "9:42 AM",
    unread: 2,
    pinned: true,
    message: "That sounds perfect. See you there!",
    messages: [
      { id: 1, from: "them", text: "Hey! Did you get a chance to look at the photos from yesterday?", time: "9:34 AM" },
      { id: 2, from: "me", text: "Just went through them. The light in the last few is beautiful.", time: "9:36 AM", read: true },
      { id: 3, from: "them", text: "Right? I think those are my favourites too.", time: "9:38 AM" },
      { id: 4, from: "me", text: "We should go back this weekend if the weather holds up.", time: "9:40 AM", read: true },
      { id: 5, from: "them", text: "That sounds perfect. See you there!", time: "9:42 AM" },
    ],
  },
  {
    id: "alex",
    name: "Alex Rivera",
    initials: "AR",
    tone: "orange",
    status: "away",
    time: "9:18 AM",
    unread: 0,
    pinned: true,
    message: "Sent you the latest version ✨",
    messages: [
      { id: 1, from: "them", text: "I pushed the latest version to the shared folder.", time: "9:12 AM" },
      { id: 2, from: "me", text: "Amazing, I'll review it this morning.", time: "9:15 AM", read: true },
      { id: 3, from: "them", text: "Sent you the latest version ✨", time: "9:18 AM" },
    ],
  },
  {
    id: "design",
    name: "Design Friends",
    initials: "DF",
    tone: "pink",
    status: "group",
    time: "8:56 AM",
    unread: 4,
    group: true,
    message: "Noah: The new glass treatment looks great",
    messages: [
      { id: 1, from: "them", author: "Noah", text: "The new glass treatment looks great.", time: "8:51 AM" },
      { id: 2, from: "them", author: "Maya", text: "Agreed. The softer blur feels much nicer.", time: "8:54 AM" },
      { id: 3, from: "them", author: "Noah", text: "Noah: The new glass treatment looks great", time: "8:56 AM" },
    ],
  },
  {
    id: "sam",
    name: "Sam Wilson",
    initials: "SW",
    tone: "mint",
    status: "offline",
    time: "Yesterday",
    unread: 0,
    message: "Catch up soon!",
    messages: [
      { id: 1, from: "them", text: "It was great catching up. Let's do it again soon!", time: "Yesterday" },
      { id: 2, from: "me", text: "Definitely. Have a good one!", time: "Yesterday", read: true },
    ],
  },
  {
    id: "jules",
    name: "Jules Park",
    initials: "JP",
    tone: "blue",
    status: "online",
    time: "Yesterday",
    unread: 0,
    message: "Voice message · 0:18",
    messages: [
      { id: 1, from: "them", text: "Voice message · 0:18", time: "Yesterday" },
    ],
  },
  {
    id: "family",
    name: "Family Group",
    initials: "FG",
    tone: "gold",
    status: "group",
    time: "Tue",
    unread: 0,
    group: true,
    message: "Mum: Have a lovely day ❤️",
    messages: [
      { id: 1, from: "them", author: "Mum", text: "Have a lovely day ❤️", time: "Tuesday" },
    ],
  },
];

const iconPaths = {
  chats: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z",
  contacts: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6m3-3h-6",
  calls: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.9L7.1 10.3a16 16 0 0 0 6 6l1.9-1.9a2 2 0 0 1 1.9-.6l2.8.5a2 2 0 0 1 1.7 2Z",
  archive: "M3 4h18v4H3zM5 8v12h14V8m-9 4h4",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.9.2l-.1.1h-3.4l-.1-.2a1.7 1.7 0 0 0-1.6-1.1 1.7 1.7 0 0 0-1.6 1.1l-.1.2H5.7l-.1-.2a1.7 1.7 0 0 0-1.9-.2l-.2.1-1.7-2.9.1-.1a1.7 1.7 0 0 0 .3-1.9l-.1-.2v-3.4l.2-.1a1.7 1.7 0 0 0 1.1-1.6 1.7 1.7 0 0 0-1.1-1.6l-.2-.1 1.7-2.9.2.1a1.7 1.7 0 0 0 1.9-.2l.1-.1h3.4l.1.2a1.7 1.7 0 0 0 1.6 1.1 1.7 1.7 0 0 0 1.6-1.1l.1-.2h3.4l.1.2a1.7 1.7 0 0 0 1.9.2l.2-.1 1.7 2.9-.1.1a1.7 1.7 0 0 0-.3 1.9l.1.2v3.4l-.2.1a1.7 1.7 0 0 0-1.1 1.6",
  search: "m20 20-4.4-4.4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z",
  plus: "M12 5v14M5 12h14",
  more: "M5 12h.01M12 12h.01M19 12h.01",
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
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
};

function Icon({ name, size = 19, className = "" }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={iconPaths[name] || iconPaths.chats} />
    </svg>
  );
}

function Avatar({ chat, size = "md" }) {
  return (
    <span className={"avatar avatar-" + chat.tone + " avatar-" + size}>
      {chat.initials}
      {chat.status === "online" && <i className="presence-dot" />}
    </span>
  );
}

function GlassButton({ children, className = "", ...props }) {
  return (
    <button className={"glass-action " + className} {...props}>
      {children}
    </button>
  );
}

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [chats, setChats] = useState(initialChats);
  const [activeId, setActiveId] = useState("maya");
  const [mobileView, setMobileView] = useState("list");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [draft, setDraft] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatName, setNewChatName] = useState("");
  const [notice, setNotice] = useState("");

  const activeChat = chats.find((chat) => chat.id === activeId) || chats[0];
  const visibleChats = useMemo(() => {
    return chats.filter((chat) => {
      const matchesQuery = (chat.name + " " + chat.message).toLowerCase().includes(query.toLowerCase());
      const matchesFilter = filter === "All" || (filter === "Unread" && chat.unread > 0) || (filter === "Groups" && chat.group);
      return matchesQuery && matchesFilter;
    });
  }, [chats, query, filter]);

  function openChat(id) {
    setActiveId(id);
    setMobileView("chat");
    setChats((current) => current.map((chat) => chat.id === id ? { ...chat, unread: 0 } : chat));
  }

  function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setChats((current) => current.map((chat) => chat.id === activeId ? {
      ...chat,
      message: text,
      time,
      messages: [...chat.messages, { id: Date.now(), from: "me", text, time, read: false }],
    } : chat));
    setDraft("");
    setNotice("Preview only — this message has not been sent to the server.");
  }

  function createChat(event) {
    event.preventDefault();
    const name = newChatName.trim();
    if (!name) return;
    const id = "new-" + Date.now();
    const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    const chat = {
      id, name, initials, tone: "blue", status: "offline", time: "Now", unread: 0,
      message: "Start a conversation", messages: [],
    };
    setChats((current) => [chat, ...current]);
    setNewChatName("");
    setShowNewChat(false);
    openChat(id);
  }

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="app-frame">
        <aside className="icon-rail">
          <div className="brand-mark" aria-label="GlassChat">
            <span className="brand-glyph"><i /><i /><i /></span>
          </div>
          <div className="rail-links">
            <button className="rail-button active" aria-label="Chats"><Icon name="chats" /></button>
            <button className="rail-button" aria-label="Contacts" onClick={() => setNotice("Contacts will be available in the next frontend phase.")}><Icon name="contacts" /></button>
            <button className="rail-button" aria-label="Calls" onClick={() => setNotice("Calling screens are planned for the calling phase.")}><Icon name="calls" /></button>
            <button className="rail-button" aria-label="Archive" onClick={() => setNotice("Your archived conversations will appear here.")}><Icon name="archive" /></button>
          </div>
          <div className="rail-bottom">
            <button className="rail-button" aria-label="Settings" onClick={() => router.push("/profile")}><Icon name="settings" /></button>
            <button className="rail-button profile-shortcut" aria-label="Open your profile" onClick={() => router.push("/profile")} title={user?.name || "Your profile"}>
              {user?.image ? <img src={user.image} alt="" /> : <span>{(user?.name || "G").split(/\\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}</span>}
            </button>
          </div>
        </aside>

        <section className={"chat-sidebar " + (mobileView === "chat" ? "mobile-hidden" : "")}>
          <header className="sidebar-header">
            <div>
              <p className="eyebrow">YOUR SPACE</p>
              <h1>Messages <span className="count-pill">{chats.length}</span></h1>
            </div>
            <div className="sidebar-head-actions">
              <GlassButton aria-label="Open your profile" onClick={() => router.push("/profile")}><Icon name="settings" /></GlassButton>
              <GlassButton aria-label="Start a new chat" onClick={() => setShowNewChat(true)}><Icon name="plus" /></GlassButton>
            </div>
          </header>

          <label className="search-field">
            <Icon name="search" size={17} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search messages" aria-label="Search messages" />
            <kbd>⌘ K</kbd>
          </label>

          <div className="filter-row" role="tablist" aria-label="Conversation filters">
            {["All", "Unread", "Groups"].map((item) => (
              <button key={item} role="tab" aria-selected={filter === item} className={"filter-chip " + (filter === item ? "selected" : "")} onClick={() => setFilter(item)}>
                {item}
                {item === "Unread" && <span className="filter-count">{chats.filter((chat) => chat.unread > 0).length}</span>}
              </button>
            ))}
          </div>

          <div className="conversation-list">
            <div className="list-caption">PINNED</div>
            {visibleChats.filter((chat) => chat.pinned).map((chat) => (
              <button key={chat.id} className={"conversation-item " + (activeId === chat.id ? "selected" : "")} onClick={() => openChat(chat.id)}>
                <Avatar chat={chat} />
                <span className="conversation-copy">
                  <span className="conversation-top"><strong>{chat.name}</strong><time>{chat.time}</time></span>
                  <span className="conversation-bottom"><span>{chat.message}</span>{chat.unread > 0 && <b className="unread-count">{chat.unread}</b>}</span>
                </span>
              </button>
            ))}
            <div className="list-caption recent-caption">ALL MESSAGES</div>
            {visibleChats.filter((chat) => !chat.pinned).map((chat) => (
              <button key={chat.id} className={"conversation-item " + (activeId === chat.id ? "selected" : "")} onClick={() => openChat(chat.id)}>
                <Avatar chat={chat} />
                <span className="conversation-copy">
                  <span className="conversation-top"><strong>{chat.name}</strong><time>{chat.time}</time></span>
                  <span className="conversation-bottom"><span>{chat.message}</span>{chat.unread > 0 && <b className="unread-count">{chat.unread}</b>}</span>
                </span>
              </button>
            ))}
            {visibleChats.length === 0 && <div className="empty-list">No conversations found.</div>}
          </div>

          <footer className="sidebar-footer">
            <span className="sync-indicator" />
            <span>All caught up</span>
            <span className="footer-spacer" />
            <span className="encrypted-label"><Icon name="shield" size={13} /> Private by design</span>
          </footer>
        </section>

        <section className={"conversation-panel " + (mobileView === "list" ? "mobile-hidden" : "")}>
          <header className="conversation-header">
            <div className="mobile-back-wrap">
              <GlassButton className="mobile-back" aria-label="Back to conversations" onClick={() => setMobileView("list")}><Icon name="back" /></GlassButton>
            </div>
            <Avatar chat={activeChat} size="md" />
            <div className="person-heading">
              <strong>{activeChat.name}</strong>
              <span>{activeChat.status === "online" ? "Active now" : activeChat.group ? "Group conversation" : activeChat.status === "away" ? "Away" : "Last seen recently"}</span>
            </div>
            <div className="header-actions">
              <GlassButton aria-label="Start audio call" onClick={() => setNotice("Audio calling will connect to the call provider in a later phase.")}><Icon name="phone" /></GlassButton>
              <GlassButton aria-label="Start video call" onClick={() => setNotice("Video calling will connect to the call provider in a later phase.")}><Icon name="video" /></GlassButton>
              <span className="action-divider" />
              <GlassButton aria-label="Conversation details" className={showDetails ? "action-active" : ""} onClick={() => setShowDetails((value) => !value)}><Icon name="info" /></GlassButton>
            </div>
          </header>

          <div className="message-stage">
            <div className="date-divider"><span />TODAY<span /></div>
            <div className="message-stream">
              {activeChat.messages.map((message) => (
                <div key={message.id} className={"message-row " + (message.from === "me" ? "message-outgoing" : "message-incoming")}>
                  {message.from === "them" && activeChat.group && <span className="message-author">{message.author || activeChat.name}</span>}
                  <div className="message-bubble">
                    <p>{message.text}</p>
                    <span className="message-meta">{message.time}{message.from === "me" && <Icon name="check" size={13} className={message.read ? "read-check" : ""} />}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="typing-indicator"><span className="typing-dots"><i /><i /><i /></span><span>{activeChat.name.split(" ")[0] + " is typing"}</span></div>
          </div>

          <div className="composer-wrap">
            <form className="message-composer" onSubmit={sendMessage}>
              <GlassButton type="button" aria-label="Attach a file" onClick={() => setNotice("Attachments will be connected to secure upload in a later phase.")}><Icon name="paperclip" /></GlassButton>
              <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={"Message " + activeChat.name.split(" ")[0] + "..."} aria-label="Write a message" />
              <GlassButton type="button" aria-label="Add emoji" onClick={() => setDraft((value) => value + " 😊")}><Icon name="smile" /></GlassButton>
              <button className="send-button" type="submit" disabled={!draft.trim()} aria-label="Send message"><Icon name="send" size={18} /></button>
            </form>
            <p className="composer-hint"><Icon name="shield" size={12} /> End-to-end encryption UI preview · Server delivery not connected yet</p>
          </div>
        </section>

        {showDetails && (
          <aside className="details-panel">
            <div className="details-top"><span>CONTACT DETAILS</span><GlassButton aria-label="Close details" onClick={() => setShowDetails(false)}><Icon name="close" size={17} /></GlassButton></div>
            <div className="details-person"><Avatar chat={activeChat} size="xl" /><h2>{activeChat.name}</h2><p>{activeChat.status === "online" ? "Active now" : "GlassChat contact"}</p></div>
            <div className="details-section"><span className="details-label">ABOUT</span><p>Making conversations feel a little more personal.</p></div>
            <div className="details-section"><span className="details-label">PRIVACY</span><div className="privacy-row"><Icon name="shield" size={17} /><span>Encrypted conversation</span><span className="privacy-check">On</span></div></div>
            <button className="details-link" onClick={() => setNotice("Contact profile editing will be added with the contacts feature.")}>View full profile <span>↗</span></button>
          </aside>
        )}
      </div>

      {showNewChat && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowNewChat(false); }}>
          <GlassPanel className="new-chat-modal" variant="card" preset="prominent">
            <div className="modal-heading"><div><p className="eyebrow">NEW CONVERSATION</p><h2>Start a chat</h2></div><GlassButton aria-label="Close dialog" onClick={() => setShowNewChat(false)}><Icon name="close" /></GlassButton></div>
            <form onSubmit={createChat}>
              <label className="modal-label" htmlFor="new-chat-name">Contact name</label>
              <input id="new-chat-name" autoFocus value={newChatName} onChange={(event) => setNewChatName(event.target.value)} placeholder="Enter a name" />
              <button className="modal-submit" type="submit" disabled={!newChatName.trim()}>Create conversation <Icon name="plus" size={17} /></button>
            </form>
          </GlassPanel>
        </div>
      )}

      {notice && (
        <div className="notice-toast" role="status">
          <span className="sync-indicator" />
          <span>{notice}</span>
          <button aria-label="Dismiss notice" onClick={() => setNotice("")}><Icon name="close" size={15} /></button>
        </div>
      )}
    </main>
  );
}
