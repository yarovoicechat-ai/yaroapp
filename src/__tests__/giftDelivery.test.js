import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Animated, Text, Image } from 'react-native';
import { getSocket } from '../sockets';
import { useGiftQueue } from '../components/gift/hooks/useGiftQueue';
import { useGiftSocket } from '../components/gift/hooks/useGiftSocket';
import GiftAnimationEngine from '../components/gift/GiftAnimationEngine';
import GiftCombo from '../components/gift/GiftCombo';
import GiftCard from '../components/gift/GiftCard';

jest.mock('../sockets', () => ({ getSocket: jest.fn() }));
jest.mock('../utils/apiUtil', () => ({ API_BASE_URL: 'https://api.yaroapp.in/api' }));
jest.mock('../components/GiftMedia', () => 'GiftMedia');
jest.mock('react-native-linear-gradient', () => 'Gradient');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');

let queue;
let tree;
function GiftQueue() {
  queue = useGiftQueue();
  return null;
}
function GiftListener(props) {
  useGiftSocket(props);
  return null;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('media completion advances the queue and an old completion cannot skip the next gift', async () => {
  await act(async () => {
    tree = renderer.create(<GiftQueue />);
  });
  await act(async () =>
    queue.enqueue({ animationId: 'first', gift: { id: 'rose' } }),
  );
  await act(async () =>
    queue.enqueue({ animationId: 'second', gift: { id: 'car' } }),
  );
  expect(queue.activeAnimation.id).toBe('first');
  await act(async () => queue.completeAnimation('first'));
  expect(queue.activeAnimation.id).toBe('second');
  await act(async () => queue.completeAnimation('first'));
  expect(queue.activeAnimation.id).toBe('second');
  await act(async () => queue.completeAnimation('second'));
  expect(queue.activeAnimation).toBe(null);
});

test('leaving a room clears the animation timeout and pending gifts', async () => {
  const scheduled = jest.spyOn(global, 'setTimeout');
  const cancelled = jest.spyOn(global, 'clearTimeout');
  await act(async () => {
    tree = renderer.create(<GiftQueue />);
  });
  await act(async () =>
    queue.enqueue({ animationId: 'first', gift: { id: 'rose' } }),
  );
  const timerIndex = scheduled.mock.calls.findIndex(([, delay]) => delay === 8700);
  expect(timerIndex).toBeGreaterThanOrEqual(0);
  const timer = scheduled.mock.results[timerIndex].value;
  await act(async () => tree.unmount());
  tree = null;
  expect(cancelled).toHaveBeenCalledWith(timer);
});

test('remote gift retains its playback duration after a slow load and reloads a repeated gift', async () => {
  const start = jest.fn();
  const sequence = jest.spyOn(Animated, 'sequence').mockReturnValue({ start, stop: jest.fn() });
  const complete = jest.fn();
  const gift = { image: 'https://api.yaroapp.in/uploads/bear.gif', name: 'Bear' };
  await act(async () => {
    tree = renderer.create(<GiftAnimationEngine animation={{ id: 'first', gift }} onAnimationComplete={complete} />);
  });
  await act(async () => jest.advanceTimersByTime(2500));
  expect(sequence).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
  await act(async () => tree.root.findByType('GiftMedia').props.onLoad());
  expect(sequence).toHaveBeenCalledTimes(1);
  await act(async () => start.mock.calls[0][0]({ finished: true }));
  expect(complete).toHaveBeenCalledWith('first');
  await act(async () => {
    tree.update(<GiftAnimationEngine animation={{ id: 'second', gift }} onAnimationComplete={complete} />);
  });
  expect(sequence).toHaveBeenCalledTimes(1);
  await act(async () => tree.root.findByType('GiftMedia').props.onLoad());
  expect(sequence).toHaveBeenCalledTimes(2);
});

test('unloadable gift releases the queue after a bounded load wait', async () => {
  const complete = jest.fn();
  await act(async () => {
    tree = renderer.create(<GiftAnimationEngine animation={{ id: 'failed', gift: { image: 'https://api.yaroapp.in/uploads/missing.gif' } }} onAnimationComplete={complete} />);
  });
  await act(async () => jest.advanceTimersByTime(3999));
  expect(complete).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(1));
  expect(complete).toHaveBeenCalledWith('failed');
});

test('gift listeners preserve other subscribers and match legacy room aliases', async () => {
  const listeners = new Map();
  const socket = {
    connected: true,
    emit: jest.fn(),
    on: jest.fn((event, callback) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(callback);
    }),
    off: jest.fn((event, callback) => listeners.get(event)?.delete(callback)),
  };
  const otherSubscriber = jest.fn();
  socket.on('gift:animation', otherSubscriber);
  getSocket.mockReturnValue(socket);
  const received = jest.fn();
  await act(async () => {
    tree = renderer.create(
      <GiftListener
        roomId="10000123"
        currentUserId="viewer"
        onGiftAnimation={received}
      />,
    );
  });
  const deliver = payload =>
    listeners.get('gift:animation').forEach(callback => callback(payload));
  await act(async () =>
    deliver({
      roomId: '0000000123',
      animationId: 'first',
      sender: { id: 'sender' },
    }),
  );
  expect(received).toHaveBeenCalledTimes(1);
  await act(async () =>
    deliver({
      roomId: 'another-room',
      animationId: 'second',
      sender: { id: 'sender' },
    }),
  );
  expect(received).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
  tree = null;
  expect(listeners.get('gift:animation')).toEqual(new Set([otherSubscriber]));
  expect(
    socket.off.mock.calls.every(
      ([, callback]) => typeof callback === 'function',
    ),
  ).toBe(true);
});

