import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  Image,
  ScrollView,
  ActivityIndicator,
  SectionList,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { launchImageLibrary } from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COIN_SELLER_COUNTRIES, ALPHABET_INDEX, DIAL_CODES } from './CountryData';
import { apiUtil, getApiBaseUrl } from '../../utils/apiUtil';
import { uploadToCloudinary } from '../../utils/cloudinaryUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import { AlertService } from '../../utils/AlertService';

const formatCountdown = (totalSeconds) => {
  const sec = Math.max(0, Number(totalSeconds || 0));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${days} Day ${pad(hours)}:${pad(mins)}:${pad(rem)}`;
};

const formatCompact = (val) => {
  const num = Number(val || 0);
  if (num >= 1000000) return `${(num / 1000000).toFixed(num % 1000000 === 0 ? 0 : 1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(num % 1000 === 0 ? 0 : 1)}K`;
  return String(num);
};

// =====================================================================
// SCREENSHOT 2 & 3: PAYMENT METHOD + COUNTRIES/REGIONS PICKER SHEET
// =====================================================================
export function PaymentMethodModal({ visible, onClose, initialCountries = [], onSaved }) {
  const insets = useSafeAreaInsets() || { top: 0, bottom: 0 };
  const [countries, setCountries] = useState([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const sectionListRef = useRef(null);

  useEffect(() => {
    if (visible) {
      setCountries(Array.isArray(initialCountries) ? initialCountries : []);
    }
  }, [visible, initialCountries]);

  const sections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = COIN_SELLER_COUNTRIES.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.includes(q)
    );
    const groups = new Map();
    for (const item of filtered) {
      const letter = item.name.charAt(0).toUpperCase();
      if (!groups.has(letter)) groups.set(letter, []);
      groups.get(letter).push(item);
    }
    return Array.from(groups.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([title, data]) => ({ title, data }));
  }, [search]);

  const persistCountries = async (nextList) => {
    try {
      setSaving(true);
      const res = await apiUtil.put('/coin-seller/profile', {
        paymentCountries: nextList,
      });
      if (res?.data?.success) {
        setCountries(nextList);
        onSaved && onSaved(nextList);
      }
    } catch (e) {
      AlertService.showError('Error', e?.response?.data?.message || 'Could not update payment countries');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectCountry = async (countryItem) => {
    const exists = countries.some((c) => c.countryCode === countryItem.code);
    if (exists) {
      setPickerVisible(false);
      return;
    }
    if (countries.length >= 4) {
      AlertService.showError('Limit Reached', 'You can add up to 4 countries.');
      return;
    }
    const next = [
      ...countries,
      {
        countryName: countryItem.name,
        countryCode: countryItem.code,
        dialCode: countryItem.dialCode,
        flag: countryItem.flag,
      },
    ];
    setPickerVisible(false);
    await persistCountries(next);
  };

  const handleRemoveCountry = async (code) => {
    const next = countries.filter((c) => c.countryCode !== code);
    await persistCountries(next);
  };

  const scrollToLetter = (letter) => {
    const idx = sections.findIndex((s) => s.title === letter);
    if (idx >= 0 && sectionListRef.current) {
      try {
        sectionListRef.current.scrollToLocation({
          sectionIndex: idx,
          itemIndex: 0,
          animated: true,
        });
      } catch (_) {}
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.fullScreen, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topNav}>
          <TouchableOpacity onPress={onClose} style={styles.navIconBtn}>
            <Icon name="chevron-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>Payment Method</Text>
          <View style={styles.navIconBtn}>
            {saving ? <ActivityIndicator size="small" color="#10C47C" /> : null}
          </View>
        </View>

        <Text style={styles.subtitleHint}>You can add up to 4 countries</Text>

        <ScrollView contentContainerStyle={styles.scrollPad}>
          {countries.map((item) => (
            <View key={item.countryCode} style={styles.countrySelectedCard}>
              <View style={styles.countryLeftRow}>
                <Text style={styles.flagBig}>{item.flag || '🏳️'}</Text>
                <View>
                  <Text style={styles.countryNameText}>{item.countryName}</Text>
                  <Text style={styles.countrySubText}>
                    {item.countryCode} {item.dialCode ? `• ${item.dialCode}` : ''}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => handleRemoveCountry(item.countryCode)}
                style={styles.removeCircleBtn}
              >
                <Icon name="trash-outline" size={18} color="#EF4444" />
              </TouchableOpacity>
            </View>
          ))}

          {countries.length < 4 && (
            <TouchableOpacity
              style={styles.addMoreCard}
              activeOpacity={0.8}
              onPress={() => {
                setSearch('');
                setPickerVisible(true);
              }}
            >
              <Icon name="add" size={20} color="#10C47C" style={{ marginRight: 6 }} />
              <Text style={styles.addMoreText}>Add more</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* Bottom Sheet: Countries/Regions (Screenshot 3) */}
        <Modal visible={pickerVisible} transparent animationType="slide" onRequestClose={() => setPickerVisible(false)}>
          <View style={styles.sheetOverlay}>
            <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setPickerVisible(false)} />
            <View style={[styles.countriesSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <View style={styles.sheetHeaderRow}>
                <View style={{ width: 28 }} />
                <Text style={styles.sheetTitle}>Countries/Regions</Text>
                <TouchableOpacity onPress={() => setPickerVisible(false)} style={{ padding: 4 }}>
                  <Icon name="close" size={22} color="#374151" />
                </TouchableOpacity>
              </View>

              <View style={styles.searchPill}>
                <Icon name="search-outline" size={18} color="#9CA3AF" style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search country name/code"
                  placeholderTextColor="#9CA3AF"
                  value={search}
                  onChangeText={setSearch}
                />
              </View>

              <View style={{ flex: 1, flexDirection: 'row' }}>
                <SectionList
                  ref={sectionListRef}
                  sections={sections}
                  keyExtractor={(item) => item.code}
                  renderSectionHeader={({ section: { title } }) => (
                    <Text style={styles.alphaHeader}>{title}</Text>
                  )}
                  renderItem={({ item }) => {
                    const already = countries.some((c) => c.countryCode === item.code);
                    return (
                      <TouchableOpacity
                        style={styles.countryPickerRow}
                        onPress={() => handleSelectCountry(item)}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.flagMedium}>{item.flag}</Text>
                        <Text style={styles.countryPickerName}>{item.name}</Text>
                        {already ? (
                          <Icon name="checkmark-circle" size={20} color="#10C47C" />
                        ) : null}
                      </TouchableOpacity>
                    );
                  }}
                  stickySectionHeadersEnabled={false}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 20 }}
                />

                <View style={styles.alphaSideBar}>
                  {ALPHABET_INDEX.map((letter) => (
                    <TouchableOpacity key={letter} onPress={() => scrollToLetter(letter)} style={styles.alphaSideBtn}>
                      <Text style={styles.alphaSideText}>{letter}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

// =====================================================================
// SCREENSHOT 4: SALES PRICE (UPLOAD OFFLINE COINS PRICE IMAGE)
// =====================================================================
export function SalesPriceModal({ visible, onClose, initialImages = [], onSaved }) {
  const insets = useSafeAreaInsets() || { top: 0, bottom: 0 };
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setImages(Array.isArray(initialImages) ? initialImages : []);
    }
  }, [visible, initialImages]);

  const handlePickImage = async () => {
    try {
      const res = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        quality: 0.85,
        maxWidth: 1200,
        maxHeight: 1600,
      });
      if (res?.didCancel) return;
      const asset = res?.assets?.[0];
      if (!asset?.uri) return;

      setUploading(true);
      let uploadedUrl = '';
      try {
        const fd = new FormData();
        fd.append('file', {
          uri: asset.uri,
          name: asset.fileName || `price_${Date.now()}.jpg`,
          type: asset.type || 'image/jpeg',
        });
        const upRes = await apiUtil.post('/upload/file', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
          suppressGlobalError: true,
        });
        if (upRes?.data?.data?.url) uploadedUrl = upRes.data.data.url;
      } catch (_) {}

      if (!uploadedUrl) {
        try {
          uploadedUrl = await uploadToCloudinary(asset.uri, 'banners');
        } catch (_) {}
      }

      if (!uploadedUrl) {
        AlertService.showError('Upload Failed', 'Could not upload price image. Please try again.');
        return;
      }

      setImages((prev) => [...prev.slice(0, 5), uploadedUrl]);
    } catch (e) {
      AlertService.showError('Error', e?.message || 'Unable to select image');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await apiUtil.put('/coin-seller/profile', { salesPriceImages: images });
      if (res?.data?.success) {
        onSaved && onSaved(images);
        AlertService.showSuccess('Saved', 'Offline Coins price image saved!');
        onClose();
      }
    } catch (e) {
      AlertService.showError('Error', e?.response?.data?.message || 'Failed to save price image');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.fullScreenWhite, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topNav}>
          <TouchableOpacity onPress={onClose} style={styles.navIconBtn}>
            <Icon name="chevron-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>Sales Price</Text>
          <View style={styles.navIconBtn} />
        </View>

        <View style={{ flex: 1, paddingHorizontal: 18, paddingTop: 14 }}>
          <Text style={styles.salesPriceHeading}>Upload Offline Coins Price Image</Text>

          <View style={styles.priceGrid}>
            {images.map((uri, idx) => (
              <View key={`${uri}-${idx}`} style={styles.priceImgBox}>
                <Image source={{ uri }} style={styles.priceImgThumb} resizeMode="cover" />
                <TouchableOpacity
                  style={styles.priceImgRemove}
                  onPress={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Icon name="close-circle" size={20} color="#EF4444" />
                </TouchableOpacity>
              </View>
            ))}

            {images.length < 6 && (
              <TouchableOpacity
                style={styles.priceAddBox}
                onPress={handlePickImage}
                disabled={uploading}
                activeOpacity={0.8}
              >
                {uploading ? (
                  <ActivityIndicator size="small" color="#10C47C" />
                ) : (
                  <Icon name="add" size={32} color="#10C47C" />
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={{ paddingHorizontal: 18, paddingBottom: Math.max(insets.bottom, 20) }}>
          <TouchableOpacity onPress={handleSave} disabled={saving || uploading} activeOpacity={0.85}>
            <LinearGradient
              colors={['#2DD4BF', '#10C47C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.greenBigBtn, (saving || uploading) && { opacity: 0.65 }]}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.greenBigBtnText}>Save</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// =====================================================================
// SCREENSHOT 5: WHATSAPP MODAL
// =====================================================================
export function WhatsAppModal({
  visible,
  onClose,
  initialDialCode = '+91',
  initialNumber = '',
  onSaved,
}) {
  const insets = useSafeAreaInsets() || { top: 0, bottom: 0 };
  const [dialCode, setDialCode] = useState(initialDialCode || '+91');
  const [phone, setPhone] = useState(initialNumber || '');
  const [dialPickerOpen, setDialPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setDialCode(initialDialCode || '+91');
      setPhone(initialNumber || '');
    }
  }, [visible, initialDialCode, initialNumber]);

  const handleSave = async () => {
    const clean = phone.replace(/[^\d]/g, '');
    if (clean.length < 6) {
      AlertService.showError('Invalid Number', 'Please enter a valid WhatsApp phone number.');
      return;
    }
    try {
      setSaving(true);
      const res = await apiUtil.put('/coin-seller/profile', {
        whatsappCountryCode: dialCode,
        whatsappNumber: clean,
      });
      if (res?.data?.success) {
        onSaved && onSaved(dialCode, clean);
        AlertService.showSuccess('Saved', 'WhatsApp number updated!');
        onClose();
      }
    } catch (e) {
      AlertService.showError('Error', e?.response?.data?.message || 'Could not save WhatsApp number');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.fullScreenWhite, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topNav}>
          <TouchableOpacity onPress={onClose} style={styles.navIconBtn}>
            <Icon name="chevron-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>WhatsApp</Text>
          <TouchableOpacity onPress={handleSave} disabled={saving} style={styles.navSaveBtn}>
            {saving ? (
              <ActivityIndicator size="small" color="#10C47C" />
            ) : (
              <Text style={styles.navSaveText}>Save</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={{ paddingHorizontal: 18, paddingTop: 18 }}>
          <Text style={styles.fieldTitle}>Your WhatsApp</Text>
          <View style={styles.whatsappInputRow}>
            <TouchableOpacity
              style={styles.dialPickerBtn}
              onPress={() => setDialPickerOpen((p) => !p)}
              activeOpacity={0.75}
            >
              <Text style={styles.dialCodeText}>{dialCode}</Text>
              <Icon name="caret-down" size={12} color="#374151" style={{ marginLeft: 4 }} />
            </TouchableOpacity>
            <TextInput
              style={styles.whatsappPhoneInput}
              placeholder="Please Enter"
              placeholderTextColor="#9CA3AF"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              maxLength={18}
            />
          </View>

          {dialPickerOpen ? (
            <View style={styles.dialDropdown}>
              <ScrollView style={{ maxHeight: 240 }}>
                {DIAL_CODES.map((d) => (
                  <TouchableOpacity
                    key={`${d.code}-${d.label}`}
                    style={styles.dialOption}
                    onPress={() => {
                      setDialCode(d.code);
                      setDialPickerOpen(false);
                    }}
                  >
                    <Text style={styles.dialOptionText}>{d.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

// =====================================================================
// SCREENSHOT 6: COINSELLER RANK MODAL
// =====================================================================
export function CoinsellerRankModal({ visible, onClose }) {
  const insets = useSafeAreaInsets() || { top: 0, bottom: 0 };
  const [country, setCountry] = useState('India');
  const [period, setPeriod] = useState('this_month'); // 'this_month' | 'last_month'
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState([]);
  const [myRank, setMyRank] = useState(null);
  const [countdownSec, setCountdownSec] = useState(0);

  const fetchRank = async (selectedCountry = country, selectedPeriod = period) => {
    try {
      setLoading(true);
      const res = await apiUtil.get('/coin-seller/rank', {
        params: { country: selectedCountry, period: selectedPeriod },
        suppressGlobalError: true,
      });
      const d = res?.data?.data || {};
      setList(Array.isArray(d.list) ? d.list : []);
      setMyRank(d.myRank || null);
      setCountdownSec(Number(d.secondsRemaining || 0));
    } catch (_) {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      fetchRank(country, period);
    }
  }, [visible, country, period]);

  useEffect(() => {
    if (!visible || countdownSec <= 0) return undefined;
    const t = setInterval(() => setCountdownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [visible, countdownSec > 0]);

  const top1 = list[0] || null;
  const top2 = list[1] || null;
  const top3 = list[2] || null;
  const rest = list.slice(3);

  const renderPodiumSpot = (entry, medalNum, ringColor, pedestalHeight, medalBg) => (
    <View style={styles.podiumCol}>
      {entry ? (
        <View style={styles.podiumAvatarWrap}>
          <Image source={getUserAvatar(entry)} style={[styles.podiumAvatar, { borderColor: ringColor }]} />
          <View style={[styles.podiumMedal, { backgroundColor: medalBg }]}>
            <Text style={styles.podiumMedalText}>{medalNum}</Text>
          </View>
        </View>
      ) : (
        <View style={[styles.podiumAvatarPlaceholder, { borderColor: ringColor }]} />
      )}
      <View style={[styles.podiumPedestal, { height: pedestalHeight }]}>
        <View style={styles.podiumNameRow}>
          <Text style={styles.podiumName} numberOfLines={1}>{entry?.name || '--'}</Text>
          {entry ? (
            <View style={styles.lvlPill}>
              <Text style={styles.lvlPillText}>{entry.level || 1}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.podiumCoinRow}>
          <MaterialCommunityIcons name="alpha-c-circle" size={14} color="#F59E0B" />
          <Text style={styles.podiumCoinText}>{entry ? formatCompact(entry.coinsSold) : '0'}</Text>
        </View>
      </View>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.rankScreen, { paddingTop: Math.max(insets.top, 12) }]}>
        <LinearGradient colors={['#FFF7E3', '#FFFDF8', '#FFFFFF']} style={styles.rankHeaderBg}>
          <View style={styles.topNav}>
            <TouchableOpacity onPress={onClose} style={styles.navIconBtn}>
              <Icon name="chevron-back" size={24} color="#111827" />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Coinseller Rank</Text>
            <View style={styles.navIconBtn} />
          </View>

          <View style={styles.rankFilterBar}>
            <TouchableOpacity
              style={styles.rankCountryBtn}
              onPress={() => setCountryMenuOpen((p) => !p)}
              activeOpacity={0.75}
            >
              <Text style={styles.rankCountryText}>{country}</Text>
              <Icon name="caret-down" size={12} color="#111827" style={{ marginLeft: 4 }} />
            </TouchableOpacity>

            <View style={styles.rankPeriodTabs}>
              <TouchableOpacity
                style={[styles.rankPeriodBtn, period === 'this_month' && styles.rankPeriodBtnActive]}
                onPress={() => setPeriod('this_month')}
              >
                <Text style={[styles.rankPeriodText, period === 'this_month' && styles.rankPeriodTextActive]}>
                  This Month
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rankPeriodBtn, period === 'last_month' && styles.rankPeriodBtnActive]}
                onPress={() => setPeriod('last_month')}
              >
                <Text style={[styles.rankPeriodText, period === 'last_month' && styles.rankPeriodTextActive]}>
                  Last Month
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {countryMenuOpen ? (
            <View style={styles.rankCountryMenu}>
              {['All', 'India', 'Bangladesh', 'Pakistan', 'Nepal', 'UAE', 'Saudi Arabia'].map((c) => (
                <TouchableOpacity
                  key={c}
                  style={styles.rankCountryMenuItem}
                  onPress={() => {
                    setCountry(c);
                    setCountryMenuOpen(false);
                  }}
                >
                  <Text style={styles.rankCountryMenuText}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <View style={styles.countdownRow}>
            <Icon name="time-outline" size={14} color="#4B5563" style={{ marginRight: 5 }} />
            <Text style={styles.countdownText}>{formatCountdown(countdownSec)}</Text>
          </View>

          {/* Top 3 Podium */}
          <View style={styles.podiumRow}>
            {renderPodiumSpot(top2, 2, '#93C5FD', 92, '#3B82F6')}
            {renderPodiumSpot(top1, 1, '#FBBF24', 112, '#F59E0B')}
            {renderPodiumSpot(top3, 3, '#FB923C', 82, '#EA580C')}
          </View>
        </LinearGradient>

        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#F59E0B" />
          </View>
        ) : (
          <FlatList
            data={rest}
            keyExtractor={(item, idx) => String(item._id || item.userId || idx)}
            contentContainerStyle={{ paddingBottom: 88, backgroundColor: '#FFFFFF' }}
            ListEmptyComponent={
              list.length === 0 ? (
                <View style={{ padding: 36, alignItems: 'center' }}>
                  <Text style={{ color: '#9CA3AF', fontSize: 13 }}>No coin seller sales recorded yet for this period.</Text>
                </View>
              ) : null
            }
            renderItem={({ item, index }) => (
              <View style={styles.rankListRow}>
                <Text style={styles.rankPosText}>{item.rank || index + 4}</Text>
                <Image source={getUserAvatar(item)} style={styles.rankRowAvatar} />
                <View style={styles.rankRowMid}>
                  <Text style={styles.rankRowName} numberOfLines={1}>{item.name}</Text>
                  <View style={styles.lvlPill}>
                    <Text style={styles.lvlPillText}>{item.level || 1}</Text>
                  </View>
                </View>
                <View style={styles.rankRowCoins}>
                  <MaterialCommunityIcons name="alpha-c-circle" size={15} color="#F59E0B" />
                  <Text style={styles.rankRowCoinsText}>{formatCompact(item.coinsSold)}</Text>
                </View>
              </View>
            )}
          />
        )}

        {/* Pinned Self Row */}
        {myRank ? (
          <View style={[styles.myRankPinned, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <Text style={styles.rankPosText}>{myRank.rank || '--'}</Text>
            <Image source={getUserAvatar(myRank)} style={styles.rankRowAvatar} />
            <View style={styles.rankRowMid}>
              <Text style={styles.rankRowName} numberOfLines={1}>{myRank.name}</Text>
              <View style={[styles.lvlPill, { backgroundColor: '#CBD5E1' }]}>
                <Text style={styles.lvlPillText}>{myRank.level || 1}</Text>
              </View>
            </View>
            <View style={styles.rankRowCoins}>
              <MaterialCommunityIcons name="alpha-c-circle" size={16} color="#F59E0B" />
              <Text style={styles.rankRowCoinsText}>{myRank.coinsSold > 0 ? formatCompact(myRank.coinsSold) : ''}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

// =====================================================================
// SCREENSHOT 9: DETAILS MODAL (SEARCH USER ID + ALL TYPE FILTER)
// =====================================================================
const DETAIL_TYPES = [
  { key: 'ALL', label: 'All Type' },
  { key: 'USER_RECHARGE', label: 'User Transfer' },
  { key: 'SELLER_TRANSFER', label: 'CoinSeller Transfer' },
  { key: 'BEANS_EXCHANGE', label: 'Beans Exchange' },
  { key: 'STOCK_PURCHASE', label: 'Stock Credit' },
  { key: 'ADMIN_ADJUSTMENT', label: 'Admin Adjustment' },
];

export function SellerDetailsModal({ visible, onClose }) {
  const insets = useSafeAreaInsets() || { top: 0, bottom: 0 };
  const [searchId, setSearchId] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);

  const fetchDetails = async (qId = searchId, qType = selectedType) => {
    try {
      setLoading(true);
      const res = await apiUtil.get('/coin-seller/details', {
        params: { userId: qId.trim() || undefined, type: qType },
        suppressGlobalError: true,
      });
      setItems(Array.isArray(res?.data?.data?.details) ? res.data.data.details : []);
    } catch (_) {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      fetchDetails(searchId, selectedType);
    }
  }, [visible, selectedType]);

  const currentTypeLabel = DETAIL_TYPES.find((t) => t.key === selectedType)?.label || 'All Type';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.fullScreenWhite, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topNav}>
          <TouchableOpacity onPress={onClose} style={styles.navIconBtn}>
            <Icon name="chevron-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>Details</Text>
          <View style={styles.navIconBtn} />
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          <View style={styles.detailsSearchBox}>
            <TextInput
              style={styles.detailsSearchInput}
              placeholder="Please input the user id"
              placeholderTextColor="#9CA3AF"
              value={searchId}
              onChangeText={setSearchId}
              returnKeyType="search"
              onSubmitEditing={() => fetchDetails(searchId, selectedType)}
            />
            <TouchableOpacity onPress={() => fetchDetails(searchId, selectedType)}>
              <Icon name="search-outline" size={20} color="#374151" />
            </TouchableOpacity>
          </View>

          <View style={{ marginTop: 12, position: 'relative', zIndex: 20 }}>
            <TouchableOpacity
              style={styles.typeFilterTrigger}
              onPress={() => setTypeMenuOpen((p) => !p)}
              activeOpacity={0.75}
            >
              <Text style={styles.typeFilterText}>{currentTypeLabel}</Text>
              <Icon name="caret-down" size={12} color="#374151" style={{ marginLeft: 4 }} />
            </TouchableOpacity>

            {typeMenuOpen ? (
              <View style={styles.typeDropdownMenu}>
                {DETAIL_TYPES.map((t) => (
                  <TouchableOpacity
                    key={t.key}
                    style={styles.typeDropdownOption}
                    onPress={() => {
                      setSelectedType(t.key);
                      setTypeMenuOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.typeDropdownText,
                        selectedType === t.key && { color: '#10C47C', fontWeight: '700' },
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#10C47C" />
          </View>
        ) : items.length === 0 ? (
          <View style={styles.detailsEmptyBox}>
            <View style={styles.peacockCircle}>
              <Text style={{ fontSize: 40 }}>🦚</Text>
            </View>
            <Text style={styles.detailsEmptyText}>No Details</Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item, idx) => String(item._id || item.transactionId || idx)}
            contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 24) }}
            renderItem={({ item }) => {
              const isCredit = ['STOCK_PURCHASE', 'BEANS_EXCHANGE', 'ADMIN_ADJUSTMENT'].includes(item.transactionType);
              const u = item.userObjectId || {};
              return (
                <View style={styles.detailCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.detailTitle}>
                      {item.transactionType === 'SELLER_TRANSFER'
                        ? `To CoinSeller #${item.userId || ''}`
                        : item.transactionType === 'BEANS_EXCHANGE'
                          ? 'Beans -> Offline Coins'
                          : item.transactionType === 'USER_RECHARGE'
                            ? `To User ${u?.name || `#${item.userId || ''}`}`
                            : item.transactionType}
                    </Text>
                    <Text style={styles.detailSub}>
                      ID: {item.transactionId} • {new Date(item.createdAt).toLocaleString()}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.detailAmount, { color: isCredit ? '#10B981' : '#EF4444' }]}>
                      {isCredit ? '+' : '-'}{Number(item.diamonds || 0).toLocaleString()}
                    </Text>
                    <Text style={styles.detailAfter}>Bal: {Number(item.balanceAfter || 0).toLocaleString()}</Text>
                  </View>
                </View>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

