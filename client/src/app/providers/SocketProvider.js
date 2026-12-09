"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "@/components/auth/SessionProvider";

const SocketContext = createContext({ socket: null, connected: false });
const API_ORIGIN = new URL(process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").origin;

export function SocketProvider({ children }) {
  const { user, loading } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (loading || !user?.id) {
      setSocket(null);
      setConnected(false);
      return;
    }
    const connection = io(API_ORIGIN, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    connection.on("connect", onConnect);
    connection.on("disconnect", onDisconnect);
    connection.on("connect_error", onDisconnect);
    setSocket(connection);
    return () => {
      connection.off("connect", onConnect);
      connection.off("disconnect", onDisconnect);
      connection.off("connect_error", onDisconnect);
      connection.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [user?.id, loading]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
