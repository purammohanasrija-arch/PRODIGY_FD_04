import { useEffect, useState, useCallback, useRef } from 'react';
import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import NewDMModal from '../components/NewDMModal';
import DiscoverRoomsModal from '../components/DiscoverRoomsModal';
import NotificationsModal from '../components/NotificationsModal';
import MembersModal from '../components/MembersModal';
import { roomsApi, notificationsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { ensureNotificationPermission, showDesktopNotification } from '../utils/desktopNotify';

export default function ChatLayout() {
  const { user } = useAuth();
  const { on, connected } = useSocket();
  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [modal, setModal] = useState(null); // 'newDM' | 'discover' | 'notifications' | 'members'
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const activeRoomRef = useRef(null);
  activeRoomRef.current = activeRoom;

  const refreshRooms = useCallback(() => {
    roomsApi.list().then(({ rooms }) => {
      setRooms(rooms);
      setLoadingRooms(false);
    });
  }, []);

  const refreshUnread = useCallback(() => {
    notificationsApi.list().then(({ unreadCount }) => setUnreadNotifications(unreadCount));
  }, []);

  useEffect(() => {
    refreshRooms();
    refreshUnread();
    ensureNotificationPermission();
  }, [refreshRooms, refreshUnread]);

  // Keep room list (last message, unread counts) live as messages arrive anywhere
  useEffect(() => {
    const offNew = on('message:new', (msg) => {
      setRooms(prev => prev.map(r => {
        if (r.id !== msg.room_id) return r;
        const isActiveAndFocused = activeRoomRef.current?.id === r.id && document.hasFocus();
        return {
          ...r,
          lastMessage: msg,
          unreadCount: (msg.sender_id !== user.id && !isActiveAndFocused) ? (r.unreadCount || 0) + 1 : r.unreadCount,
        };
      }));

      if (msg.sender_id !== user.id && activeRoomRef.current?.id !== msg.room_id) {
        showDesktopNotification(msg.sender_username, msg.content || 'Sent an attachment');
      }
    });

    const offNotif = on('notification:new', () => {
      setUnreadNotifications(c => c + 1);
    });

    // Another member added me to a group — drop it straight into the sidebar.
    const offRoomAdded = on('room:added', ({ room }) => {
      setRooms(prev => prev.some(r => r.id === room.id) ? prev : [{ ...room, unreadCount: 0, lastMessage: null }, ...prev]);
    });

    // I was removed from a group — if I had it open, back out to the empty state.
    const offRoomRemoved = on('room:removed', ({ roomId }) => {
      setRooms(prev => prev.filter(r => r.id !== roomId));
      if (activeRoomRef.current?.id === roomId) setActiveRoom(null);
    });

    return () => { offNew(); offNotif(); offRoomAdded(); offRoomRemoved(); };
  }, [on, user.id]);

  function selectRoom(room) {
    setActiveRoom(room);
    setRooms(prev => prev.map(r => r.id === room.id ? { ...r, unreadCount: 0 } : r));
    if (room.lastMessage) {
      roomsApi.markRead(room.id, room.lastMessage.id).catch(() => {});
    }
  }

  function handleRoomReady(room) {
    setRooms(prev => {
      const exists = prev.find(r => r.id === room.id);
      if (exists) return prev;
      return [{ ...room, unreadCount: 0, lastMessage: null }, ...prev];
    });
    setActiveRoom(room);
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-paper">
      <Sidebar
        rooms={rooms}
        activeRoomId={activeRoom?.id}
        onSelectRoom={selectRoom}
        onOpenDiscover={() => setModal('discover')}
        onOpenNewDM={() => setModal('newDM')}
        currentUser={user}
        unreadNotifications={unreadNotifications}
        onOpenNotifications={() => setModal('notifications')}
      />

      <div className="flex-1 flex flex-col relative">
        {!connected && (
          <div className="absolute top-0 left-0 right-0 bg-signal text-paper text-xs font-mono text-center py-1 z-10">
            Reconnecting…
          </div>
        )}
        {loadingRooms ? (
          <div className="flex-1 flex items-center justify-center text-inkmuted text-sm font-mono">Loading…</div>
        ) : (
          <ChatWindow room={activeRoom} onOpenMembers={() => setModal('members')} />
        )}
      </div>

      {modal === 'newDM' && (
        <NewDMModal onClose={() => setModal(null)} onRoomReady={handleRoomReady} />
      )}
      {modal === 'discover' && (
        <DiscoverRoomsModal onClose={() => setModal(null)} onRoomReady={handleRoomReady} />
      )}
      {modal === 'notifications' && (
        <NotificationsModal
          onClose={() => setModal(null)}
          onSelectRoom={selectRoom}
          rooms={rooms}
          refreshUnread={refreshUnread}
        />
      )}
      {modal === 'members' && activeRoom && (
        <MembersModal room={activeRoom} onClose={() => setModal(null)} />
      )}
    </div>
  );
}
