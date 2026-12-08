const React = require('react');
const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: (cb) => {
    const ReactLocal = require('react');
    ReactLocal.useEffect(() => cb(), [cb]);
  },
  useIsFocused: () => true,
}));

jest.mock('../context/AuthProvider', () => {
  const ReactLocal = require('react');
  return {
    AuthContext: ReactLocal.createContext({
      user: { userId: 1001, name: 'Test Agency', coins: 5000, diamonds: 2500, beans: 12000 },
      setUser: jest.fn(),
      fetchUserProfile: jest.fn(),
    }),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 16, left: 0, right: 0 }),
}));

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'MaterialCommunityIcons');
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  Svg: 'Svg',
  Circle: 'Circle',
  Path: 'Path',
}));
jest.mock('react-native-device-info', () => ({
  getUniqueId: jest.fn(async () => 'test-device'),
}));

jest.mock('../services/BillingService', () => ({
  __esModule: true,
  default: {
    init: jest.fn(async () => false),
    getProducts: jest.fn(async () => []),
    purchaseProduct: jest.fn(),
  },
  parseBillingError: jest.fn((e) => e?.message || 'Error'),
  GoogleBillingResponseCode: {},
}));

jest.mock('../components/EconomyEarnings', () => () => 'EconomyEarnings');

jest.mock('../utils/apiUtil', () => ({
  apiUtil: {
    get: jest.fn(async () => ({
      data: {
        success: true,
        data: {
          agency: { name: 'Star Agency', code: 'AGY-1001', balance: 0, totalBeans: 5000000, commissionRate: 4 },
          hosts: [],
          pendingApplications: [],
          sentInvitations: [],
          invitedAgencies: [],
        },
      },
    })),
    post: jest.fn(),
    patch: jest.fn(),
  },
  exchangeCoins: jest.fn(),
}));

jest.mock('../utils/AlertService', () => ({
  AlertService: {
    show: jest.fn(),
    showSuccess: jest.fn(),
    showError: jest.fn(),
  },
}));

const Wallet = require('../screens/user/Wallet').default;
const AgencyCenterScreen = require('../screens/user/AgencyCenterScreen').default;
const { RateTierModal, COMMISSION_STEPS } = require('../components/agency/AgencyCenterShared');

describe('Wallet screen recovery and Agency Center tiers/invite cleanup', () => {
  it('renders Wallet screen without crashing and shows only Coins & Beans tabs', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(<Wallet />);
    });
    const textContent = tree.root
      .findAllByType('Text')
      .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children ?? '')));

    expect(textContent).toContain('Coins');
    expect(textContent).toContain('Beans');
    expect(textContent.join(' ')).not.toContain('Offline Coin Sellers');
    await act(async () => {
      tree.unmount();
    });
  });

  it('configures COMMISSION_STEPS as 2%, 5M->4%, 10M->6%, 50M->8%, 100M->10%, 300M->12%', () => {
    expect(COMMISSION_STEPS).toEqual([
      { percent: 2, threshold: 0, label: '0' },
      { percent: 4, threshold: 5000000, label: '5M' },
      { percent: 6, threshold: 10000000, label: '10M' },
      { percent: 8, threshold: 50000000, label: '50M' },
      { percent: 10, threshold: 100000000, label: '100M' },
      { percent: 12, threshold: 300000000, label: '300M' },
    ]);
  });

  it('hides Gift Bonus and Invite Agency sections on AgencyCenterScreen', async () => {
    let tree;
    await act(async () => {
      tree = renderer.create(<AgencyCenterScreen />);
    });
    const allText = tree.root
      .findAllByType('Text')
      .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children ?? '')))
      .join(' | ');

    expect(allText).toContain('Current Commission Rate');
    expect(allText).toContain('Max 12%');
    expect(allText).toContain('Invite Host');
    expect(allText).not.toContain('Gift Bonus');
    expect(allText).not.toContain('Max 15%');
    expect(allText).not.toContain('Invite Agency');
    expect(allText).not.toContain('Invite Agency List');
    expect(allText).not.toContain('Invite Agency Income');

    await act(async () => {
      tree.unmount();
    });
  });

  it('renders RateTierModal with 2%..12% labels and thresholds', () => {
    let modalTree;
    act(() => {
      modalTree = renderer.create(
        <RateTierModal visible variant="commission" currentPercent={4} currentVolume={5000000} onClose={jest.fn()} />
      );
    });
    const modalText = modalTree.root
      .findAllByType('Text')
      .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children ?? '')))
      .join(' | ');
    expect(modalText).toContain('2%');
    expect(modalText).toContain('4%');
    expect(modalText).toContain('6%');
    expect(modalText).toContain('8%');
    expect(modalText).toContain('10%');
    expect(modalText).toContain('12%');
    expect(modalText).toContain('5M');
    expect(modalText).toContain('300M');
    act(() => {
      modalTree.unmount();
    });
  });
});
