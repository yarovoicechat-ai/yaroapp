import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Clipboard,
  FlatList,
  Image,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Icon from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getUserAvatar } from '../../utils/avatarUtil';
import { formatCompactBalance } from '../../utils/numberUtil';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';

const COIN_ICON = require('../../assets/icons/coin.png');
const QUICK_PACK_AMOUNTS = [10000, 50000, 100000, 500000, 1000000];

const getTierStyle = (level) => {
  const s = String(level || '').toLowerCase();
  if (s.includes('senior')) {
    return { bg: '#FEF3C7', border: '#F59E0B', text: '#92400E', icon: 'crown' };
  }
  if (s.includes('standard')) {
    return { bg: '#EDE9FE', border: '#8B5CF6', text: '#5B21B6', icon: 'shield-star' };
  }
  return { bg: '#DBEAFE', border: '#3B82F6', text: '#1E40AF', icon: 'check-decagram' };
};

export const filterAndSortSellers = (sellers, { query = '', filter = 'all', sortBy = 'best' } = {}) => {
  const q = String(query || '').trim().toLowerCase();
  let list = Array.isArray(sellers) ? [...sellers] : [];

  if (q) {
    list = list.filter((s) => {
      const name = String(s?.name || '').toLowerCase();
      const uid = String(s?.customDisplayId || s?.userId || '').toLowerCase();
      const countryName = String(s?.country?.name || s?.country || '').toLowerCase();
      const payNames = Array.isArray(s?.paymentCountries)
        ? s.paymentCountries.map((p) => String(p?.countryName || '')).join(' ').toLowerCase()
        : '';
      return name.includes(q) || uid.includes(q) || countryName.includes(q) || payNames.includes(q);
    });
  }

  if (filter === 'online') {
    list = list.filter((s) => Boolean(s?.isOnline));
  } else if (filter === 'india') {
    list = list.filter((s) => {
      const cName = String(s?.country?.name || s?.country || '').toLowerCase();
      const hasIndiaPay = Array.isArray(s?.paymentCountries)
        && s.paymentCountries.some((p) => String(p?.countryName || '').toLowerCase().includes('india'));
      return cName.includes('india') || hasIndiaPay || String(s?.whatsappCountryCode || '') === '+91';
    });
  } else if (filter === 'rates') {
    list = list.filter((s) => Array.isArray(s?.salesPriceImages) && s.salesPriceImages.length > 0);
  } else if (filter === 'whatsapp') {
    list = list.filter((s) => Boolean(String(s?.whatsappNumber || '').trim()));
  }

  list.sort((a, b) => {
    if (sortBy === 'orders') {
      return Number(b?.totalOrders || 0) - Number(a?.totalOrders || 0);
    }
    if (sortBy === 'stock') {
      return Number(b?.availableCoins || 0) - Number(a?.availableCoins || 0);
    }
    // 'best': Online first, then verified/highest stock, then orders
    if (Boolean(b?.isOnline) !== Boolean(a?.isOnline)) {
      return Number(Boolean(b?.isOnline)) - Number(Boolean(a?.isOnline));
    }
    if (Number(b?.availableCoins || 0) !== Number(a?.availableCoins || 0)) {
      return Number(b?.availableCoins || 0) - Number(a?.availableCoins || 0);
    }
    return Number(b?.totalOrders || 0) - Number(a?.totalOrders || 0);
  });

  return list;
};

