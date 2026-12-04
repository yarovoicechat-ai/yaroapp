import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { BackHandler } from 'react-native';
import { GameContainer } from '../components/game/GameContainer';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 40, bottom: 20, left: 0, right: 0 }),
}));

jest.mock('../components/game/GameWebView', () => ({
  GameWebView: 'GameWebView',
}));

describe('GameContainer Presentation & Bottom-Sheet Behavior', () => {
  const defaultProps = {
    game: {
      id: 'greedy-king',
      gameId: 'greedy-king',
      title: 'Greedy King',
      gameUrl: 'https://games.yaroapp.in/greedy-king/',
    },
    sessionUrl: 'https://games.yaroapp.in/greedy-king/?sessionId=s1&ticket=t1',
    sessionId: 'sess_123',
    ticket: 'ticket_abc',
    coinsBalance: 25400,
    isFullscreen: false,
    onToggleFullscreen: jest.fn(),
    onClose: jest.fn(),
    onMinimize: jest.fn(),
    onRecharge: jest.fn(),
    onRefreshBalance: jest.fn(),
  };

  let backHandler;

  beforeEach(() => {
    jest.clearAllMocks();
    backHandler = null;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, handler) => {
      if (event === 'hardwareBackPress') {
        backHandler = handler;
      }
      return { remove: jest.fn() };
    });
  });

  it('renders pure GameWebView without native header bar controls', () => {
    let root;
    act(() => {
      root = renderer.create(<GameContainer {...defaultProps} />);
    });

    const instance = root.root;

    // Header chrome (Greedy King title, Coins badge, Recharge, Zoom, Minimize, Cut) must not render
    expect(instance.findAllByProps({ children: 'Greedy King' })).toHaveLength(0);
    expect(instance.findAllByProps({ accessibilityLabel: 'Recharge Coins' })).toHaveLength(0);
    expect(instance.findAllByProps({ accessibilityLabel: 'Minimize Game' })).toHaveLength(0);
    expect(instance.findAllByProps({ accessibilityLabel: 'Close Game' })).toHaveLength(0);
    expect(instance.findAllByProps({ accessibilityLabel: 'Enter Fullscreen' })).toHaveLength(0);

    // WebView still receives session, ticket, and authoritative coins balance
    const webView = instance.findByType('GameWebView');
    expect(webView).toBeDefined();
    expect(webView.props.url).toBe(defaultProps.sessionUrl);
    expect(webView.props.coinsBalance).toBe(25400);

    act(() => {
      root.unmount();
    });
  });

  it('handles hardware back button to minimize in bottom-sheet mode', () => {
    let root;
    act(() => {
      root = renderer.create(<GameContainer {...defaultProps} isFullscreen={false} />);
    });

    // Simulate Android hardware back press
    act(() => {
      if (backHandler) {
        backHandler();
      }
    });

    expect(defaultProps.onMinimize).toHaveBeenCalled();

    act(() => {
      root.unmount();
    });
  });

  it('handles hardware back button to exit fullscreen if currently fullscreen', () => {
    let root;
    act(() => {
      root = renderer.create(<GameContainer {...defaultProps} isFullscreen={true} />);
    });

    act(() => {
      if (backHandler) {
        backHandler();
      }
    });

    expect(defaultProps.onToggleFullscreen).toHaveBeenCalled();

    act(() => {
      root.unmount();
    });
  });
});
