import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { API_BASE } from '../api/client';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState({}); // userId -> { status, lastSeen }

  // Registry of listeners registered via `on()`, keyed by a unique id, so that
  // if the underlying socket is torn down and recreated (reconnect, re-login),
  // every previously-registered listener is automatically reattached to the
  // new socket. This avoids "I subscribed before the socket existed yet" races
  // that silently drop event handlers (e.g. notification badges never updating).
  const listenersRef = useRef(new Map()); // id -> { event, handler }
  const nextIdRef = useRef(0);

  function attachAll(socket) {
    for (const { event, handler } of listenersRef.current.values()) {
      socket.on(event, handler);
    }
  }

  useEffect(() => {
    if (!token || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setConnected(false);
      }
      return;
    }

    const socket = io(API_BASE, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      timeout: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('presence:bulk', (data) => {
      setPresence(prev => {
        const next = { ...prev };
        Object.values(data).flat().forEach(p => { next[p.userId] = { status: p.status, lastSeen: p.lastSeen }; });
        return next;
      });
    });

    socket.on('presence:update', ({ userId, status, lastSeen }) => {
      setPresence(prev => ({ ...prev, [userId]: { status, lastSeen } }));
    });

    // Reattach any listeners that were registered (by mounted components)
    // before this socket instance existed, or that survived a reconnect.
    attachAll(socket);

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, user]);

  const emit = useCallback((event, data, ack) => {
    if (socketRef.current) socketRef.current.emit(event, data, ack);
    else console.warn(`[socket] emit('${event}') dropped — no active connection`);
  }, []);

  // Stable subscription helper. Registers the handler in a durable registry
  // (so it survives socket recreation) and attaches it immediately if a
  // socket already exists. Returns an unsubscribe function.
  const on = useCallback((event, handler) => {
    const id = nextIdRef.current++;
    listenersRef.current.set(id, { event, handler });
    if (socketRef.current) socketRef.current.on(event, handler);
    return () => {
      listenersRef.current.delete(id);
      if (socketRef.current) socketRef.current.off(event, handler);
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket: socketRef.current, connected, presence, emit, on }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
