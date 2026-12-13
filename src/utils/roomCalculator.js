export const CALCULATOR_MAX_THEME = 30;
export const CALCULATOR_DURATIONS = Array.from({ length: 60 }, (_, index) => index + 1);
export const calculatorSecondsLeft = (session, now = Date.now()) => {
  if (session?.status !== 'active') return 0;
  const end = Number(session.endsAt);
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
};
export const calculatorCountdown = seconds => seconds >= 60 ? Math.ceil(seconds / 60) + ' mins' : Math.max(0, seconds) + 's';
export const calculatorRoomMatches = (session, roomIds) => Boolean(session &&
  [session.roomId, session.canonicalRoomId].filter(Boolean).some(id => roomIds.map(String).includes(String(id))));
export const clampCalculatorPosition = (point, width, height, cardWidth = 144, cardHeight = 176, top = 76, bottom = 100) => ({
  x: Math.max(8, Math.min(Number(point.x) || 0, Math.max(8, width - cardWidth - 8))),
  y: Math.max(top, Math.min(Number(point.y) || 0, Math.max(top, height - cardHeight - bottom))),
});
export const requestCalculator = (socket, event, payload, timeoutMs = 12000) => new Promise((resolve, reject) => {
  if (!socket || socket.connected === false) { reject(new Error('Connection unavailable. Please reconnect and try again.')); return; }
  let settled = false;
  const timer = setTimeout(() => { settled = true; reject(new Error('No response. Please try again.')); }, timeoutMs);
  try {
    socket.emit(event, payload, response => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (response?.success) resolve(response.data);
      else reject(new Error(response?.message || 'Could not update Calculator. Please try again.'));
    });
  } catch (error) { settled = true; clearTimeout(timer); reject(error); }
});
