import React, { useState, useEffect, useContext, useCallback } from 'react';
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
  Modal,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000, 50000, 100000];

export default function CoinSellerScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const { user } = useContext(AuthContext);

  const [activeTab, setActiveTab] = useState('recharge'); // 'recharge' | 'history' | 'rules'
  const [loading, setLoading] = useState(true);
  const [sellerDashboard, setSellerDashboard] = useState(null);

  // Recharge form state
  const [targetUserId, setTargetUserId] = useState('');
  const [verifyingUser, setVerifyingUser] = useState(false);
  const [verifiedRecipient, setVerifiedRecipient] = useState(null);
  const [rechargeAmount, setRechargeAmount] = useState('');
  const [recharging, setRecharging] = useState(false);
  const [successReceipt, setSuccessReceipt] = useState(null);

  // History state
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchDashboard();
      return () => {};
    }, [])
  );

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const res = await apiUtil.get('/seller/dashboard');
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        const dedicatedSellerCoins = Number(
          d.sellerCoins ?? d.stats?.sellerCoins ?? d.stats?.stockBalance ?? d.stockBalance ?? 0
        );
        setSellerDashboard({
          sellerId: d.sellerId || user?.userId || 0,
          sellerCoins: dedicatedSellerCoins,
          stockBalance: dedicatedSellerCoins,
          totalRechargesCount: Number(d.totalRechargesCount ?? d.stats?.totalRechargesCount ?? 0),
          totalRechargedCoins: Number(d.totalRechargedCoins ?? d.stats?.totalRechargedCoins ?? d.totalRechargedDiamonds ?? 0),
          todaySales: Number(d.todaySales ?? d.stats?.todaySalesDiamonds ?? 0),
          monthlySales: Number(d.monthlySales ?? d.stats?.monthlySalesDiamonds ?? 0),
        });
      }
    } catch (err) {
      console.warn('Seller dashboard load notice:', err?.response?.data?.message || err?.message);
      // STRICT WALLET SEGREGATION: Never fall back to personal user.diamonds or user.coins wallet!
      const fallbackSellerStock = Number(user?.sellerCoins || 0);
      setSellerDashboard({
        sellerId: user?.userId || 0,
        sellerCoins: fallbackSellerStock,
        stockBalance: fallbackSellerStock,
        totalRechargesCount: 0,
        totalRechargedCoins: 0,
        todaySales: 0,
        monthlySales: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async () => {
    try {
      setLoadingHistory(true);
      const res = await apiUtil.get('/seller/history');
      if (res.data?.success && res.data.data) {
        setHistoryList(res.data.data.history || res.data.data.transactions || []);
      }
    } catch (err) {
      console.warn("Failed to fetch seller history", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleVerifyRecipient = async () => {
    const trimmed = targetUserId.trim();
    if (!trimmed) {
      AlertService.showError("Required", "Please enter a User ID or Meethi ID to verify.");
      return;
    }

    try {
      setVerifyingUser(true);
      setVerifiedRecipient(null);
      const res = await apiUtil.get(`/seller/users/${encodeURIComponent(trimmed)}`);
      if (res.data?.success && res.data.data?.user) {
        setVerifiedRecipient(res.data.data.user);
      } else {
        AlertService.showError("Not Found", res.data?.message || "User account not found.");
      }
    } catch (err) {
      AlertService.showError("Verification Failed", err?.response?.data?.message || "User account not found with this ID.");
    } finally {
      setVerifyingUser(false);
    }
  };

  const handlePerformRecharge = async () => {
    if (!verifiedRecipient) {
      AlertService.showError("Verify Recipient", "Please verify the recipient User ID first.");
      return;
    }

    const amt = parseInt(rechargeAmount, 10);
    if (isNaN(amt) || amt <= 0) {
      AlertService.showError("Invalid Amount", "Please enter a valid coin amount.");
      return;
    }

    const currentStock = Number(sellerDashboard?.sellerCoins ?? sellerDashboard?.stockBalance ?? 0);
    if (amt > currentStock) {
      AlertService.showError("Insufficient Seller Stock", `You have ${currentStock.toLocaleString()} Seller Stock coins available. Request seller stock top-up from Admin Panel.`);
      return;
    }

    Alert.alert(
      "Confirm Coin Recharge",
      `Are you sure you want to recharge ${amt.toLocaleString()} coins to:\n\nUser: ${verifiedRecipient.name} (ID: ${verifiedRecipient.userId})?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm & Send",
          onPress: async () => {
            try {
              setRecharging(true);
              const res = await apiUtil.post('/seller/recharge', {
                userId: verifiedRecipient.userId,
                diamonds: amt,
                customerAmount: Math.round(amt / 16.7),
              });

              if (res.data?.success) {
                const updatedStock = Number(
                  res.data.data?.sellerCoins ??
                  res.data.data?.receipt?.sellerRemainingStock ??
                  res.data.data?.sellerBalance ??
                  Math.max(0, currentStock - amt)
                );
                setSuccessReceipt({
                  recipientName: verifiedRecipient.name,
                  recipientId: verifiedRecipient.userId,
                  amount: amt,
                  txId: res.data.data?.receipt?.txId || res.data.data?.transaction?.transactionId || `TX_${Date.now()}`,
                  newBalance: updatedStock
                });
                // Update local dashboard strictly on sellerCoins
                setSellerDashboard(prev => ({
                  ...prev,
                  sellerCoins: updatedStock,
                  stockBalance: updatedStock,
                  totalRechargedCoins: Number(prev?.totalRechargedCoins || 0) + amt,
                  totalRechargesCount: Number(prev?.totalRechargesCount || 0) + 1,
                  todaySales: Number(prev?.todaySales || 0) + amt,
                  monthlySales: Number(prev?.monthlySales || 0) + amt,
                }));
                setRechargeAmount('');
                setTargetUserId('');
                setVerifiedRecipient(null);
              } else {
                AlertService.showError("Recharge Failed", res.data?.message || "Unable to complete recharge.");
              }
            } catch (err) {
              AlertService.showError("Recharge Error", err?.response?.data?.message || err?.message || "Failed to process recharge.");
            } finally {
              setRecharging(false);
            }
          }
        }
      ]
    );
  };

  const renderRechargeTab = () => (
    <View style={styles.tabContent}>
      {/* Recipient Input Card */}
      <View style={styles.card}>
        <Text style={styles.cardHeaderTitle}>1. Target User ID</Text>
        <Text style={styles.cardSubtitle}>Enter recipient ID to verify profile before sending coins</Text>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.textInput}
            placeholder="Enter User ID (e.g. 108520)"
            placeholderTextColor="#94A3B8"
            value={targetUserId}
            onChangeText={(text) => {
              setTargetUserId(text);
              if (verifiedRecipient) setVerifiedRecipient(null);
            }}
            keyboardType="number-pad"
          />
          <TouchableOpacity
            style={[styles.verifyBtn, verifyingUser && { opacity: 0.7 }]}
            onPress={handleVerifyRecipient}
            disabled={verifyingUser}
          >
            {verifyingUser ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={styles.verifyBtnText}>Verify</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Verified Recipient Banner */}
        {verifiedRecipient && (
          <View style={styles.recipientCard}>
            <Image
              source={{ uri: verifiedRecipient.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
              style={styles.recipientAvatar}
            />
            <View style={styles.recipientInfo}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.recipientName} numberOfLines={1}>{verifiedRecipient.name}</Text>
                <MaterialIcons name="verified" size={16} color="#3B82F6" style={{ marginLeft: 4 }} />
              </View>
              <Text style={styles.recipientSub}>User ID: {verifiedRecipient.userId} | @{verifiedRecipient.userName || 'user'}</Text>
              <Text style={styles.recipientCoins}>Current Coins: {(verifiedRecipient.coins || 0).toLocaleString()}</Text>
            </View>
          </View>
        )}
      </View>

      {/* Amount Input Card */}
      <View style={styles.card}>
        <Text style={styles.cardHeaderTitle}>2. Coin Amount</Text>
        <Text style={styles.cardSubtitle}>Specify the number of coins to transfer</Text>

        <View style={styles.amountInputWrap}>
          <Text style={styles.coinPrefixIcon}>🪙</Text>
          <TextInput
            style={styles.amountInput}
            placeholder="0"
            placeholderTextColor="#94A3B8"
            value={rechargeAmount}
            onChangeText={setRechargeAmount}
            keyboardType="number-pad"
          />
        </View>

        {/* Quick Amount Chips */}
        <View style={styles.chipsGrid}>
          {QUICK_AMOUNTS.map((val) => (
            <TouchableOpacity
              key={val}
              style={[
                styles.chipBtn,
                rechargeAmount === String(val) && styles.chipBtnActive
              ]}
              onPress={() => setRechargeAmount(String(val))}
            >
              <Text
                style={[
                  styles.chipText,
                  rechargeAmount === String(val) && styles.chipTextActive
                ]}
              >
                +{val >= 1000 ? `${val / 1000}K` : val}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Submit Recharge Button */}
        <TouchableOpacity
          style={[styles.rechargeActionBtn, (!verifiedRecipient || recharging) && styles.btnDisabled]}
          onPress={handlePerformRecharge}
          disabled={!verifiedRecipient || recharging}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={verifiedRecipient ? ['#F59E0B', '#D97706'] : ['#64748B', '#475569']}
            style={styles.actionGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            {recharging ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <>
                <MaterialCommunityIcons name="lightning-bolt" size={20} color="#FFF" style={{ marginRight: 6 }} />
                <Text style={styles.actionBtnText}>Recharge Coins Now</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderHistoryTab = () => (
    <View style={styles.tabContent}>
      {loadingHistory ? (
        <ActivityIndicator size="large" color="#F59E0B" style={{ marginTop: 40 }} />
      ) : historyList.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="history" size={54} color="#64748B" />
          <Text style={styles.emptyTitle}>No Recharges Yet</Text>
          <Text style={styles.emptySub}>Transactions completed through this seller account will appear here.</Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>Recent Recharge History</Text>
          {historyList.map((tx, idx) => (
            <View key={tx._id || idx} style={styles.historyRow}>
              <View style={styles.historyLeft}>
                <Text style={styles.historyUser}>Recipient ID: {tx.customerUserId || tx.userId || tx.customerId}</Text>
                <Text style={styles.historyDate}>
                  {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN') : 'Recently'}
                </Text>
              </View>
              <View style={styles.historyRight}>
                <Text style={styles.historyAmount}>-{(tx.diamonds || tx.coins || 0).toLocaleString()} 🪙</Text>
                <Text style={[styles.historyStatus, { color: '#10B981' }]}>{tx.status || 'SUCCESS'}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  const renderRulesTab = () => (
    <View style={styles.tabContent}>
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <MaterialIcons name="gavel" size={24} color="#F59E0B" style={{ marginRight: 8 }} />
          <Text style={styles.cardHeaderTitle}>Coin Seller Agency Rules</Text>
        </View>
        <Text style={styles.ruleLead}>
          All authorized Coin Sellers must strictly adhere to platform distribution rules. Violations will result in immediate agency suspension and inventory freeze.
        </Text>

        <View style={styles.ruleItem}>
          <Text style={styles.ruleNum}>1</Text>
          <View style={styles.ruleBody}>
            <Text style={styles.ruleTitle}>Official Panel Stock</Text>
            <Text style={styles.ruleText}>Coin sellers only receive coins credited directly by the Management / Admin Panel. Third-party coin loading is strictly prohibited.</Text>
          </View>
        </View>

        <View style={styles.ruleItem}>
          <Text style={styles.ruleNum}>2</Text>
          <View style={styles.ruleBody}>
            <Text style={styles.ruleTitle}>Standard Exchange Rates</Text>
            <Text style={styles.ruleText}>Coins must be transferred to legitimate user accounts at standard platform rates. Dumping or predatory undercutting is prohibited.</Text>
          </View>
        </View>

        <View style={styles.ruleItem}>
          <Text style={styles.ruleNum}>3</Text>
          <View style={styles.ruleBody}>
            <Text style={styles.ruleTitle}>Double Verification</Text>
            <Text style={styles.ruleText}>Always verify the recipient User ID using the "Verify" button before confirming. Successful coin transfers are irreversible.</Text>
          </View>
        </View>

        <View style={styles.ruleItem}>
          <Text style={styles.ruleNum}>4</Text>
          <View style={styles.ruleBody}>
            <Text style={styles.ruleTitle}>Instant Delivery</Text>
            <Text style={styles.ruleText}>Once payment is verified from your client, complete the in-app recharge promptly to maintain high seller trust rating.</Text>
          </View>
        </View>

        <View style={styles.ruleItem}>
          <Text style={styles.ruleNum}>5</Text>
          <View style={styles.ruleBody}>
            <Text style={styles.ruleTitle}>Support & Stock Top-Up</Text>
            <Text style={styles.ruleText}>For inventory refill requests, contact your assigned Regional BD / Management Operator directly through the panel.</Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: topSafeInset }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0F19" />

      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-back" size={24} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Coin Seller Agency</Text>
        <TouchableOpacity onPress={fetchDashboard} style={styles.refreshBtn}>
          <Icon name="refresh" size={20} color="#F59E0B" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollArea, { paddingBottom: bottomSafePadding + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Seller Inventory Banner */}
        <LinearGradient
          colors={['#1E1B4B', '#312E81', '#4338CA']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balanceCard}
        >
          <View style={styles.balanceTopRow}>
            <View>
              <Text style={styles.balanceLabel}>Seller Stock Balance (Separate Wallet)</Text>
              <View style={styles.balanceRow}>
                <Text style={styles.balanceCurrency}>🪙</Text>
                <Text style={styles.balanceValue}>
                  {Number(sellerDashboard?.sellerCoins ?? sellerDashboard?.stockBalance ?? 0).toLocaleString()}
                </Text>
              </View>
            </View>
            <View style={styles.sellerBadge}>
              <MaterialCommunityIcons name="shield-check" size={16} color="#F59E0B" style={{ marginRight: 4 }} />
              <Text style={styles.sellerBadgeText}>Authorized Seller</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>Today Sales</Text>
              <Text style={styles.statVal}>{Number(sellerDashboard?.todaySales || 0).toLocaleString()}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>Monthly Sales</Text>
              <Text style={styles.statVal}>{Number(sellerDashboard?.monthlySales || 0).toLocaleString()}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>Total Sold</Text>
              <Text style={styles.statVal}>{Number(sellerDashboard?.totalRechargedCoins || 0).toLocaleString()}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statLabel}>Seller ID</Text>
              <Text style={styles.statVal}>{user?.userId || 'N/A'}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Tab Navigation */}
        <View style={styles.navBar}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'recharge' && styles.tabBtnActive]}
            onPress={() => setActiveTab('recharge')}
          >
            <MaterialCommunityIcons
              name="cash-fast"
              size={18}
              color={activeTab === 'recharge' ? '#F59E0B' : '#94A3B8'}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.tabText, activeTab === 'recharge' && styles.tabTextActive]}>Recharge User</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('history');
              fetchHistory();
            }}
          >
            <MaterialIcons
              name="history"
              size={18}
              color={activeTab === 'history' ? '#F59E0B' : '#94A3B8'}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>History</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'rules' && styles.tabBtnActive]}
            onPress={() => setActiveTab('rules')}
          >
            <MaterialIcons
              name="menu-book"
              size={18}
              color={activeTab === 'rules' ? '#F59E0B' : '#94A3B8'}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.tabText, activeTab === 'rules' && styles.tabTextActive]}>Rules</Text>
          </TouchableOpacity>
        </View>

        {/* Tab Body */}
        {activeTab === 'recharge' && renderRechargeTab()}
        {activeTab === 'history' && renderHistoryTab()}
        {activeTab === 'rules' && renderRulesTab()}
      </ScrollView>

      {/* Success Receipt Modal */}
      <Modal visible={Boolean(successReceipt)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.receiptBox}>
            <View style={styles.successIconCircle}>
              <Icon name="checkmark" size={32} color="#FFF" />
            </View>
            <Text style={styles.receiptTitle}>Recharge Successful!</Text>
            <Text style={styles.receiptSubtitle}>Coins transferred to recipient account instantly</Text>

            <View style={styles.receiptDetails}>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Recipient:</Text>
                <Text style={styles.receiptValue}>{successReceipt?.recipientName}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>User ID:</Text>
                <Text style={styles.receiptValue}>{successReceipt?.recipientId}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Coins Sent:</Text>
                <Text style={[styles.receiptValue, { color: '#F59E0B', fontWeight: 'bold' }]}>
                  {successReceipt?.amount?.toLocaleString()} 🪙
                </Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Remaining Stock:</Text>
                <Text style={styles.receiptValue}>{successReceipt?.newBalance?.toLocaleString()} 🪙</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Tx ID:</Text>
                <Text style={[styles.receiptValue, { fontSize: 11, color: '#94A3B8' }]}>{successReceipt?.txId}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.receiptDoneBtn}
              onPress={() => setSuccessReceipt(null)}
            >
              <Text style={styles.receiptDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0F19',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
  },
  refreshBtn: {
    width: 40,
    height: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  scrollArea: {
    padding: 16,
  },
  balanceCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#4338CA',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  balanceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  balanceLabel: {
    fontSize: 12,
    color: '#CBD5E1',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  balanceCurrency: {
    fontSize: 26,
    marginRight: 6,
  },
  balanceValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFF',
  },
  sellerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sellerBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F59E0B',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 10,
    color: '#94A3B8',
    marginBottom: 2,
  },
  statVal: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFF',
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  navBar: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: '#0F172A',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
  },
  tabTextActive: {
    color: '#F59E0B',
  },
  tabContent: {
    gap: 16,
  },
  card: {
    backgroundColor: '#131B2E',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  cardHeaderTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
    marginBottom: 14,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  textInput: {
    flex: 1,
    height: 48,
    backgroundColor: '#0B0F19',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#FFF',
  },
  verifyBtn: {
    height: 48,
    paddingHorizontal: 20,
    backgroundColor: '#2563EB',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFF',
  },
  recipientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  recipientAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#334155',
  },
  recipientInfo: {
    flex: 1,
    marginLeft: 12,
  },
  recipientName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFF',
  },
  recipientSub: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  recipientCoins: {
    fontSize: 12,
    fontWeight: '600',
    color: '#F59E0B',
    marginTop: 2,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B0F19',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 16,
    height: 56,
    marginBottom: 14,
  },
  coinPrefixIcon: {
    fontSize: 24,
    marginRight: 10,
  },
  amountInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFF',
  },
  chipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  chipBtn: {
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  chipBtnActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: '#F59E0B',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
  },
  chipTextActive: {
    color: '#F59E0B',
  },
  rechargeActionBtn: {
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
  },
  btnDisabled: {
    opacity: 0.5,
  },
  actionGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  historyLeft: {
    flex: 1,
  },
  historyUser: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFF',
  },
  historyDate: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  historyRight: {
    alignItems: 'flex-end',
  },
  historyAmount: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#F59E0B',
  },
  historyStatus: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 240,
  },
  ruleLead: {
    fontSize: 13,
    color: '#CBD5E1',
    lineHeight: 19,
    marginBottom: 16,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  ruleNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    color: '#F59E0B',
    fontWeight: 'bold',
    textAlign: 'center',
    lineHeight: 24,
    fontSize: 12,
    marginRight: 10,
    marginTop: 2,
  },
  ruleBody: {
    flex: 1,
  },
  ruleTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 2,
  },
  ruleText: {
    fontSize: 12,
    color: '#94A3B8',
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  receiptBox: {
    width: '100%',
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  successIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  receiptTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
  },
  receiptSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
    marginBottom: 18,
  },
  receiptDetails: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  receiptLabel: {
    fontSize: 13,
    color: '#94A3B8',
  },
  receiptValue: {
    fontSize: 13,
    color: '#FFF',
    fontWeight: '600',
  },
  receiptDoneBtn: {
    width: '100%',
    height: 48,
    backgroundColor: '#2563EB',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  receiptDoneText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFF',
  },
});
