const React = require('react');
const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: jest.fn(),
  useIsFocused: () => true,
  createNavigationContainerRef: () => ({ isReady: () => false, navigate: jest.fn() }),
}));

jest.mock('../context/AuthProvider', () => {
  const React = require('react');
  return {
    AuthContext: React.createContext({ user: null, fetchUserProfile: jest.fn() }),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');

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
const PowerManageScreen = require('../screens/user/PowerManageScreen').default;
const BDCenterScreen = require('../screens/user/BDCenterScreen').default;
const YaroCoinIcon = require('../components/YaroCoinIcon').default;

describe('Power Manage command screen, BD/Agency hierarchy & YaroCoinIcon', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders PowerManageScreen with scoped rooms, stealth toggles, quotas and VIP controls', async () => {
    apiUtil.get.mockImplementation((url) => {
      if (url.includes('/official-powers/my')) {
        return Promise.resolve({
          data: {
            data: {
              hasAccess: true,
              user: { userId: 88888, name: 'Commander' },
              powers: {
                roomScope: 'selected',
                allowedRoomIds: ['10055', '20088'],
                canGhostEntry: true,
                canBypassRoomLock: true,
                canKickAnyUser: true,
                canMuteAnyUser: true,
                hasRoomImmunity: true,
                canGrantAssets: true,
                assetGrantMode: 'quota',
                canManageVip: true,
                ghostSettings: { stealthEnabled: true, hideEntryAndFrame: true },
              },
              quotas: [
                {
                  _id: 'q1',
                  assetName: 'Royal Phoenix Frame',
                  assetCategory: 'Frames',
                  availablePackages: [{ days: 7, remainingQuantity: 5, allocatedQuantity: 5 }],
                },
              ],
              assetPermissions: { canGrantAssets: true, mode: 'quota', isFullPower: false },
              vipPermissions: { canManageVip: true },
            },
          },
        });
      }
      if (url.includes('/official-powers/assets/catalog')) {
        return Promise.resolve({
          data: {
            data: {
              mode: 'quota',
              quotas: [
                {
                  _id: 'q1',
                  assetName: 'Royal Phoenix Frame',
                  assetCategory: 'Frames',
                  availablePackages: [{ days: 7, remainingQuantity: 5, allocatedQuantity: 5 }],
                },
              ],
              fullCatalog: [],
            },
          },
        });
      }
      if (url.includes('/official-powers/vip/plans')) {
        return Promise.resolve({
          data: {
            data: {
              vipPackages: [{ _id: 'v1', slug: 'vip-1', name: 'VIP 1' }],
              svipTiers: [{ _id: 's1', slug: 'svip-1', name: 'Knight SVIP' }],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    let root;
    await act(async () => {
      root = renderer.create(
        <AuthContext.Provider value={{ user: { userId: 88888 }, fetchUserProfile: jest.fn() }}>
          <PowerManageScreen />
        </AuthContext.Provider>
      );
    });

    const texts = root.root.findAllByType('Text').map((t) => {
      const c = t.props.children;
      return Array.isArray(c) ? c.join('') : String(c ?? '');
    });

    expect(texts).toContain('Power Manage');
    expect(texts).toContain('Ghost Invisible Mode');
    expect(texts).toContain('Hide Entry Effect & Frame');
    expect(texts).toContain('SELECTED ROOMS (2)');
    expect(texts.some((t) => t.includes('10055, 20088'))).toBe(true);
    expect(texts).toContain('Assets (1)');
    expect(texts).toContain('VIP Control');

    act(() => root.unmount());
  }, 15000);

  it('renders Ban & Device and Create Admin tabs when full power is assigned', async () => {
    apiUtil.get.mockImplementation((url) => {
      if (url.includes('/official-powers/my')) {
        return Promise.resolve({
          data: {
            data: {
              hasAccess: true,
              user: { userId: 99999, name: 'SupremeBoss' },
              powers: {
                isFullPower: true,
                canBanUser: true,
                canBanDevice: true,
                canManageAdmins: true,
                canGrantAssets: true,
                assetGrantMode: 'full',
                canManageVip: true,
              },
              quotas: [],
              assetPermissions: { canGrantAssets: true, mode: 'full', isFullPower: true },
              vipPermissions: { canManageVip: true },
              moderationPermissions: { canBanUser: true, canBanDevice: true, canBanRoom: true, isFullPower: true },
              adminPermissions: { canManageAdmins: true, isFullPower: true, allowedRoles: ['admin', 'superAdmin', 'bdLeader', 'bd', 'agency'] },
            },
          },
        });
      }
      if (url.includes('/official-powers/assets/catalog')) {
        return Promise.resolve({ data: { data: { mode: 'full', quotas: [], fullCatalog: [] } } });
      }
      if (url.includes('/official-powers/vip/plans')) {
        return Promise.resolve({ data: { data: { vipPackages: [], svipTiers: [] } } });
      }
      if (url.includes('/official-powers/bans/users')) {
        return Promise.resolve({ data: { data: { users: [] } } });
      }
      if (url.includes('/official-powers/bans/devices')) {
        return Promise.resolve({ data: { data: { devices: [] } } });
      }
      return Promise.resolve({ data: {} });
    });

    let fullRoot;
    await act(async () => {
      fullRoot = renderer.create(
        <AuthContext.Provider value={{ user: { userId: 99999 }, fetchUserProfile: jest.fn() }}>
          <PowerManageScreen />
        </AuthContext.Provider>
      );
    });

    const fullTexts = fullRoot.root.findAllByType('Text').map((t) => {
      const c = t.props.children;
      return Array.isArray(c) ? c.join('') : String(c ?? '');
    });

    expect(fullTexts).toContain('FULL POWER · ALL ROOMS');
    expect(fullTexts).toContain('All Assets');
    expect(fullTexts).toContain('VIP Control');
    expect(fullTexts).toContain('ID & Device Ban');
    expect(fullTexts).toContain('Create Admin');

    act(() => fullRoot.unmount());
  }, 15000);

  it('shows only Agency and Host invites on BD Center for regular BD, and adds BD for BD Leader', () => {
    let bdRoot;
    act(() => {
      bdRoot = renderer.create(
        <AuthContext.Provider value={{ user: { userId: 101, role: 'bd' } }}>
          <BDCenterScreen />
        </AuthContext.Provider>
      );
    });
    const bdTexts = bdRoot.root.findAllByType('Text').map((t) => String(t.props.children ?? ''));
    expect(bdTexts).toContain('Invite Agency');
    expect(bdTexts).toContain('Invite Host');
    expect(bdTexts).not.toContain('Invite BD');
    act(() => bdRoot.unmount());

    let leaderRoot;
    act(() => {
      leaderRoot = renderer.create(
        <AuthContext.Provider value={{ user: { userId: 102, role: 'bdLeader' } }}>
          <BDCenterScreen />
        </AuthContext.Provider>
      );
    });
    const leaderTexts = leaderRoot.root.findAllByType('Text').map((t) => String(t.props.children ?? ''));
    expect(leaderTexts).toContain('Invite BD');
    expect(leaderTexts).toContain('Invite Agency');
    expect(leaderTexts).toContain('Invite Host');
    act(() => leaderRoot.unmount());
  });

  it('renders YaroCoinIcon image', () => {
    let root;
    act(() => {
      root = renderer.create(<YaroCoinIcon size={20} />);
    });
    const tree = root.toJSON();
    expect(tree.type).toBe('Image');
    act(() => root.unmount());
  });
});
