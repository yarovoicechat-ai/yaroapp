const React = require('react');
const fs = require('fs');
const path = require('path');
const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb) => {
    const React = require('react');
    React.useEffect(() => cb(), []);
  },
  useIsFocused: () => true,
  TabActions: { jumpTo: jest.fn((name) => ({ type: 'JUMP_TO', payload: { name } })) },
  createNavigationContainerRef: () => ({ isReady: () => false, navigate: jest.fn() }),
}));

jest.mock('../context/AuthProvider', () => {
  const React = require('react');
  return {
    AuthContext: React.createContext({ user: null, setUser: jest.fn() }),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'MaterialCommunityIcons');
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  Circle: 'Circle',
  Path: 'Path',
}));

jest.mock('../utils/apiUtil', () => ({
  apiUtil: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
  },
}));

jest.mock('../utils/AlertService', () => ({
  AlertService: {
    showError: jest.fn(),
    showSuccess: jest.fn(),
    show: jest.fn(),
  },
}));

const { AuthContext } = require('../context/AuthProvider');
const { apiUtil } = require('../utils/apiUtil');
const HostCenterScreen = require('../screens/user/HostCenterScreen').default;
const AgencyCenterScreen = require('../screens/user/AgencyCenterScreen').default;
const {
  formatCompactBeans,
  getMonthMetadata,
  COMMISSION_STEPS,
  GIFT_BONUS_STEPS,
} = require('../components/agency/AgencyCenterShared');

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
});

test('AgencyCenterShared helper utilities compute expected commission ranges and month labels', () => {
  expect(formatCompactBeans(0)).toBe('0');
  expect(formatCompactBeans(100000)).toBe('100K');
  expect(formatCompactBeans(2000000)).toBe('2M');
  expect(COMMISSION_STEPS.map((s) => s.percent)).toEqual([2, 4, 6, 8, 10, 12]);
  expect(GIFT_BONUS_STEPS.map((s) => s.percent)).toEqual([0, 5, 10, 15]);

  const meta = getMonthMetadata(2026, 12);
  expect(meta.yearMonthLabel).toBe('2026/12');
  expect(meta.rangeLabel).toBe('12/01 - 12/31');
  expect(meta.recentDays.length).toBeGreaterThan(0);
});

const collectText = (tree) => {
  const { Text } = require('react-native');
  return tree.root
    .findAllByType(Text)
    .map((node) => {
      const ch = node.props?.children;
      return Array.isArray(ch) ? ch.join('') : String(ch ?? '');
    })
    .join(' | ');
};

test('HostCenterScreen renders reference sections: Total Income, Gift Income, Lucky Wheel Reward, Room Data', async () => {
  apiUtil.get.mockImplementation((url) => {
    if (url === '/agency/host-center') {
      return Promise.resolve({
        data: {
          success: true,
          data: {
            host: {
              userId: 609873873,
              name: 'Web Duniya',
              isHost: true,
              hostStatus: 'approved',
              beans: 0,
              agency: { agencyName: 'ABHI', agencyCode: 'AGY-10882', agencyLogo: '' },
            },
          },
        },
      });
    }
    return Promise.resolve({ data: { success: true, data: { invitations: [] } } });
  });

  let tree;
  await act(async () => {
    tree = renderer.create(
      <AuthContext.Provider value={{ user: { userId: 609873873, name: 'Web Duniya', isHost: true } }}>
        <HostCenterScreen />
      </AuthContext.Provider>
    );
  });

  const text = collectText(tree);
  expect(text).toContain('Host Center');
  expect(text).toContain('My Agency');
  expect(text).toContain('ABHI');
  expect(text).toContain('Total Income');
  expect(text).toContain('Gift Income(');
  expect(text).toContain('Lucky Wheel Reward');
  expect(text).toContain('Room Data');
  expect(text).toContain('Video Duration');
  expect(text).toContain('Mic Duration');
  await act(async () => {
    tree.unmount();
  });
});

test('AgencyCenterScreen renders Current Commission Rate (2%-12%), My Agency Income, Host controls, and omits Gift Bonus & Agency Invite', async () => {
  apiUtil.get.mockResolvedValue({
    data: {
      success: true,
      data: {
        agency: {
          name: 'Web Duniya',
          code: 'AGY-609873873',
          ownerId: 609873873,
          ownerName: 'Web Duniya',
          commissionRate: 4,
          balance: 0,
          totalHosts: 2,
          totalBeans: 0,
        },
        hosts: [{ _id: '1', userId: 111, name: 'H1', beans: 0 }],
        pendingApplications: [],
        sentInvitations: [],
        invitedAgencies: [],
      },
    },
  });

  let tree;
  await act(async () => {
    tree = renderer.create(
      <AuthContext.Provider value={{ user: { userId: 609873873, name: 'Web Duniya', isAgency: true }, setUser: jest.fn() }}>
        <AgencyCenterScreen />
      </AuthContext.Provider>
    );
  });

  const text = collectText(tree);
  expect(text).toContain('Agency Center');
  expect(text).toContain('Current Commission Rate:');
  expect(text).toContain('Max 12%');
  expect(text).toContain('My Agency Income');
  expect(text).not.toContain('Invite Agency Income');
  expect(text).not.toContain('Gift Bonus Rate');
  expect(text).toContain('Number of Hosts');
  expect(text).toContain('Invite Host');
  expect(text).not.toContain('Invite Agency');
  expect(text).toContain('Host List');
  expect(text).not.toContain('Invite Agency List');
  expect(text).toContain('Host Application');
  await act(async () => {
    tree.unmount();
  });
});

test('BottomTabsNavigator keeps detachInactiveScreens disabled and freezeOnBlur off so tab views always switch', () => {
  const navSource = fs.readFileSync(
    path.join(__dirname, '../navigation/BottomTabsNavigator.js'),
    'utf8'
  );
  expect(navSource).toContain('detachInactiveScreens={false}');
  expect(navSource).toContain('freezeOnBlur: false');
  expect(navSource).toContain('pointerEvents="none"');
});

test('formatCompactBalance renders K/M compact coin values accurately and resolveDisplayId shows 1000000443 cleanly', () => {
  const { formatCompactBalance } = require('../utils/numberUtil');
  const { resolveDisplayId } = require('../utils/identityId');

  expect(formatCompactBalance(950)).toBe('950');
  expect(formatCompactBalance(1000)).toBe('1K');
  expect(formatCompactBalance(1500)).toBe('1.5K');
  expect(formatCompactBalance(1990)).toBe('1.9K');
  expect(formatCompactBalance(1000000)).toBe('1M');
  expect(formatCompactBalance(1500000)).toBe('1.5M');

  expect(resolveDisplayId({ userId: 1000000443 })).toEqual({ effectiveId: '1000000443', isUnique: false });
  expect(resolveDisplayId({ userId: 1000000443, officialDisplayId: 'null', customDisplayId: 'undefined' })).toEqual({
    effectiveId: '1000000443',
    isUnique: false,
  });
});