test('useGiftSocket ignores self gifts across all user ID formats (_id, userId, id, currentUser)', async () => {
  const listeners = new Map();
  const socket = {
    connected: true,
    emit: jest.fn(),
    on: jest.fn((event, callback) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(callback);
    }),
    off: jest.fn((event, callback) => listeners.get(event)?.delete(callback)),
  };
  getSocket.mockReturnValue(socket);
  const onReceived = jest.fn();
  const onAnim = jest.fn();

  await act(async () => {
    tree = renderer.create(
      <GiftListener
        roomId="room_1"
        currentUserId="numeric_123"
        currentUser={{ _id: 'mongo_456', userId: 'numeric_123' }}
        onGiftReceived={onReceived}
        onGiftAnimation={onAnim}
      />,
    );
  });

  const deliverAnim = (payload) => listeners.get('gift:animation')?.forEach((cb) => cb(payload));
  const deliverRecv = (payload) => listeners.get('gift:received')?.forEach((cb) => cb(payload));

  // Self send by mongo ObjectId
  await act(async () => {
    deliverAnim({ roomId: 'room_1', animationId: 'a1', sender: { _id: 'mongo_456' } });
    deliverRecv({ roomId: 'room_1', transactionId: 't1', sender: { _id: 'mongo_456' } });
  });
  expect(onAnim).not.toHaveBeenCalled();
  expect(onReceived).not.toHaveBeenCalled();

  // Another user send
  await act(async () => {
    deliverAnim({ roomId: 'room_1', animationId: 'a2', sender: { _id: 'other_user' } });
    deliverRecv({ roomId: 'room_1', transactionId: 't2', sender: { _id: 'other_user' } });
  });
  expect(onAnim).toHaveBeenCalledTimes(1);
  expect(onReceived).toHaveBeenCalledTimes(1);
});

test('GiftCombo and GiftCard never render gift URLs as Text', async () => {
  const urlGift = {
    _id: 'g_svga',
    name: 'https://api.yaroapp.in/uploads/gifts/dragon.svga',
    icon: 'https://api.yaroapp.in/uploads/gifts/dragon.svga',
    image: 'https://api.yaroapp.in/uploads/gifts/dragon.svga',
    price: 500,
  };

  let comboTree;
  await act(async () => {
    comboTree = renderer.create(
      <GiftCombo
        comboCount={3}
        quantity={1}
        gift={urlGift}
        giftName={urlGift.name}
        giftIcon={urlGift.icon}
      />,
    );
  });
  const comboTexts = comboTree.root.findAllByType(Text).map((n) => String(n.props.children));
  expect(comboTexts.some((t) => /https?:\/\//i.test(t))).toBe(false);
  expect(comboTexts.some((t) => /Combo/i.test(t))).toBe(true);
  act(() => {
    comboTree.unmount();
  });

  let cardTree;
  await act(async () => {
    cardTree = renderer.create(
      <GiftCard gift={urlGift} isSelected={false} onSelect={jest.fn()} />,
    );
  });
  const cardTexts = cardTree.root.findAllByType(Text).map((n) => String(n.props.children));
  expect(cardTexts.some((t) => /https?:\/\//i.test(t))).toBe(false);
  expect(cardTexts).toContain('Dragon');
  act(() => {
    cardTree.unmount();
  });

  const pngUrlGift = {
    ...urlGift,
    name: 'Rose Crown',
    icon: 'https://api.yaroapp.in/uploads/gifts/rose.png',
    image: 'https://api.yaroapp.in/uploads/gifts/rose.png',
  };
  let pngComboTree;
  await act(async () => {
    pngComboTree = renderer.create(
      <GiftCombo
        comboCount={2}
        gift={pngUrlGift}
        giftName={pngUrlGift.name}
        giftIcon={pngUrlGift.icon}
      />,
    );
  });
  const pngComboImages = pngComboTree.root.findAllByType(Image);
  expect(pngComboImages.length).toBeGreaterThan(0);
  expect(pngComboImages[0].props.source).toEqual({ uri: pngUrlGift.image });
  act(() => {
    pngComboTree.unmount();
  });
});

test('GiftAnimationEngine plays svga stored on gift.image without passing svga as fallbackSource', async () => {
  await act(async () => {
    tree = renderer.create(
      <GiftAnimationEngine
        animation={{
          id: 'svga_img_only',
          gift: {
            id: 'g2',
            name: 'Phoenix',
            image: 'https://api.yaroapp.in/uploads/gifts/phoenix.svga',
            icon: 'https://api.yaroapp.in/uploads/gifts/phoenix.svga',
          },
          sender: { name: 'Ayaan' },
          receivers: [{ id: 'u2', name: 'Host' }],
        }}
        onAnimationComplete={jest.fn()}
        fullScreen
      />,
    );
  });
  const media = tree.root.findByType('GiftMedia');
  expect(media.props.source).toBe('https://api.yaroapp.in/uploads/gifts/phoenix.svga');
  expect(media.props.fallbackSource).toBeUndefined();
});