// =====================================================================
// SCREENSHOT 15: EDIT QUICK MESSAGES MODAL
// =====================================================================
export function EditQuickMessagesModal({ visible, onClose, initialText = '', onSaved }) {
  const insets = useSafeAreaInsets() || { top: 0, bottom: 0 };
  const [text, setText] = useState(initialText || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setText(initialText || '');
    }
  }, [visible, initialText]);

  const handleSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      AlertService.showError('Required', 'Please enter selling price quick message.');
      return;
    }
    try {
      setSaving(true);
      const res = await apiUtil.put('/coin-seller/profile', { quickMessages: trimmed });
      if (res?.data?.success) {
        onSaved && onSaved(trimmed);
        AlertService.showSuccess('Saved', 'Quick message updated!');
        onClose();
      }
    } catch (e) {
      AlertService.showError('Error', e?.response?.data?.message || 'Failed to update message');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.fullScreenWhite, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topNav}>
          <TouchableOpacity onPress={onClose} style={styles.navIconBtn}>
            <Icon name="chevron-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>Edit Quick Messages</Text>
          <TouchableOpacity onPress={handleSubmit} disabled={saving} style={styles.navSaveBtn}>
            {saving ? (
              <ActivityIndicator size="small" color="#10C47C" />
            ) : (
              <Text style={styles.navSaveText}>Submit</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={{ paddingHorizontal: 18, paddingTop: 14 }}>
          <Text style={styles.quickLabel}>
            <Text style={{ color: '#EF4444' }}>* </Text>Selling price of coins
          </Text>
          <View style={styles.quickInputCard}>
            <TextInput
              style={styles.quickInput}
              placeholder="Please enter"
              placeholderTextColor="#9CA3AF"
              multiline
              maxLength={100}
              value={text}
              onChangeText={setText}
              textAlignVertical="top"
            />
            <Text style={styles.charCount}>{text.length}/100</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// =====================================================================
// HELP & COMMISSION LEVEL INFO MODAL
// =====================================================================
export function CoinSellerInfoModal({ visible, onClose, title = 'Coin Seller Guide', lines = [] }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.infoOverlay}>
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>{title}</Text>
          <ScrollView style={{ maxHeight: 320 }}>
            {lines.map((line, idx) => (
              <View key={idx} style={styles.infoBulletRow}>
                <Text style={styles.infoBulletDot}>•</Text>
                <Text style={styles.infoBulletText}>{line}</Text>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity style={styles.infoOkBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.infoOkText}>Got it</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// =====================================================================
// VIDEO REFERENCE: COIN SELLER RULE MODAL (? Button Full Guide)
// =====================================================================
const RULE_TIERS = [
  {
    key: 'Beginner',
    title: 'Beginner',
    badge: null,
    headerBg: ['#DCFCE7', '#F0FDF4'],
    titleColor: '#059669',
    borderColor: '#D1FAE5',
    recharges: [
      { label: 'Recharge with USDT', rate: '9.5K' },
      { label: 'Recharge with Epay Wallet', rate: '9.5K' },
      { label: 'Recharge with USDT_BEP', rate: '9.5K' },
    ],
    exchangeRate: '9.5K',
    privilegeCount: 0,
    privileges: [
      { label: 'Seller Tag', value: 'None', isRow: true },
      { label: '-' },
      { label: '-' },
      { label: '-' },
      { label: '-' },
    ],
  },
  {
    key: 'Standard',
    title: 'Standard',
    badge: 'Seller',
    badgeColors: ['#FDE68A', '#F59E0B'],
    headerBg: ['#DBEAFE', '#EFF6FF'],
    titleColor: '#2563EB',
    borderColor: '#DBEAFE',
    recharges: [
      { label: 'Recharge with USDT', rate: '9.7K' },
      { label: 'Recharge with Epay Wallet', rate: '9.7K' },
      { label: 'Recharge with USDT_BEP', rate: '9.7K' },
    ],
    exchangeRate: '9.7K',
    privilegeCount: 4,
    privileges: [
      { label: 'Seller Tag', badge: 'Seller', badgeColors: ['#FDE68A', '#F59E0B'], isRow: true },
      { label: 'Number of assistants:3' },
      { label: 'Sell coins to other seller' },
      { label: 'Recharge page seller list' },
      { label: 'Recommend list' },
    ],
  },
  {
    key: 'Senior',
    title: 'Senior',
    badge: 'Senior Seller',
    badgeColors: ['#FDBA74', '#EA580C'],
    headerBg: ['#FFEDD5', '#FFF7ED'],
    titleColor: '#EA580C',
    borderColor: '#FED7AA',
    recharges: [
      { label: 'Recharge with USDT', rate: '10.0K' },
      { label: 'Recharge with Epay Wallet', rate: '9.9K' },
      { label: 'Recharge with USDT_BEP', rate: '10.0K' },
    ],
    exchangeRate: '10.0K',
    privilegeCount: 5,
    privileges: [
      { label: 'Seller Tag', badge: 'Senior Seller', badgeColors: ['#FDBA74', '#EA580C'], isRow: true },
      { label: 'Number of assistants:5' },
      { label: 'Sell coins to other seller' },
      { label: 'Recharge page seller list' },
      { label: 'Recommend list' },
      { label: 'Coin Selling List' },
    ],
  },
];

export function CoinSellerRuleModal({ visible, onClose }) {
  const insets = useSafeAreaInsets() || { top: 0, bottom: 0 };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.fullScreenWhite, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topNav}>
          <TouchableOpacity onPress={onClose} style={styles.navIconBtn}>
            <Icon name="chevron-back" size={24} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>Coin Seller Rule</Text>
          <View style={styles.navIconBtn} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 28) }}
        >
          {/* Section 1: Level Privileges */}
          <View style={styles.ruleSectionHeader}>
            <Text style={styles.ruleArrow}>▸</Text>
            <Text style={styles.ruleSectionTitle}>Level Privileges</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tierCardsScroll}
          >
            {RULE_TIERS.map((tier) => (
              <View key={tier.key} style={[styles.tierCard, { borderColor: tier.borderColor }]}>
                <LinearGradient colors={tier.headerBg} style={styles.tierCardHeader}>
                  <Text style={[styles.tierTitle, { color: tier.titleColor }]}>{tier.title}</Text>
                  {tier.badge ? (
                    <LinearGradient
                      colors={tier.badgeColors}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.tierCrownPill}
                    >
                      <Text style={styles.tierCrownText}>👑 {tier.badge}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={{ height: 18 }} />
                  )}
                </LinearGradient>

                <View style={styles.tierBodyPad}>
                  {tier.recharges.map((item) => (
                    <View key={item.label} style={styles.tierMetricBlock}>
                      <Text style={styles.tierMetricLabel}>{item.label}</Text>
                      <View style={styles.tierMetricValRow}>
                        <Text style={styles.tierMetricNum}>$1 = </Text>
                        <MaterialCommunityIcons name="alpha-c-circle" size={16} color="#F59E0B" />
                        <Text style={styles.tierMetricNum}> {item.rate}</Text>
                      </View>
                    </View>
                  ))}

                  <View style={styles.tierMetricBlock}>
                    <Text style={styles.tierMetricLabel}>Exchange</Text>
                    <View style={styles.tierMetricValRow}>
                      <Text style={styles.tierMetricNum}>🫘10K = </Text>
                      <MaterialCommunityIcons name="alpha-c-circle" size={16} color="#F59E0B" />
                      <Text style={styles.tierMetricNum}> {tier.exchangeRate}</Text>
                    </View>
                  </View>

                  <View style={styles.otherPrivHeader}>
                    <Text style={styles.otherPrivTitle}>Other Privilege({tier.privilegeCount})</Text>
                  </View>

                  <View style={styles.otherPrivList}>
                    {tier.privileges.map((priv, idx) => (
                      <View key={idx} style={styles.otherPrivRow}>
                        {priv.isRow ? (
                          <View style={styles.otherPrivTagRow}>
                            <Text style={styles.otherPrivTagLabel}>{priv.label}</Text>
                            {priv.badge ? (
                              <LinearGradient
                                colors={priv.badgeColors}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.otherPrivSmallPill}
                              >
                                <Text style={styles.otherPrivSmallPillText}>👑 {priv.badge}</Text>
                              </LinearGradient>
                            ) : (
                              <Text style={styles.otherPrivNone}>{priv.value}</Text>
                            )}
                          </View>
                        ) : (
                          <Text style={[styles.otherPrivItemText, priv.label === '-' && { color: '#9CA3AF' }]}>
                            {priv.label}
                          </Text>
                        )}
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>

          {/* Section 2: Level Requirements */}
          <View style={[styles.ruleSectionHeader, { marginTop: 18 }]}>
            <Text style={styles.ruleArrow}>▸</Text>
            <Text style={styles.ruleSectionTitle}>Level Requirements</Text>
          </View>
          <Text style={styles.reqSubtitle}>
            To become or upgrade to a coinseller, you need to meet one of the following two methods.
          </Text>

          <View style={styles.reqTable}>
            <View style={styles.reqTableHeader}>
              <Text style={[styles.reqHeadCell, { flex: 0.9 }]}>Seller Level</Text>
              <Text style={[styles.reqHeadCell, { flex: 1.5 }]}>
                Way1{'\n'}Inviter income in{'\n'}the past 30 days
              </Text>
              <View style={styles.orBadge}>
                <Text style={styles.orBadgeText}>OR</Text>
              </View>
              <Text style={[styles.reqHeadCell, { flex: 1.3 }]}>
                Way2{'\n'}Single recharge{'\n'}offline coins
              </Text>
            </View>

            {[
              { level: 'Beginner', crown: false, way1: '>0', way2: '$0' },
              { level: 'Standard', crown: true, way1: '>=5,000,000', way2: '$100' },
              { level: 'Senior', crown: true, way1: '>=10,000,000', way2: '$500' },
            ].map((row, idx) => (
              <View
                key={row.level}
                style={[styles.reqRow, idx % 2 === 1 && { backgroundColor: '#FAFDFB' }]}
              >
                <Text style={[styles.reqCellLevel, { flex: 0.9 }]}>{row.level}</Text>
                <View style={[styles.reqWay1Cell, { flex: 1.5 }]}>
                  {row.crown ? <Text style={{ marginRight: 4, fontSize: 12 }}>👑</Text> : null}
                  <MaterialCommunityIcons name="alpha-c-circle" size={14} color="#F59E0B" style={{ marginRight: 3 }} />
                  <Text style={styles.reqCellText}>{row.way1}</Text>
                </View>
                <Text style={[styles.reqCellText, { flex: 1.3, textAlign: 'center' }]}>{row.way2}</Text>
              </View>
            ))}
          </View>

          {/* Section 3: CoinSeller Rules */}
          <View style={[styles.ruleSectionHeader, { marginTop: 18 }]}>
            <Text style={styles.ruleArrow}>▸</Text>
            <Text style={styles.ruleSectionTitle}>CoinSeller Rules</Text>
          </View>

          <View style={styles.rulesMintBox}>
            {[
              'Attention: Coin sellers with no sales for 15 consecutive days will be downgraded to Beginner Coin Seller.',
              'After closing your Coin Seller account, the balance in your Offline Coins account can only be transferred to your own Coins account.',
              "Any violations will result in the termination of the coin seller's account.",
              'All rights are reserved by Yaro.',
            ].map((bullet, i) => (
              <View key={i} style={styles.ruleBulletRow}>
                <Text style={styles.ruleBulletDot}>•</Text>
                <Text style={styles.ruleBulletText}>{bullet}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullScreen: { flex: 1, backgroundColor: '#F3F6F5' },
  fullScreenWhite: { flex: 1, backgroundColor: '#FFFFFF' },
  topNav: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  navIconBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: 17, fontWeight: '700', color: '#111827' },
  navSaveBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  navSaveText: { fontSize: 15, fontWeight: '600', color: '#10C47C' },
  subtitleHint: { textAlign: 'center', fontSize: 12.5, color: '#6B7280', marginBottom: 14 },
  scrollPad: { paddingHorizontal: 16, paddingBottom: 30 },
  countrySelectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 10,
  },
  countryLeftRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flagBig: { fontSize: 28 },
  countryNameText: { fontSize: 15, fontWeight: '700', color: '#111827' },
  countrySubText: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  removeCircleBtn: { padding: 6 },
  addMoreCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMoreText: { fontSize: 15, fontWeight: '600', color: '#111827' },

  sheetOverlay: { flex: 1, justifyContent: 'flex-end' },
  sheetBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  countriesSheet: {
    height: '82%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: '#111827' },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 20,
    paddingHorizontal: 14,
    height: 40,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#111827', paddingVertical: 0 },
  alphaHeader: { fontSize: 12, fontWeight: '700', color: '#6B7280', marginTop: 10, marginBottom: 4 },
  countryPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  flagMedium: { fontSize: 22, marginRight: 12 },
  countryPickerName: { flex: 1, fontSize: 15, color: '#111827', fontWeight: '500' },
  alphaSideBar: { justifyContent: 'center', alignItems: 'center', width: 18, paddingVertical: 4 },
  alphaSideBtn: { paddingVertical: 1 },
  alphaSideText: { fontSize: 9.5, fontWeight: '600', color: '#6B7280' },

  salesPriceHeading: { fontSize: 14.5, fontWeight: '600', color: '#1F2937', marginBottom: 14 },
  priceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  priceAddBox: {
    width: 108,
    height: 108,
    borderRadius: 12,
    backgroundColor: '#EDF9F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceImgBox: { width: 108, height: 108, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  priceImgThumb: { width: '100%', height: '100%' },
  priceImgRemove: { position: 'absolute', top: 4, right: 4, backgroundColor: '#FFF', borderRadius: 12 },
  greenBigBtn: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  greenBigBtnText: { fontSize: 15.5, fontWeight: '700', color: '#FFFFFF' },

  fieldTitle: { fontSize: 14, fontWeight: '700', color: '#111827', marginBottom: 10 },
  whatsappInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  dialPickerBtn: { flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
  dialCodeText: { fontSize: 14.5, fontWeight: '600', color: '#111827' },
  whatsappPhoneInput: { flex: 1, fontSize: 14.5, color: '#111827', paddingVertical: 0 },
  dialDropdown: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    elevation: 4,
  },
  dialOption: { paddingVertical: 11, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F3F4F6' },
  dialOptionText: { fontSize: 14, color: '#111827' },

  rankScreen: { flex: 1, backgroundColor: '#FFFDF7' },
  rankHeaderBg: { paddingBottom: 4 },
  rankFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 4,
  },
  rankCountryBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  rankCountryText: { fontSize: 14.5, fontWeight: '700', color: '#111827' },
  rankPeriodTabs: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 18,
    padding: 3,
  },
  rankPeriodBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 15 },
  rankPeriodBtnActive: { backgroundColor: '#FFFFFF' },
  rankPeriodText: { fontSize: 12.5, fontWeight: '600', color: '#6B7280' },
  rankPeriodTextActive: { color: '#111827', fontWeight: '700' },
  rankCountryMenu: {
    marginHorizontal: 16,
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 4,
    elevation: 5,
  },
  rankCountryMenuItem: { paddingVertical: 8, paddingHorizontal: 12 },
  rankCountryMenuText: { fontSize: 13.5, color: '#111827' },
  countdownRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 14 },
  countdownText: { fontSize: 12.5, color: '#4B5563', fontWeight: '600' },
  podiumRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 14 },
  podiumCol: { flex: 1, alignItems: 'center' },
  podiumAvatarWrap: { position: 'relative', marginBottom: -14, zIndex: 2 },
  podiumAvatar: { width: 58, height: 58, borderRadius: 29, borderWidth: 2.5, backgroundColor: '#E5E7EB' },
  podiumAvatarPlaceholder: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, backgroundColor: '#F3F4F6', marginBottom: -14 },
  podiumMedal: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  podiumMedalText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },
  podiumPedestal: {
    width: '96%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    paddingTop: 22,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FEF3C7',
  },
  podiumNameRow: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' },
  podiumName: { fontSize: 12, fontWeight: '700', color: '#111827', maxWidth: 64 },
  lvlPill: { backgroundColor: '#A855F7', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1 },
  lvlPillText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  podiumCoinRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  podiumCoinText: { fontSize: 12.5, fontWeight: '700', color: '#111827' },
  rankListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  rankPosText: { width: 28, fontSize: 14, fontWeight: '700', color: '#111827' },
  rankRowAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E5E7EB', marginRight: 10 },
  rankRowMid: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rankRowName: { fontSize: 14, fontWeight: '700', color: '#111827', maxWidth: 140 },
  rankRowCoins: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rankRowCoinsText: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  myRankPinned: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    elevation: 6,
  },

  detailsSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 20,
    paddingHorizontal: 16,
    height: 40,
  },
  detailsSearchInput: { flex: 1, fontSize: 13.5, color: '#111827', paddingVertical: 0 },
  typeFilterTrigger: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, alignSelf: 'flex-start' },
  typeFilterText: { fontSize: 13.5, fontWeight: '600', color: '#111827' },
  typeDropdownMenu: {
    position: 'absolute',
    top: 32,
    left: 0,
    width: 190,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 4,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  typeDropdownOption: { paddingHorizontal: 14, paddingVertical: 10 },
  typeDropdownText: { fontSize: 13.5, color: '#111827' },
  detailsEmptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 },
  peacockCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#FEF9C3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  detailsEmptyText: { fontSize: 13.5, color: '#9CA3AF', fontWeight: '500' },
  detailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  detailTitle: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  detailSub: { fontSize: 11.5, color: '#6B7280', marginTop: 3 },
  detailAmount: { fontSize: 14.5, fontWeight: '800' },
  detailAfter: { fontSize: 11, color: '#6B7280', marginTop: 2 },

  quickLabel: { fontSize: 13.5, fontWeight: '600', color: '#374151', marginBottom: 10 },
  quickInputCard: {
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    padding: 14,
    minHeight: 150,
    justifyContent: 'space-between',
  },
  quickInput: { fontSize: 14, color: '#111827', minHeight: 100 },
  charCount: { textAlign: 'right', fontSize: 12, color: '#9CA3AF' },

  infoOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  infoCard: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20 },
  infoTitle: { fontSize: 16.5, fontWeight: '800', color: '#111827', marginBottom: 12 },
  infoBulletRow: { flexDirection: 'row', marginBottom: 8 },
  infoBulletDot: { fontSize: 14, color: '#10C47C', marginRight: 8, fontWeight: '800' },
  infoBulletText: { flex: 1, fontSize: 13, color: '#4B5563', lineHeight: 19 },
  infoOkBtn: {
    marginTop: 14,
    backgroundColor: '#10C47C',
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoOkText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },

  // CoinSeller Rule Modal Styles
  ruleSectionHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 10 },
  ruleArrow: { fontSize: 14, color: '#111827', marginRight: 6 },
  ruleSectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  tierCardsScroll: { paddingHorizontal: 16, gap: 10, paddingBottom: 4 },
  tierCard: {
    width: 210,
    borderRadius: 16,
    borderWidth: 1.2,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  tierCardHeader: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12 },
  tierTitle: { fontSize: 20, fontWeight: '900', marginBottom: 4 },
  tierCrownPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  tierCrownText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  tierBodyPad: { paddingHorizontal: 12, paddingVertical: 10 },
  tierMetricBlock: { marginBottom: 12 },
  tierMetricLabel: { fontSize: 12, color: '#4B5563', marginBottom: 2 },
  tierMetricValRow: { flexDirection: 'row', alignItems: 'center' },
  tierMetricNum: { fontSize: 15.5, fontWeight: '800', color: '#111827' },
  otherPrivHeader: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  otherPrivTitle: { fontSize: 12.5, fontWeight: '700', color: '#111827' },
  otherPrivList: { gap: 6 },
  otherPrivRow: { paddingVertical: 3 },
  otherPrivTagRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  otherPrivTagLabel: { fontSize: 12.5, fontWeight: '600', color: '#111827' },
  otherPrivNone: { fontSize: 12.5, color: '#6B7280' },
  otherPrivSmallPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 },
  otherPrivSmallPillText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  otherPrivItemText: { fontSize: 12.5, fontWeight: '600', color: '#111827' },

  reqSubtitle: { fontSize: 12.5, color: '#4B5563', paddingHorizontal: 16, marginBottom: 10, lineHeight: 18 },
  reqTable: {
    marginHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  reqTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF6F2',
    paddingVertical: 10,
    paddingHorizontal: 10,
    position: 'relative',
  },
  reqHeadCell: { fontSize: 11, fontWeight: '700', color: '#4B5563', textAlign: 'center' },
  orBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2,
  },
  orBadgeText: { fontSize: 9.5, fontWeight: '800', color: '#374151' },
  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F3F4F6',
  },
  reqCellLevel: { fontSize: 13, fontWeight: '700', color: '#111827', textAlign: 'center' },
  reqWay1Cell: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  reqCellText: { fontSize: 12.5, fontWeight: '600', color: '#111827' },

  rulesMintBox: {
    marginHorizontal: 16,
    backgroundColor: '#F2FAF6',
    borderRadius: 14,
    padding: 14,
  },
  ruleBulletRow: { flexDirection: 'row', marginBottom: 8 },
  ruleBulletDot: { fontSize: 14, color: '#4B5563', marginRight: 8, lineHeight: 19 },
  ruleBulletText: { flex: 1, fontSize: 12.5, color: '#4B5563', lineHeight: 19 },
});
