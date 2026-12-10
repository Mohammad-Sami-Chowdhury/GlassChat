"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/SessionProvider";
import { useSocket } from "@/app/providers/SocketProvider";
import { apiRequest } from "@/lib/auth";

const CallingContext = createContext(null);
const API_BASE = "/video";

function loadZegoUIKit() {
  if (typeof window === "undefined") return Promise.reject(new Error("Calling is available in a browser only."));
  if (window.ZegoUIKitPrebuilt) return Promise.resolve(window.ZegoUIKitPrebuilt);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-glasschat-zego="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.ZegoUIKitPrebuilt), { once: true });
      existing.addEventListener("error", () => reject(new Error("Could not load the ZEGOCLOUD calling SDK.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://unpkg.com/@zegocloud/zego-uikit-prebuilt/zego-uikit-prebuilt.js";
    script.async = true;
    script.dataset.glasschatZego = "true";
    script.onload = () => window.ZegoUIKitPrebuilt
      ? resolve(window.ZegoUIKitPrebuilt)
      : reject(new Error("ZEGOCLOUD SDK loaded but was not initialized."));
    script.onerror = () => reject(new Error("Could not load the ZEGOCLOUD calling SDK."));
    document.head.appendChild(script);
  });
}

export function CallingProvider({ children }) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [sdkReady, setSdkReady] = useState(false);
  const containerRef = useRef(null);
  const zegoRef = useRef(null);
  const joiningRef = useRef(false);
  const endingRef = useRef(false);
  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;

  const startCall = useCallback(async (conversationId, callee, callType) => {
    if (!connected || !socket) return setNotice("Live connection is unavailable. Reconnect and try again.");
    if (!callee?.id) return setNotice("This conversation does not have a valid call recipient.");
    if (activeCallRef.current || incomingCall) return setNotice("You are already handling a call.");
    try {
      const result = await apiRequest(API_BASE + "/calls/invite", {
        method: "POST",
        body: JSON.stringify({ conversationId, calleeId: callee.id, callType }),
      });
      setActiveCall({
        sessionId: result.data.session.id,
        conversationId,
        callType,
        direction: "outgoing",
        status: "ringing",
        otherUser: callee,
      });
      const latest = await apiRequest(API_BASE + "/calls/" + result.data.session.id);
      if (["connecting", "active"].includes(latest.data?.session?.status)) {
        setActiveCall(current => current?.sessionId === result.data.session.id
          ? { ...current, status: latest.data.session.status, startedAt: latest.data.session.startedAt } : current);
      }
    } catch (error) {
      setNotice(error.message || "Could not start the call.");
    }
  }, [connected, socket, incomingCall]);

  const endCall = useCallback(async (reason = "ended") => {
    const current = activeCallRef.current;
    if (!current || endingRef.current) return;
    endingRef.current = true;
    try {
      if (reason === "cancelled" && current.direction === "outgoing" && current.status === "ringing") {
        await apiRequest(API_BASE + "/calls/" + current.sessionId + "/cancel", { method: "POST", body: "{}" });
      } else {
        await apiRequest(API_BASE + "/calls/" + current.sessionId + "/end", { method: "POST", body: "{}" });
      }
    } catch (error) {
      setNotice(error.message || "The call could not be ended cleanly.");
    } finally {
      zegoRef.current?.destroy?.();
      zegoRef.current = null;
      joiningRef.current = false;
      setSdkReady(false);
      setActiveCall(null);
      endingRef.current = false;
    }
  }, []);

  const acceptCall = useCallback(async () => {
    if (!incomingCall) return;
    const incoming = incomingCall;
    setIncomingCall(null);
    try {
      await apiRequest(API_BASE + "/calls/" + incoming.sessionId + "/accept", { method: "POST", body: "{}" });
      setActiveCall({
        sessionId: incoming.sessionId,
        conversationId: incoming.conversationId,
        callType: incoming.callType,
        direction: "incoming",
        status: "connecting",
        otherUser: incoming.caller,
      });
    } catch (error) {
      setNotice(error.message || "Could not accept the call.");
    }
  }, [incomingCall]);

  const rejectCall = useCallback(async () => {
    if (!incomingCall) return;
    const incoming = incomingCall;
    setIncomingCall(null);
    try {
      await apiRequest(API_BASE + "/calls/" + incoming.sessionId + "/reject", { method: "POST", body: "{}" });
    } catch (error) {
      setNotice(error.message || "Could not reject the call.");
    }
  }, [incomingCall]);

  const openCallHistory = useCallback(async () => {
    setHistoryOpen(true);
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    setHistoryLoading(true);
    try {
      const result = await apiRequest(API_BASE + "/history?limit=50");
      setHistory(result.data?.calls || []);
    } catch (error) {
      setNotice(error.message || "Could not load call history.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onIncoming = payload => {
      if (activeCallRef.current) {
        apiRequest(API_BASE + "/calls/" + payload.sessionId + "/reject", { method: "POST", body: "{}" }).catch(() => {});
        return;
      }
      setIncomingCall(payload);
      if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        const notification = new Notification(
          payload.callType === "audio" ? "Incoming audio call" : "Incoming video call",
          { body: (payload.caller?.name || "Someone") + " is calling you", tag: "glasschat-call-" + payload.sessionId }
        );
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      }
    };
    const onAccepted = payload => {
      setActiveCall(current => current?.sessionId === payload.sessionId
        ? { ...current, status: "connecting" } : current);
    };
    const onConnected = payload => {
      setActiveCall(current => current?.sessionId === payload.sessionId
        ? { ...current, status: "active", startedAt: payload.startedAt } : current);
    };
    const onEnded = payload => {
      setIncomingCall(current => current?.sessionId === payload.sessionId ? null : current);
      if (activeCallRef.current?.sessionId === payload.sessionId) {
        zegoRef.current?.destroy?.();
        zegoRef.current = null;
        joiningRef.current = false;
        setSdkReady(false);
        setNotice(payload.status === "missed" ? "Missed call." : payload.status === "rejected" ? "Call declined." : "Call ended.");
        setActiveCall(null);
      }
    };
    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:connected", onConnected);
    socket.on("call:ended", onEnded);
    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:connected", onConnected);
      socket.off("call:ended", onEnded);
    };
  }, [socket]);

  useEffect(() => {
    if (!activeCall || !["connecting", "active"].includes(activeCall.status) || activeCall.token || joiningRef.current) return;
    let cancelled = false;
    joiningRef.current = true;
    apiRequest(API_BASE + "/calls/" + activeCall.sessionId + "/token", { method: "POST", body: "{}" })
      .then(result => {
        if (!cancelled) setActiveCall(current => current?.sessionId === activeCall.sessionId
          ? { ...current, ...result.data, token: result.data.token } : current);
      })
      .catch(error => {
        if (!cancelled) {
          setNotice(error.message || "Could not authorize the call room.");
          apiRequest(API_BASE + "/calls/" + activeCall.sessionId + "/end", { method: "POST", body: "{}" }).catch(() => {});
          setActiveCall(null);
        }
      })
      .finally(() => { joiningRef.current = false; });
    return () => { cancelled = true; };
  }, [activeCall]);

  useEffect(() => {
    if (!activeCall?.token || !containerRef.current || zegoRef.current) return;
    let cancelled = false;
    const join = async () => {
      try {
        const ZegoUIKitPrebuilt = await loadZegoUIKit();
        if (cancelled || !containerRef.current) return;
        const kitToken = ZegoUIKitPrebuilt.generateKitTokenForProduction(
          activeCall.appId,
          activeCall.token,
          activeCall.roomId,
          activeCall.userId,
          activeCall.userName
        );
        const instance = ZegoUIKitPrebuilt.create(kitToken);
        zegoRef.current = instance;
        await instance.joinRoom({
          container: containerRef.current,
          scenario: { mode: ZegoUIKitPrebuilt.OneONoneCall },
          showPreJoinView: false,
          turnOnCameraWhenJoining: activeCall.callType === "video",
          showMyCameraToggleButton: activeCall.callType === "video",
          showAudioVideoSettingsButton: true,
          showScreenSharingButton: false,
          showRoomTimer: false,
          showTextChat: false,
          showUserList: false,
          maxUsers: 2,
          onJoinRoom: () => {
            apiRequest(API_BASE + "/calls/" + activeCall.sessionId + "/started", {
              method: "POST", body: "{}",
            }).catch(error => setNotice(error.message));
          },
          onLeave: () => { endCall("ended"); },
        });
        setSdkReady(true);
      } catch (error) {
        setNotice(error.message || "Could not connect to the calling service.");
        apiRequest(API_BASE + "/calls/" + activeCall.sessionId + "/end", { method: "POST", body: "{}" }).catch(() => {});
        setActiveCall(null);
        joiningRef.current = false;
      }
    };
    join();
    return () => { cancelled = true; };
  }, [activeCall?.token, activeCall?.sessionId, endCall]);

  useEffect(() => {
    if (!activeCall?.startedAt) { setElapsed(0); return; }
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - new Date(activeCall.startedAt).getTime()) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [activeCall?.startedAt]);

  useEffect(() => {
    if (!incomingCall || document.visibilityState !== "visible") return;
    let audio;
    let oscillator;
    let interval;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audio = new AudioContextClass();
      const beep = () => {
        oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = 660;
        gain.gain.value = 0.035;
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.18);
      };
      audio.resume().then(beep).catch(() => {});
      interval = setInterval(beep, 1400);
    } catch {}
    return () => {
      if (interval) clearInterval(interval);
      try { oscillator?.stop(); } catch {}
      audio?.close?.().catch(() => {});
    };
  }, [incomingCall]);

  useEffect(() => {
    const recover = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        if (!activeCallRef.current) {
          const pending = await apiRequest(API_BASE + "/pending");
          const call = pending.data?.call;
          if (call && !activeCallRef.current) {
            setIncomingCall({
              sessionId: call.id, conversationId: call.conversationId,
              caller: call.createdBy, callType: call.callType, createdAt: call.createdAt,
            });
          }
        }
        const current = activeCallRef.current;
        if (current?.sessionId) {
          const result = await apiRequest(API_BASE + "/calls/" + current.sessionId);
          const latest = result.data?.session;
          if (!latest || ["ended", "rejected", "cancelled", "missed"].includes(latest.status)) {
            zegoRef.current?.destroy?.();
            zegoRef.current = null;
            setActiveCall(null);
          } else {
            setActiveCall(value => value?.sessionId === current.sessionId
              ? { ...value, status: latest.status, startedAt: latest.startedAt || value.startedAt } : value);
          }
        }
      } catch { /* Keep a live media session during transient network loss. */ }
    };
    if (connected) recover();
    const onVisibility = () => { if (document.visibilityState === "visible") recover(); };
    socket?.on("connect", recover);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      socket?.off("connect", recover);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [connected, socket]);

  const value = useMemo(() => ({
    startCall, openCallHistory, activeCall, incomingCall, notice, setNotice,
  }), [startCall, openCallHistory, activeCall, incomingCall, notice]);

  return (
    <CallingContext.Provider value={value}>
      {children}
      {incomingCall && <div className="call-backdrop" role="dialog" aria-modal="true" aria-label="Incoming call">
        <div className="call-dialog">
          <div className="call-avatar">{(incomingCall.caller?.name || "GC").slice(0, 1).toUpperCase()}</div>
          <span className="call-eyebrow">INCOMING {incomingCall.callType === "audio" ? "AUDIO" : "VIDEO"} CALL</span>
          <h2>{incomingCall.caller?.name || "GlassChat user"}</h2>
          <p>is calling you</p>
          <div className="call-dialog-actions">
            <button className="call-decline" onClick={rejectCall}>Decline</button>
            <button className="call-accept" onClick={acceptCall}>Accept</button>
          </div>
        </div>
      </div>}
      {activeCall && <div className="call-stage" role="dialog" aria-modal="true" aria-label="Active call">
        <div className="call-stage-top">
          <div><strong>{activeCall.otherUser?.name || "GlassChat call"}</strong><span>{activeCall.status === "ringing" ? "Calling…" : activeCall.status === "active" ? "Connected · " + Math.floor(elapsed / 60).toString().padStart(2, "0") + ":" + (elapsed % 60).toString().padStart(2, "0") : "Connecting…"}</span></div>
          <button className="call-close" onClick={() => endCall(activeCall.status === "ringing" ? "cancelled" : "ended")}>×</button>
        </div>
        <div className="call-sdk-container" ref={containerRef} />
        {activeCall.status === "ringing" && <div className="call-waiting">Waiting for {activeCall.otherUser?.name || "the other person"} to answer…</div>}
        {!sdkReady && activeCall.status !== "ringing" && <div className="call-waiting">Preparing secure call…</div>}
      </div>}
      {historyOpen && <div className="call-backdrop" role="dialog" aria-modal="true" aria-label="Call history">
        <div className="call-history-dialog">
          <div className="call-history-head"><div><span className="call-eyebrow">GLASSCHAT</span><h2>Recent calls</h2></div><button className="call-close" onClick={() => setHistoryOpen(false)}>×</button></div>
          {historyLoading ? <p className="call-history-empty">Loading call history…</p> : history.length ? history.map(item => (
            <div className="call-history-item" key={item.id}>
              <span className={"call-history-icon " + (item.direction === "incoming" ? "incoming" : "outgoing")}>{item.direction === "incoming" ? "↙" : "↗"}</span>
              <div><strong>{item.otherUser?.name || "Unknown user"}</strong><span>{item.callType === "audio" ? "Audio" : "Video"} · {item.status} · {Math.floor((item.durationSeconds || 0) / 60)}:{String((item.durationSeconds || 0) % 60).padStart(2, "0")}</span></div>
              <time>{new Date(item.createdAt).toLocaleDateString()}</time>
            </div>
          )) : <p className="call-history-empty">No calls yet.</p>}
        </div>
      </div>}
      {notice && <div className="call-notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")}>×</button></div>}
    </CallingContext.Provider>
  );
}

export function useCalling() {
  const context = useContext(CallingContext);
  if (!context) throw new Error("useCalling must be used inside CallingProvider");
  return context;
}