export default function OfflineCoinSellersScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { user } = React.useContext(AuthContext) || {};
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 20);
  const horizontalPad = windowWidth < 365 ? 12 : 16;

  const [enabled, setEnabled] = useState(true);
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'online' | 'india' | 'rates' | 'whatsapp'
  const [sortBy, setSortBy] = useState('best'); // 'best' | 'stock' | 'orders'

  // Modals
  const [quickOrderSeller, setQuickOrderSeller] = useState(null);
  const [selectedPackAmount, setSelectedPackAmount] = useState(50000);
  const [rateChartSeller, setRateChartSeller] = useState(null);

  const fetchSellers = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [cfgRes, sellersRes] = await Promise.all([
        apiUtil.get('/system-config/public', { suppressGlobalError: true }).catch(() => null),
        apiUtil.get('/coin-seller/public-sellers', { suppressGlobalError: true }),
      ]);

      const cfgEnabled = cfgRes?.data?.data?.isOfflineCoinEnabled;
      const payload = sellersRes?.data?.data;
      const apiEnabled = payload?.enabled;
      const finalEnabled = (cfgEnabled === false || apiEnabled === false) ? false : true;
      setEnabled(finalEnabled);

      if (!finalEnabled) {
        setSellers([]);
      } else {
        setSellers(Array.isArray(payload?.sellers) ? payload.sellers : []);
      }
    } catch (_) {
      setSellers([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchSellers(false);
    }, [fetchSellers])
  );

  const filteredSellers = useMemo(
    () => filterAndSortSellers(sellers, { query: searchQuery, filter: activeFilter, sortBy }),
    [sellers, searchQuery, activeFilter, sortBy]
  );

  const summaryStats = useMemo(() => {
    const onlineCount = sellers.filter((s) => Boolean(s?.isOnline)).length;
    const totalStock = sellers.reduce((sum, s) => sum + Number(s?.availableCoins || 0), 0);
    return {
      totalCount: sellers.length,
      onlineCount,
      totalStock,
    };
  }, [sellers]);

  const openSellerChat = useCallback((seller, prefillText = 'Hi, I want to buy offline coins.') => {
    if (!seller) return;
    navigation.navigate('Chat', {
      otherUser: {
        _id: seller._id,
        userId: seller.userId,
        name: seller.name || 'Coin Seller',
        image: seller.image || seller.avatar,
        role: seller.role || 'coinSeller',
      },
      prefillText,
    });
  }, [navigation]);

  const handleOpenWhatsApp = async (seller) => {
    const num = String(seller?.whatsappNumber || '').replace(/\D/g, '');
    const code = String(seller?.whatsappCountryCode || '+91').replace(/\D/g, '');
    if (!num) return;
    const myId = user?.customDisplayId || user?.userId || '';
    const msg = encodeURIComponent(
      `Hi ${seller?.name || 'Seller'}, I want to buy Yaro offline coins.${myId ? ` My Yaro ID: ${myId}` : ''}`
    );
    const url = `https://wa.me/${code}${num}?text=${msg}`;
    try {
      await Linking.openURL(url);
    } catch (_) {
      AlertService.show('WhatsApp Unavailable', 'Could not open WhatsApp on this device.', 'warning');
    }
  };

  const handleCopyId = (idText) => {
    const clean = String(idText || '').trim();
    if (!clean) return;
    Clipboard.setString(clean);
    AlertService.showSuccess('Copied', `Seller ID ${clean} copied!`);
  };

  const renderSellerCard = ({ item: seller }) => {
    const tier = getTierStyle(seller?.sellerLevel);
    const sellerId = seller?.customDisplayId || seller?.userId;
    const hasRates = Array.isArray(seller?.salesPriceImages) && seller.salesPriceImages.length > 0;
    const hasWhatsApp = Boolean(String(seller?.whatsappNumber || '').trim());
    const payFlags = Array.isArray(seller?.paymentCountries) ? seller.paymentCountries : [];
    const fallbackFlag = seller?.country?.flag || '';

    return (
      <View style={styles.sellerCard}>
        {/* Top Row: Avatar, Name, Tier & Direct Chatbox */}
        <View style={styles.cardTopRow}>
          <View style={styles.avatarWrap}>
            <Image
              source={getUserAvatar(seller)}
              style={[styles.sellerAvatar, seller?.isOnline && styles.sellerAvatarOnline]}
              resizeMode="cover"
            />
            <View style={[styles.statusDot, seller?.isOnline ? styles.statusDotOnline : styles.statusDotOffline]} />
          </View>

          <View style={styles.sellerInfoCol}>
            <View style={styles.nameBadgeRow}>
              <Text style={styles.sellerName} numberOfLines={1}>
                {seller?.name || 'Coin Seller'}
              </Text>
              <Icon name="verified" size={16} color="#38BDF8" style={{ marginLeft: 4 }} />
            </View>

            <View style={styles.metaRow}>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => handleCopyId(sellerId)}
                style={styles.idPill}
              >
                <Text style={styles.idPillText}>ID: {sellerId || '--'}</Text>
                <Ionicons name="copy-outline" size={11} color="#CBD5E1" style={{ marginLeft: 4 }} />
              </TouchableOpacity>

              <View style={[styles.tierBadge, { backgroundColor: tier.bg, borderColor: tier.border }]}>
                <MaterialCommunityIcons name={tier.icon} size={11} color={tier.text} style={{ marginRight: 3 }} />
                <Text style={[styles.tierBadgeText, { color: tier.text }]} numberOfLines={1}>
                  {seller?.sellerLevel || 'Verified'}
                </Text>
              </View>
            </View>

            {(payFlags.length > 0 || fallbackFlag) ? (
              <View style={styles.flagsRow}>
                <Text style={styles.flagsLabel}>Regions:</Text>
                {payFlags.length > 0
                  ? payFlags.map((pc, i) => (
                      <Text key={`${seller._id}-pc-${i}`} style={styles.flagItem}>
                        {pc.flag || '🌍'} {pc.countryCode || pc.countryName}
                      </Text>
                    ))
                  : <Text style={styles.flagItem}>{fallbackFlag} {seller?.country?.name || ''}</Text>}
              </View>
            ) : null}
          </View>

          {/* Primary Chatbox Action */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => openSellerChat(seller)}
            style={styles.chatBoxBtn}
            accessibilityLabel={`Chat with ${seller?.name || 'Seller'}`}
          >
            <LinearGradient
              colors={['#8B5CF6', '#6D28D9']}
              style={styles.chatBoxBtnGrad}
            >
              <Ionicons name="chatbox-ellipses" size={19} color="#FFFFFF" />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Seller Quick Message Tagline */}
        {seller?.quickMessages ? (
          <View style={styles.quickMsgBox}>
            <Ionicons name="megaphone-outline" size={13} color="#FDE047" style={{ marginRight: 6 }} />
            <Text style={styles.quickMsgText} numberOfLines={2}>
              {seller.quickMessages}
            </Text>
          </View>
        ) : null}

        {/* Stats Strip */}
        <View style={styles.statsStrip}>
          <View style={styles.statBox}>
            <View style={styles.statValRow}>
              <Image source={COIN_ICON} style={styles.coinTinyIcon} resizeMode="contain" />
              <Text style={styles.statCoinsText} numberOfLines={1}>
                {formatCompactBalance(seller?.availableCoins || 0)}
              </Text>
            </View>
            <Text style={styles.statLabel}>Coins Available</Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statBox}>
            <Text style={styles.statOrdersText}>{Number(seller?.totalOrders || 0).toLocaleString()}</Text>
            <Text style={styles.statLabel}>Orders Done</Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statBox}>
            <Text style={[styles.statStatusText, { color: seller?.isOnline ? '#4ADE80' : '#94A3B8' }]}>
              {seller?.isOnline ? 'Online' : 'Away'}
            </Text>
            <Text style={styles.statLabel}>Status</Text>
          </View>
        </View>

        {/* Smart Action Buttons Row */}
        <View style={styles.cardActionsRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              setSelectedPackAmount(50000);
              setQuickOrderSeller(seller);
            }}
            style={styles.actionPrimaryBtn}
          >
            <LinearGradient
              colors={['#F59E0B', '#D97706']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.actionPrimaryGrad}
            >
              <Ionicons name="flash" size={14} color="#FFFFFF" style={{ marginRight: 5 }} />
              <Text style={styles.actionPrimaryText}>Quick Order</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => openSellerChat(seller)}
            style={styles.actionSecondaryBtn}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={14} color="#E9D5FF" style={{ marginRight: 4 }} />
            <Text style={styles.actionSecondaryText}>Chatbox</Text>
          </TouchableOpacity>

          {hasRates ? (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setRateChartSeller(seller)}
              style={styles.actionRateBtn}
            >
              <Ionicons name="pricetag-outline" size={14} color="#38BDF8" style={{ marginRight: 4 }} />
              <Text style={styles.actionRateText}>Rates</Text>
            </TouchableOpacity>
          ) : null}

          {hasWhatsApp ? (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => handleOpenWhatsApp(seller)}
              style={styles.actionWhatsappBtn}
              accessibilityLabel="WhatsApp Seller"
            >
              <Ionicons name="logo-whatsapp" size={16} color="#4ADE80" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screenRoot}>
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" animated />
      <LinearGradient
        colors={['#120829', '#1E1142', '#0B0619']}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Header */}
      <View style={[styles.headerRow, { paddingTop: topSafeInset + 6, paddingHorizontal: horizontalPad }]}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigation.goBack()}
          style={styles.headerIconBtn}
        >
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Seller</Text>
          <Text style={styles.headerSub}>Official Verified Offline Coin Sellers</Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => fetchSellers(true)}
          style={styles.headerIconBtn}
          disabled={loading || refreshing}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color="#FDE047" />
          ) : (
            <Ionicons name="refresh" size={19} color="#FDE047" />
          )}
        </TouchableOpacity>
      </View>

      {!enabled ? (
        <View style={styles.disabledContainer}>
          <Ionicons name="lock-closed-outline" size={48} color="#94A3B8" />
          <Text style={styles.disabledTitle}>Offline Coin Unavailable</Text>
          <Text style={styles.disabledSub}>
            Offline coin sellers are currently hidden by administration.
          </Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Hero Summary Banner + Controls */}
          <View style={{ paddingHorizontal: horizontalPad }}>
            <LinearGradient
              colors={['rgba(124, 58, 237, 0.35)', 'rgba(217, 119, 6, 0.22)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.summaryBanner}
            >
              <View style={styles.summaryMetric}>
                <Text style={styles.summaryMetricVal}>{summaryStats.totalCount}</Text>
                <Text style={styles.summaryMetricLbl}>Verified Sellers</Text>
              </View>
              <View style={styles.summarySep} />
              <View style={styles.summaryMetric}>
                <Text style={[styles.summaryMetricVal, { color: '#4ADE80' }]}>{summaryStats.onlineCount}</Text>
                <Text style={styles.summaryMetricLbl}>Online Now</Text>
              </View>
              <View style={styles.summarySep} />
              <View style={styles.summaryMetric}>
                <Text style={[styles.summaryMetricVal, { color: '#FDE047' }]}>
                  {formatCompactBalance(summaryStats.totalStock)}
                </Text>
                <Text style={styles.summaryMetricLbl}>Total Coins</Text>
              </View>
            </LinearGradient>

            {/* Search Input */}
            <View style={styles.searchBox}>
              <Ionicons name="search" size={17} color="#94A3B8" style={{ marginRight: 8 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search seller name, ID, or country..."
                placeholderTextColor="#64748B"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery ? (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsRow}
            >
              {[
                { id: 'all', label: 'All Sellers' },
                { id: 'online', label: '🟢 Online' },
                { id: 'india', label: '🇮🇳 India' },
                { id: 'rates', label: '🧾 Rate Chart' },
                { id: 'whatsapp', label: '💬 WhatsApp' },
              ].map((chip) => {
                const active = activeFilter === chip.id;
                return (
                  <TouchableOpacity
                    key={chip.id}
                    activeOpacity={0.8}
                    onPress={() => setActiveFilter(chip.id)}
                    style={[styles.filterPill, active && styles.filterPillActive]}
                  >
                    <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                      {chip.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Sort Bar */}
            <View style={styles.sortRow}>
              <Text style={styles.sortLabel}>Sort by:</Text>
              {[
                { id: 'best', label: 'Recommended' },
                { id: 'stock', label: 'Highest Coins' },
                { id: 'orders', label: 'Most Orders' },
              ].map((sOpt) => {
                const active = sortBy === sOpt.id;
                return (
                  <TouchableOpacity
                    key={sOpt.id}
                    onPress={() => setSortBy(sOpt.id)}
                    style={[styles.sortChip, active && styles.sortChipActive]}
                  >
                    <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                      {sOpt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {loading && sellers.length === 0 ? (
            <ActivityIndicator size="large" color="#FDE047" style={{ marginTop: 60 }} />
          ) : (
            <FlatList
              data={filteredSellers}
              keyExtractor={(item, idx) => String(item?._id || item?.userId || idx)}
              renderItem={renderSellerCard}
              contentContainerStyle={{
                paddingHorizontal: horizontalPad,
                paddingTop: 6,
                paddingBottom: bottomPadding,
              }}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => fetchSellers(true)}
                  tintColor="#FDE047"
                  colors={['#8B5CF6', '#F59E0B']}
                />
              }
              ListEmptyComponent={
                <View style={styles.emptyCard}>
                  <Ionicons name="storefront-outline" size={44} color="#64748B" />
                  <Text style={styles.emptyTitle}>No Sellers Found</Text>
                  <Text style={styles.emptySub}>
                    {searchQuery || activeFilter !== 'all'
                      ? 'Try clearing your search or changing filters.'
                      : 'Verified offline coin sellers will appear here once active.'}
                  </Text>
                </View>
              }
            />
          )}
        </View>
      )}

      {/* Quick Order Package Selector Modal */}
      <Modal
        visible={Boolean(quickOrderSeller)}
        transparent
        animationType="slide"
        onRequestClose={() => setQuickOrderSeller(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: bottomPadding }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Quick Coin Order</Text>
              <TouchableOpacity onPress={() => setQuickOrderSeller(null)}>
                <Ionicons name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Select coin quantity to message {quickOrderSeller?.name || 'Seller'}:
            </Text>

            <View style={styles.quickPackGrid}>
              {QUICK_PACK_AMOUNTS.map((amt) => {
                const active = selectedPackAmount === amt;
                return (
                  <TouchableOpacity
                    key={amt}
                    onPress={() => setSelectedPackAmount(amt)}
                    style={[styles.quickPackItem, active && styles.quickPackItemActive]}
                  >
                    <Image source={COIN_ICON} style={{ width: 16, height: 16, marginRight: 5 }} resizeMode="contain" />
                    <Text style={[styles.quickPackText, active && styles.quickPackTextActive]}>
                      {formatCompactBalance(amt)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.modalConfirmBtn}
              onPress={() => {
                const target = quickOrderSeller;
                const myId = user?.customDisplayId || user?.userId || '';
                const msg = `Hi ${target?.name || 'Seller'}, I want to buy ${selectedPackAmount.toLocaleString()} offline coins.${myId ? ` My User ID: ${myId}` : ''}`;
                setQuickOrderSeller(null);
                openSellerChat(target, msg);
              }}
            >
              <LinearGradient
                colors={['#8B5CF6', '#6D28D9']}
                style={styles.modalConfirmGrad}
              >
                <Ionicons name="chatbox-ellipses" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.modalConfirmText}>Send Inquiry in Chatbox</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Seller Rate Chart Image Viewer Modal */}
      <Modal
        visible={Boolean(rateChartSeller)}
        transparent
        animationType="fade"
        onRequestClose={() => setRateChartSeller(null)}
      >
        <View style={styles.rateModalBackdrop}>
          <View style={styles.rateModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{rateChartSeller?.name || 'Seller'} — Rate Chart</Text>
              <TouchableOpacity onPress={() => setRateChartSeller(null)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
              {(rateChartSeller?.salesPriceImages || []).map((imgUri, idx) => (
                <Image
                  key={`rate-${idx}`}
                  source={{ uri: imgUri }}
                  style={styles.rateChartImage}
                  resizeMode="contain"
                />
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#120829',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  headerSub: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  summaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.28)',
    marginBottom: 10,
  },
  summaryMetric: {
    flex: 1,
    alignItems: 'center',
  },
  summaryMetricVal: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  summaryMetricLbl: {
    color: '#CBD5E1',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
  },
  summarySep: {
    width: 1,
    height: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 9,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    paddingVertical: 0,
  },
  filterChipsRow: {
    gap: 8,
    paddingBottom: 8,
  },
  filterPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  filterPillActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#C4B5FD',
  },
  filterPillText: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontWeight: '700',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  sortLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
    marginRight: 2,
  },
  sortChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  sortChipActive: {
    backgroundColor: 'rgba(253, 224, 71, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.5)',
  },
  sortChipText: {
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '700',
  },
  sortChipTextActive: {
    color: '#FDE047',
    fontWeight: '800',
  },
  sellerCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 18,
    padding: 13,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: 'rgba(196, 181, 253, 0.22)',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrap: {
    position: 'relative',
  },
  sellerAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    backgroundColor: '#1E1B4B',
  },
  sellerAvatarOnline: {
    borderColor: '#4ADE80',
  },
  statusDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 2,
    borderColor: '#120829',
  },
  statusDotOnline: {
    backgroundColor: '#22C55E',
  },
  statusDotOffline: {
    backgroundColor: '#64748B',
  },
  sellerInfoCol: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sellerName: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  idPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  idPillText: {
    color: '#CBD5E1',
    fontSize: 10.5,
    fontWeight: '700',
  },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
  },
  tierBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  flagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 5,
  },
  flagsLabel: {
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '600',
  },
  flagItem: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '700',
  },
  chatBoxBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 4,
  },
  chatBoxBtnGrad: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  quickMsgBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(253, 224, 71, 0.1)',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
    marginTop: 9,
  },
  quickMsgText: {
    flex: 1,
    color: '#FEF3C7',
    fontSize: 11.5,
    fontWeight: '600',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderRadius: 12,
    paddingVertical: 8,
    marginTop: 10,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  statValRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  coinTinyIcon: {
    width: 14,
    height: 14,
    marginRight: 4,
  },
  statCoinsText: {
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '800',
  },
  statOrdersText: {
    color: '#A5B4FC',
    fontSize: 13,
    fontWeight: '800',
  },
  statStatusText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  statLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  actionPrimaryBtn: {
    flex: 1.2,
    borderRadius: 11,
    overflow: 'hidden',
  },
  actionPrimaryGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  actionPrimaryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  actionSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(139, 92, 246, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(196, 181, 253, 0.35)',
    borderRadius: 11,
    paddingVertical: 8,
  },
  actionSecondaryText: {
    color: '#E9D5FF',
    fontSize: 12,
    fontWeight: '700',
  },
  actionRateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  actionRateText: {
    color: '#38BDF8',
    fontSize: 11.5,
    fontWeight: '700',
  },
  actionWhatsappBtn: {
    width: 36,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 20,
    marginTop: 20,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 10,
  },
  emptySub: {
    color: '#94A3B8',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 6,
  },
  disabledContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  disabledTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 12,
  },
  disabledSub: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#1E1142',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderTopWidth: 1,
    borderColor: 'rgba(196, 181, 253, 0.28)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: '#CBD5E1',
    fontSize: 12.5,
    marginBottom: 14,
  },
  quickPackGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  quickPackItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  quickPackItemActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderColor: '#F59E0B',
  },
  quickPackText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  quickPackTextActive: {
    color: '#FDE047',
    fontWeight: '900',
  },
  modalConfirmBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  modalConfirmGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  rateModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.86)',
    justifyContent: 'center',
    padding: 18,
  },
  rateModalCard: {
    backgroundColor: '#1E1142',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(196, 181, 253, 0.3)',
  },
  rateChartImage: {
    width: '100%',
    height: 380,
    borderRadius: 12,
    marginBottom: 10,
    backgroundColor: '#0F172A',
  },
});
