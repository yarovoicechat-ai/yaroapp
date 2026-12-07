import EconomyEarnings from '../../components/EconomyEarnings';
import React, { useState, useContext, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  ActivityIndicator,
  Image,
  ImageBackground,
  StatusBar,
  Platform,
  TextInput,
} from 'react-native';

const diamondCardBg = require('../../assets/card/diamond_gold_card_bg.jpg');
const beansCardBg = require('../../assets/card/beans_back_card.png');
const diamondIcon = require('../../assets/icons/coin.png');
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil, exchangeCoins } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { formatCompactBalance } from '../../utils/numberUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import BillingService, { parseBillingError, GoogleBillingResponseCode } from '../../services/BillingService';
import { GOOGLE_PLAY_PRODUCTS } from '../../constants/googlePlayProducts';
import DeviceInfo from 'react-native-device-info';

const { width, height } = Dimensions.get('window');
const RF = (size) => Math.sqrt(width * width + height * height) * (size / 1000);
const WP = (percent) => (width * percent) / 100;
const HP = (percent) => (height * percent) / 100;

// 1. Beans to Coins Conversion — 9 Plans (200 Beans = 100 Coins, 200 Beans = ₹1)
const CoinPacks = [
  { id: 'b2c_1', coins: 2000, diamonds: 1000, price: 10, badge: 'STARTER' },
  { id: 'b2c_2', coins: 4000, diamonds: 2000, price: 20, badge: 'POPULAR' },
  { id: 'b2c_3', coins: 10000, diamonds: 5000, price: 50, badge: 'HOT' },
  { id: 'b2c_4', coins: 20000, diamonds: 10000, price: 100, badge: 'VALUE' },
  { id: 'b2c_5', coins: 40000, diamonds: 20000, price: 200, badge: 'BEST VALUE' },
  { id: 'b2c_6', coins: 100000, diamonds: 50000, price: 500, badge: 'VIP PRO' },
  { id: 'b2c_7', coins: 200000, diamonds: 100000, price: 1000, badge: 'ROYAL' },
  { id: 'b2c_8', coins: 400000, diamonds: 200000, price: 2000, badge: 'SUPREME' },
  { id: 'b2c_9', coins: 1000000, diamonds: 500000, price: 5000, badge: 'WHALE' },
];

