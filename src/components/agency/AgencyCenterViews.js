import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
  Share,
  Linking,
  Clipboard,
  StyleSheet,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertService } from '../../utils/AlertService';
import { formatCompactBalance } from '../../utils/numberUtil';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import {
  BEANS_ICON,
  DEFAULT_AGENCY_AVATAR,
  EmptyPeacockState,
} from './AgencyCenterShared';

export const EditAgencyNameModal = ({
  visible,
  initialName,
  saving,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(initialName || '');

  useEffect(() => {
    if (visible) {
      setName(initialName || '');
    }
  }, [visible, initialName]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={styles.editNameSheet}>
          <View style={styles.editNameHeader}>
            <View style={{ width: 28 }} />
            <Text style={styles.editNameTitle}>Edit Agency Name</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeIconBtn}>
              <Icon name="close" size={22} color="#334155" />
            </TouchableOpacity>
          </View>

          <Text style={styles.inputCaption}>New Agency Name</Text>
          <TextInput
            style={styles.grayInput}
            placeholder="Enter agency name"
            placeholderTextColor="#94A3B8"
            value={name}
            onChangeText={setName}
            maxLength={50}
          />

          <TouchableOpacity
            style={[styles.brightGreenBtn, (!name.trim() || saving) && { opacity: 0.6 }]}
            onPress={() => onSubmit(name.trim())}
            disabled={!name.trim() || saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.brightGreenBtnText}>Submit</Text>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

export const InviteNewHostsModal = ({
  visible,
  targetHostId,
  setTargetHostId,
  targetHostCode,
  setTargetHostCode,
  inviting,
  sentInvitations = [],
  agencyCode = '',
  agencyName = '',
  onClose,
  onSendInvite,
}) => {
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const [showHistory, setShowHistory] = useState(false);

  const handleShareDownloadLink = async () => {
    try {
      await Share.share({
        message: `Join me on Yaro Voice Chat${agencyName ? ` (${agencyName})` : ''}! Invite code: ${agencyCode || 'YARO'}. Download now: https://yaroapp.in/download`,
      });
    } catch {
      // user cancelled
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.lightPage}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: bottomSafePadding + 28 }}
        >
          {/* Vivid Purple Banner */}
          <LinearGradient
            colors={['#4C1D95', '#6D28D9', '#7E22CE']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.purpleHeader, { paddingTop: topSafeInset + 4 }]}
          >
            <View style={styles.headerNavRow}>
              <TouchableOpacity onPress={onClose} style={styles.whiteBackBtn}>
                <Icon name="chevron-back" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.purpleHeroRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.purpleHeroTitle}>Invite New Hosts</Text>
                <TouchableOpacity
                  style={styles.howToInvitePill}
                  onPress={() =>
                    AlertService.show(
                      'How to Invite',
                      'Ask the user for their User ID and unique 6-character Host Code from Me -> Join Agency, then enter both below and tap Send Invitation.',
                      'info'
                    )
                  }
                >
                  <Text style={styles.howToInviteText}>How to invite?</Text>
                  <Icon name="chevron-forward" size={13} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <View style={styles.heroIllustrationWrap}>
                <LinearGradient
                  colors={['rgba(244,114,182,0.35)', 'rgba(167,139,250,0.25)']}
                  style={styles.heroCircleIcon}
                >
                  <MaterialCommunityIcons name="microphone-variant" size={44} color="#FDE047" />
                </LinearGradient>
              </View>
            </View>
          </LinearGradient>

          {/* Overlapping Form Card */}
          <View style={styles.inviteFormCard}>
            <View style={styles.inviteCardTitleRow}>
              <Text style={styles.inviteCardTitle}>Sent invitation to your friends</Text>
              <TouchableOpacity
                onPress={() => setShowHistory((prev) => !prev)}
                style={styles.historyBtn}
              >
                <MaterialCommunityIcons
                  name={showHistory ? 'close-circle-outline' : 'clipboard-text-clock-outline'}
                  size={21}
                  color={showHistory ? '#9333EA' : '#334155'}
                />
              </TouchableOpacity>
            </View>

            {showHistory ? (
              <View style={styles.historyListBox}>
                <Text style={styles.historyHeading}>Recent Sent Invitations ({sentInvitations.length})</Text>
                {sentInvitations.length === 0 ? (
                  <Text style={styles.historyEmpty}>No invitations sent yet.</Text>
                ) : (
                  sentInvitations.slice(0, 10).map((inv, idx) => (
                    <View key={inv._id || idx} style={styles.historyItemRow}>
                      <View>
                        <Text style={styles.historyItemName}>
                          {inv.fullName || inv.hostObjectId?.name || `User ${inv.hostUserId}`}
                        </Text>
                        <Text style={styles.historyItemId}>ID: {inv.hostUserId}</Text>
                      </View>
                      <View style={styles.historyStatusPill}>
                        <Text style={styles.historyStatusText}>{inv.status || 'INVITED'}</Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>User ID</Text>
            <TextInput
              style={styles.softGrayField}
              placeholder="Please Enter User ID"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              value={targetHostId}
              onChangeText={setTargetHostId}
            />

            <View style={styles.hostCodeLabelRow}>
              <Text style={styles.fieldLabel}>Host Code</Text>
              <TouchableOpacity
                onPress={() =>
                  AlertService.show(
                    'How to get Host Code?',
                    'The invited user can find their unique 6-character Host Code inside their Yaro app under Me -> Join Agency.',
                    'info'
                  )
                }
              >
                <Text style={styles.howToGetPink}>How to get?</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.softGrayField}
              placeholder="Please Enter Host Code"
              placeholderTextColor="#94A3B8"
              value={targetHostCode}
              onChangeText={setTargetHostCode}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <TouchableOpacity
              onPress={onSendInvite}
              disabled={!targetHostId.trim() || inviting}
              activeOpacity={0.85}
              style={{ marginTop: 18, opacity: !targetHostId.trim() || inviting ? 0.65 : 1 }}
            >
              <LinearGradient
                colors={['#F472D0', '#D946EF', '#C026D3']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.pinkGradientCta}
              >
                {inviting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.pinkCtaText}>Send Invitation</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Share Download Link Card */}
          <View style={styles.shareCard}>
            <Text style={styles.shareHeading}>If a friend has not downloaded or registered</Text>
            <View style={styles.shareBodyRow}>
              <View style={styles.phonePreviewFrame}>
                <LinearGradient colors={['#FEF3C7', '#ECFDF5']} style={styles.phonePreviewScreen}>
                  <Text style={styles.phoneMiniHeader}>Yaro Live</Text>
                  <View style={styles.phoneMiniTile} />
                  <View style={styles.phoneMiniTile} />
                  <View style={styles.phoneMiniBar} />
                </LinearGradient>
              </View>

              <View style={styles.shareRightCol}>
                <Text style={styles.shareSubTitle}>Share download link</Text>
                <Text style={styles.shareSubCaption}>Invite New Friends, Earn Up to $100</Text>

                <View style={styles.storeBadgesRow}>
                  <View style={styles.storePill}>
                    <Text style={styles.storePillText}>Google Play</Text>
                  </View>
                  <View style={styles.storePill}>
                    <Text style={styles.storePillText}>App Store</Text>
                  </View>
                </View>

                <TouchableOpacity onPress={handleShareDownloadLink} activeOpacity={0.85}>
                  <LinearGradient
                    colors={['#F472D0', '#D946EF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.shareNowBtn}
                  >
                    <Text style={styles.shareNowText}>Share Now</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

export const MyAgencyIncomeModal = ({
  visible,
  agency,
  hosts = [],
  user,
  monthLabel,
  onOpenDatePicker,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const [searchId, setSearchId] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState('all'); // 'all' | 'male' | 'female'

  const ownerBeans = Number(user?.beans || 0);
  const hostIncomeTotal = hosts.reduce((sum, h) => sum + Number(h.beans || 0), 0);
  const totalAgencyIncome = Number(agency?.balance || 0) + hostIncomeTotal;
  const commissionPercent = Number(agency?.commissionRate || 4);

  const cycleGenderFilter = () => {
    setGenderFilter((prev) => (prev === 'all' ? 'male' : prev === 'male' ? 'female' : 'all'));
  };

  const rows = [
    {
      _id: String(user?._id || 'owner'),
      userId: agency?.ownerId || user?.userId,
      name: agency?.ownerName || user?.name || 'Agency Owner',
      image: agency?.ownerImage || user?.image,
      gender: agency?.ownerGender || user?.gender || 'male',
      isMyself: true,
      giftIncome: ownerBeans,
      hostCommission: Math.round((ownerBeans * commissionPercent) / 100),
    },
    ...hosts
      .filter((h) => String(h.userId || '') !== String(agency?.ownerId || user?.userId || ''))
      .map((h) => ({
        _id: String(h._id || h.userId),
        userId: h.userId,
        name: h.name || 'Host',
        image: h.image,
        gender: h.gender || 'female',
        isMyself: false,
        giftIncome: Number(h.beans || 0),
        hostCommission: Math.round((Number(h.beans || 0) * commissionPercent) / 100),
      })),
  ].filter((item) => {
    if (appliedQuery && !String(item.userId || '').includes(appliedQuery.trim())) {
      return false;
    }
    if (genderFilter !== 'all' && String(item.gender || '').toLowerCase() !== genderFilter) {
      return false;
    }
    return true;
  });

  const handleCopyUserId = (val) => {
    Clipboard?.setString?.(String(val));
    AlertService.showSuccess('Copied', `ID ${val} copied`);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.incomeScreenBg}>
        <LinearGradient
          colors={['#0A4F28', '#0D6B37', '#085028']}
          style={[styles.incomeDarkHeader, { paddingTop: topSafeInset }]}
        >
          <View style={styles.incomeNavBar}>
            <TouchableOpacity onPress={onClose} style={styles.whiteBackBtn}>
              <Icon name="chevron-back" size={24} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.darkMonthPill} onPress={onOpenDatePicker}>
              <Icon name="calendar-outline" size={14} color="#D1FAE5" />
              <Text style={styles.darkMonthText}>{monthLabel}</Text>
              <Icon name="chevron-down" size={13} color="#D1FAE5" />
            </TouchableOpacity>

            <View style={{ width: 40 }} />
          </View>

          <LinearGradient colors={['#0E7B3F', '#096331']} style={styles.incomeHeroBox}>
            <View style={styles.incomeHeroTopRow}>
              <View>
                <Text style={styles.incomeHeroTitle}>My Agency Income</Text>
                <View style={styles.incomeHeroValRow}>
                  <Image source={BEANS_ICON} style={styles.incomeBeanLg} resizeMode="contain" />
                  <Text style={styles.incomeHeroVal}>{formatCompactBalance(totalAgencyIncome)}</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.creamDetailsBtn}
                onPress={() =>
                  AlertService.show(
                    'My Agency Income',
                    `Total agency income for ${monthLabel}: ${totalAgencyIncome.toLocaleString()} beans across ${hosts.length} official hosts.`,
                    'info'
                  )
                }
              >
                <Text style={styles.creamDetailsText}>Details</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>

          <View style={styles.breakdownGrid}>
            {[
              { label: 'Agent gift income', val: ownerBeans, arrow: 'circle' },
              { label: 'Gift Bonus (5%-15%)', val: 0, arrow: 'circle' },
              { label: 'Host Commission (4%-20%)', val: Math.round((hostIncomeTotal * commissionPercent) / 100), arrow: 'circle' },
              { label: 'Lucky Wheel Reward', val: 0, arrow: 'square' },
            ].map((tile) => (
              <View key={tile.label} style={styles.breakdownTile}>
                <Text style={styles.breakdownLabel}>{tile.label}</Text>
                <View style={styles.breakdownBottom}>
                  <Text style={styles.breakdownVal}>{formatCompactBalance(tile.val || 0)}</Text>
                  <View style={tile.arrow === 'square' ? styles.creamSquareBtn : styles.creamCircleBtn}>
                    <MaterialCommunityIcons
                      name={tile.arrow === 'square' ? 'arrow-top-right' : 'arrow-right'}
                      size={12}
                      color="#065F46"
                    />
                  </View>
                </View>
              </View>
            ))}
          </View>
        </LinearGradient>

        {/* Bottom Curved White Sheet */}
        <ScrollView
          style={styles.curvedWhiteSheet}
          contentContainerStyle={{ padding: 16, paddingBottom: bottomSafePadding + 28 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.sheetTopSearchRow}>
            <Text style={styles.sheetHeading}>Host Income</Text>
            <View style={styles.searchPill}>
              <Icon name="search" size={14} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search User ID"
                placeholderTextColor="#94A3B8"
                value={searchId}
                onChangeText={setSearchId}
                keyboardType="number-pad"
              />
              <TouchableOpacity onPress={() => setAppliedQuery(searchId)}>
                <Text style={styles.searchActionText}>Search</Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity style={styles.genderFilterBtn} onPress={cycleGenderFilter}>
            <Text style={styles.genderFilterText}>
              {genderFilter === 'all' ? 'All Genders' : genderFilter === 'male' ? 'Male' : 'Female'}
            </Text>
            <Icon name="caret-down" size={12} color="#334155" style={{ marginLeft: 4 }} />
          </TouchableOpacity>

          {rows.length === 0 ? (
            <EmptyPeacockState label="No data yet." />
          ) : (
            rows.map((item) => {
              const isFemale = String(item.gender).toLowerCase() === 'female';
              return (
                <View key={item._id} style={styles.hostIncomeCard}>
                  {item.isMyself && (
                    <View style={styles.myselfCornerTag}>
                      <Text style={styles.myselfCornerText}>Myself</Text>
                    </View>
                  )}
                  <View style={styles.hostIncomeTopRow}>
                    <View style={styles.hostAvatarWrap}>
                      <Image
                        source={item.image ? { uri: item.image } : DEFAULT_AGENCY_AVATAR}
                        style={styles.hostIncomeAvatar}
                      />
                      <View
                        style={[
                          styles.genderMiniDot,
                          { backgroundColor: isFemale ? '#EC4899' : '#3B82F6' },
                        ]}
                      >
                        <Icon name={isFemale ? 'female' : 'male'} size={9} color="#FFFFFF" />
                      </View>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.hostIncomeName}>{item.name}</Text>
                      <TouchableOpacity
                        style={styles.hostIdCopyRow}
                        onPress={() => handleCopyUserId(item.userId)}
                      >
                        <Text style={styles.hostIncomeIdText}>ID: {item.userId}</Text>
                        <Icon name="copy-outline" size={12} color="#94A3B8" style={{ marginLeft: 5 }} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.hostIncomeStatsRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.hostStatLabel}>Agent gift income</Text>
                      <View style={styles.hostStatValRow}>
                        <Image source={BEANS_ICON} style={styles.beanStatIcon} resizeMode="contain" />
                        <Text style={styles.hostStatVal}>{formatCompactBalance(item.giftIncome)}</Text>
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.hostStatLabel}>Host Commission</Text>
                      <View style={styles.hostStatValRow}>
                        <Image source={BEANS_ICON} style={styles.beanStatIcon} resizeMode="contain" />
                        <Text style={styles.hostStatVal}>{formatCompactBalance(item.hostCommission)}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })
          )}

          {rows.length > 0 && rows.length < 3 ? <EmptyPeacockState label="No data yet." /> : null}
        </ScrollView>
      </View>
    </Modal>
  );
};

export const InviteAgencyIncomeModal = ({
  visible,
  invitedAgencies = [],
  monthLabel,
  onOpenDatePicker,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const [searchId, setSearchId] = useState('');

  const inviteTotal = invitedAgencies.reduce((sum, ag) => sum + Number(ag.balance || 0), 0);
  const filtered = invitedAgencies.filter(
    (ag) => !searchId.trim() || String(ag.code || ag.name || '').toLowerCase().includes(searchId.trim().toLowerCase())
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.incomeScreenBg}>
        <LinearGradient
          colors={['#0A4F28', '#0D6B37', '#085028']}
          style={[styles.incomeDarkHeader, { paddingTop: topSafeInset }]}
        >
          <View style={styles.incomeNavBar}>
            <TouchableOpacity onPress={onClose} style={styles.whiteBackBtn}>
              <Icon name="chevron-back" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.darkMonthPill} onPress={onOpenDatePicker}>
              <Icon name="calendar-outline" size={14} color="#D1FAE5" />
              <Text style={styles.darkMonthText}>{monthLabel}</Text>
              <Icon name="chevron-down" size={13} color="#D1FAE5" />
            </TouchableOpacity>
            <View style={{ width: 40 }} />
          </View>

          <LinearGradient colors={['#0E7B3F', '#096331']} style={styles.incomeHeroBox}>
            <View style={styles.incomeHeroTopRow}>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Text style={styles.incomeHeroTitle}>Invite Agency Income</Text>
                  <Icon name="help-circle-outline" size={15} color="#D1FAE5" />
                </View>
                <View style={styles.incomeHeroValRow}>
                  <Image source={BEANS_ICON} style={styles.incomeBeanLg} resizeMode="contain" />
                  <Text style={styles.incomeHeroVal}>{formatCompactBalance(inviteTotal)}</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.creamDetailsBtn}
                onPress={() =>
                  AlertService.show(
                    'Invite Agency Income',
                    `Total invited agency commission & shareholder bonus for ${monthLabel}: ${inviteTotal.toLocaleString()} beans.`,
                    'info'
                  )
                }
              >
                <Text style={styles.creamDetailsText}>Details</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>

          <View style={styles.breakdownGrid}>
            <View style={styles.breakdownTile}>
              <Text style={styles.breakdownLabel}>Invite Agency Commission</Text>
              <View style={styles.breakdownBottom}>
                <Text style={styles.breakdownVal}>{formatCompactBalance(inviteTotal)}</Text>
                <View style={styles.creamCircleBtn}>
                  <MaterialCommunityIcons name="arrow-right" size={12} color="#065F46" />
                </View>
              </View>
            </View>
            <View style={styles.breakdownTile}>
              <Text style={styles.breakdownLabel}>Shareholder Bonus</Text>
              <View style={styles.breakdownBottom}>
                <Text style={styles.breakdownVal}>0</Text>
                <View style={styles.creamSquareBtn}>
                  <MaterialCommunityIcons name="arrow-top-right" size={12} color="#065F46" />
                </View>
              </View>
            </View>
          </View>
        </LinearGradient>

        <ScrollView
          style={styles.curvedWhiteSheet}
          contentContainerStyle={{ padding: 16, paddingBottom: bottomSafePadding + 28 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.sheetTopSearchRow}>
            <Text style={styles.sheetHeading}>Invite Agency Income</Text>
            <View style={[styles.searchPill, { maxWidth: 160 }]}>
              <Icon name="search" size={14} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search User ID"
                placeholderTextColor="#94A3B8"
                value={searchId}
                onChangeText={setSearchId}
              />
            </View>
          </View>

          {filtered.length === 0 ? (
            <EmptyPeacockState label="No data yet." />
          ) : (
            filtered.map((ag, idx) => (
              <View key={ag._id || idx} style={styles.hostIncomeCard}>
                <View style={styles.hostIncomeTopRow}>
                  <Image
                    source={ag.logo ? { uri: ag.logo } : DEFAULT_AGENCY_AVATAR}
                    style={styles.hostIncomeAvatar}
                  />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.hostIncomeName}>{ag.name}</Text>
                    <Text style={styles.hostIncomeIdText}>Code: {ag.code}</Text>
                  </View>
                  <View style={styles.hostStatValRow}>
                    <Image source={BEANS_ICON} style={styles.beanStatIcon} resizeMode="contain" />
                    <Text style={styles.hostStatVal}>{formatCompactBalance(ag.balance || 0)}</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

export const AgencyListSheetModal = ({
  visible,
  mode = 'hosts', // 'hosts' | 'invitedAgencies' | 'applications'
  hosts = [],
  invitedAgencies = [],
  pendingApplications = [],
  processingId,
  onApproveHost,
  onRejectHost,
  onOpenInviteHost,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);

  const title =
    mode === 'hosts'
      ? `Host List (${hosts.length})`
      : mode === 'invitedAgencies'
        ? `Invite Agency List (${invitedAgencies.length})`
        : `Host Application (${pendingApplications.length})`;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.lightPage, { paddingTop: topSafeInset }]}>
        <View style={styles.simpleHeader}>
          <TouchableOpacity onPress={onClose} style={styles.darkBackBtn}>
            <Icon name="chevron-back" size={24} color="#0F172A" />
          </TouchableOpacity>
          <Text style={styles.simpleHeaderTitle}>{title}</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: bottomSafePadding + 24 }}
          showsVerticalScrollIndicator={false}
        >
          {mode === 'hosts' && (
            hosts.length === 0 ? (
              <View style={styles.whiteCardBox}>
                <EmptyPeacockState label="No official hosts yet." />
                <TouchableOpacity style={styles.brightGreenBtn} onPress={onOpenInviteHost}>
                  <Text style={styles.brightGreenBtnText}>Invite First Host</Text>
                </TouchableOpacity>
              </View>
            ) : (
              hosts.map((host, idx) => (
                <View key={host._id || idx} style={styles.whiteListRow}>
                  <Image
                    source={host.image ? { uri: host.image } : DEFAULT_AGENCY_AVATAR}
                    style={styles.listAvatar}
                  />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.listRowName}>{host.name}</Text>
                    <Text style={styles.listRowSub}>ID: {host.userId} · Lv.{host.level || 1}</Text>
                  </View>
                  <View style={styles.hostStatValRow}>
                    <Image source={BEANS_ICON} style={styles.beanStatIcon} resizeMode="contain" />
                    <Text style={styles.hostStatVal}>{formatCompactBalance(host.beans || 0)}</Text>
                  </View>
                </View>
              ))
            )
          )}

          {mode === 'invitedAgencies' && (
            invitedAgencies.length === 0 ? (
              <View style={styles.whiteCardBox}>
                <EmptyPeacockState label="No invited agencies yet." />
              </View>
            ) : (
              invitedAgencies.map((ag, idx) => (
                <View key={ag._id || idx} style={styles.whiteListRow}>
                  <Image
                    source={ag.logo ? { uri: ag.logo } : DEFAULT_AGENCY_AVATAR}
                    style={styles.listAvatar}
                  />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.listRowName}>{ag.name}</Text>
                    <Text style={styles.listRowSub}>Code: {ag.code}</Text>
                  </View>
                  <Text style={styles.activeTag}>{ag.status || 'active'}</Text>
                </View>
              ))
            )
          )}

          {mode === 'applications' && (
            pendingApplications.length === 0 ? (
              <View style={styles.whiteCardBox}>
                <EmptyPeacockState label="No pending applications." />
              </View>
            ) : (
              pendingApplications.map((app, idx) => (
                <View key={app._id || idx} style={styles.applicationCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Image
                      source={app.hostObjectId?.image ? { uri: app.hostObjectId.image } : DEFAULT_AGENCY_AVATAR}
                      style={styles.listAvatar}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.listRowName}>
                        {app.fullName || app.hostObjectId?.name || 'Applicant'}
                      </Text>
                      <Text style={styles.listRowSub}>User ID: {app.hostUserId}</Text>
                      <Text style={styles.listRowSub}>WhatsApp: {app.whatsappNumber || 'N/A'}</Text>
                      {app.verificationVideoUrl ? (
                        <TouchableOpacity
                          style={styles.videoChip}
                          onPress={() =>
                            Linking.openURL(app.verificationVideoUrl).catch(() =>
                              AlertService.show('Video', app.verificationVideoUrl, 'info')
                            )
                          }
                        >
                          <Icon name="videocam" size={14} color="#DB2777" />
                          <Text style={styles.videoChipText}>Watch Verification Video</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.appBtnRow}>
                    <TouchableOpacity
                      style={styles.rejectAppBtn}
                      onPress={() => onRejectHost(app._id)}
                      disabled={processingId === app._id}
                    >
                      <Text style={styles.rejectAppText}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.approveAppBtn}
                      onPress={() => onApproveHost(app._id, app.fullName || app.hostObjectId?.name)}
                      disabled={processingId === app._id}
                    >
                      {processingId === app._id ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <Text style={styles.approveAppText}>Approve</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  editNameSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
  },
  editNameHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  editNameTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeIconBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputCaption: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 8,
  },
  grayInput: {
    height: 48,
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#0F172A',
    marginBottom: 20,
  },
  brightGreenBtn: {
    height: 48,
    backgroundColor: '#16C94E',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brightGreenBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  lightPage: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  purpleHeader: {
    paddingHorizontal: 16,
    paddingBottom: 34,
  },
  headerNavRow: {
    height: 44,
    justifyContent: 'center',
  },
  whiteBackBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  purpleHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  purpleHeroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 10,
  },
  howToInvitePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    gap: 4,
  },
  howToInviteText: {
    fontSize: 12.5,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  heroIllustrationWrap: {
    marginLeft: 12,
  },
  heroCircleIcon: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteFormCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: -18,
    borderRadius: 18,
    padding: 18,
    elevation: 2,
  },
  inviteCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 14,
  },
  inviteCardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  historyBtn: {
    padding: 4,
  },
  historyListBox: {
    backgroundColor: '#FAF5FF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E9D5FF',
  },
  historyHeading: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#6B21A8',
    marginBottom: 8,
  },
  historyEmpty: {
    fontSize: 12,
    color: '#64748B',
  },
  historyItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#F3E8FF',
  },
  historyItemName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  historyItemId: {
    fontSize: 11.5,
    color: '#64748B',
  },
  historyStatusPill: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  historyStatusText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#7C3AED',
  },
  fieldLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 8,
  },
  softGrayField: {
    height: 46,
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14.5,
    color: '#0F172A',
    marginBottom: 14,
  },
  hostCodeLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  howToGetPink: {
    fontSize: 13,
    fontWeight: '600',
    color: '#D946EF',
    marginBottom: 8,
  },
  pinkGradientCta: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinkCtaText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  shareCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: 14,
    borderRadius: 18,
    padding: 16,
  },
  shareHeading: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 14,
    textAlign: 'center',
  },
  shareBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  phonePreviewFrame: {
    width: 78,
    height: 124,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#1E293B',
    padding: 4,
    backgroundColor: '#FFFFFF',
  },
  phonePreviewScreen: {
    flex: 1,
    borderRadius: 8,
    padding: 5,
    justifyContent: 'space-between',
  },
  phoneMiniHeader: {
    fontSize: 8,
    fontWeight: '800',
    color: '#047857',
  },
  phoneMiniTile: {
    height: 22,
    borderRadius: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
  },
  phoneMiniBar: {
    height: 12,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  shareRightCol: {
    flex: 1,
    marginLeft: 14,
  },
  shareSubTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  shareSubCaption: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 3,
    marginBottom: 10,
  },
  storeBadgesRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  storePill: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
  },
  storePillText: {
    fontSize: 9.5,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  shareNowBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 22,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shareNowText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  incomeScreenBg: {
    flex: 1,
    backgroundColor: '#0A4F28',
  },
  incomeDarkHeader: {
    paddingHorizontal: 14,
    paddingBottom: 18,
  },
  incomeNavBar: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  darkMonthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 6,
  },
  darkMonthText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#ECFDF5',
  },
  incomeHeroBox: {
    borderRadius: 16,
    padding: 16,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  incomeHeroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  incomeHeroTitle: {
    fontSize: 13.5,
    color: '#ECFDF5',
    fontWeight: '600',
  },
  incomeHeroValRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  incomeBeanLg: {
    width: 24,
    height: 24,
    marginRight: 8,
  },
  incomeHeroVal: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FEF9C3',
  },
  creamDetailsBtn: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  creamDetailsText: {
    color: '#065F46',
    fontSize: 12.5,
    fontWeight: '700',
  },
  breakdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  breakdownTile: {
    width: '48.6%',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  breakdownLabel: {
    fontSize: 11.5,
    color: '#DCFCE7',
    marginBottom: 8,
  },
  breakdownBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  breakdownVal: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FEF9C3',
  },
  creamCircleBtn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  creamSquareBtn: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  curvedWhiteSheet: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  sheetTopSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  sheetHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  searchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 36,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: '#0F172A',
    marginLeft: 6,
    paddingVertical: 0,
  },
  searchActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#10B981',
    marginLeft: 6,
  },
  genderFilterBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  genderFilterText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  hostIncomeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    overflow: 'hidden',
  },
  myselfCornerTag: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderBottomLeftRadius: 10,
  },
  myselfCornerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  hostIncomeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hostAvatarWrap: {
    position: 'relative',
  },
  hostIncomeAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E2E8F0',
  },
  genderMiniDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 15,
    height: 15,
    borderRadius: 7.5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  hostIncomeName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  hostIdCopyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  hostIncomeIdText: {
    fontSize: 12,
    color: '#64748B',
  },
  hostIncomeStatsRow: {
    flexDirection: 'row',
    marginTop: 14,
  },
  hostStatLabel: {
    fontSize: 11.5,
    color: '#64748B',
    marginBottom: 4,
  },
  hostStatValRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  beanStatIcon: {
    width: 15,
    height: 15,
    marginRight: 4,
  },
  hostStatVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  simpleHeader: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  darkBackBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  simpleHeaderTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  whiteCardBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  whiteListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  listAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E2E8F0',
  },
  listRowName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  listRowSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  activeTag: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
    textTransform: 'capitalize',
  },
  applicationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  videoChip: {
    marginTop: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FCE7F3',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  videoChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#DB2777',
  },
  appBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  rejectAppBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectAppText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 13.5,
  },
  approveAppBtn: {
    flex: 1.4,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveAppText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
  },
});
