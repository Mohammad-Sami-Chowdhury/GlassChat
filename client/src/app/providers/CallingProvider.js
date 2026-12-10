"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  CallingState,
  SpeakerLayout,
  StreamCall,
  StreamTheme,
  StreamVideo,
  StreamVideoClient,
  useCallStateHooks,
} from "@stream-io/video-react-sdk";
import { useAuth } from "@/components/auth/SessionProvider";
import { useSocket } from "@/app/providers/SocketProvider";
import { apiRequest } from "@/lib/auth";

const CallingContext = createContext(null);
const API_BASE = "/video";

function CallGlyph({ name }) {
  if (name === "mic") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" /></svg>;
  if (name === "mic-off") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M9 9v3a3 3 0 0 0 5.12 2.12M15 9V5a3 3 0 0 0-5.83-1M5 10v2a7 7 0 0 0 11.2 5.6M19 10v2a7 7 0 0 1-.5 2.6M12 19v3m-4 0h8" /></svg>;
  if (name === "camera") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3z" /></svg>;
  if (name === "camera-off") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10 6h4a2 2 0 0 1 2 2v2l5-3v10l-5-3v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.2 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.84.58 2.8.7A2 2 0 0 1 22 16.92Z" /></svg>;
}

function StreamCallControls({ call, callType, onHangup }) {
  const { useMicrophoneState, useCameraState, useCallCallingState } = useCallStateHooks();
  const { microphone, isMute: micMuted } = useMicrophoneState();
  const { camera, isMute: cameraMuted } = useCameraState();
  const callingState = useCallCallingState();

  return (
    <div className="stream-call-controls" aria-label="Call controls">
      <button type="button" className={micMuted ? "is-muted" : ""} onClick={() => {
        // A direct user gesture can also unlock remote audio playback on mobile browsers.
        Promise.resolve(call.resumeAudio?.()).catch(() => {});
        microphone.toggle();
      }} aria-label={micMuted ? "Unmute microphone" : "Mute microphone"} aria-pressed={micMuted}>
        <span className="control-icon"><CallGlyph name={micMuted ? "mic-off" : "mic"} /></span>
        <span className="control-label">{micMuted ? "Unmute" : "Mute"}</span>
      </button>
      {callType === "video" && (
        <button type="button" className={cameraMuted ? "is-muted" : ""} onClick={() => camera.toggle()} aria-label={cameraMuted ? "Turn camera on" : "Turn camera off"} aria-pressed={cameraMuted}>
          <span className="control-icon"><CallGlyph name={cameraMuted ? "camera-off" : "camera"} /></span>
          <span className="control-label">{cameraMuted ? "Camera on" : "Camera off"}</span>
        </button>
      )}
      <button type="button" className="stream-call-hangup" onClick={onHangup} disabled={callingState === CallingState.LEFT} aria-label="End call">
        <span className="control-icon"><CallGlyph name="phone" /></span>
        <span className="control-label">End</span>
      </button>
    </div>
  );
}

function StreamCallMedia({ call, callType, onJoined, onHangup, onError, otherUser }) {
  const { useCallCallingState } = useCallStateHooks();
  const callingState = useCallCallingState();
  const joinedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const join = async () => {
      try {
        // Join first, then explicitly enable the local tracks. This follows the
        // Stream SDK lifecycle and avoids call-type defaults re-muting mobile mics.
        if (call.state.callingState !== CallingState.JOINED) await call.join();
        if (callType === "audio") await call.camera.disable();
        else await call.camera.enable();
        if (callType === "audio") await call.camera.disable();
        else await call.camera.enable();
        await call.microphone.enable();

        // Log browser-reported processing flags to help diagnose device-specific
        // echo issues (for example, iOS Safari/Chrome). No audio is recorded.
        const audioTrack = call.microphone.state.mediaStream?.getAudioTracks?.()[0];
        if (audioTrack?.getSettings) {
          const settings = audioTrack.getSettings();
          console.info("[GlassChat Audio] microphone capture settings", {
            echoCancellation: settings.echoCancellation ?? "not reported",
            noiseSuppression: settings.noiseSuppression ?? "not reported",
            autoGainControl: settings.autoGainControl ?? "not reported",
          });
        }

        if (!cancelled && !joinedRef.current) {
          joinedRef.current = true;
          onJoined();
        }
      } catch (error) {
        if (!cancelled) onError(error);
      }
    };
    join();
    return () => {
      cancelled = true;
      call.leave().catch(() => {});
    };
  }, [call, callType, onJoined, onError]);

  return (
    <StreamTheme>
      <div className={"stream-call-media " + (callType === "audio" ? "is-audio" : "is-video")}>
        {callType === "audio" && (
          <div className="call-audio-hero">
            <div className="call-audio-avatar">
              {otherUser?.image
                ? <img src={otherUser.image} alt="" />
                : (otherUser?.name || "G").slice(0, 1).toUpperCase()}
            </div>
            <strong>{otherUser?.name || "GlassChat user"}</strong>
            <span>{callingState === CallingState.JOINED ? "You're connected" :
              callingState === CallingState.RECONNECTING ? "Reconnecting…" : "Connecting securely…"}</span>
            <div className="call-audio-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
          </div>
        )}
        <div className="call-participant-stage">
          <SpeakerLayout participantsBarPosition="bottom" />
        </div>
      </div>
      <div className="stream-call-state">
        {callingState === CallingState.JOINED ? "Connected" :
          callingState === CallingState.RECONNECTING ? "Reconnecting…" :
          callingState === CallingState.JOINING ? "Connecting…" : "Waiting for connection…"}
      </div>
      <StreamCallControls call={call} callType={callType} onHangup={onHangup} />
    </StreamTheme>
  );
}

