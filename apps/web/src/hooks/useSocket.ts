import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const SOCKET_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
  (process.env.NODE_ENV === 'development'
    ? process.env.NEXT_PUBLIC_LOCAL_BACKEND_URL || 'http://localhost:4000'
    : '');

export function useSocket(namespace = '') {
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    let active = true;
    let socket: Socket | null = null;

    const init = async () => {
      if (!SOCKET_URL) {
        return;
      }
      let token = localStorage.getItem('accessToken');
      if (!token) {
        try {
          const res = await fetch('/api/auth/socket-token', {
            credentials: 'include',
            cache: 'no-store',
          });
          if (res.ok) {
            const data = await res.json();
            if (typeof data?.token === 'string') {
              token = data.token;
            }
          }
        } catch {
          // Ignore network error; warn below if still unauthenticated
        }
      }

      if (!active) return;

      if (!token) {
        console.warn('Socket connection aborted: No authentication token found.');
        return;
      }

      socket = io(`${SOCKET_URL}${namespace}`, {
        auth: { token },
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
      });

      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('🟢 Socket.IO Connected');
        setIsConnected(true);
      });

      socket.on('disconnect', () => {
        console.log('🔴 Socket.IO Disconnected');
        setIsConnected(false);
      });

      socket.on('connect_error', (error) => {
        console.error('❌ Socket.IO Connection Error:', error);
      });
    };

    void init();

    return () => {
      active = false;
      socket?.disconnect();
    };
  }, [namespace]);

  const joinRoom = (room: string) => {
    socketRef.current?.emit('join_room', room);
  };

  const leaveRoom = (room: string) => {
    socketRef.current?.emit('leave_room', room);
  };

  return { socket: socketRef.current, isConnected, joinRoom, leaveRoom };
}
