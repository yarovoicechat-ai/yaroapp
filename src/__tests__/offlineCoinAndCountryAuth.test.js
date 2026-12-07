import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-responsive-fontsize', () => ({
  RFValue: (v) => v,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

jest.mock('../utils/apiUtil', () => ({
  apiUtil: {
    get: jest.fn(),
    post: jest.fn(),
  },
  apiPublic: {
    get: jest.fn(),
    post: jest.fn(),
  },
  getApiErrorMessage: jest.fn((e, fallback) => fallback),
}));

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockReplace = jest.fn();
let mockRouteParams = {};

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({
      navigate: mockNavigate,
      goBack: mockGoBack,
      canGoBack: mockCanGoBack,
      replace: mockReplace,
      getState: () => ({ routes: [{ name: 'ProfileDetails' }, { name: 'CountrySelection' }] }),
    }),
    useRoute: () => ({ params: mockRouteParams }),
    useFocusEffect: (cb) => {
      const ReactLocal = require('react');
      ReactLocal.useEffect(() => cb(), [cb]);
    },
  };
});

import OfflineCoinSellersScreen, { filterAndSortSellers } from '../screens/user/OfflineCoinSellersScreen';
import CountrySelectionScreen from '../screens/auth/CountrySelection';
import { apiUtil } from '../utils/apiUtil';

describe('Offline Coin Sellers screen and CountrySelection onboarding fix', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouteParams = {};
  });

  it('filters and sorts sellers by search, online, India, rate chart, WhatsApp, and stock/orders', () => {
    const sample = [
      {
        _id: 's1',
        userId: 1001,
        name: 'Alpha Coins',
        availableCoins: 50000,
        totalOrders: 20,
        isOnline: false,
        country: { name: 'India' },
        salesPriceImages: ['https://img.example/rate1.png'],
        whatsappNumber: '',
      },
      {
        _id: 's2',
        userId: 1002,
        name: 'Royal Dubai Coins',
        availableCoins: 150000,
        totalOrders: 5,
        isOnline: true,
        country: { name: 'UAE' },
        salesPriceImages: [],
        whatsappNumber: '501234567',
      },
    ];

    expect(filterAndSortSellers(sample, { filter: 'online' }).map((s) => s._id)).toEqual(['s2']);
    expect(filterAndSortSellers(sample, { filter: 'india' }).map((s) => s._id)).toEqual(['s1']);
    expect(filterAndSortSellers(sample, { filter: 'rates' }).map((s) => s._id)).toEqual(['s1']);
    expect(filterAndSortSellers(sample, { filter: 'whatsapp' }).map((s) => s._id)).toEqual(['s2']);
    expect(filterAndSortSellers(sample, { query: '1002' }).map((s) => s._id)).toEqual(['s2']);
    expect(filterAndSortSellers(sample, { sortBy: 'orders' }).map((s) => s._id)).toEqual(['s1', 's2']);
    expect(filterAndSortSellers(sample, { sortBy: 'stock' }).map((s) => s._id)).toEqual(['s2', 's1']);
  });

  it('renders dedicated Seller screen with seller list and actions', async () => {
    apiUtil.get.mockImplementation((url) => {
      if (url.includes('system-config')) {
        return Promise.resolve({ data: { data: { isOfflineCoinEnabled: true } } });
      }
      return Promise.resolve({
        data: {
          data: {
            enabled: true,
            sellers: [
              {
                _id: 'seller_1',
                userId: 777777,
                name: 'Vikram Coins',
                availableCoins: 250000,
                totalOrders: 42,
                sellerLevel: 'Senior Seller',
                isOnline: true,
                country: { name: 'India', flag: '🇮🇳' },
                salesPriceImages: ['https://api.yaroapp.in/rates.png'],
                whatsappNumber: '9876543210',
                whatsappCountryCode: '+91',
              },
            ],
          },
        },
      });
    });

    let root;
    await act(async () => {
      root = renderer.create(<OfflineCoinSellersScreen />);
    });

    const texts = root.root.findAllByType('Text').map((t) => t.props.children);
    expect(texts).toContain('Seller');
    expect(texts).toContain('Vikram Coins');
    expect(texts).toContain('Quick Order');
    expect(texts).toContain('Chatbox');
    expect(texts).toContain('Rates');

    act(() => root.unmount());
  }, 15000);

  it('calls onSelect and goes back cleanly when India is picked in CountrySelection (no stuck page)', () => {
    const onSelectMock = jest.fn();
    mockRouteParams = {
      selectedCountry: { name: 'India', code: '+91', flag: '🇮🇳' },
      returnScreen: 'ProfileDetails',
      onSelect: onSelectMock,
    };

    let root;
    act(() => {
      root = renderer.create(<CountrySelectionScreen />);
    });

    const indiaBtn = root.root.findAll((btn) =>
      typeof btn.props?.onPress === 'function' &&
      btn.findAll((t) => t.props?.children === 'India').length > 0
    )[0];
    expect(indiaBtn).toBeDefined();

    act(() => {
      indiaBtn.props.onPress();
    });

    expect(onSelectMock).toHaveBeenCalledWith(expect.objectContaining({ name: 'India', code: '+91' }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();

    act(() => root.unmount());
  }, 15000);
});