export function CallingProvider({ children }) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const [streamClient, setStreamClient] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const activeCallRef = useRef(activeCall);
  const incomingCallRef = useRef(incomingCall);
  const endingRef = useRef(false);
  activeCallRef.current = activeCall;
  incomingCallRef.current = incomingCall;

  useEffect(() => {
    let cancelled = false;
    let instance;
    if (!user?.id) {
      setStreamClient(null);
      return undefined;
    }

    const connect = async () => {
      try {
        const auth = await apiRequest(API_BASE + "/user-token");
        if (cancelled) return;
        const streamUser = {
          id: user.id,
          name: user.name || "GlassChat user",
          ...(user.image ? { image: user.image } : {}),
        };
        instance = new StreamVideoClient({
          apiKey: auth.data.apiKey,
          user: streamUser,
          token: auth.data.token,
          tokenProvider: async () => {
            const refreshed = await apiRequest(API_BASE + "/user-token");
            return refreshed.data.token;
          },
        });
        if (!cancelled) setStreamClient(instance);
      } catch (error) {
        if (!cancelled) setNotice(error.message || "Could not connect to GetStream Video.");
      }
    };
    connect();

    return () => {
      cancelled = true;
      if (instance) instance.disconnectUser().catch(() => {});
      setStreamClient(null);
    };
  }, [user?.id, user?.name, user?.image]);

  const startCall = useCallback(async (conversationId, callee, callType) => {
    if (!connected || !socket) return setNotice("Live connection is unavailable. Reconnect and try again.");
    if (!streamClient) return setNotice("GetStream is still connecting. Please try again in a moment.");
    if (!callee?.id) return setNotice("This conversation does not have a valid call recipient.");
    if (activeCallRef.current || incomingCallRef.current) return setNotice("You are already handling a call.");
    try {
      const result = await apiRequest(API_BASE + "/calls/invite", {
        method: "POST",
        body: JSON.stringify({ conversationId, calleeId: callee.id, callType }),
      });
      const session = result.data.session;
      setActiveCall({
        sessionId: session.id,
        conversationId,
        callType,
        streamCallId: session.streamCallId,
        streamCallType: session.streamCallType,
        direction: "outgoing",
        status: "ringing",
        otherUser: callee,
      });
    } catch (error) {
      setNotice(error.message || "Could not start the call.");
    }
  }, [connected, socket, streamClient]);

  const endCall = useCallback(async (reason = "ended") => {
    const current = activeCallRef.current;
    if (!current || endingRef.current) return;
    endingRef.current = true;
    try {
      const call = streamClient?.call(current.streamCallType, current.streamCallId);
      if (call) {
        if (reason === "cancelled" && current.status === "ringing") {
          await call.leave({ reject: true, reason: "cancel" }).catch(() => {});
        } else {
          await call.endCall().catch(() => {});
        }
      }
      if (reason === "cancelled" && current.direction === "outgoing" && current.status === "ringing") {
        await apiRequest(API_BASE + "/calls/" + current.sessionId + "/cancel", { method: "POST", body: "{}" });
      } else {
        await apiRequest(API_BASE + "/calls/" + current.sessionId + "/end", { method: "POST", body: "{}" });
      }
    } catch (error) {
      setNotice(error.message || "The call could not be ended cleanly.");
    } finally {
      setActiveCall(null);
      endingRef.current = false;
    }
  }, [streamClient]);

  const acceptCall = useCallback(async () => {
    if (!incomingCall || !streamClient) return;
    const incoming = incomingCall;
    setIncomingCall(null);
    const streamCallType = incoming.streamCallType || (incoming.callType === "audio" ? "audio_call" : "default");
    try {
      const streamCall = streamClient.call(streamCallType, incoming.streamCallId);
      // The Accept tap is a user gesture: unlock remote audio on mobile browsers.
      Promise.resolve(streamCall.resumeAudio?.()).catch(() => {});
      // StreamCallMedia owns camera/microphone setup and joins exactly once.
      // Keeping media startup in one place avoids overlapping enable()/join()
      // calls during the incoming-call transition.
      await apiRequest(API_BASE + "/calls/" + incoming.sessionId + "/accept", { method: "POST", body: "{}" });
      setActiveCall({
        sessionId: incoming.sessionId,
        conversationId: incoming.conversationId,
        callType: incoming.callType,
        streamCallId: incoming.streamCallId,
        streamCallType,
        direction: "incoming",
        status: "connecting",
        otherUser: incoming.caller,
      });
    } catch (error) {
      const call = streamClient.call(streamCallType, incoming.streamCallId);
      await call.leave({ reject: true, reason: "decline" }).catch(() => {});
      setNotice(error.message || "Could not accept the call.");
    }
  }, [incomingCall, streamClient]);

  const rejectCall = useCallback(async () => {
    if (!incomingCall) return;
    const incoming = incomingCall;
    setIncomingCall(null);
    try {
      if (streamClient && incoming.streamCallId) {
        const call = streamClient.call(incoming.streamCallType || (incoming.callType === "audio" ? "audio_call" : "default"), incoming.streamCallId);
        await call.leave({ reject: true, reason: "decline" }).catch(() => {});
      }
      await apiRequest(API_BASE + "/calls/" + incoming.sessionId + "/reject", { method: "POST", body: "{}" });
    } catch (error) {
      setNotice(error.message || "Could not reject the call.");
    }
  }, [incomingCall, streamClient]);

  const openCallHistory = useCallback(async () => {
    setHistoryOpen(true);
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

  const handleJoined = useCallback((sessionId) => {
    apiRequest(API_BASE + "/calls/" + sessionId + "/started", {
      method: "POST", body: "{}",
    }).catch(error => setNotice(error.message || "Could not update call status."));
  }, []);

  const handleMediaError = useCallback((sessionId, error) => {
    setNotice(error?.message || "Could not connect to the call. Check microphone and camera permissions.");
    apiRequest(API_BASE + "/calls/" + sessionId + "/end", { method: "POST", body: "{}" }).catch(() => {});
    setActiveCall(current => current?.sessionId === sessionId ? null : current);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onIncoming = payload => {
      if (activeCallRef.current || incomingCallRef.current) {
        apiRequest(API_BASE + "/calls/" + payload.sessionId + "/reject", { method: "POST", body: "{}" }).catch(() => {});
        return;
      }
      setIncomingCall(payload);
      if (document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        const notification = new Notification(
          payload.callType === "audio" ? "Incoming audio call" : "Incoming video call",
          { body: (payload.caller?.name || "Someone") + " is calling you", tag: "glasschat-call-" + payload.sessionId }
        );
        notification.onclick = () => { window.focus(); notification.close(); };
      }
    };
    const onAccepted = payload => {
      setActiveCall(current => current?.sessionId === payload.sessionId
        ? { ...current, status: "connecting", streamCallId: payload.streamCallId, streamCallType: payload.streamCallType } : current);
    };
    const onConnected = payload => {
      setActiveCall(current => current?.sessionId === payload.sessionId
        ? { ...current, status: "active", startedAt: payload.startedAt } : current);
    };
    const onEnded = payload => {
      setIncomingCall(current => current?.sessionId === payload.sessionId ? null : current);
      if (activeCallRef.current?.sessionId === payload.sessionId) {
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
          if (call && !activeCallRef.current && !incomingCallRef.current) {
            setIncomingCall({
              sessionId: call.id,
              conversationId: call.conversationId,
              caller: call.createdBy,
              callType: call.callType,
              streamCallId: call.streamCallId,
              streamCallType: call.streamCallType,
              createdAt: call.createdAt,
            });
          }
        }
        const current = activeCallRef.current;
        if (current?.sessionId) {
          const result = await apiRequest(API_BASE + "/calls/" + current.sessionId);
          const latest = result.data?.session;
          if (!latest || ["ended", "rejected", "cancelled", "missed"].includes(latest.status)) {
            setActiveCall(null);
          } else {
            setActiveCall(value => value?.sessionId === current.sessionId
              ? { ...value, status: latest.status, startedAt: latest.startedAt || value.startedAt } : value);
          }
        }
      } catch { /* Keep a connected media session during transient network loss. */ }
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

  const streamCall = useMemo(() => activeCall?.streamCallId && streamClient
    ? streamClient.call(activeCall.streamCallType || (activeCall.callType === "audio" ? "audio_call" : "default"), activeCall.streamCallId)
    : null, [activeCall?.streamCallId, activeCall?.streamCallType, activeCall?.callType, streamClient]);
  const onCallJoined = useCallback(() => {
    if (activeCall?.sessionId) handleJoined(activeCall.sessionId);
  }, [activeCall?.sessionId, handleJoined]);
  const onCallError = useCallback(error => {
    if (activeCall?.sessionId) handleMediaError(activeCall.sessionId, error);
  }, [activeCall?.sessionId, handleMediaError]);

  return (
    <CallingContext.Provider value={value}>
      {streamClient ? <StreamVideo client={streamClient}>{children}</StreamVideo> : children}
      {incomingCall && <div className="call-backdrop call-incoming-backdrop" role="dialog" aria-modal="true" aria-label="Incoming call">
        <div className="call-dialog">
          <span className="call-eyebrow">GLASSCHAT · INCOMING CALL</span>
          <div className="call-avatar">
            {incomingCall.caller?.image
              ? <img src={incomingCall.caller.image} alt="" />
              : (incomingCall.caller?.name || "GC").slice(0, 1).toUpperCase()}
          </div>
          <h2>{incomingCall.caller?.name || "GlassChat user"}</h2>
          <p className="call-dialog-subtitle">is calling you</p>
          <div className="call-type-pill"><span aria-hidden="true">{incomingCall.callType === "audio" ? "◖" : "▣"}</span>{incomingCall.callType === "audio" ? "Voice call" : "Video call"}</div>
          <div className="call-dialog-actions">
            <button className="call-decline" onClick={rejectCall} aria-label="Decline call">
              <span className="call-action-icon call-action-decline-icon"><CallGlyph name="phone" /></span><span>Decline</span>
            </button>
            <button className="call-accept" onClick={acceptCall} disabled={!streamClient} aria-label="Accept call">
              <span className="call-action-icon"><CallGlyph name="phone" /></span><span>Accept</span>
            </button>
          </div>
        </div>
      </div>}
      {activeCall && <div className={"call-stage " + (activeCall.callType === "video" ? "is-video-call" : "is-audio-call")} role="dialog" aria-modal="true" aria-label="Active call">
        <div className="call-stage-top">
          <div className="call-stage-person">
            <div className="call-stage-avatar">
              {activeCall.otherUser?.image
                ? <img src={activeCall.otherUser.image} alt="" />
                : (activeCall.otherUser?.name || "G").slice(0, 1).toUpperCase()}
            </div>
            <div className="call-stage-identity">
              <strong>{activeCall.otherUser?.name || "GlassChat call"}</strong>
              <span>{activeCall.status === "ringing" ? "Calling…" : activeCall.status === "active" ? "Connected · " + Math.floor(elapsed / 60).toString().padStart(2, "0") + ":" + (elapsed % 60).toString().padStart(2, "0") : "Connecting…"}</span>
            </div>
          </div>
          <button className="call-close" aria-label="Close call" onClick={() => endCall(activeCall.status === "ringing" ? "cancelled" : "ended")}>×</button>
        </div>
        {streamCall && activeCall.status !== "ringing" ? (
          <div className="call-sdk-container">
            <StreamCall call={streamCall}>
              <StreamCallMedia
                call={streamCall}
                callType={activeCall.callType}
                onJoined={onCallJoined}
                onHangup={() => endCall("ended")}
                onError={onCallError}
                otherUser={activeCall.otherUser}
              />
            </StreamCall>
          </div>
        ) : (
          <div className="call-waiting">
            <div className="call-waiting-avatar">
              {activeCall.otherUser?.image
                ? <img src={activeCall.otherUser.image} alt="" />
                : (activeCall.otherUser?.name || "G").slice(0, 1).toUpperCase()}
            </div>
            <strong>{activeCall.status === "ringing" ? "Calling…" : "Connecting securely"}</strong>
            <span>{activeCall.status === "ringing" ? "Waiting for them to answer" : "Setting up your call"}</span>
            <button onClick={() => endCall(activeCall.status === "ringing" ? "cancelled" : "ended")}>
              {activeCall.status === "ringing" ? "Cancel call" : "End call"}
            </button>
          </div>
        )}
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
