import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getSocket } from '../sockets';
import { calculatorRoomMatches, requestCalculator } from '../utils/roomCalculator';
export default function useRoomCalculator(roomId, roomIds = []) {
  const [session, setSession] = useState(null);
  const roomKey = [...new Set([roomId, ...roomIds].filter(Boolean).map(String))].sort().join('|');
  const currentKey = useRef(roomKey);
  const revision = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  currentKey.current = roomKey;
  useEffect(() => {
    let current = true;
    let socket;
    const ids = roomKey.split('|');
    revision.current += 1;
    setSession(null);
    const receive = state => { if (current && calculatorRoomMatches(state, ids)) { revision.current += 1; setSession(state); } };
    const detach = () => {
      socket?.off('connect', synchronize);
      socket?.off('room:calculator:started', receive);
      socket?.off('room:calculator:updated', receive);
      socket?.off('room:calculator:ended', receive);
    };
    const synchronize = async () => {
      const next = getSocket();
      if (next !== socket) {
        detach(); socket = next;
        socket?.on('connect', synchronize);
        socket?.on('room:calculator:started', receive);
        socket?.on('room:calculator:updated', receive);
        socket?.on('room:calculator:ended', receive);
      }
      if (!socket || !roomId) return;
      try {
        const version = revision.current;
        const state = await requestCalculator(socket, 'room:calculator:get', { roomId });
        if (current && version === revision.current && (!state || calculatorRoomMatches(state, ids))) { revision.current += 1; setSession(state || null); }
      } catch (_) { /* Preserve the current activity during a temporary disconnect. */ }
    };
    synchronize();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') synchronize(); });
    return () => { current = false; detach(); subscription.remove(); };
  }, [roomId, roomKey]);
  const change = useCallback(async (event, payload) => {
    if (!roomId) throw new Error('Join a room first.');
    const key = currentKey.current;
    const state = await requestCalculator(getSocket(), event, { roomId, ...payload });
    if (!mounted.current || key !== currentKey.current) throw new Error('The room changed. Please try again.');
    if (!calculatorRoomMatches(state, key.split('|'))) throw new Error('Calculator returned an invalid room.');
    revision.current += 1;
    setSession(state);
    return state;
  }, [roomId]);
  const start = useCallback((theme, durationMins) => change('room:calculator:start', { theme, durationMins }), [change]);
  const end = useCallback(() => change('room:calculator:end', {}), [change]);
  const share = useCallback(async state => {
    if (!roomId || !calculatorRoomMatches(state, currentKey.current.split('|'))) throw new Error('No activity to share.');
    await requestCalculator(getSocket(), 'voice_room:send_chat', { roomId, message: {
      id: 'calculator-share-' + Date.now(), text: 'Calculator activity: ' + state.theme + ' - open Calculator to view the ranking.', type: 'user',
    } });
  }, [roomId]);
  return { session, start, end, share };
}
