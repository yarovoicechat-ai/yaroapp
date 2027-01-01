import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { apiUtil } from '../utils/apiUtil';
import { getSocket } from '../sockets';

let inboxInFlight = null;
let inboxLastFetchAt = 0;
let inboxCachedList = null;

export default function useInboxMessages(enabled = true) {
  const [conversations, setConversations] = useState(() => inboxCachedList || []);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async (force = false) => {
    if (!enabled) return;
    const now = Date.now();
    if (!force && inboxInFlight) return inboxInFlight;
    if (!force && inboxCachedList && now - inboxLastFetchAt < 5000) {
      setConversations(inboxCachedList);
      return;
    }
    if (!inboxCachedList) setLoading(true);
    inboxInFlight = (async () => {
      try {
        const response = await apiUtil.get('/chat/conversations');
        const list = response.data?.data?.conversations || response.data?.data || [];
        const normalized = Array.isArray(list) ? list : [];
        inboxCachedList = normalized;
        inboxLastFetchAt = Date.now();
        setConversations(normalized);
      } catch (_) {} finally {
        inboxInFlight = null;
        setLoading(false);
      }
    })();
    return inboxInFlight;
  }, [enabled]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  useEffect(() => {
    if (!enabled) return;
    refresh();

    const socket = getSocket();
    const changed = () => { refresh(); };
    const read = ({ conversationId, unreadCount }) => {
      setConversations(items => items.map(item =>
        String(item._id) === String(conversationId)
          ? { ...item, unreadCount: Math.max(0, Number(unreadCount) || 0) }
          : item
      ));
    };

    socket?.on('newMessageNotification', changed);
    socket?.on('chatUnreadUpdated', read);
    socket?.on('messagesSeen', changed);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });

    return () => {
      socket?.off('newMessageNotification', changed);
      socket?.off('chatUnreadUpdated', read);
      socket?.off('messagesSeen', changed);
      sub.remove();
    };
  }, [enabled, refresh]);

  const totalUnread = conversations.reduce(
    (sum, item) => sum + Math.max(0, Number(item.unreadCount) || 0),
    0
  );

  return { conversations, loading, refresh, unreadCount: totalUnread };
}
