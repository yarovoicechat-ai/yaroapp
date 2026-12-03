import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';

const TABS = [
  { key: 'invite', label: 'Invite-Agency Bonus' },
  { key: 'gift', label: 'Gift Bonus' },
  { key: 'requirements', label: 'Agency Requirements' },
];

const SHAREHOLDER_POINTS = [
  { rate: '20%', points: '150', firstMonth: '+150' },
  { rate: '16%', points: '50', firstMonth: '+50' },
  { rate: '12%', points: '10', firstMonth: '+10' },
  { rate: '8%', points: '2', firstMonth: '-' },
];

const COMMISSION_TIERS = [
  { level: 'A', target: '150M+', rate: '20%' },
  { level: 'B', target: '50M - 150M', rate: '16%' },
  { level: 'C', target: '10M - 50M', rate: '12%' },
  { level: 'D', target: '2M - 10M', rate: '8%' },
  { level: 'E', target: '0 - 2M', rate: '4%' },
];

const GIFT_BONUS_TIERS = [
  { level: 'A', beans: '10M', rate: '15% * Gifts income' },
  { level: 'B', beans: '3M', rate: '10% * Gifts income' },
  { level: 'C', beans: '300k', rate: '5% * Gifts income' },
];

export default function AgencyPolicyRulesScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 24);

  const [activeTab, setActiveTab] = useState(route.params?.initialTab || 'invite');

  return (
    <View style={styles.root}>
      <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: topSafeInset + 8 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="chevron-back" size={26} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rules</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Top 3-Tab Switcher (Matching Screenshots 5, 6, 7) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsRow}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              activeOpacity={0.8}
              style={styles.tabBtn}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                {tab.label}
              </Text>
              {isActive ? <View style={styles.tabIndicator} /> : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* TAB 1: Invite-Agency Bonus (Screenshot 5) */}
        {activeTab === 'invite' && (
          <View>
            <Text style={styles.sectionTitle}>1. Regional Shareholder Bonus Calculation Rules</Text>
            <View style={styles.bulletBlock}>
              <Text style={styles.bulletBold}>• Joining Requirements</Text>
              <Text style={styles.subBullet}>◦ Your Agency commission reaches 20%+.</Text>
              <Text style={styles.subBullet}>◦ Own at least 2 Tier-1 KYC agencies with 16%+ commission rate.</Text>
              <Text style={styles.subBullet}>◦ Need to invite new users weekly.</Text>

              <Text style={[styles.bulletBold, { marginTop: 10 }]}>• Rules for adding and deducting points:</Text>
              <Text style={styles.subBullet}>◦ Different levels of Tier-1 invitees will have different points added.</Text>
              <Text style={styles.subBullet}>◦ When a new Tier-1 (KYC verified) with 8%+ is added, bonus points are awarded according to commission rate, lasting 30 days.</Text>
              <Text style={styles.subBullet}>◦ To avoid deduction of experience points, at least one new Tier-1 (KYC verified) of 8%+ should be added weekly.</Text>
              <Text style={styles.subBullet}>◦ Shareholder Bonus is divided according to your score — higher score earns higher bonus.</Text>
              <Text style={styles.subBullet}>◦ If an agency with 20%+ commission invites no new users within 3 months, the Shareholder Bonus will be paused.</Text>
            </View>

            {/* Shareholder Points Table */}
            <View style={styles.darkTable}>
              <View style={styles.darkTableHead}>
                <Text style={[styles.darkTh, { flex: 1.2 }]}>Tier-1 Invitee Commission</Text>
                <Text style={styles.darkTh}>Points</Text>
                <Text style={[styles.darkTh, { flex: 1.1 }]}>First Month Bonus</Text>
              </View>
              {SHAREHOLDER_POINTS.map((row, idx) => (
                <View key={row.rate} style={[styles.darkTr, idx % 2 === 1 && styles.darkTrAlt]}>
                  <Text style={[styles.darkTd, { flex: 1.2, fontWeight: '700' }]}>{row.rate}</Text>
                  <Text style={styles.darkTd}>{row.points}</Text>
                  <Text style={[styles.darkTd, { flex: 1.1, color: '#D97706', fontWeight: '700' }]}>{row.firstMonth}</Text>
                </View>
              ))}
            </View>

            {/* Section 2: Agency Commission Rules */}
            <Text style={[styles.sectionTitle, { marginTop: 22 }]}>2. Agency Commission Rules</Text>
            <LinearGradient
              colors={['#FB923C', '#F97316', '#EA580C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.orangeBanner}
            >
              <Text style={styles.orangeTag}>01 Agency&apos;s Commission</Text>
              <Text style={styles.orangeHeading}>
                Invite excellent Agencies — easily reach 20% commission within 3 days!
              </Text>
            </LinearGradient>

            <View style={styles.warmCard}>
              <Text style={styles.warmCardIntro}>
                Each Agency&apos;s commission is calculated based on the total beans of all invited Agencies and your own Agency in the past 30 days.
              </Text>

              <View style={styles.commissionTable}>
                <View style={styles.commHead}>
                  <Text style={[styles.commTh, { flex: 0.7 }]}>Level</Text>
                  <Text style={[styles.commTh, { flex: 1.4 }]}>Target (Past 30 Days)</Text>
                  <Text style={styles.commTh}>Commission Rate</Text>
                </View>
                {COMMISSION_TIERS.map((tier, idx) => (
                  <View key={tier.level} style={[styles.commTr, idx === 0 && styles.commTrTop]}>
                    <Text style={[styles.commTd, { flex: 0.7, fontWeight: '800', color: '#EA580C' }]}>{tier.level}</Text>
                    <Text style={[styles.commTd, { flex: 1.4 }]}>🫘 {tier.target}</Text>
                    <Text style={[styles.commTd, { fontWeight: '800', color: '#DC2626' }]}>{tier.rate}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.tierBox}>
                <Text style={styles.tierBoxTitle}>Direct Invitation (Tier 1)</Text>
                <Text style={styles.tierBoxText}>
                  For every Tier-1 Agency you directly invite, you earn the commission difference: e.g. if your rate is 20% and Agency B1 is 16%, you earn (20% - 16%) = 4% on B1&apos;s total agency revenue.
                </Text>
              </View>

              <View style={[styles.tierBox, { marginTop: 10 }]}>
                <Text style={styles.tierBoxTitle}>Indirect Invitation (Tier 2 &amp; Tier 2+)</Text>
                <Text style={styles.tierBoxText}>
                  For indirect agencies invited under your Tier-1 agencies, you receive the net commission rebate based on your tier spread.
                </Text>
              </View>
            </View>

            <LinearGradient
              colors={['#FB7185', '#F97316']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.orangeBanner, { marginTop: 14 }]}
            >
              <Text style={styles.orangeTag}>02 Agency from Inviting Host</Text>
              <Text style={styles.orangeHeading}>
                Get real-time commissions for all Host earnings (Gifts + Voice Rooms + Live)
              </Text>
            </LinearGradient>

            <View style={styles.warmCard}>
              <Text style={styles.warmCardIntro}>
                Agent&apos;s Commission = Agent&apos;s Commission Rate (up to 20%) × Total Beans earned by all Hosts in your Agency over the last 30 days.
              </Text>
            </View>

            <Text style={[styles.sectionTitle, { marginTop: 18 }]}>3. Other Rules</Text>
            <View style={styles.bulletBlock}>
              <Text style={styles.subBullet}>• Invitation time ≤ 180 days counts toward agency commission statistics.</Text>
              <Text style={styles.subBullet}>• If you do not log in to YARO for over 7 consecutive days, your 4%–20% commission income may be temporarily paused until you return.</Text>
            </View>
          </View>
        )}

        {/* TAB 2: Gift Bonus (Screenshot 6) */}
        {activeTab === 'gift' && (
          <View>
            <Text style={styles.sectionTitle}>Gifts Bonus For Agency</Text>

            <View style={styles.darkTable}>
              <View style={styles.darkTableHead}>
                <Text style={[styles.darkTh, { flex: 0.7 }]}>Level</Text>
                <Text style={[styles.darkTh, { flex: 1.3 }]}>Gifts income in the past 7 days (Beans)</Text>
                <Text style={[styles.darkTh, { flex: 1.3 }]}>Rate</Text>
              </View>
              {GIFT_BONUS_TIERS.map((row, idx) => (
                <View key={row.level} style={[styles.darkTr, idx % 2 === 1 && styles.darkTrAlt]}>
                  <Text style={[styles.darkTd, { flex: 0.7, fontWeight: '800', fontSize: 16 }]}>{row.level}</Text>
                  <Text style={[styles.darkTd, { flex: 1.3, fontWeight: '700' }]}>🫘 {row.beans}</Text>
                  <Text style={[styles.darkTd, { flex: 1.3, fontWeight: '600' }]}>{row.rate}</Text>
                </View>
              ))}
            </View>

            <Text style={styles.giftNote}>
              As an agent, when your personal gift income in the past 7 days reaches a certain level above, you will automatically earn an extra bonus from the gifts that you receive by yourself.
            </Text>
          </View>
        )}

        {/* TAB 3: Agency Requirements (Screenshot 7) */}
        {activeTab === 'requirements' && (
          <View>
            <Text style={styles.sectionTitle}>Agency Requirements</Text>

            <View style={styles.reqItem}>
              <Text style={styles.reqHeading}>• Agency should be responsible for the host&apos;s behavior</Text>
              <Text style={styles.reqSub}>
                ◦ Make sure all of your hosts know about the basic requirements of YARO hosts before joining in. Once breaking the rules, the account will be banned with no settlement, and penalties may apply to the agency as well.
              </Text>
            </View>

            <View style={styles.reqItem}>
              <Text style={styles.reqHeading}>• Agencies need to recruit new hosts</Text>
              <Text style={styles.reqSub}>
                ◦ You are not allowed to poach existing hosts from other agencies on YARO. You should recruit fresh talent and hosts from outside. Violations can lead to suspension of agency salary.
              </Text>
            </View>

            <View style={styles.reqItem}>
              <Text style={styles.reqHeading}>• Hosts with attractive voice &amp; quality engagement are required</Text>
              <Text style={styles.reqSub}>
                ◦ Recruit active, authentic hosts aged 18+ with engaging voice or live streaming quality. Unqualified or inactive accounts will be reviewed.
              </Text>
            </View>

            <View style={styles.reqItem}>
              <Text style={styles.reqHeading}>• Agencies are not allowed to promote other competing apps on YARO, or your agency status will be canceled immediately.</Text>
            </View>

            <View style={styles.reqItem}>
              <Text style={styles.reqHeading}>• As a parent agency, you are obliged to manage and support your sub-agents and hosts. Failure to guide your team may result in termination of agency partnership.</Text>
            </View>

            <View style={styles.reqItem}>
              <Text style={styles.reqHeading}>• Agencies should protect YARO&apos;s reputation and encourage hosts to stay active and follow community guidelines.</Text>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  headerSpacer: {
    width: 38,
  },
  tabsScroll: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tabsRow: {
    paddingHorizontal: 14,
    gap: 22,
  },
  tabBtn: {
    paddingVertical: 12,
    alignItems: 'center',
    position: 'relative',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  tabTextActive: {
    color: '#111827',
    fontWeight: '800',
  },
  tabIndicator: {
    position: 'absolute',
    bottom: 0,
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#111827',
  },
  scrollContent: {
    padding: 18,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 12,
  },
  bulletBlock: {
    marginBottom: 14,
  },
  bulletBold: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 4,
  },
  subBullet: {
    fontSize: 13,
    lineHeight: 20,
    color: '#4B5563',
    paddingLeft: 12,
    marginBottom: 4,
  },
  darkTable: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 6,
  },
  darkTableHead: {
    flexDirection: 'row',
    backgroundColor: '#1F2937',
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  darkTh: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  darkTr: {
    flexDirection: 'row',
    backgroundColor: '#FFFBEB',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    alignItems: 'center',
  },
  darkTrAlt: {
    backgroundColor: '#FEF3C7',
  },
  darkTd: {
    flex: 1,
    color: '#111827',
    fontSize: 13.5,
    textAlign: 'center',
  },
  orangeBanner: {
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    padding: 14,
  },
  orangeTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  orangeHeading: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 20,
  },
  warmCard: {
    backgroundColor: '#FFF7ED',
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: '#FED7AA',
    padding: 14,
  },
  warmCardIntro: {
    fontSize: 13,
    lineHeight: 19,
    color: '#7C2D12',
    fontWeight: '600',
  },
  commissionTable: {
    marginTop: 12,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#FDBA74',
    backgroundColor: '#FFFFFF',
  },
  commHead: {
    flexDirection: 'row',
    backgroundColor: '#FFEDD5',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  commTh: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '800',
    color: '#9A3412',
    textAlign: 'center',
  },
  commTr: {
    flexDirection: 'row',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: '#FFEDD5',
  },
  commTrTop: {
    backgroundColor: '#FFF7ED',
  },
  commTd: {
    flex: 1,
    fontSize: 12.5,
    color: '#1F2937',
    textAlign: 'center',
  },
  tierBox: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  tierBoxTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#EA580C',
    marginBottom: 4,
  },
  tierBoxText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#4B5563',
  },
  giftNote: {
    marginTop: 16,
    fontSize: 14,
    lineHeight: 22,
    color: '#4B5563',
  },
  reqItem: {
    marginBottom: 14,
  },
  reqHeading: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#374151',
    lineHeight: 22,
  },
  reqSub: {
    fontSize: 13.5,
    lineHeight: 21,
    color: '#4B5563',
    paddingLeft: 16,
    marginTop: 4,
  },
});
