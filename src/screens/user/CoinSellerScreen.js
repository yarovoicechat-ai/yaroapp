import React, { useCallback, useContext, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  StatusBar,
  Image,
  Clipboard,
  Alert,
  RefreshControl,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import { AlertService } from '../../utils/AlertService';
import { formatCompactBalance } from '../../utils/numberUtil';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import {
  PaymentMethodModal,
  SalesPriceModal,
  WhatsAppModal,
  CoinsellerRankModal,
  SellerDetailsModal,
  EditQuickMessagesModal,
  CoinSellerInfoModal,
  CoinSellerRuleModal,
} from '../../components/coinSeller/CoinSellerSubModals';

const RECOMMEND_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'user', label: 'User' },
  { key: 'agency', label: 'Agency' },
];

const OLD_CUSTOMER_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'reseller', label: 'Reseller' },
  { key: 'user', label: 'User' },
];

export default function CoinSellerScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 24);
  const { user, fetchUserProfile } = useContext(AuthContext);

  // Top Header: 'seller' ('Coins Seller') | 'customer' ('Customer')
  const [topTab, setTopTab] = useState('seller');
  // Sub-tabs inside Coins Seller: 'myself' | 'trading'
  const [sellerSubTab, setSellerSubTab] = useState('myself');
  // Sub-tabs inside Trading: 'transfer' | 'exchange'
  const [tradingTab, setTradingTab] = useState('transfer');
  // Sub-tabs inside Customer: 'recommend' | 'old'
  const [customerSubTab, setCustomerSubTab] = useState('recommend');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [sellerInfo, setSellerInfo] = useState({
    name: user?.name || 'Seller',
    userId: user?.userId || 0,
    image: user?.image || '',
    availableBalance: Number(user?.sellerCoins || 0),
    myBeans: Number(user?.coins || 0),
    securityDeposit: 0,
    sellerLevel: 'Beginner Seller',
  });
  const [profileConfig, setProfileConfig] = useState({
    paymentCountries: [],
    salesPriceImages: [],
    whatsappCountryCode: '+91',
    whatsappNumber: '',
    quickMessages: '',
  });
  const [overviewStats, setOverviewStats] = useState({
    coinsSold: 0,
    customerNumbers: 0,
    topRankAvatars: [],
  });
  const [commission, setCommission] = useState({
    giftCommissionRate: 70,
    incomeRewardRate: 4,
    giftBonusRate: 0,
    maxCommissionRate: 94.5,
    totalCommissionRate: 72.8,
  });
  const [exchangeRate, setExchangeRate] = useState({
    beansPerUnit: 10000,
    coinsPerUnit: 9500,
  });

  // Trading -> Transfer state
  const [salesMethod, setSalesMethod] = useState('user'); // 'user' | 'coinseller'
  const [transferUserId, setTransferUserId] = useState('');
  const [checkingTarget, setCheckingTarget] = useState(false);
  const [checkedTarget, setCheckedTarget] = useState(null);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferring, setTransferring] = useState(false);

  // Trading -> Exchange state
  const [exchangeBeans, setExchangeBeans] = useState('');
  const [exchanging, setExchanging] = useState(false);

  // Customer state
  const [recommendFilter, setRecommendFilter] = useState('all');
  const [oldFilter, setOldFilter] = useState('all');
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [recommendEligibility, setRecommendEligibility] = useState(null);

  // Child modals state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [salesPriceModalOpen, setSalesPriceModalOpen] = useState(false);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
  const [rankModalOpen, setRankModalOpen] = useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [quickMsgModalOpen, setQuickMsgModalOpen] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [infoModal, setInfoModal] = useState({ visible: false, title: '', lines: [] });

  const loadOverview = useCallback(async (isPullRefresh = false) => {
    try {
      if (!isPullRefresh) setLoading(true);
      const res = await apiUtil.get('/coin-seller/overview', { suppressGlobalError: true });
      const d = res?.data?.data;
      if (d) {
        setSellerInfo((prev) => ({ ...prev, ...(d.seller || {}) }));
        setProfileConfig((prev) => ({ ...prev, ...(d.profile || {}) }));
        setOverviewStats((prev) => ({ ...prev, ...(d.overview || {}) }));
        setCommission((prev) => ({ ...prev, ...(d.commission || {}) }));
        if (d.exchangeRate) setExchangeRate(d.exchangeRate);
      }
    } catch (err) {
      console.warn('CoinSeller overview load notice:', err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadCustomers = useCallback(async () => {
    try {
      setCustomersLoading(true);
      const filter = customerSubTab === 'recommend' ? recommendFilter : oldFilter;
      const res = await apiUtil.get('/coin-seller/customers', {
        params: { tab: customerSubTab, filter },
        suppressGlobalError: true,
      });
      const d = res?.data?.data || {};
      setCustomers(Array.isArray(d.customers) ? d.customers : []);
      if (d.eligibility) setRecommendEligibility(d.eligibility);
      if (d.quickMessages !== undefined) {
        setProfileConfig((p) => ({ ...p, quickMessages: d.quickMessages }));
      }
    } catch (_) {
      setCustomers([]);
    } finally {
      setCustomersLoading(false);
    }
  }, [customerSubTab, recommendFilter, oldFilter]);

  useFocusEffect(
    useCallback(() => {
      loadOverview(true);
    }, [loadOverview])
  );

  useEffect(() => {
    if (topTab === 'customer') {
      loadCustomers();
    }
  }, [topTab, loadCustomers]);

  const handleCopyId = () => {
    if (!sellerInfo.userId) return;
    Clipboard.setString(String(sellerInfo.userId));
    AlertService.showSuccess('Copied', `ID ${sellerInfo.userId} copied!`);
  };

  const handleCheckTarget = async () => {
    const clean = transferUserId.trim();
    if (!clean) {
      AlertService.showError('Required', 'Please input the user id.');
      return;
    }
    try {
      setCheckingTarget(true);
      setCheckedTarget(null);
      const res = await apiUtil.get(`/coin-seller/verify-target/${encodeURIComponent(clean)}`, {
        params: { type: salesMethod },
        suppressGlobalError: true,
      });
      if (res?.data?.success && res?.data?.data?.user) {
        setCheckedTarget(res.data.data.user);
      } else {
        AlertService.showError('Not Found', res?.data?.message || 'Account not found');
      }
    } catch (e) {
      AlertService.showError('Check Failed', e?.response?.data?.message || e?.message || 'Account not found');
    } finally {
      setCheckingTarget(false);
    }
  };

  const handleTransfer = async () => {
    const cleanId = transferUserId.trim();
    const cleanAmountStr = transferAmount.replace(/,/g, '').trim();
    const numAmt = parseInt(cleanAmountStr, 10);
    if (!cleanId) {
      AlertService.showError('Required', 'Please input the user id.');
      return;
    }
    if (isNaN(numAmt) || numAmt < 1 || !/^\d+$/.test(cleanAmountStr)) {
      AlertService.showError('Invalid Amount', 'Please enter a whole integer multiple of 1.');
      return;
    }
    if (numAmt > Number(sellerInfo.availableBalance || 0)) {
      AlertService.showError(
        'Insufficient Balance',
        `Available Offline Coins: ${Number(sellerInfo.availableBalance || 0).toLocaleString()}`
      );
      return;
    }

    const executeTransfer = async () => {
      try {
        setTransferring(true);
        const res = await apiUtil.post('/coin-seller/transfer', {
          targetType: salesMethod,
          targetUserId: cleanId,
          amount: numAmt,
          idempotencyKey: `cs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        });
        if (res?.data?.success) {
          const nextBal = Number(res.data.data?.availableBalance ?? Math.max(0, sellerInfo.availableBalance - numAmt));
          setSellerInfo((prev) => ({
            ...prev,
            availableBalance: nextBal,
            sellerLevel: res.data.data?.sellerLevel || prev.sellerLevel,
          }));
          setTransferAmount('');
          setTransferUserId('');
          setCheckedTarget(null);
          AlertService.showSuccess(
            'Transfer Successful',
            `${numAmt.toLocaleString()} coins sent successfully!`
          );
          loadOverview(true);
          fetchUserProfile?.();
        }
      } catch (e) {
        AlertService.showError('Transfer Failed', e?.response?.data?.message || e?.message || 'Could not transfer coins');
      } finally {
        setTransferring(false);
      }
    };

    Alert.alert(
      'Confirm Transfer',
      `Send ${numAmt.toLocaleString()} coins to ${checkedTarget ? `${checkedTarget.name} (ID: ${checkedTarget.userId})` : cleanId} (${salesMethod === 'coinseller' ? 'Coinseller' : 'User'})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Transfer', onPress: executeTransfer },
      ]
    );
  };

  const convertedOfflineCoins = (() => {
    const b = parseInt(exchangeBeans, 10);
    if (isNaN(b) || b <= 0) return 0;
    return Math.floor((b * exchangeRate.coinsPerUnit) / exchangeRate.beansPerUnit);
  })();

  const handleExchange = async () => {
    const b = parseInt(exchangeBeans, 10);
    if (isNaN(b) || b < 10) {
      AlertService.showError('Invalid Amount', 'Please enter at least 10 Beans to exchange.');
      return;
    }
    if (b > Number(sellerInfo.myBeans || 0)) {
      AlertService.showError('Insufficient Beans', `My Beans: ${Number(sellerInfo.myBeans || 0).toLocaleString()}`);
      return;
    }
    if (convertedOfflineCoins < 1) {
      AlertService.showError('Amount Too Small', 'Entered Beans must convert to at least 1 Offline Coin.');
      return;
    }

    try {
      setExchanging(true);
      const res = await apiUtil.post('/coin-seller/exchange', { beans: b });
      if (res?.data?.success) {
        const d = res.data.data || {};
        setSellerInfo((prev) => ({
          ...prev,
          availableBalance: Number(d.availableBalance ?? prev.availableBalance + convertedOfflineCoins),
          myBeans: Number(d.myBeans ?? Math.max(0, prev.myBeans - b)),
        }));
        setExchangeBeans('');
        AlertService.showSuccess(
          'Exchanged',
          `Converted ${b.toLocaleString()} Beans into ${Number(d.offlineCoinsOut || convertedOfflineCoins).toLocaleString()} Offline Coins!`
        );
        fetchUserProfile?.();
      }
    } catch (e) {
      AlertService.showError('Exchange Failed', e?.response?.data?.message || e?.message || 'Could not exchange beans');
    } finally {
      setExchanging(false);
    }
  };

  const handleQuitSellerRole = () => {
    Alert.alert(
      'Quit as CoinSeller role',
      'After closing your Coin Seller account, any remaining balance in your Offline Coins account will be transferred to your own Coins account. Are you sure you want to quit?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Quit',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await apiUtil.post('/coin-seller/quit');
              if (res?.data?.success) {
                await fetchUserProfile?.();
                AlertService.showSuccess('Done', 'You have quit the CoinSeller role.');
                navigation.goBack();
              }
            } catch (e) {
              AlertService.showError('Cannot Quit', e?.response?.data?.message || 'Unable to quit role');
            }
          },
        },
      ]
    );
  };

  const openHelpGuide = () => {
    setRuleModalOpen(true);
  };

  const openCommissionHelp = () => {
    setInfoModal({
      visible: true,
      title: 'Commission & Level Up Ratio',
      lines: [
        `Total Effective Rate: ${commission.totalCommissionRate}% (Maximum cap ${commission.maxCommissionRate}%).`,
        `Gift Commission Base: ${commission.giftCommissionRate}%.`,
        `Income Reward (Max 20%): currently ${commission.incomeRewardRate}% based on monthly seller tier.`,
        `Gift Bonus Rate (Max 15%): currently ${commission.giftBonusRate}% unlocked at higher sales milestones.`,
      ],
    });
  };

  const whatsappDisplay = profileConfig.whatsappNumber
    ? `${profileConfig.whatsappCountryCode || '+91'}${profileConfig.whatsappNumber}`
    : 'Add';

  // =========================================================================
  // RENDER: COINS SELLER -> MYSELF (Screenshot 1)
  // =========================================================================
  const renderMyselfTab = () => (
    <View>
      {/* Profile & Configuration Card */}
      <View style={styles.whiteCard}>
        <View style={styles.sellerHeaderRow}>
          <Image source={getUserAvatar(sellerInfo)} style={styles.sellerAvatar} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.sellerNameText} numberOfLines={1}>{sellerInfo.name}</Text>
            <TouchableOpacity style={styles.idCopyRow} onPress={handleCopyId} activeOpacity={0.7}>
              <Text style={styles.sellerIdText}>ID:{sellerInfo.userId || '---'}</Text>
              <Icon name="copy-outline" size={13} color="#9CA3AF" style={{ marginLeft: 5 }} />
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.menuRow} onPress={() => setPaymentModalOpen(true)} activeOpacity={0.75}>
          <View style={styles.menuLeft}>
            <View style={[styles.menuIconBox, { backgroundColor: '#FEF3C7' }]}>
              <MaterialCommunityIcons name="wallet-outline" size={18} color="#F59E0B" />
            </View>
            <Text style={styles.menuLabel}>Payment Method</Text>
          </View>
          <View style={styles.menuRight}>
            {profileConfig.paymentCountries?.length > 0 ? (
              <Text style={styles.menuValueMuted}>
                {profileConfig.paymentCountries.map((c) => c.flag).join(' ')} ({profileConfig.paymentCountries.length}/4)
              </Text>
            ) : null}
            <Icon name="chevron-forward" size={18} color="#9CA3AF" />
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuRow} onPress={() => setSalesPriceModalOpen(true)} activeOpacity={0.75}>
          <View style={styles.menuLeft}>
            <View style={[styles.menuIconBox, { backgroundColor: '#EDE9FE' }]}>
              <MaterialCommunityIcons name="tag-outline" size={18} color="#8B5CF6" />
            </View>
            <Text style={styles.menuLabel}>Sales Price</Text>
          </View>
          <View style={styles.menuRight}>
            {profileConfig.salesPriceImages?.length > 0 ? (
              <Text style={styles.greenActionText}>{profileConfig.salesPriceImages.length} Added</Text>
            ) : (
              <Text style={styles.greenActionText}>Add</Text>
            )}
            <Icon name="chevron-forward" size={18} color="#9CA3AF" />
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuRow} onPress={() => setWhatsappModalOpen(true)} activeOpacity={0.75}>
          <View style={styles.menuLeft}>
            <View style={[styles.menuIconBox, { backgroundColor: '#DCFCE7' }]}>
              <MaterialCommunityIcons name="whatsapp" size={18} color="#22C55E" />
            </View>
            <Text style={styles.menuLabel}>WhatsApp</Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={[styles.menuValueDark, !profileConfig.whatsappNumber && styles.greenActionText]}>
              {whatsappDisplay}
            </Text>
            <Icon name="chevron-forward" size={18} color="#9CA3AF" />
          </View>
        </TouchableOpacity>

        <View style={styles.menuDivider} />

        <TouchableOpacity style={[styles.menuRow, { paddingBottom: 4 }]} onPress={() => setRankModalOpen(true)} activeOpacity={0.75}>
          <View style={styles.menuLeft}>
            <View style={[styles.menuIconBox, { backgroundColor: '#FEF9C3' }]}>
              <MaterialCommunityIcons name="trophy-outline" size={18} color="#EAB308" />
            </View>
            <Text style={styles.menuLabel}>Coinseller Rank</Text>
          </View>
          <View style={styles.menuRight}>
            <View style={styles.miniRankStack}>
              {overviewStats.topRankAvatars?.slice(0, 3).map((u, idx) => (
                <Image
                  key={`${u.userId}-${idx}`}
                  source={getUserAvatar(u)}
                  style={[styles.miniRankAvatar, { marginLeft: idx === 0 ? 0 : -8 }]}
                />
              ))}
            </View>
            <Icon name="chevron-forward" size={18} color="#9CA3AF" />
          </View>
        </TouchableOpacity>
      </View>

      {/* Overview Card */}
      <View style={styles.whiteCard}>
        <Text style={styles.cardSectionTitle}>Overview</Text>
        <View style={styles.overviewGrid}>
          <View style={styles.overviewCol}>
            <Text style={styles.overviewSub}>Coins Sold</Text>
            <View style={styles.overviewValueRow}>
              <MaterialCommunityIcons name="alpha-c-circle" size={18} color="#F59E0B" />
              <Text style={styles.overviewNum}>
                {overviewStats.coinsSold > 0 ? formatCompactBalance(overviewStats.coinsSold) : '-'}
              </Text>
            </View>
          </View>
          <View style={styles.overviewCol}>
            <Text style={styles.overviewSub}>Customer Numbers</Text>
            <View style={styles.overviewValueRow}>
              <Icon name="person" size={16} color="#0EA5E9" />
              <Text style={styles.overviewNum}>
                {overviewStats.customerNumbers > 0 ? overviewStats.customerNumbers.toLocaleString() : '-'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Commission Rate Card */}
      <View style={styles.whiteCard}>
        <View style={styles.commHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Text style={styles.cardSectionTitle}>My Commission Rate</Text>
            <Text style={styles.commMaxText}>(Max{commission.maxCommissionRate}%)</Text>
          </View>
          <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center' }} onPress={openCommissionHelp}>
            <Text style={styles.commPercentBig}>{commission.totalCommissionRate}%</Text>
            <Icon name="help-circle-outline" size={15} color="#6B7280" style={{ marginLeft: 3 }} />
          </TouchableOpacity>
        </View>

        <View style={styles.commLine}>
          <Text style={styles.commLabel}>Gift Commission</Text>
          <Text style={styles.commVal}>{commission.giftCommissionRate}%</Text>
        </View>

        <View style={styles.commLine}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={styles.commLabel}>Income Reward</Text>
              <Text style={styles.commSubHint}>(Max20%)</Text>
            </View>
            <TouchableOpacity onPress={openCommissionHelp} style={styles.levelRatioLink}>
              <Text style={styles.levelRatioText}>Level Up Ratio ›</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.commVal}>{commission.incomeRewardRate}%</Text>
        </View>

        <View style={styles.commLine}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={styles.commLabel}>Gift Bonus Rate</Text>
              <Text style={styles.commSubHint}>(Max15%)</Text>
            </View>
            <TouchableOpacity onPress={openCommissionHelp} style={styles.levelRatioLink}>
              <Text style={styles.levelRatioText}>Level Up Ratio ›</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.commVal}>{commission.giftBonusRate}%</Text>
        </View>
      </View>

      {/* Quit as CoinSeller role */}
      <TouchableOpacity style={styles.quitBtn} onPress={handleQuitSellerRole} activeOpacity={0.7}>
        <Text style={styles.quitText}>Quit as CoinSeller role</Text>
        <Icon name="chevron-forward" size={16} color="#4B5563" style={{ marginLeft: 4 }} />
      </TouchableOpacity>
    </View>
  );

  // =========================================================================
  // RENDER: COINS SELLER -> TRADING (Screenshots 7 & 8)
  // =========================================================================
  const renderTradingTab = () => {
    const cleanTransferAmount = String(transferAmount || '').replace(/,/g, '').trim();
    const transferAmtNum = parseInt(cleanTransferAmount, 10) || 0;
    const hasInvalidTransferAmount =
      cleanTransferAmount.length > 0 &&
      (!/^\d+$/.test(cleanTransferAmount) || transferAmtNum < 1);
    return (
      <View>
        {/* Attention Warning Banner */}
        <View style={styles.attentionBanner}>
          <Text style={styles.attentionText}>
            Attention: Coin sellers with no sales for 15 consecutive days will be downgraded to Beginner Coin Seller.
          </Text>
        </View>

        {/* Available Balance Card */}
        <View style={styles.whiteCard}>
          <View style={styles.balanceTopRow}>
            <Text style={styles.balanceTitle}>Available balance</Text>
            <TouchableOpacity onPress={() => setDetailsModalOpen(true)} style={styles.detailsLinkRow}>
              <Text style={styles.detailsLinkText}>Details</Text>
              <Icon name="chevron-forward" size={14} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <View style={styles.balanceNumRow}>
            <View style={styles.bigCoinCircle}>
              <MaterialCommunityIcons name="currency-usd" size={20} color="#FFFFFF" />
            </View>
            <Text style={styles.balanceAmountBig}>
              {formatCompactBalance(sellerInfo.availableBalance || 0)}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.depositRow}
            onPress={() =>
              setInfoModal({
                visible: true,
                title: 'Security Deposit',
                lines: [
                  `Your current Security Deposit is ${Number(sellerInfo.securityDeposit || 0).toLocaleString()} Offline Coins.`,
                  'Security deposit protects platform transactions and can be configured by Platform Admin.',
                ],
              })
            }
          >
            <Text style={styles.depositText}>
              Security Deposit:
            </Text>
            <MaterialCommunityIcons name="alpha-c-circle" size={14} color="#F59E0B" style={{ marginLeft: 4, marginRight: 2 }} />
            <Text style={styles.depositNum}>{formatCompactBalance(sellerInfo.securityDeposit || 0)}</Text>
            <Icon name="help-circle-outline" size={14} color="#6B7280" style={{ marginLeft: 4 }} />
          </TouchableOpacity>
        </View>

        {/* Current Level + Transfer/Exchange White Card */}
        <View style={styles.tradingCardWrap}>
          <LinearGradient colors={['#FFEDD5', '#FFF7ED']} style={styles.levelBannerStrip}>
            <Text style={styles.levelBannerText}>Current level:{sellerInfo.sellerLevel}</Text>
          </LinearGradient>

          <View style={styles.tradingInner}>
            <View style={styles.innerPillSwitch}>
              <TouchableOpacity
                style={[styles.innerPillBtn, tradingTab === 'transfer' && styles.innerPillBtnActive]}
                onPress={() => setTradingTab('transfer')}
              >
                <Text style={[styles.innerPillText, tradingTab === 'transfer' && styles.innerPillTextActive]}>
                  Transfer
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.innerPillBtn, tradingTab === 'exchange' && styles.innerPillBtnActive]}
                onPress={() => setTradingTab('exchange')}
              >
                <Text style={[styles.innerPillText, tradingTab === 'exchange' && styles.innerPillTextActive]}>
                  Exchange
                </Text>
              </TouchableOpacity>
            </View>

            {tradingTab === 'transfer' ? (
              <View style={{ marginTop: 14 }}>
                <Text style={styles.inputFieldLabel}>Sales method:</Text>
                <View style={styles.radioRow}>
                  <TouchableOpacity
                    style={styles.radioOption}
                    onPress={() => {
                      setSalesMethod('user');
                      setCheckedTarget(null);
                    }}
                  >
                    <View style={[styles.radioOuter, salesMethod === 'user' && styles.radioOuterActive]}>
                      {salesMethod === 'user' ? <View style={styles.radioInner} /> : null}
                    </View>
                    <Text style={styles.radioLabel}>User</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.radioOption}
                    onPress={() => {
                      setSalesMethod('coinseller');
                      setCheckedTarget(null);
                    }}
                  >
                    <View style={[styles.radioOuter, salesMethod === 'coinseller' && styles.radioOuterActive]}>
                      {salesMethod === 'coinseller' ? <View style={styles.radioInner} /> : null}
                    </View>
                    <Text style={styles.radioLabel}>Coinseller</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.inputFieldLabel, { marginTop: 14 }]}>User ID:</Text>
                <View style={styles.grayInputBox}>
                  <TextInput
                    style={styles.grayTextInput}
                    placeholder="Please input the user id"
                    placeholderTextColor="#9CA3AF"
                    value={transferUserId}
                    onChangeText={(txt) => {
                      setTransferUserId(txt);
                      if (checkedTarget) setCheckedTarget(null);
                    }}
                  />
                  <TouchableOpacity onPress={handleCheckTarget} disabled={checkingTarget}>
                    {checkingTarget ? (
                      <ActivityIndicator size="small" color="#10C47C" />
                    ) : (
                      <Text style={styles.checkGreenText}>Check</Text>
                    )}
                  </TouchableOpacity>
                </View>

                {checkedTarget ? (
                  <View style={styles.checkedTargetBanner}>
                    <Image source={getUserAvatar(checkedTarget)} style={styles.checkedAvatar} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.checkedName} numberOfLines={1}>{checkedTarget.name}</Text>
                      <Text style={styles.checkedSub}>
                        ID: {checkedTarget.userId} • {checkedTarget.isCoinSeller ? 'CoinSeller' : 'User'}
                      </Text>
                    </View>
                    <Icon name="checkmark-circle" size={18} color="#10C47C" />
                  </View>
                ) : null}

                <Text style={[styles.inputFieldLabel, { marginTop: 14 }]}>Amount:</Text>
                <View style={styles.grayInputBox}>
                  <TextInput
                    style={styles.grayTextInput}
                    placeholder="Please enter"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="number-pad"
                    value={transferAmount}
                    onChangeText={setTransferAmount}
                  />
                </View>
                {hasInvalidTransferAmount ? (
                  <Text style={styles.redHintText}>Please enter a multiple of 1</Text>
                ) : null}

                <View style={styles.willReceiveRow}>
                  <Text style={styles.willReceiveLabel}>
                    Will receive {transferAmtNum > 0 ? `${transferAmtNum.toLocaleString()} ` : ''}coins.
                  </Text>
                  <MaterialCommunityIcons name="alpha-c-circle" size={14} color="#F59E0B" style={{ marginLeft: 4 }} />
                </View>

                <TouchableOpacity onPress={handleTransfer} disabled={transferring} activeOpacity={0.85} style={{ marginTop: 16 }}>
                  <LinearGradient
                    colors={['#34D399', '#10C47C']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.greenBigBtn, transferring && { opacity: 0.65 }]}
                  >
                    {transferring ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.greenBigBtnText}>Transfer</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : (
              /* Exchange: Beans -> Offline Coins (Screenshot 8) */
              <View style={{ marginTop: 14 }}>
                <View style={styles.myBeansRow}>
                  <Text style={styles.myBeansLabel}>My Beans: </Text>
                  <Text style={{ fontSize: 15 }}>🫘 </Text>
                  <Text style={styles.myBeansVal}>{formatCompactBalance(sellerInfo.myBeans || 0)}</Text>
                </View>

                <LinearGradient colors={['#FFFBEB', '#FEF3C7']} style={styles.exchangeBannerBox}>
                  <View style={styles.exchangeIconCol}>
                    <Text style={{ fontSize: 24 }}>🫘</Text>
                    <Text style={styles.exchangeCaption}>Beans</Text>
                  </View>
                  <Text style={styles.exchangeArrow}>››</Text>
                  <View style={styles.exchangeIconCol}>
                    <MaterialCommunityIcons name="alpha-c-circle" size={26} color="#F59E0B" />
                    <Text style={styles.exchangeCaption}>Offline Coins</Text>
                  </View>
                </LinearGradient>

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 4 }}>
                  <Text style={[styles.rateText, { marginTop: 0 }]}>
                    Exchange rate: 🫘{exchangeRate.beansPerUnit} =
                  </Text>
                  <Image source={require('../../assets/icons/coin.png')} style={{ width: 14, height: 14 }} resizeMode="contain" />
                  <Text style={[styles.rateText, { marginTop: 0 }]}>{exchangeRate.coinsPerUnit}</Text>
                </View>

                <View style={[styles.grayInputBox, { marginTop: 12 }]}>
                  <Text style={{ fontSize: 15, marginRight: 8 }}>🫘</Text>
                  <TextInput
                    style={styles.grayTextInput}
                    placeholder="Enter Beans"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="number-pad"
                    value={exchangeBeans}
                    onChangeText={setExchangeBeans}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <MaterialCommunityIcons name="alpha-c-circle" size={16} color="#F59E0B" style={{ marginRight: 3 }} />
                    <Text style={styles.convertedVal}>
                      {convertedOfflineCoins > 0 ? formatCompactBalance(convertedOfflineCoins) : '-'}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity onPress={handleExchange} disabled={exchanging} activeOpacity={0.85} style={{ marginTop: 18 }}>
                  <LinearGradient
                    colors={['#34D399', '#10C47C']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.greenBigBtn, exchanging && { opacity: 0.65 }]}
                  >
                    {exchanging ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.greenBigBtnText}>Exchange</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  };

  // =========================================================================
  // RENDER: CUSTOMER -> RECOMMEND & OLD CUSTOMER (Screenshots 10-14)
  // =========================================================================
  const activeFilterList = customerSubTab === 'recommend' ? RECOMMEND_FILTERS : OLD_CUSTOMER_FILTERS;
  const activeFilterValue = customerSubTab === 'recommend' ? recommendFilter : oldFilter;
  const activeFilterLabel = activeFilterList.find((f) => f.key === activeFilterValue)?.label || 'All';

  const renderCustomerTab = () => (
    <View style={styles.customerCard}>
      {/* Filter Dropdown + Edit Quick Messages Row */}
      <View style={styles.customerFilterBar}>
        <View style={{ position: 'relative', zIndex: 30 }}>
          <TouchableOpacity
            style={styles.customerFilterBtn}
            onPress={() => setFilterDropdownOpen((p) => !p)}
            activeOpacity={0.75}
          >
            <Text style={styles.customerFilterText}>{activeFilterLabel}</Text>
            <Icon name="caret-down" size={12} color="#111827" style={{ marginLeft: 6 }} />
          </TouchableOpacity>

          {filterDropdownOpen ? (
            <View style={styles.customerDropdownMenu}>
              {activeFilterList.map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={styles.customerDropdownItem}
                  onPress={() => {
                    if (customerSubTab === 'recommend') setRecommendFilter(opt.key);
                    else setOldFilter(opt.key);
                    setFilterDropdownOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.customerDropdownLabel,
                      activeFilterValue === opt.key && { color: '#10C47C', fontWeight: '700' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </View>

        {customerSubTab === 'recommend' ? (
          <TouchableOpacity
            style={styles.editQuickBtn}
            onPress={() => setQuickMsgModalOpen(true)}
            activeOpacity={0.75}
          >
            <Icon name="paper-plane" size={14} color="#10C47C" style={{ marginRight: 5 }} />
            <Text style={styles.editQuickText}>Edit Quick Messages</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {customersLoading ? (
        <View style={{ paddingVertical: 50, alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#10C47C" />
        </View>
      ) : customers.length === 0 ? (
        <View style={styles.customerEmptyWrap}>
          <View style={styles.peacockCircle}>
            <Text style={{ fontSize: 40 }}>🦚</Text>
          </View>
          <Text style={styles.customerEmptyTitle}>
            {customerSubTab === 'recommend' ? 'No recommended customers yet.' : 'No Data'}
          </Text>

          {customerSubTab === 'recommend' ? (
            <View style={styles.eligibilityInfoBox}>
              <Text style={styles.eligibilityBullet}>
                • There are currently users in the same supported payment countries who have made deposits and are online;
              </Text>
              <Text style={styles.eligibilityBullet}>
                • Your Seller level is Standard/Senior;
              </Text>
              <Text style={[styles.eligibilityBullet, { marginBottom: 0 }]}>
                • Your Offline Coins wallet balance is &gt;= 500,000 Offline Coins;
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={{ marginTop: 10 }}>
          {customers.map((c) => (
            <View key={c._id} style={styles.customerItemRow}>
              <Image source={getUserAvatar(c)} style={styles.customerAvatar} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.customerName} numberOfLines={1}>{c.name}</Text>
                  <View style={styles.customerRoleBadge}>
                    <Text style={styles.customerRoleText}>
                      {c.customerType === 'reseller'
                        ? 'Reseller'
                        : c.customerType === 'agency'
                          ? 'Agency'
                          : 'User'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.customerSub}>
                  ID: {c.userId}
                  {c.totalCoins > 0 ? ` • Bought ${Number(c.totalCoins).toLocaleString()} coins` : c.country ? ` • ${c.country}` : ''}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.customerMsgBtn}
                onPress={() =>
                  navigation.navigate('Chat', {
                    otherUser: c,
                    prefillText: profileConfig.quickMessages || undefined,
                  })
                }
              >
                <Icon name="chatbubble-ellipses-outline" size={17} color="#10C47C" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.customerSendBtn}
                onPress={() => {
                  setTopTab('seller');
                  setSellerSubTab('trading');
                  setTradingTab('transfer');
                  setSalesMethod(c.customerType === 'reseller' ? 'coinseller' : 'user');
                  setTransferUserId(String(c.userId));
                  setCheckedTarget(c);
                }}
              >
                <Text style={styles.customerSendText}>Send</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <LinearGradient
        colors={['#E7FFF3', '#F4F8F7', '#F7F9FB']}
        locations={[0, 0.25, 0.6]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Top Navigation Bar */}
      <View style={[styles.headerBar, { paddingTop: topSafeInset + 4 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Icon name="chevron-back" size={25} color="#111827" />
        </TouchableOpacity>

        <View style={styles.topTabsRow}>
          <TouchableOpacity style={styles.topTabBtn} onPress={() => setTopTab('seller')}>
            <Text style={[styles.topTabText, topTab === 'seller' && styles.topTabTextActive]}>
              Coins Seller
            </Text>
            {topTab === 'seller' ? <View style={styles.topTabUnderline} /> : null}
          </TouchableOpacity>

          <TouchableOpacity style={styles.topTabBtn} onPress={() => setTopTab('customer')}>
            <Text style={[styles.topTabText, topTab === 'customer' && styles.topTabTextActive]}>
              Customer
            </Text>
            {topTab === 'customer' ? <View style={styles.topTabUnderline} /> : null}
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={openHelpGuide} style={styles.headerBtn}>
          <Icon name="help-circle-outline" size={23} color="#111827" />
        </TouchableOpacity>
      </View>

      {/* Segmented Sub-Pill Switch */}
      <View style={styles.pillWrapper}>
        {topTab === 'seller' ? (
          <View style={styles.pillTrack}>
            <TouchableOpacity
              style={[styles.pillItem, sellerSubTab === 'myself' && styles.pillItemActive]}
              onPress={() => setSellerSubTab('myself')}
            >
              <Text style={[styles.pillText, sellerSubTab === 'myself' && styles.pillTextActive]}>
                Myself
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pillItem, sellerSubTab === 'trading' && styles.pillItemActive]}
              onPress={() => setSellerSubTab('trading')}
            >
              <Text style={[styles.pillText, sellerSubTab === 'trading' && styles.pillTextActive]}>
                Trading
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.pillTrack}>
            <TouchableOpacity
              style={[styles.pillItem, customerSubTab === 'recommend' && styles.pillItemActive]}
              onPress={() => {
                setCustomerSubTab('recommend');
                setFilterDropdownOpen(false);
              }}
            >
              <Text style={[styles.pillText, customerSubTab === 'recommend' && styles.pillTextActive]}>
                Recommend
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pillItem, customerSubTab === 'old' && styles.pillItemActive]}
              onPress={() => {
                setCustomerSubTab('old');
                setFilterDropdownOpen(false);
              }}
            >
              <Text style={[styles.pillText, customerSubTab === 'old' && styles.pillTextActive]}>
                Old customer
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Body */}
      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#10C47C" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadOverview(true);
                if (topTab === 'customer') loadCustomers();
              }}
              colors={['#10C47C']}
            />
          }
        >
          {topTab === 'seller'
            ? sellerSubTab === 'myself'
              ? renderMyselfTab()
              : renderTradingTab()
            : renderCustomerTab()}
        </ScrollView>
      )}

      {/* Sub-Screen Modals */}
      <PaymentMethodModal
        visible={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        initialCountries={profileConfig.paymentCountries}
        onSaved={(nextCountries) => setProfileConfig((p) => ({ ...p, paymentCountries: nextCountries }))}
      />

      <SalesPriceModal
        visible={salesPriceModalOpen}
        onClose={() => setSalesPriceModalOpen(false)}
        initialImages={profileConfig.salesPriceImages}
        onSaved={(nextImages) => setProfileConfig((p) => ({ ...p, salesPriceImages: nextImages }))}
      />

      <WhatsAppModal
        visible={whatsappModalOpen}
        onClose={() => setWhatsappModalOpen(false)}
        initialDialCode={profileConfig.whatsappCountryCode}
        initialNumber={profileConfig.whatsappNumber}
        onSaved={(dialCode, num) =>
          setProfileConfig((p) => ({ ...p, whatsappCountryCode: dialCode, whatsappNumber: num }))
        }
      />

      <CoinsellerRankModal
        visible={rankModalOpen}
        onClose={() => setRankModalOpen(false)}
      />

      <SellerDetailsModal
        visible={detailsModalOpen}
        onClose={() => setDetailsModalOpen(false)}
      />

      <EditQuickMessagesModal
        visible={quickMsgModalOpen}
        onClose={() => setQuickMsgModalOpen(false)}
        initialText={profileConfig.quickMessages}
        onSaved={(nextText) => setProfileConfig((p) => ({ ...p, quickMessages: nextText }))}
      />

      <CoinSellerInfoModal
        visible={infoModal.visible}
        onClose={() => setInfoModal((p) => ({ ...p, visible: false }))}
        title={infoModal.title}
        lines={infoModal.lines}
      />

      <CoinSellerRuleModal
        visible={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F9FB' },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  headerBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  topTabsRow: { flexDirection: 'row', alignItems: 'center', gap: 22 },
  topTabBtn: { alignItems: 'center', paddingVertical: 6 },
  topTabText: { fontSize: 16, fontWeight: '600', color: '#9CA3AF' },
  topTabTextActive: { color: '#111827', fontWeight: '700' },
  topTabUnderline: {
    marginTop: 4,
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#111827',
  },

  pillWrapper: { alignItems: 'center', marginTop: 8, marginBottom: 12 },
  pillTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 20,
    padding: 3,
    width: 240,
  },
  pillItem: { flex: 1, paddingVertical: 7, borderRadius: 17, alignItems: 'center' },
  pillItemActive: { backgroundColor: '#FFFFFF', elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3 },
  pillText: { fontSize: 14, fontWeight: '600', color: '#9CA3AF' },
  pillTextActive: { color: '#111827', fontWeight: '700' },

  scrollContent: { paddingHorizontal: 14 },
  whiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },

  sellerHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  sellerAvatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#E5E7EB' },
  sellerNameText: { fontSize: 16, fontWeight: '800', color: '#111827' },
  idCopyRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  sellerIdText: { fontSize: 12.5, color: '#6B7280', fontWeight: '500' },

  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuIconBox: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { fontSize: 14.5, fontWeight: '600', color: '#111827' },
  menuRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  menuValueMuted: { fontSize: 12.5, color: '#6B7280' },
  menuValueDark: { fontSize: 13.5, color: '#374151', fontWeight: '500' },
  greenActionText: { fontSize: 14, color: '#10C47C', fontWeight: '600' },
  menuDivider: { height: StyleSheet.hairlineWidth, backgroundColor: '#F3F4F6', marginVertical: 4 },
  miniRankStack: { flexDirection: 'row', alignItems: 'center' },
  miniRankAvatar: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#FFFFFF' },

  cardSectionTitle: { fontSize: 15.5, fontWeight: '800', color: '#111827' },
  overviewGrid: { flexDirection: 'row', marginTop: 14 },
  overviewCol: { flex: 1 },
  overviewSub: { fontSize: 12.5, color: '#6B7280', marginBottom: 6 },
  overviewValueRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  overviewNum: { fontSize: 15, fontWeight: '700', color: '#111827' },

  commHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  commMaxText: { fontSize: 12.5, color: '#9CA3AF', marginLeft: 4 },
  commPercentBig: { fontSize: 16.5, fontWeight: '800', color: '#111827' },
  commLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  commLabel: { fontSize: 14, color: '#4B5563', fontWeight: '500' },
  commSubHint: { fontSize: 12, color: '#9CA3AF', marginLeft: 3 },
  commVal: { fontSize: 14.5, fontWeight: '700', color: '#111827' },
  levelRatioLink: { marginTop: 3 },
  levelRatioText: { fontSize: 12.5, fontWeight: '600', color: '#10C47C' },

  quitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  quitText: { fontSize: 14, fontWeight: '500', color: '#4B5563' },

  // Trading
  attentionBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  attentionText: { fontSize: 12.5, color: '#92400E', fontWeight: '500', lineHeight: 17 },
  balanceTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balanceTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  detailsLinkRow: { flexDirection: 'row', alignItems: 'center' },
  detailsLinkText: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  balanceNumRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 10 },
  bigCoinCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  balanceAmountBig: { fontSize: 28, fontWeight: '900', color: '#111827' },
  depositRow: { flexDirection: 'row', alignItems: 'center' },
  depositText: { fontSize: 13, color: '#4B5563' },
  depositNum: { fontSize: 13.5, fontWeight: '700', color: '#111827' },

  tradingCardWrap: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    elevation: 1,
  },
  levelBannerStrip: { paddingHorizontal: 16, paddingVertical: 10 },
  levelBannerText: { fontSize: 13.5, fontWeight: '600', color: '#374151' },
  tradingInner: { padding: 16 },
  innerPillSwitch: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 22,
    padding: 3,
  },
  innerPillBtn: { flex: 1, paddingVertical: 8, borderRadius: 19, alignItems: 'center' },
  innerPillBtnActive: { backgroundColor: '#FFFFFF', elevation: 2 },
  innerPillText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  innerPillTextActive: { color: '#111827', fontWeight: '700' },

  inputFieldLabel: { fontSize: 13.5, fontWeight: '600', color: '#111827', marginBottom: 8 },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 26 },
  radioOption: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: '#10C47C', backgroundColor: '#10C47C' },
  radioInner: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#FFFFFF' },
  radioLabel: { fontSize: 14, color: '#111827', fontWeight: '500' },

  grayInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
  },
  grayTextInput: { flex: 1, fontSize: 14, color: '#111827', paddingVertical: 0 },
  checkGreenText: { fontSize: 13.5, fontWeight: '700', color: '#10C47C', paddingLeft: 10 },
  checkedTargetBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  checkedAvatar: { width: 34, height: 34, borderRadius: 17 },
  checkedName: { fontSize: 13.5, fontWeight: '700', color: '#065F46' },
  checkedSub: { fontSize: 11.5, color: '#047857' },
  redHintText: { fontSize: 12, color: '#EF4444', marginTop: 6 },
  willReceiveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  willReceiveLabel: { fontSize: 13.5, color: '#9CA3AF' },
  greenBigBtn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  greenBigBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },

  myBeansRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  myBeansLabel: { fontSize: 14, fontWeight: '700', color: '#111827' },
  myBeansVal: { fontSize: 15, fontWeight: '800', color: '#111827' },
  exchangeBannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 10,
  },
  exchangeIconCol: { alignItems: 'center', gap: 4 },
  exchangeCaption: { fontSize: 12, fontWeight: '600', color: '#D97706' },
  exchangeArrow: { fontSize: 20, fontWeight: '800', color: '#F59E0B' },
  rateText: { fontSize: 12.5, color: '#4B5563', fontWeight: '500' },
  convertedVal: { fontSize: 14, fontWeight: '700', color: '#6B7280' },

  // Customer Tab
  customerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    minHeight: 340,
    elevation: 1,
  },
  customerFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 30,
  },
  customerFilterBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  customerFilterText: { fontSize: 14, fontWeight: '700', color: '#111827' },
  customerDropdownMenu: {
    position: 'absolute',
    top: 30,
    left: 0,
    width: 135,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 4,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  customerDropdownItem: { paddingVertical: 10, paddingHorizontal: 14 },
  customerDropdownLabel: { fontSize: 13.5, color: '#111827' },
  editQuickBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  editQuickText: { fontSize: 13.5, fontWeight: '600', color: '#10C47C' },
  customerEmptyWrap: { alignItems: 'center', paddingVertical: 32 },
  peacockCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FEF9C3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  customerEmptyTitle: { fontSize: 13.5, color: '#9CA3AF', fontWeight: '500', marginBottom: 16 },
  eligibilityInfoBox: {
    width: '100%',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 14,
  },
  eligibilityBullet: { fontSize: 12.5, color: '#6B7280', lineHeight: 18, marginBottom: 8 },
  customerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  customerAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E5E7EB' },
  customerName: { fontSize: 14, fontWeight: '700', color: '#111827', maxWidth: 120 },
  customerRoleBadge: { backgroundColor: '#ECFDF5', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  customerRoleText: { fontSize: 10, fontWeight: '700', color: '#10B981' },
  customerSub: { fontSize: 11.5, color: '#6B7280', marginTop: 2 },
  customerMsgBtn: { padding: 8, marginRight: 4 },
  customerSendBtn: { backgroundColor: '#10C47C', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  customerSendText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
