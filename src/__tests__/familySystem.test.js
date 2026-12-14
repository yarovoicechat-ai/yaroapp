import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import {
  FAMILY_CREATION_COST,
  FAMILY_FREE_WEALTH_LEVEL,
  FAMILY_LEVELS,
  getFamilyLevelConfig,
} from '../components/family/familyConfig';
import FamilyHonorView from '../components/family/FamilyHonorView';
import FamilyMyDashboard from '../components/family/FamilyMyDashboard';
import {
  CongratulationsJoinModal,
  FamilyLevelModal,
  FamilyTasksModal,
  FamilySupportModal,
} from '../components/family/FamilySubModals';
import FamilyScreen from '../screens/user/FamilyScreen';
import { AuthContext } from '../context/AuthProvider';
import { useVoiceRoom } from '../context/VoiceRoomContext';
import { apiUtil } from '../utils/apiUtil';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
  createNavigationContainerRef: () => ({ isReady: () => false, navigate: jest.fn() }),
}));
jest.mock('../utils/AlertService', () => ({
  AlertService: { show: jest.fn() },
}));
jest.mock('../utils/deviceIdentity', () => ({
  getInstallationDeviceId: jest.fn(async () => 'dev-1'),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn() }));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'MaterialCommunityIcons');
jest.mock('../context/VoiceRoomContext', () => ({ useVoiceRoom: jest.fn() }));
jest.mock('../utils/apiUtil', () => ({
  API_BASE_URL: 'https://api.yaroapp.in/api',
  apiUtil: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));
jest.mock('../components/YaroCoinIcon', () => 'YaroCoinIcon');

beforeEach(() => {
  jest.clearAllMocks();
  useVoiceRoom.mockReturnValue({ enterRoom: jest.fn() });
});

test('Family creation cost is 500,000 coins and 16 levels scale from 50 to 1800 members', () => {
  expect(FAMILY_CREATION_COST).toBe(500000);
  expect(FAMILY_FREE_WEALTH_LEVEL).toBe(35);
  expect(FAMILY_LEVELS).toHaveLength(16);
  expect(getFamilyLevelConfig(1).maxMembers).toBe(50);
  expect(getFamilyLevelConfig(1).maxCoLeaders).toBe(5);
  expect(getFamilyLevelConfig(16).maxMembers).toBe(1800);
  expect(getFamilyLevelConfig(16).maxCoLeaders).toBe(26);
});

test('FamilyScreen shows 500,000 coins creation option on Create a Family form', async () => {
  jest.useFakeTimers();
  apiUtil.get.mockResolvedValue({ data: { data: { family: null, families: [], myInvitations: [] } } });
  let tree;
  try {
    await act(async () => {
      tree = renderer.create(
        <AuthContext.Provider
          value={{
            user: { _id: 'u1', userId: 1001, name: 'Test', level: 5, wealthLevel: 5, diamonds: 600000, coins: 600000 },
            fetchUserProfile: jest.fn(),
          }}
        >
          <FamilyScreen />
        </AuthContext.Provider>,
      );
    });

    const createBtn = tree.root.findAllByType(TouchableOpacity).find((btn) =>
      btn.findAllByType(Text).some((t) => String(t.props.children).includes('Create Family'))
    );
    expect(createBtn).toBeTruthy();

    await act(async () => {
      createBtn.props.onPress();
    });

    const texts = tree.root.findAllByType(Text).map((n) => String(n.props.children));
    expect(texts.join(' ')).toContain('CREATE (500,000 Coins)');
    expect(texts.join(' ')).toContain('Cost 500,000 coins to create family');
  } finally {
    if (tree) {
      act(() => tree.unmount());
    }
    jest.useRealTimers();
  }
});

test('FamilyHonorView and FamilyMyDashboard and SubModals render complete Family sections', async () => {
  const sampleFamily = {
    _id: 'fam1',
    name: 'MY WORLD',
    badgeText: 'WORLD',
    avatar: 'https://example.com/a.jpg',
    level: 16,
    exp: 1200000,
    ranking: 22,
    memberCount: 294,
    maxMembers: 1800,
    weeklyCoins: 528000000,
    diamondsEarned: 528000000,
    notice: 'welcome welcome everyone',
    approvalStatus: 'approved',
    leader: { _id: 'l1', name: 'Ziddi Boy', userId: 101, level: 105 },
    coLeaders: [{ _id: 'c1', name: 'Shahnaz', userId: 102, level: 80 }],
    members: [
      { _id: 'l1', name: 'Ziddi Boy', userId: 101, level: 105, svipLevel: 7 },
      { _id: 'c1', name: 'Shahnaz', userId: 102, level: 80, svipLevel: 5 },
    ],
    memberAvatars: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
  };

  jest.useFakeTimers();
  let honorTree;
  try {
    await act(async () => {
      honorTree = renderer.create(
        <FamilyHonorView
          families={[sampleFamily]}
          lastWeekFamilies={[sampleFamily]}
          myFamilyData={sampleFamily}
          searchQuery=""
          onChangeSearch={jest.fn()}
        />,
      );
    });
    const honorText = honorTree.root.findAllByType(Text).map((n) => String(n.props.children)).join(' ');
    expect(honorText).toContain('FAMILY HONOR');
    expect(honorText).toContain('This Week Ranking');
    expect(honorText).toContain('Last Week Ranking');
    expect(honorText).toContain('MY WORLD');
  } finally {
    if (honorTree) act(() => honorTree.unmount());
    jest.useRealTimers();
  }

  let dashTree;
  await act(async () => {
    dashTree = renderer.create(
      <FamilyMyDashboard
        myFamilyData={sampleFamily}
        isLeader
        isCoLeader={false}
        isCheckedInToday={false}
        activeRooms={[{ _id: 'r1', title: 'MY LOVE MY FAMILY', ownerId: { name: 'Host', level: 20 } }]}
        pendingRequests={[]}
        weeklySupport={{
          supportLevel: 9,
          totalBonus: 528000000,
          thisWeekContribution: 6569126124,
          nextLevelTarget: 12000000000,
          topSupporters: [{ user: { _id: 's1', name: 'Dk' }, coins: 1288477777 }],
        }}
      />,
    );
  });
  const dashText = dashTree.root.findAllByType(Text).map((n) => String(n.props.children)).join(' ');
  expect(dashText).toContain('Task & Reward');
  expect(dashText).toContain('Family Member');
  expect(dashText).toContain('Family Support');
  expect(dashText).toContain('Member Room');
  act(() => dashTree.unmount());

  jest.useFakeTimers();
  let subTree;
  try {
    await act(async () => {
      subTree = renderer.create(
        <>
          <CongratulationsJoinModal visible family={sampleFamily} onCheck={jest.fn()} onClose={jest.fn()} />
          <FamilyLevelModal visible myFamilyData={sampleFamily} onClose={jest.fn()} />
          <FamilyTasksModal visible myFamilyData={sampleFamily} onClose={jest.fn()} />
          <FamilySupportModal
            visible
            myFamilyData={sampleFamily}
            weeklySupport={{ supportLevel: 9, topSupporters: [] }}
            currentUser={{ _id: 'u1', name: 'Me' }}
            onClose={jest.fn()}
          />
        </>,
      );
    });
    const subText = subTree.root.findAllByType(Text).map((n) => String(n.props.children)).join(' ');
    expect(subText).toContain('Successfully joined family');
    expect(subText).toContain('Family Identity');
    expect(subText).toContain('Family Treasure Chest');
    expect(subText).toContain('FAMILY SUPPORT');
    expect(subText).not.toContain('31K');
  } finally {
    if (subTree) act(() => subTree.unmount());
    jest.useRealTimers();
  }
});

test('FamilyHonorView renders all approved families and resolves relative + member avatars without dummy URLs', async () => {
  const { Image } = require('react-native');
  const otherFamily = {
    _id: 'fam2',
    name: 'ROYAL WOLVES',
    badgeText: 'WOLF',
    avatar: '/uploads/families/wolf.png',
    level: 7,
    ranking: 1,
    weeklyCoins: 990000,
    approvalStatus: 'approved',
    leader: { _id: 'l2', name: 'Alpha', userId: 201, avatar: '/uploads/users/alpha.jpg', gender: 'male' },
    members: [
      { _id: 'l2', name: 'Alpha', userId: 201, avatar: '/uploads/users/alpha.jpg', gender: 'male' },
      { _id: 'm2', name: 'Beta', userId: 202, image: 'uploads/users/beta.jpg', gender: 'female' },
    ],
    memberAvatars: ['/uploads/users/alpha.jpg', 'uploads/users/beta.jpg'],
    memberProfiles: [
      { _id: 'l2', name: 'Alpha', avatar: '/uploads/users/alpha.jpg', gender: 'male' },
      { _id: 'm2', name: 'Beta', image: 'uploads/users/beta.jpg', gender: 'female' },
    ],
  };
  const myFamily = {
    _id: 'fam1',
    name: 'TEAM BLACK',
    badgeText: 'BLK',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200',
    level: 1,
    ranking: 2,
    weeklyCoins: 1000,
    approvalStatus: 'approved',
    leader: { _id: 'l1', name: 'Own', userId: 101, avatar: 'https://api.yaroapp.in/uploads/own.jpg', gender: 'male' },
    members: [{ _id: 'l1', name: 'Own', userId: 101, avatar: 'https://api.yaroapp.in/uploads/own.jpg', gender: 'male' }],
    memberAvatars: ['https://api.yaroapp.in/uploads/own.jpg'],
  };

  jest.useFakeTimers();
  let tree;
  try {
    await act(async () => {
      tree = renderer.create(
        <FamilyHonorView
          families={[otherFamily, myFamily]}
          lastWeekFamilies={[otherFamily, myFamily]}
          myFamilyData={myFamily}
          searchQuery=""
          onChangeSearch={jest.fn()}
        />,
      );
    });
    const texts = tree.root.findAllByType(Text).map((n) => String(n.props.children)).join(' ');
    expect(texts).toContain('ROYAL WOLVES');
    expect(texts).toContain('TEAM BLACK');

    const imgUris = tree.root
      .findAllByType(Image)
      .map((img) => img.props?.source?.uri)
      .filter(Boolean);
    expect(imgUris).toContain('https://api.yaroapp.in/uploads/families/wolf.png');
    expect(imgUris).toContain('https://api.yaroapp.in/uploads/users/alpha.jpg');
    expect(imgUris).toContain('https://api.yaroapp.in/uploads/users/beta.jpg');
    expect(imgUris.some((u) => u.includes('unsplash.com'))).toBe(false);
  } finally {
    if (tree) act(() => tree.unmount());
    jest.useRealTimers();
  }
});