const Wallet = ({ route } = {}) => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 42);
  const { user, fetchUserProfile } = useContext(AuthContext);

  const requestedInitialTab = route?.params?.initialTab;
  const [activeTab, setActiveTab] = useState(
    ['Coins', 'Beans', 'OfflineCoin'].includes(requestedInitialTab) ? requestedInitialTab : 'Coins'
  ); // 'Coins' | 'Beans' | 'OfflineCoin'
  const [loading, setLoading] = useState(false);
  const [purchasingPackId, setPurchasingPackId] = useState(null);
  const [productsCatalog, setProductsCatalog] = useState(GOOGLE_PLAY_PRODUCTS);
  const [calcBeans, setCalcBeans] = useState('20000');
  const [isOfflineCoinEnabled, setIsOfflineCoinEnabled] = useState(true);
  const [offlineSellers, setOfflineSellers] = useState([]);
  const [loadingSellers, setLoadingSellers] = useState(false);

  useEffect(() => {
    if (requestedInitialTab && ['Coins', 'Beans', 'OfflineCoin'].includes(requestedInitialTab)) {
      setActiveTab(requestedInitialTab);
    }
  }, [requestedInitialTab]);

  const fetchOfflineSellersData = useCallback(async () => {
    try {
      setLoadingSellers(true);
      const cfgRes = await apiUtil.get('/system-config/public', { suppressGlobalError: true });
      const enabled = cfgRes?.data?.data?.isOfflineCoinEnabled !== undefined
        ? Boolean(cfgRes.data.data.isOfflineCoinEnabled)
        : true;
      setIsOfflineCoinEnabled(enabled);

      if (!enabled) {
        setOfflineSellers([]);
        setActiveTab((curr) => (curr === 'OfflineCoin' ? 'Coins' : curr));
        return;
      }

      const sellersRes = await apiUtil.get('/coin-seller/public-sellers', { suppressGlobalError: true });
      const payload = sellersRes?.data?.data;
      if (payload?.enabled === false) {
        setIsOfflineCoinEnabled(false);
        setOfflineSellers([]);
        setActiveTab((curr) => (curr === 'OfflineCoin' ? 'Coins' : curr));
        return;
      }
      setOfflineSellers(Array.isArray(payload?.sellers) ? payload.sellers : []);
    } catch (_) {
      setOfflineSellers([]);
    } finally {
      setLoadingSellers(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchOfflineSellersData();
    }, [fetchOfflineSellersData])
  );

  /**
   * Verify purchase token with backend and consume Google Play purchase
   */
  const verifyPurchaseWithBackend = useCallback(async (purchase) => {
    if (!purchase) return false;

    const purchaseToken = purchase.purchaseToken;
    const productId = purchase.productId || purchase.skus?.[0];

    if (!purchaseToken || !productId) {
      console.warn('[GP-BILLING] Missing purchaseToken or productId in purchase object:', purchase);
      return false;
    }

    const maskedToken = purchaseToken ? purchaseToken.substring(0, 8) + "..." + purchaseToken.slice(-6) : "N/A";
    console.log(`[GP-BILLING] VERIFY API START for productId: ${productId}, masked purchaseToken: ${maskedToken}`);
    console.log(`[GP-BILLING] VERIFY API URL: /payment/verify-google`);
    setLoading(true);

    try {
      const currentPackage = DeviceInfo.getBundleId() || 'yaro.vc.app';
      const orderId = purchase.orderId || purchase.transactionId || purchase.transactionReceipt?.orderId;
      const signature = purchase.signatureAndroid || purchase.signature;
      const transactionReceipt = purchase.transactionReceipt || purchase.originalJson;

      const res = await apiUtil.post('/payment/verify-google', {
        productId,
        purchaseToken,
        packageName: currentPackage,
        orderId,
        signature,
        transactionReceipt,
      });

      console.log(`[GP-BILLING] VERIFY API RESPONSE STATUS: ${res.status}`);
      console.log(`[GP-BILLING] VERIFY API RESPONSE DATA:`, JSON.stringify(res.data || {}));

      if (res.data && res.data.success) {
        console.log(`[GP-BILLING] VERIFY SUCCESS for productId: ${productId}`);

        // Complete/consume transaction on Google Play Store
        console.log(`[GP-BILLING] COMPLETE PURCHASE START for SKU: ${productId}`);
        const completeSuccess = await BillingService.completePurchase(purchase);
        console.log(`[GP-BILLING] COMPLETE PURCHASE ${completeSuccess ? 'SUCCESS' : 'FAILED'} for SKU: ${productId}`);

        const coinsAdded = res.data.coinsAdded ?? res.data.diamondsAdded ?? GOOGLE_PLAY_PRODUCTS[productId]?.coins ?? GOOGLE_PLAY_PRODUCTS[productId]?.diamonds ?? 0;
        
        if (res.data.status === 'ALREADY_PROCESSED') {
          console.log('[GP-BILLING] Purchase was already processed previously');
        } else {
          AlertService.show(
            'Purchase Successful 🎉',
            `${coinsAdded.toLocaleString()} Coins have been added to your wallet.`,
            'success'
          );
        }

        // Refresh user profile / balance from server
        console.log('[GP-BILLING] WALLET REFRESH START');
        await fetchUserProfile();
        console.log('[GP-BILLING] WALLET REFRESH SUCCESS');
        console.log(`[GP-BILLING] FINAL DIAMOND BALANCE: ${user?.diamonds}`);
        return true;
      } else if (res.data && res.data.status === 'PENDING') {
        console.log('[GP-BILLING] Purchase is PENDING on backend');
        AlertService.show(
          'Payment Pending ⏳',
          'Payment is pending. Your Coins will be added automatically after Google confirms the payment.',
          'info'
        );
        return false;
      } else {
        console.warn('[GP-BILLING] VERIFY FAILED:', res.data?.message);
        AlertService.show('Purchase Failed', res.data?.message || 'Payment verification failed', 'error');
        return false;
      }
    } catch (err) {
      console.error('[GP-BILLING] VERIFY FAILED with Exception:', err);
      
      const status = err.response?.status;
      const backendMessage = err.response?.data?.message;

      console.log(`[GP-BILLING] VERIFY API RESPONSE STATUS: ${status || 'NETWORK_ERROR'}`);
      console.log(`[GP-BILLING] VERIFY API RESPONSE DATA:`, JSON.stringify(err.response?.data || {}));

      // If backend returned a structured error response (e.g. 400 Bad Request with a clear message)
      if (err.response && backendMessage) {
        if (err.response.data?.status === 'ALREADY_PROCESSED') {
          await BillingService.completePurchase(purchase);
          await fetchUserProfile();
          return true;
        }

        AlertService.show(status === 503 ? 'Verification Pending' : 'Verification Error', backendMessage, status === 503 ? 'info' : 'error');
      } else {
        // True network or server connectivity failure
        AlertService.show(
          'Verification Delay',
          'Payment received. We are verifying your purchase. Your Coins will be added shortly.',
          'info'
        );
      }
      return false;
    } finally {
      setLoading(false);
      setPurchasingPackId(null);
    }
  }, [fetchUserProfile, user?.diamonds]);

  /**
   * Handle purchase updates from BillingService listeners
   */
  const handlePurchaseSuccess = useCallback(async (purchase) => {
    console.log('[Wallet] Purchase update received');
    await verifyPurchaseWithBackend(purchase);
  }, [verifyPurchaseWithBackend]);

  const handlePurchasePending = useCallback(() => {
    setLoading(false);
    setPurchasingPackId(null);
    AlertService.show(
      'Payment Pending ⏳',
      'Payment is pending. Your Coins will be added automatically after Google confirms the payment.',
      'info'
    );
  }, []);

  const handlePurchaseError = useCallback((error) => {
    setLoading(false);
    setPurchasingPackId(null);
    console.log('[Wallet] Purchase error callback:', error);
    
    const parsed = parseBillingError(error);
    console.log(`[GP-BILLING] handlePurchaseError: code=${parsed.code}, responseCode=${parsed.responseCode}`);

    if (parsed.isUserCancel) {
      console.log('[Wallet] User canceled purchase flow');
      return;
    }

    if (parsed.isAlreadyOwned) {
      AlertService.show(
        'Completing Previous Purchase 🔄',
        'You have an unconsumed purchase for this item. Syncing and adding your Coins now...',
        'info'
      );
      BillingService.restorePurchases(verifyPurchaseWithBackend);
      return;
    }

    if (parsed.isItemUnavailable) {
      AlertService.show(
        'Product Unavailable',
        parsed.userMessage || 'This pack is currently unavailable on Google Play (no active purchase option).',
        'error'
      );
    } else if (parsed.isBillingUnavailable) {
      AlertService.show(
        'Billing Unavailable',
        parsed.userMessage || 'Google Play Billing is unavailable on this device.',
        'error'
      );
    } else if (parsed.isServiceDisconnected || parsed.isServiceUnavailable) {
      AlertService.show(
        'Service Unavailable',
        parsed.userMessage || 'Google Play services are currently unavailable. Please try again.',
        'error'
      );
    } else if (parsed.isDeveloperError) {
      AlertService.show(
        'Configuration Error',
        parsed.userMessage || 'Google Play configuration error for this product.',
        'error'
      );
    } else if (parsed.isNetworkError) {
      AlertService.show(
        'Network Error',
        parsed.userMessage || 'Network connection failed while reaching Google Play.',
        'error'
      );
    } else {
      AlertService.show('Purchase Interrupted', parsed.userMessage || 'Payment could not be completed. No Coins were deducted.', 'error');
    }
  }, [verifyPurchaseWithBackend]);

  /**
   * Initialize Billing & sync products / unfinished purchases on mount
   */
  useEffect(() => {
    fetchUserProfile();

    let isMounted = true;

    const loadBilling = async () => {
      if (Platform.OS === 'android') {
        // Setup billing listeners
        BillingService.setupListeners(
          handlePurchaseSuccess,
          handlePurchasePending,
          handlePurchaseError
        );

        // Fetch Play Store product catalog details
        const updatedCatalog = await BillingService.queryProducts();
        if (isMounted && updatedCatalog) {
          setProductsCatalog(updatedCatalog);
        }

        // Restore/re-verify any unfinished purchases
        await BillingService.restorePurchases(verifyPurchaseWithBackend);
      }
    };

    loadBilling();

    return () => {
      isMounted = false;
      if (Platform.OS === 'android') {
        BillingService.removeListeners();
      }
    };
  }, [fetchUserProfile, handlePurchaseSuccess, handlePurchasePending, handlePurchaseError, verifyPurchaseWithBackend]);

  const handleBuyDiamond = async (pack) => {
    if (!user) {
      AlertService.show('Authentication Required', 'Please log in to purchase coins.', 'error');
      return;
    }

    if (purchasingPackId || loading) {
      return; // Prevent duplicate taps
    }

    // Verify product is available and has active Google Play price
    const isAvailable = Boolean(pack.available && pack.localizedPrice);
    if (!isAvailable) {
      console.log(`[GP-BILLING] Tap blocked for unavailable product: ${pack.productId} (available=${pack.available}, localizedPrice=${pack.localizedPrice})`);
      AlertService.show(
        'Product Unavailable',
        `Product ${pack.productId} (${(pack.coins || pack.diamonds).toLocaleString()} Coins) is currently unavailable on Google Play (no active purchase option configured in Google Play Console).\n\nPlease choose another pack or try again later.`,
        'info'
      );
      return;
    }

    setPurchasingPackId(pack.productId);
    setLoading(true);

    try {
      await BillingService.buyProduct(pack.productId, user.userId || user._id);
    } catch (err) {
      console.error('[Wallet] handleBuyDiamond error:', err);
      setLoading(false);
      setPurchasingPackId(null);

      const parsed = parseBillingError(err, pack.productId);

      if (parsed.isUserCancel) {
        console.log(`[Wallet] User canceled purchase flow for ${pack.productId}`);
        return;
      }

      if (parsed.isAlreadyOwned) {
        AlertService.show(
          'Completing Previous Purchase 🔄',
          'You already own this item from a previous transaction. Syncing and crediting your Coins now...',
          'info'
        );
        await BillingService.restorePurchases(verifyPurchaseWithBackend);
        return;
      }

      if (parsed.isItemUnavailable) {
        AlertService.show(
          'Product Unavailable',
          `Product ${pack.productId} (${(pack.coins || pack.diamonds).toLocaleString()} Coins) is currently unavailable on Google Play (no active purchase option configured in Google Play Console).`,
          'error'
        );
      } else if (parsed.isBillingUnavailable) {
        AlertService.show('Billing Unavailable', parsed.userMessage, 'error');
      } else if (parsed.isServiceDisconnected || parsed.isServiceUnavailable) {
        AlertService.show('Service Unavailable', parsed.userMessage, 'error');
      } else if (parsed.isDeveloperError) {
        AlertService.show('Configuration Error', parsed.userMessage, 'error');
      } else if (parsed.isNetworkError) {
        AlertService.show('Network Error', parsed.userMessage, 'error');
      } else {
        AlertService.show('Purchase Interrupted', parsed.userMessage || err.message || 'Payment could not be processed', 'error');
      }
    }
  };

  const handleSyncPendingPurchases = async () => {
    try {
      setLoading(true);
      AlertService.show('Syncing Purchases 🔄', 'Checking for completed purchases to credit your coins...', 'info');
      await BillingService.restorePurchases(verifyPurchaseWithBackend);
      await fetchUserProfile();
    } catch (e) {
      console.warn('[Wallet] Sync purchases error:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleExchangeCoin = async (pack) => {
    const requiredBeans = pack.beans ?? pack.coins;
    const coinsReceived = pack.coinsReceived ?? pack.diamonds;
    if ((user?.beans || 0) < requiredBeans) {
      AlertService.show('Insufficient Beans', 'You do not have enough Beans to exchange for this package.', 'error');
      return;
    }

    AlertService.show(
      'Confirm Conversion',
      `Are you sure you want to convert ${requiredBeans.toLocaleString()} Beans into ${coinsReceived.toLocaleString()} Coins?`,
      'info',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Convert',
          onPress: async () => {
            setLoading(true);
            try {
              const res = await exchangeCoins(requiredBeans);

              if (res.data.success) {
                AlertService.show(
                  'Conversion Successful 🎉',
                  `Converted ${requiredBeans.toLocaleString()} Beans to ${coinsReceived.toLocaleString()} Coins!`,
                  'success'
                );
                fetchUserProfile();
              } else {
                AlertService.show('Conversion Failed', res.data.message || 'Conversion failed', 'error');
              }
            } catch (err) {
              console.log('Exchange Error:', err);
              const errMsg = err.response?.data?.message || err.message || 'Failed to complete conversion';
              const statusStr = err.response?.status ? ` (Status: ${err.response.status})` : '';
              AlertService.show('Error', `${errMsg}${statusStr}`, 'error');
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  const renderTabButton = (tabKey, label, icon, activeColor) => {
    const isActive = activeTab === tabKey;
    return (
      <TouchableOpacity
        style={styles.tabButton}
        onPress={() => {
          if (tabKey === 'OfflineCoin') {
            navigation.navigate('OfflineCoinSellers');
            return;
          }
          setActiveTab(tabKey);
        }}
        activeOpacity={0.8}
      >
        {isActive ? (
          <LinearGradient
            colors={['#7c4dff', '#4f46e5']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.tabButtonGradient}
          >
            <View style={[styles.tabContentRow, { paddingHorizontal: 4, gap: 4 }]}>
              {(tabKey === 'Coins' || tabKey === 'Diamonds') ? (
                <Image source={diamondIcon} style={{ width: 15, height: 15 }} resizeMode="contain" />
              ) : (
                <Icon name={icon} size={15} color={activeColor} />
              )}
              <Text style={[styles.tabTextActive, { fontSize: 11.5 }]} numberOfLines={1}>{label}</Text>
            </View>
          </LinearGradient>
        ) : (
          <View style={[styles.tabContentRow, { paddingHorizontal: 4, gap: 4 }]}>
            {(tabKey === 'Coins' || tabKey === 'Diamonds') ? (
              <Image source={diamondIcon} style={{ width: 15, height: 15, opacity: 0.7 }} resizeMode="contain" />
            ) : (
              <Icon name={icon} size={15} color="#64748B" />
            )}
            <Text style={[styles.tabText, { fontSize: 11.5 }]} numberOfLines={1}>{label}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const requestedProductId = route?.params?.productId;
  const packList = Object.values(productsCatalog).sort((a, b) =>
    Number(b.productId === requestedProductId) - Number(a.productId === requestedProductId));

  return (
    <View style={styles.container}>
      <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" animated />
      <LinearGradient
        colors={['#F8FAFC', '#F1F5F9', '#E2E8F0']}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Header bar */}
      <View style={[styles.header, { paddingTop: topSafeInset + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="chevron-left" size={24} color="#1E293B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Wallet</Text>
        <TouchableOpacity
          style={[styles.historyBtnHeader, activeTab === 'Beans' && styles.historyBtnCoin]}
          onPress={() =>
            navigation.navigate(activeTab === 'Beans' ? 'ExchangeHistory' : 'RechargeHistreoy')
          }
          activeOpacity={0.8}
        >
          <Icon name="history" size={16} color={activeTab === 'Beans' ? '#D97706' : '#6C5CE7'} style={{ marginRight: 4 }} />
          <Text style={[styles.historyTextHeader, activeTab === 'Beans' && { color: '#D97706' }]}>
            {activeTab === 'Beans' ? 'Beans History' : 'History'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Custom Tabs */}
      <View style={styles.tabBar}>
        {renderTabButton('Coins', 'Coins', 'monetization-on', '#F59E0B')}
        {renderTabButton('Beans', 'Beans', 'grain', '#10B981')}
        {isOfflineCoinEnabled ? renderTabButton('OfflineCoin', 'Offline Coin', 'storefront', '#FDE047') : null}
      </View>

      {loading && !purchasingPackId && (
        <View style={styles.fullLoader}>
          <ActivityIndicator size="large" color="#03dcfe" />
        </View>
      )}

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]} showsVerticalScrollIndicator={false}>
        {(activeTab === 'Coins' || activeTab === 'Diamonds') ? (
          <View style={styles.tabBody}>
            {/* Diamonds Balance Card */}
            <View style={styles.balanceCardContainer}>
              <ImageBackground
                source={diamondCardBg}
                style={styles.balanceCard}
                imageStyle={{ borderRadius: 24 }}
                resizeMode="cover"
              >
                <View style={styles.balanceHeaderRow}>
                  <View style={styles.balanceLabelCol}>
                    <Text style={[styles.balanceLabel, { color: '#FEF3C7', textShadowColor: 'rgba(0,0,0,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 }]}>My Coins</Text>
                    <View style={styles.balanceCountRow}>
                      <Text style={[styles.balanceCount, { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 }]}>{formatCompactBalance(user?.coins || 0)}</Text>
                      <Image source={diamondIcon} style={{ width: 24, height: 24, marginLeft: 6 }} resizeMode="contain" />
                    </View>
                  </View>
                </View>

                <Text style={[styles.balanceSubtext, { color: 'rgba(255, 255, 255, 0.95)', textShadowColor: 'rgba(0,0,0,0.7)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 }]}>
                  Use coins to unlock premium features and enjoy exclusive benefits.
                </Text>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('RechargeHistreoy')}
                    style={[styles.historyBtn, { backgroundColor: '#FFFFFF', borderColor: '#FDE68A' }]}
                    activeOpacity={0.7}
                  >
                    <Icon name="history" size={14} color="#D97706" style={styles.iconMarginRight} />
                    <Text style={[styles.historyBtnText, { color: '#B45309' }]}>History</Text>
                    <Icon name="chevron-right" size={12} color="#D97706" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleSyncPendingPurchases}
                    style={[styles.historyBtn, { backgroundColor: 'rgba(255, 255, 255, 0.9)', borderColor: '#FDE68A' }]}
                    activeOpacity={0.7}
                  >
                    <Icon name="sync" size={14} color="#D97706" style={styles.iconMarginRight} />
                    <Text style={[styles.historyBtnText, { color: '#B45309' }]}>Sync Coins</Text>
                  </TouchableOpacity>
                </View>
              </ImageBackground>
            </View>

            {/* Choose diamond pack section */}
            {isOfflineCoinEnabled ? (
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => navigation.navigate('OfflineCoinSellers')}
                style={styles.offlineBannerShortcut}
              >
                <LinearGradient
                  colors={['#6D28D9', '#7C3AED']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.offlineBannerShortcutGrad}
                >
                  <View style={styles.offlineBannerShortcutLeft}>
                    <View style={styles.offlineBannerIconCircle}>
                      <Ionicons name="storefront" size={18} color="#FDE047" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.offlineBannerTitle}>Offline Coin Sellers</Text>
                      <Text style={styles.offlineBannerSub} numberOfLines={1}>
                        Chat with verified sellers for fast coin top-up
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>
            ) : null}

            <View style={styles.gridTitleContainer}>
              <Image source={diamondIcon} style={{ width: 18, height: 18, marginRight: 6 }} resizeMode="contain" />
              <Text style={styles.gridTitle}>Choose a Coin Pack</Text>
              <View style={styles.titleLine} />
            </View>

            <View style={styles.packsGrid}>
              {packList.map((pack) => {
                const isPackLoading = purchasingPackId === pack.productId;
                const isAvailable = Boolean(pack.available && pack.localizedPrice);
                const displayPrice = pack.localizedPrice || 'Unavailable';

                return (
                  <TouchableOpacity
                    key={pack.productId}
                    onPress={() => handleBuyDiamond(pack)}
                    disabled={loading || isPackLoading}
                    style={[
                      styles.packCard,
                      pack.isPopular && styles.packCardPopular,
                      pack.productId === requestedProductId && { borderColor: '#F22498', borderWidth: 2 },
                      (!isAvailable || loading || isPackLoading) && { opacity: isAvailable ? 0.7 : 0.6 },
                    ]}
                    activeOpacity={0.8}
                  >
                    {pack.isPopular && (
                      <View style={styles.popularTag}>
                        <Text style={styles.popularTagText}>POPULAR</Text>
                      </View>
                    )}

                    <View style={styles.packTop}>
                      <Image source={diamondIcon} style={{ width: 28, height: 28, marginBottom: 4 }} resizeMode="contain" />
                      <Text style={styles.packDiamondsText}>{formatCompactBalance(pack.coins || pack.diamonds)}</Text>
                      <Text style={styles.packDiamondsSub}>Coins</Text>
                    </View>

                    <LinearGradient
                      colors={isAvailable ? ['#7c4dff', '#4f46e5'] : ['#94A3B8', '#64748B']}
                      style={styles.packButtonGradient}
                    >
                      {isPackLoading ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Text style={styles.packButtonText}>{displayPrice}</Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity style={styles.historyBtn} onPress={() => navigation.navigate('HelpAndSupport')}>
              <Text style={styles.historyBtnText}>Help &amp; Support</Text>
            </TouchableOpacity>
            <Text style={styles.footerSecureDesc}>Prices and availability are provided by Google Play.</Text>
            {/* Secure payments footer */}
            <View style={styles.footerSecure}>
              <View style={styles.secureBadgeRow}>
                <View style={styles.secureBadge}>
                  <Icon name="verified-user" size={14} color="#03dcfe" style={styles.iconMarginRight} />
                  <Text style={styles.secureBadgeText}>100% Secure Google Payments</Text>
                </View>
                <View style={styles.secureBadge}>
                  <Icon name="security" size={14} color="#03dcfe" style={styles.iconMarginRight} />
                  <Text style={styles.secureBadgeText}>SSL Secured</Text>
                </View>
                <View style={styles.secureBadge}>
                  <Icon name="payment" size={14} color="#03dcfe" style={styles.iconMarginRight} />
                  <Text style={styles.secureBadgeText}>Google Play Verified</Text>
                </View>
              </View>
              <Text style={styles.footerSecureDesc}>
                Your transactions are processed safely and securely via Google Play.
              </Text>
            </View>
          </View>
        ) : activeTab === 'Beans' ? (
          <View style={styles.tabBody}>
            <EconomyEarnings />
            {/* Beans Balance Card */}
            <View style={styles.balanceCardContainer}>
              <ImageBackground
                source={beansCardBg}
                style={[styles.balanceCard, { borderColor: '#818CF8' }]}
                imageStyle={{ borderRadius: 24 }}
                resizeMode="cover"
              >
                <View style={styles.balanceHeaderRow}>
                  <View style={styles.balanceLabelCol}>
                    <Text style={[styles.balanceLabel, { color: '#E0E7FF', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 }]}>My Beans</Text>
                    <View style={styles.balanceCountRow}>
                      <Text style={[styles.balanceCount, { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 }]}>{formatCompactBalance(user?.beans || 0)}</Text>
                      <Image
                        source={require('../../assets/icons/beans.png')}
                        style={{ width: 22, height: 22, marginLeft: 6 }}
                        resizeMode="contain"
                      />
                    </View>
                    <Text style={[styles.balanceValue, { color: '#FEF08A', textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3, fontWeight: '800' }]}>
                      ≈ ₹{formatCompactBalance((user?.beans || 0) / 200)}
                      {Number(user?.beans || 0) >= 1000000 ? ` (${(user?.beans || 0).toLocaleString()} 🌟)` : ''}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.balanceSubtext, { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3, fontWeight: '500' }]}>
                  Beans are earned through host calls, gifts received, and creator rewards. Convert Beans into Coins or withdraw to UPI/Bank (200 Beans = ₹1).
                </Text>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('Withdrawal')}
                    style={[styles.historyBtn, { backgroundColor: '#10B981', borderColor: '#059669' }]}
                    activeOpacity={0.7}
                  >
                    <Icon name="account-balance-wallet" size={14} color="#FFF" style={styles.iconMarginRight} />
                    <Text style={[styles.coinHistoryBtnText, { color: '#FFF' }]}>Withdraw</Text>
                    <Icon name="chevron-right" size={12} color="#FFF" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => navigation.navigate('CoinHistory')}
                    style={[styles.historyBtn, { backgroundColor: 'rgba(255, 255, 255, 0.95)', borderColor: '#E2E8F0' }]}
                    activeOpacity={0.7}
                  >
                    <Icon name="history" size={14} color="#0F172A" style={styles.iconMarginRight} />
                    <Text style={[styles.coinHistoryBtnText, { color: '#0F172A' }]}>History</Text>
                    <Icon name="chevron-right" size={12} color="#0F172A" />
                  </TouchableOpacity>
                </View>
              </ImageBackground>
            </View>

            {/* 4. Beans Calculator */}
            <View style={styles.calcCardContainer}>
              <LinearGradient
                colors={['#0F172A', '#1E293B']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.calcCard}
              >
                <View style={styles.calcHeaderRow}>
                  <View style={styles.calcHeaderTitleGroup}>
                    <Icon name="calculate" size={20} color="#10B981" style={{ marginRight: 6 }} />
                    <Text style={styles.calcHeaderTitle}>Beans Calculator</Text>
                  </View>
                  <View style={styles.calcRateBadge}>
                    <Text style={styles.calcRateBadgeText}>200 Beans = ₹1</Text>
                  </View>
                </View>

                <Text style={styles.calcInputLabel}>Beans Quantity</Text>
                <View style={styles.calcInputWrapper}>
                  <Image
                    source={require('../../assets/icons/beans.png')}
                    style={{ width: 22, height: 22, marginRight: 8 }}
                    resizeMode="contain"
                  />
                  <TextInput
                    style={styles.calcTextInput}
                    keyboardType="numeric"
                    value={calcBeans}
                    onChangeText={(val) => setCalcBeans(val.replace(/[^0-9]/g, ''))}
                    placeholder="Enter Beans Quantity"
                    placeholderTextColor="#64748B"
                  />
                  {calcBeans ? (
                    <TouchableOpacity onPress={() => setCalcBeans('')} style={styles.calcClearBtn}>
                      <Icon name="close" size={16} color="#94A3B8" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Quick Presets */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.calcPresetsScroll} contentContainerStyle={styles.calcPresetsContainer}>
                  {['2000', '4000', '10000', '20000', '40000', '100000', '200000', '400000', '1000000'].map((preset) => (
                    <TouchableOpacity
                      key={preset}
                      onPress={() => setCalcBeans(preset)}
                      style={[styles.calcPresetPill, calcBeans === preset && styles.calcPresetPillActive]}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.calcPresetText, calcBeans === preset && styles.calcPresetTextActive]}>
                        {formatCompactBalance(Number(preset))}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* 2 Output Cards */}
                <View style={styles.calcResultsGrid}>
                  <View style={styles.calcResultBox}>
                    <Text style={styles.calcResultLabel}>Coins Receive</Text>
                    <View style={styles.calcResultRow}>
                      <Image source={diamondIcon} style={{ width: 16, height: 16, marginRight: 4 }} resizeMode="contain" />
                      <Text style={styles.calcResultCoinsText}>
                        {formatCompactBalance(Math.floor((Number(calcBeans) || 0) / 2))}
                      </Text>
                    </View>
                    <Text style={styles.calcResultSub}>200 Beans = 100 Coins</Text>
                  </View>

                  <View style={[styles.calcResultBox, { borderColor: '#10B981' }]}>
                    <Text style={styles.calcResultLabel}>Withdrawal Value</Text>
                    <View style={styles.calcResultRow}>
                      <Text style={styles.calcResultInrText}>
                        ₹{((Number(calcBeans) || 0) / 200).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </Text>
                    </View>
                    <Text style={styles.calcResultSub}>₹1 = 200 Beans</Text>
                  </View>
                </View>
              </LinearGradient>
            </View>

            {/* Choose bean conversion pack section */}
            <View style={styles.gridTitleContainer}>
              <Icon name="swap-horizontal-circle" size={18} color="#10B981" style={styles.gridTitleIcon} />
              <Text style={styles.gridTitle}>Convert Beans to Coins</Text>
              <View style={styles.titleLine} />
            </View>

            <View style={styles.packsGrid}>
              {CoinPacks.map((pack) => {
                const isPopular = pack.badge === 'POPULAR';
                const isBestValue = pack.badge === 'BEST VALUE';

                let btnColors = null;
                if (isPopular) btnColors = ['#059669', '#047857'];
                if (isBestValue) btnColors = ['#10B981', '#059669'];

                return (
                  <TouchableOpacity
                    key={pack.id}
                    onPress={() => handleExchangeCoin(pack)}
                    style={[
                      styles.packCard,
                      isPopular && styles.packCardPopular,
                      isBestValue && styles.packCardBestValue,
                    ]}
                    activeOpacity={0.8}
                  >
                    {pack.badge ? (
                      <View style={[
                        styles.popularTag,
                        isPopular && styles.pinkBadge,
                        isBestValue && styles.goldBadge,
                      ]}>
                        <Text style={styles.popularTagText}>{pack.badge}</Text>
                      </View>
                    ) : null}

                    <View style={styles.packTop}>
                      <Icon name="grain" size={20} color="#10B981" />
                      <Text style={styles.packLabelText}>{formatCompactBalance(pack.coins)}</Text>
                      <Text style={styles.packLabelSub}>Beans</Text>
                    </View>

                    <Icon name="keyboard-arrow-down" size={12} color="rgba(255,255,255,0.4)" style={styles.packArrow} />

                    <View style={styles.packBottom}>
                      <Image source={diamondIcon} style={{ width: 14, height: 14, marginRight: 4 }} resizeMode="contain" />
                      <Text style={styles.packDiamondsText}>{formatCompactBalance(pack.diamonds)}</Text>
                      <Text style={styles.packDiamondsSub}>Coins</Text>
                    </View>

                    {btnColors ? (
                      <LinearGradient colors={btnColors} style={styles.packButtonGradient}>
                        <Text style={styles.packButtonText}>₹{pack.price}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={[styles.packButtonBordered, { borderColor: '#10B981' }]}>
                        <Text style={[styles.packButtonTextBordered, { color: '#047857' }]}>₹{pack.price}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Three features secure panel for Coins tab */}
            <View style={styles.coinsInfoCards}>
              <View style={styles.infoCard}>
                <View style={styles.infoCardIconBg}>
                  <Icon name="verified-user" size={18} color="#d946ef" />
                </View>
                <View style={styles.infoCardTexts}>
                  <Text style={styles.infoCardTitle}>100% Secure</Text>
                  <Text style={styles.infoCardDesc}>Safe & trusted transactions</Text>
                </View>
              </View>

              <View style={styles.infoCard}>
                <View style={styles.infoCardIconBg}>
                  <Icon name="flash-on" size={18} color="#d946ef" />
                </View>
                <View style={styles.infoCardTexts}>
                  <Text style={styles.infoCardTitle}>Instant Credit</Text>
                  <Text style={styles.infoCardDesc}>Coins will be added instantly</Text>
                </View>
              </View>

              <View style={styles.infoCard}>
                <View style={styles.infoCardIconBg}>
                  <Icon name="receipt" size={18} color="#d946ef" />
                </View>
                <View style={styles.infoCardTexts}>
                  <Text style={styles.infoCardTitle}>Exchange History</Text>
                  <Text style={styles.infoCardDesc}>Track all your exchange activities</Text>
                </View>
              </View>
            </View>

            {/* Bottom lock sign description */}
            <View style={styles.bottomLockRow}>
              <Icon name="lock" size={12} color="rgba(255,255,255,0.4)" style={styles.iconMarginRight} />
              <Text style={styles.bottomLockText}>Your transactions are safe and secure with us.</Text>
            </View>
          </View>
        ) : null}

        {activeTab === 'OfflineCoin' && isOfflineCoinEnabled && (
          <View style={styles.tabBody}>
            <View style={styles.offlineHeaderCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.offlineSectionTitle}>Verified Offline Coin Sellers</Text>
                <Text style={styles.offlineSectionSub}>
                  Select a trusted seller below and tap the chatbox icon to order coins directly.
                </Text>
              </View>
              <TouchableOpacity
                onPress={fetchOfflineSellersData}
                style={styles.offlineRefreshBtn}
                activeOpacity={0.8}
                disabled={loadingSellers}
              >
                {loadingSellers ? (
                  <ActivityIndicator size="small" color="#7C3AED" />
                ) : (
                  <Ionicons name="refresh" size={18} color="#7C3AED" />
                )}
              </TouchableOpacity>
            </View>

            {loadingSellers && offlineSellers.length === 0 ? (
              <ActivityIndicator size="large" color="#7C3AED" style={{ marginVertical: 40 }} />
            ) : offlineSellers.length === 0 ? (
              <View style={styles.offlineEmptyCard}>
                <Ionicons name="storefront-outline" size={42} color="#94A3B8" />
                <Text style={styles.offlineEmptyTitle}>No Offline Coin Sellers Available</Text>
                <Text style={styles.offlineEmptySub}>
                  Verified offline coin sellers will appear here once active.
                </Text>
              </View>
            ) : (
              offlineSellers.map((seller) => (
                <View key={String(seller._id || seller.userId)} style={styles.offlineSellerCard}>
                  <Image
                    source={getUserAvatar(seller)}
                    style={styles.offlineSellerAvatar}
                    resizeMode="cover"
                  />

                  <View style={styles.offlineSellerMiddle}>
                    <View style={styles.offlineSellerNameRow}>
                      <Text style={styles.offlineSellerName} numberOfLines={1}>
                        {seller.name || 'Coin Seller'}
                      </Text>
                      <Icon name="verified" size={15} color="#2563EB" style={{ marginLeft: 4 }} />
                    </View>

                    <View style={styles.offlineSellerStatsRow}>
                      <View style={styles.offlineCoinsBadge}>
                        <Image source={diamondIcon} style={{ width: 13, height: 13, marginRight: 4 }} resizeMode="contain" />
                        <Text style={styles.offlineCoinsBadgeText} numberOfLines={1}>
                          {formatCompactBalance(seller.availableCoins || 0)} Available
                        </Text>
                      </View>

                      <View style={styles.offlineOrdersBadge}>
                        <Ionicons name="bag-check-outline" size={12} color="#4F46E5" style={{ marginRight: 3 }} />
                        <Text style={styles.offlineOrdersBadgeText} numberOfLines={1}>
                          {Number(seller.totalOrders || 0).toLocaleString()} Orders
                        </Text>
                      </View>
                    </View>
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.offlineChatBtn}
                    onPress={() =>
                      navigation.navigate('Chat', {
                        otherUser: {
                          _id: seller._id,
                          userId: seller.userId,
                          name: seller.name,
                          image: seller.image || seller.avatar,
                          role: seller.role || 'coinSeller',
                        },
                        prefillText: 'Hi, I want to buy offline coins.',
                      })
                    }
                  >
                    <LinearGradient
                      colors={['#8B5CF6', '#6D28D9']}
                      style={styles.offlineChatBtnGradient}
                    >
                      <Ionicons name="chatbox-ellipses" size={18} color="#FFFFFF" />
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

export default Wallet;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  starOverlay1: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    opacity: 0.1,
  },
  starOverlay2: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    opacity: 0.05,
  },
  fullLoader: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  backBtn: {
    padding: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    elevation: 1,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: RF(18),
    fontWeight: 'bold',
  },
  historyBtnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(217, 70, 239, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(217, 70, 239, 0.3)',
  },
  historyBtnCoin: {
    backgroundColor: 'rgba(255, 215, 0, 0.1)',
    borderColor: 'rgba(255, 215, 0, 0.3)',
  },
  historyTextHeader: {
    color: '#6C5CE7',
    fontSize: RF(11.5),
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    width: WP(92),
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 4,
    alignSelf: 'center',
    marginVertical: HP(1.5),
    elevation: 2,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  tabButton: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    overflow: 'hidden',
  },
  tabButtonGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabContentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tabText: {
    fontSize: RF(12),
    color: '#64748B',
    fontWeight: '700',
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontSize: RF(12),
    fontWeight: '800',
  },
  scrollContent: {
    paddingBottom: HP(4),
  },
  tabBody: {
    width: '100%',
    paddingHorizontal: WP(4),
  },
  balanceCardContainer: {
    width: '100%',
    marginBottom: HP(2.5),
  },
  balanceCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    elevation: 3,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  balanceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  balanceLabelCol: {
    flex: 1,
  },
  balanceLabel: {
    color: '#64748B',
    fontSize: RF(12),
    fontWeight: '700',
  },
  balanceCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
    gap: 6,
  },
  balanceCount: {
    color: '#0F172A',
    fontSize: RF(30),
    fontWeight: 'bold',
  },
  balanceIcon: {
    marginTop: 2,
  },
  balanceValue: {
    color: '#6C5CE7',
    fontSize: RF(13.5),
    fontWeight: 'bold',
  },
  pedestalContainer: {
    width: 90,
    height: 90,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pedestalRing3: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 1.5,
    borderColor: 'rgba(217, 70, 239, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pedestalRing2: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    borderColor: 'rgba(217, 70, 239, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pedestalRing1: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(217, 70, 239, 0.15)',
    borderWidth: 1.5,
    borderColor: '#d946ef',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#d946ef',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
  },
  pedestalCoinImg: {
    width: 32,
    height: 32,
    resizeMode: 'contain',
  },
  balanceSubtext: {
    color: '#64748B',
    fontSize: RF(11),
    lineHeight: 16,
    marginBottom: 14,
  },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  historyBtnText: {
    color: '#6C5CE7',
    fontSize: RF(11),
    fontWeight: 'bold',
    marginRight: 2,
  },
  coinHistoryBtnText: {
    color: '#D97706',
    fontSize: RF(11),
    fontWeight: 'bold',
    marginRight: 2,
  },
  iconMarginRight: {
    marginRight: 4,
  },
  gridTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
  },
  gridTitleIcon: {
    marginTop: -2,
  },
  gridTitle: {
    color: '#0F172A',
    fontSize: RF(14),
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  titleLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
    marginLeft: 6,
  },
  packsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  packCard: {
    width: '31%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 10,
    alignItems: 'center',
    position: 'relative',
    marginVertical: 6,
    elevation: 2,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  packCardPopular: {
    borderColor: '#EC4899',
  },
  packCardBestValue: {
    borderColor: '#F59E0B',
  },
  popularTag: {
    position: 'absolute',
    top: -8,
    backgroundColor: '#EC4899',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    zIndex: 2,
  },
  pinkBadge: {
    backgroundColor: '#ec4899',
  },
  goldBadge: {
    backgroundColor: '#ca8a04',
  },
  popularTagText: {
    color: '#fff',
    fontSize: RF(7.5),
    fontWeight: '900',
  },
  packTop: {
    alignItems: 'center',
    marginBottom: 4,
  },
  packLabelText: {
    color: '#0F172A',
    fontSize: RF(12.5),
    fontWeight: '800',
    marginTop: 2,
  },
  packLabelSub: {
    color: '#94A3B8',
    fontSize: RF(8.5),
    fontWeight: '600',
  },
  packArrow: {
    marginVertical: 4,
  },
  packBottom: {
    alignItems: 'center',
    marginBottom: 8,
  },
  packDiamondsText: {
    color: '#0F172A',
    fontSize: RF(13),
    fontWeight: '800',
  },
  packDiamondsSub: {
    color: '#64748B',
    fontSize: RF(8.5),
    fontWeight: '600',
  },
  packButtonGradient: {
    width: '100%',
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 28,
  },
  packButtonText: {
    color: '#FFFFFF',
    fontSize: RF(10.5),
    fontWeight: 'bold',
  },
  packButtonBordered: {
    width: '100%',
    backgroundColor: '#EDE9FE',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  packButtonTextBordered: {
    color: '#6C5CE7',
    fontSize: RF(10.5),
    fontWeight: 'bold',
  },
  footerSecure: {
    marginTop: 24,
    marginBottom: 10,
    alignItems: 'center',
  },
  secureBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  secureBadgeText: {
    color: '#64748B',
    fontSize: RF(9.5),
    fontWeight: '600',
  },
  footerSecureDesc: {
    color: '#94A3B8',
    fontSize: RF(9.5),
    textAlign: 'center',
    marginTop: 4,
  },
  coinsInfoCards: {
    marginTop: 16,
    gap: 10,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 12,
    elevation: 2,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  infoCardIconBg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3E8FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  infoCardTexts: {
    flex: 1,
  },
  infoCardTitle: {
    color: '#0F172A',
    fontSize: RF(12),
    fontWeight: '800',
  },
  infoCardDesc: {
    color: '#64748B',
    fontSize: RF(10),
    marginTop: 2,
  },
  bottomLockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 10,
  },
  bottomLockText: {
    color: '#94A3B8',
    fontSize: RF(10),
  },
  calcCardContainer: {
    marginTop: 16,
    marginHorizontal: 16,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  calcCard: {
    padding: 16,
    borderRadius: 20,
  },
  calcHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calcHeaderTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  calcHeaderTitle: {
    color: '#F8FAFC',
    fontSize: RF(14),
    fontWeight: '800',
  },
  calcRateBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  calcRateBadgeText: {
    color: '#34D399',
    fontSize: RF(10),
    fontWeight: '700',
  },
  calcInputLabel: {
    color: '#94A3B8',
    fontSize: RF(11),
    fontWeight: '600',
    marginBottom: 6,
  },
  calcInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090D16',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
  calcTextInput: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: RF(14),
    fontWeight: '700',
    paddingVertical: 0,
  },
  calcClearBtn: {
    padding: 4,
  },
  calcPresetsScroll: {
    marginTop: 10,
  },
  calcPresetsContainer: {
    flexDirection: 'row',
    gap: 6,
  },
  calcPresetPill: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  calcPresetPillActive: {
    backgroundColor: '#10B981',
    borderColor: '#059669',
  },
  calcPresetText: {
    color: '#CBD5E1',
    fontSize: RF(10),
    fontWeight: '600',
  },
  calcPresetTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  calcResultsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  calcResultBox: {
    flex: 1,
    backgroundColor: '#090D16',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 14,
    padding: 12,
  },
  calcResultLabel: {
    color: '#94A3B8',
    fontSize: RF(10),
    fontWeight: '600',
  },
  calcResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  calcResultCoinsText: {
    color: '#38BDF8',
    fontSize: RF(16),
    fontWeight: '900',
  },
  calcResultInrText: {
    color: '#34D399',
    fontSize: RF(16),
    fontWeight: '900',
  },
  calcResultSub: {
    color: '#64748B',
    fontSize: RF(9),
    fontWeight: '500',
  },
  offlineBannerShortcut: {
    marginBottom: 14,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#6D28D9',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  offlineBannerShortcutGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  offlineBannerShortcutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
    marginRight: 8,
  },
  offlineBannerIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineBannerTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  offlineBannerSub: {
    color: '#E9D5FF',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  offlineHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    gap: 10,
  },
  offlineSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  offlineSectionSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  offlineRefreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineEmptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 38,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  offlineEmptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 10,
  },
  offlineEmptySub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
  offlineSellerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#4C1D95',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 5,
  },
  offlineSellerAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
  },
  offlineSellerMiddle: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  offlineSellerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  offlineSellerName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    maxWidth: '85%',
  },
  offlineSellerStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  offlineCoinsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  offlineCoinsBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  offlineOrdersBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  offlineOrdersBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4338CA',
  },
  offlineChatBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 2,
  },
  offlineChatBtnGradient: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
