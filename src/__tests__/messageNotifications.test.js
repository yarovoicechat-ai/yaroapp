import notifee, { AndroidStyle, EventType } from '@notifee/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiUtil } from '../utils/apiUtil';
import { showMessageNotification, handleMessageNotificationEvent } from '../utils/MessageNotificationService';
jest.mock('../utils/apiUtil', () => ({ apiUtil: { post: jest.fn(async () => ({ data: { success: true } })) } }));
const data = { type: 'message', conversationId: '1234567890abcdef12345678', senderId: 'sender', senderName: 'Sender', messageId: 'abcdef1234567890abcdef12', body: 'Hello' };
const event = (id, input) => ({ type: EventType.ACTION_PRESS, detail: { notification: { id: 'chat-' + data.conversationId, data }, pressAction: { id }, input } });
beforeEach(async () => { jest.clearAllMocks(); apiUtil.post.mockResolvedValue({ data: { success: true } }); await AsyncStorage.clear(); });
test('shows messaging history with inline reply and mark-as-read actions', async () => {
  await showMessageNotification(data);
  expect(notifee.displayNotification).toHaveBeenLastCalledWith(expect.objectContaining({
    data: expect.objectContaining({ type: 'message' }),
    android: expect.objectContaining({ style: expect.objectContaining({ type: AndroidStyle.MESSAGING, messages: [expect.objectContaining({ text: 'Hello', person: expect.objectContaining({ name: 'Sender' }) })] }),
      actions: [expect.objectContaining({ title: 'Reply', input: expect.objectContaining({ allowFreeFormInput: true }) }), expect.objectContaining({ title: 'Mark as read' })] }),
  }));
});
test('concurrent arrivals keep both messages and duplicate push is ignored', async () => {
  await Promise.all([showMessageNotification(data), showMessageNotification({ ...data, messageId: 'second', body: 'Second' })]);
  await showMessageNotification(data);
  expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  expect(notifee.displayNotification.mock.calls[1][0].android.style.messages.map(item => item.text)).toEqual(['Hello', 'Second']);
});
test('reply sends to the correct conversation with idempotency, then clears notification', async () => {
  await showMessageNotification(data);
  expect((await handleMessageNotificationEvent(event('reply-message', 'Reply text'))).action).toBe('reply');
  expect(apiUtil.post).toHaveBeenCalledWith('/chat/send', expect.objectContaining({ receiverId: 'sender', conversationId: data.conversationId, content: 'Reply text', requestId: expect.stringMatching(/^reply-/) }), expect.any(Object));
  expect(notifee.cancelNotification).toHaveBeenCalledWith('chat-' + data.conversationId);
});
test('failed reply keeps the notification and draft; retry uses the same request ID', async () => {
  await showMessageNotification(data);
  apiUtil.post.mockRejectedValueOnce(new Error('offline'));
  expect((await handleMessageNotificationEvent(event('reply-message', 'Retry me'))).action).toBe('failed');
  expect(notifee.cancelNotification).not.toHaveBeenCalled();
  expect(notifee.displayNotification).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ replyDraft: 'Retry me' }), android: expect.objectContaining({ subText: expect.stringContaining('Reply not sent') }) }));
  const firstId = apiUtil.post.mock.calls[0][1].requestId;
  await handleMessageNotificationEvent(event('reply-message', 'Retry me'));
  expect(apiUtil.post.mock.calls[1][1].requestId).toBe(firstId);
});
test('empty reply leaves unread notification in place without making an API call', async () => {
  expect((await handleMessageNotificationEvent(event('reply-message', '  '))).action).toBe('ignored');
  expect(apiUtil.post).not.toHaveBeenCalled();
  expect(notifee.cancelNotification).not.toHaveBeenCalled();
});
test('mark as read waits for server success and keeps notification on failure', async () => {
  await showMessageNotification(data);
  apiUtil.post.mockRejectedValueOnce(new Error('offline'));
  expect((await handleMessageNotificationEvent(event('mark-message-read'))).action).toBe('failed');
  expect(notifee.cancelNotification).not.toHaveBeenCalled();
  await handleMessageNotificationEvent(event('mark-message-read'));
  expect(apiUtil.post).toHaveBeenLastCalledWith('/chat/seen', { conversationId: data.conversationId }, expect.any(Object));
  expect(notifee.cancelNotification).toHaveBeenCalledTimes(1);
});
test('notification tap persists the exact conversation for cold launch', async () => {
  await handleMessageNotificationEvent({ ...event('open-message'), type: EventType.PRESS });
  expect(JSON.parse(await AsyncStorage.getItem('pendingMessage'))).toEqual(data);
});
test('over-limit replies are retained as editable drafts instead of disappearing', async () => {
  expect((await handleMessageNotificationEvent(event('reply-message', 'x'.repeat(51)))).action).toBe('failed');
  expect(apiUtil.post).not.toHaveBeenCalled();
  expect(notifee.displayNotification).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ replyDraft: 'x'.repeat(51) }) }));
});
