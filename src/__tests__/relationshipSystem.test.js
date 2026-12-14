import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import {
  findSeatBond,
  findUserRoomBond,
  RelationshipJointCards,
} from '../components/relationship/relationshipConfig';
import CpSpaceScreen from '../screens/user/CpSpaceScreen';
import { AuthContext } from '../context/AuthProvider';
import { apiUtil } from '../utils/apiUtil';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
  createNavigationContainerRef: () => ({ isReady: () => false, navigate: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'MaterialCommunityIcons');
jest.mock('../utils/AlertService', () => ({ AlertService: { show: jest.fn() } }));
jest.mock('../utils/apiUtil', () => ({
  API_BASE_URL: 'https://api.yaroapp.in/api',
  apiUtil: { get: jest.fn(), post: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('findSeatBond matches CP, Best Friend, and Brother/Sister pairs with CP priority', () => {
  const userA = { _id: 'u1', userId: 1001, name: 'Alice' };
  const userB = { _id: 'u2', userId: 1002, name: 'Bob' };
  const userC = { _id: 'u3', userId: 1003, name: 'Charlie' };
  const bonds = [
    { _id: 'b1', relationType: 'bestfriend', cpLevel: 3, user1Id: 'u1', user2Id: 'u2' },
    { _id: 'b2', relationType: 'cp', cpLevel: 5, user1Id: 'u1', user2Id: 'u2' },
    { _id: 'b3', relationType: 'brother_sister', cpLevel: 2, user1NumericId: '1001', user2NumericId: '1003' },
  ];

  const ab = findSeatBond(userA, userB, bonds);
  expect(ab.relationType).toBe('cp');
  expect(ab.cpLevel).toBe(5);

  const ac = findSeatBond(userA, userC, bonds);
  expect(ac.relationType).toBe('brother_sister');
  expect(ac.cpLevel).toBe(2);

  expect(findSeatBond(userB, userC, bonds)).toBeNull();
  expect(findUserRoomBond(userC, bonds).relationType).toBe('brother_sister');
});

test('RelationshipJointCards renders CP, Best Friend, and Bro/Sis cards and hides when disabled', async () => {
  apiUtil.get.mockResolvedValueOnce({
    data: {
      data: {
        isCpEnabled: true,
        relationships: [
          {
            _id: 'r1',
            relationType: 'cp',
            cpLevel: 4,
            intimacyScore: 70000,
            daysTogether: 12,
            selfUser: { _id: 'u1', name: 'Alice' },
            partner: { _id: 'u2', name: 'Bob' },
          },
          {
            _id: 'r2',
            relationType: 'brother_sister',
            cpLevel: 2,
            intimacyScore: 6000,
            daysTogether: 5,
            selfUser: { _id: 'u1', name: 'Alice' },
            partner: { _id: 'u3', name: 'Charlie' },
          },
        ],
      },
    },
  });

  let tree;
  await act(async () => {
    tree = renderer.create(
      <RelationshipJointCards userId="u1" selfUser={{ _id: 'u1', name: 'Alice' }} onPressCard={jest.fn()} />
    );
  });
  const text = tree.root.findAllByType(Text).map((n) => String(n.props.children)).join(' ');
  expect(text).toContain('CP & Relationships');
  expect(text).toContain('Bob');
  expect(text).toContain('Charlie');
  act(() => tree.unmount());

  // When Management Panel hides the system (isCpEnabled: false)
  apiUtil.get.mockResolvedValueOnce({
    data: { data: { isCpEnabled: false, relationships: [] } },
  });
  let hiddenTree;
  await act(async () => {
    hiddenTree = renderer.create(
      <RelationshipJointCards userId="u1" selfUser={{ _id: 'u1', name: 'Alice' }} showEmptyCta={true} />
    );
  });
  expect(hiddenTree.toJSON()).toBeNull();
  act(() => hiddenTree.unmount());
});

test('CpSpaceScreen displays 3 relation tabs, gift-only level rule, and breakup penalty', async () => {
  apiUtil.get.mockResolvedValueOnce({
    data: {
      data: {
        isCpEnabled: true,
        relationshipSettings: {
          penalties: { cp: 50000, bestfriend: 20000, brother_sister: 20000 },
          maxSlots: { cp: 1, bestfriend: 3, brother_sister: 5 },
        },
        relationships: [
          {
            _id: 'bond1',
            relationType: 'cp',
            cpLevel: 3,
            intimacyScore: 25000,
            nextLevelIntimacy: 60000,
            daysTogether: 10,
            breakupPenalty: 50000,
            partner: { _id: 'u2', name: 'PartnerOne', userId: 2002 },
          },
        ],
        incomingProposals: [],
        outgoingProposals: [],
      },
    },
  });

  let tree;
  await act(async () => {
    tree = renderer.create(
      <AuthContext.Provider value={{ user: { _id: 'u1', name: 'Me', userId: 1001 }, fetchUserProfile: jest.fn() }}>
        <CpSpaceScreen />
      </AuthContext.Provider>
    );
  });

  const text = tree.root.findAllByType(Text).map((n) => String(n.props.children)).join(' ');
  expect(text).toContain('CP');
  expect(text).toContain('Best Friend');
  expect(text).toContain('Bro / Sis');
  expect(text).toContain('50,000');
  expect(text).toContain('PartnerOne');
  act(() => tree.unmount());
});
