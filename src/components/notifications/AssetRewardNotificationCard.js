import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Icon from 'react-native-vector-icons/Ionicons';
import SvgaView from '../SvgaView';
import { resolveMediaUrl } from '../../utils/assetUrl';

const CATEGORY_META_LIST = [
  {
    keys: ['frame', 'frames', 'avatar frame', 'avatar frames'],
    tab: 'Frame',
    label: 'Frame',
    color: '#7C3AED',
    bg: '#F3E8FF',
    icon: 'image-frame',
  },
  {
    keys: ['badge', 'badges', 'medal', 'medals'],
    tab: 'Badge',
    label: 'Badge',
    color: '#D97706',
    bg: '#FEF3C7',
    icon: 'medal',
  },
  {
    keys: ['tag', 'tags', 'name effect', 'name effects', 'entry tag'],
    tab: 'Tag',
    label: 'Tag',
    color: '#DB2777',
    bg: '#FCE7F3',
    icon: 'tag-outline',
  },
  {
    keys: ['theme', 'themes', 'room theme', 'room themes', 'room card', 'room cards'],
    tab: 'Theme',
    label: 'Room Theme',
    color: '#4F46E5',
    bg: '#E0E7FF',
    icon: 'palette',
  },
  {
    keys: ['entry', 'entry effect', 'entry effects'],
    tab: 'Entry',
    label: 'Entry Effect',
    color: '#0284C7',
    bg: '#E0F2FE',
    icon: 'star-shooting',
  },
  {
    keys: ['entrance', 'ride', 'rides', 'profile entry'],
    tab: 'Entrance',
    label: 'Entrance',
    color: '#0D9488',
    bg: '#CCFBF1',
    icon: 'car-sports',
  },
  {
    keys: ['vehicle', 'vehicles', 'car', 'cars'],
    tab: 'Vehicle',
    label: 'Vehicle',
    color: '#DC2626',
    bg: '#FEE2E2',
    icon: 'car-convertible',
  },
  {
    keys: ['chat bubble', 'chat bubbles', 'bubble', 'bubbles'],
    tab: 'Chat Bubble',
    label: 'Chat Bubble',
    color: '#059669',
    bg: '#D1FAE5',
    icon: 'chat-processing',
  },
  {
    keys: ['mic wave', 'mic waves', 'micwave'],
    tab: 'Mic Wave',
    label: 'Mic Wave',
    color: '#0891B2',
    bg: '#CFFAFE',
    icon: 'waveform',
  },
  {
    keys: ['tassel', 'tassels'],
    tab: 'Tassel',
    label: 'Tassel',
    color: '#C026D3',
    bg: '#FAE8FF',
    icon: 'ribbon',
  },
  {
    keys: ['profile border', 'profile borders', 'profile card', 'profile cards', 'border'],
    tab: 'Profile Border',
    label: 'Profile Border',
    color: '#6D28D9',
    bg: '#EDE9FE',
    icon: 'card-account-details-outline',
  },
  {
    keys: ['vip', 'svip'],
    tab: 'VIP',
    label: 'VIP',
    color: '#B45309',
    bg: '#FEF3C7',
    icon: 'crown',
  },
  {
    keys: ['king of kings', 'kok'],
    tab: 'King of Kings',
    label: 'King of Kings',
    color: '#EA580C',
    bg: '#FFEDD5',
    icon: 'chess-king',
  },
  {
    keys: ['unique id', 'custom id', 'vip id'],
    tab: 'Unique ID',
    label: 'Unique ID',
    color: '#2563EB',
    bg: '#DBEAFE',
    icon: 'identifier',
  },
  {
    keys: ['seat skin', 'seat skins', 'seat'],
    tab: 'Seat Skin',
    label: 'Seat Skin',
    color: '#7C3AED',
    bg: '#F3E8FF',
    icon: 'seat',
  },
];

export function getAssetCategoryMeta(rawCategory = '') {
  const lower = String(rawCategory || '').trim().toLowerCase();
  if (!lower) {
    return {
      tab: 'All',
      label: 'Asset',
      color: '#4F46E5',
      bg: '#EEF2FF',
      icon: 'gift-outline',
    };
  }
  const exact = CATEGORY_META_LIST.find((m) => m.keys.includes(lower));
  if (exact) return exact;
  const partial = CATEGORY_META_LIST.find((m) =>
    m.keys.some((k) => lower.includes(k) || k.includes(lower))
  );
  if (partial) return partial;
  return {
    tab: String(rawCategory).trim(),
    label: String(rawCategory).trim(),
    color: '#4F46E5',
    bg: '#EEF2FF',
    icon: 'gift-outline',
  };
}

export function extractGrantedAssets(data) {
  if (!data || typeof data !== 'object') return [];

  if (Array.isArray(data.grantedAssets) && data.grantedAssets.length > 0) {
    return data.grantedAssets
      .filter((a) => a && typeof a === 'object')
      .map((a, idx) => ({
        key: String(a.assetId || a.uniqueId || a.name || idx),
        assetId: String(a.assetId || ''),
        uniqueId: String(a.uniqueId || ''),
        name: String(a.name || 'Reward Asset'),
        category: String(a.category || data.category || 'Asset'),
        imageUrl: String(a.imageUrl || a.assetImage || ''),
        animationUrl: String(a.animationUrl || ''),
        durationDays: Number(a.durationDays ?? data.durationDays ?? 0),
        autoEquip: Boolean(a.autoEquip ?? data.autoEquip),
      }));
  }

  // Fallback for single-asset or legacy notifications
  const isAssetNotif =
    data.action === 'MyItems' ||
    data.screen === 'MyItems' ||
    Boolean(data.assetName) ||
    Boolean(data.assetId) ||
    Boolean(data.uniqueId);

  if (!isAssetNotif) return [];

  return [
    {
      key: String(data.assetId || data.uniqueId || data.assetName || '0'),
      assetId: String(data.assetId || ''),
      uniqueId: String(data.uniqueId || ''),
      name: String(data.assetName || 'New Asset Reward'),
      category: String(data.category || 'Asset'),
      imageUrl: String(data.assetImage || data.imageUrl || ''),
      animationUrl: String(data.animationUrl || ''),
      durationDays: Number(data.durationDays || 0),
      autoEquip: Boolean(data.autoEquip),
    },
  ];
}

export function isAssetGrantNotification(data) {
  if (!data || typeof data !== 'object') return false;
  if (Array.isArray(data.grantedAssets) && data.grantedAssets.length > 0) return true;
  if (data.action === 'MyItems' || data.screen === 'MyItems') return true;
  if (data.assetName || data.assetId) return true;
  return false;
}

const normalizeUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^(?:https?:\/\/|file:\/\/|content:\/\/|data:|asset:\/\/)/i.test(trimmed)) return trimmed;
  return resolveMediaUrl(trimmed) || '';
};

const formatDurationLabel = (days) => {
  const n = Number(days);
  if (!Number.isFinite(n) || n <= 0) return 'Permanent';
  if (n === 1) return '1 Day';
  return `${n} Days`;
};

export default function AssetRewardNotificationCard({ data, navigation }) {
  const assets = extractGrantedAssets(data);
  if (assets.length === 0) return null;

  const handleViewAsset = (asset, meta) => {
    if (!navigation?.navigate) return;
    navigation.navigate('MyItems', {
      selectedCategory: meta.tab,
      assetId: asset.assetId || asset.uniqueId || asset.name,
    });
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <MaterialCommunityIcons name="gift" size={14} color="#7C3AED" />
          <Text style={styles.headerLabel}>
            {assets.length > 1 ? `Received Assets (${assets.length})` : 'Received Asset'}
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => {
            const firstMeta = getAssetCategoryMeta(assets[0].category);
            handleViewAsset(assets[0], firstMeta);
          }}
        >
          <Text style={styles.myItemsLink}>Open My Items →</Text>
        </TouchableOpacity>
      </View>

      {assets.map((asset, idx) => {
        const meta = getAssetCategoryMeta(asset.category);
        const animUri = normalizeUrl(asset.animationUrl);
        const imgUri = normalizeUrl(asset.imageUrl);
        const isSvga = /\.svga(?:[?#]|$)/i.test(animUri) || /\.svga(?:[?#]|$)/i.test(imgUri);
        const svgaSource = /\.svga(?:[?#]|$)/i.test(animUri) ? animUri : imgUri;
        const previewImage = imgUri && !/\.svga(?:[?#]|$)/i.test(imgUri) ? imgUri : '';

        return (
          <TouchableOpacity
            key={`${asset.key}-${idx}`}
            activeOpacity={0.82}
            style={[styles.assetRow, idx > 0 && styles.assetRowSpaced]}
            onPress={() => handleViewAsset(asset, meta)}
          >
            {/* Visual Preview Thumbnail */}
            <View style={styles.thumbBox}>
              {isSvga && svgaSource ? (
                <SvgaView
                  source={svgaSource}
                  fallbackImage={previewImage || undefined}
                  loops={0}
                  autoPlay={true}
                  resizeMode="contain"
                  muteBuiltInAudio={true}
                  style={styles.thumbMedia}
                />
              ) : previewImage ? (
                <Image
                  source={{ uri: previewImage }}
                  style={styles.thumbMedia}
                  resizeMode="contain"
                />
              ) : (
                <MaterialCommunityIcons name={meta.icon} size={24} color={meta.color} />
              )}
              {isSvga ? (
                <View style={styles.svgaMiniTag}>
                  <Text style={styles.svgaMiniTagText}>SVGA</Text>
                </View>
              ) : null}
            </View>

            {/* Name + Category Badge + Validity + Active Pill */}
            <View style={styles.infoCol}>
              <Text style={styles.assetName} numberOfLines={1}>
                {asset.name}
              </Text>
              <View style={styles.badgesRow}>
                <View style={[styles.catPill, { backgroundColor: meta.bg }]}>
                  <MaterialCommunityIcons name={meta.icon} size={11} color={meta.color} />
                  <Text style={[styles.catPillText, { color: meta.color }]} numberOfLines={1}>
                    {meta.label}
                  </Text>
                </View>

                <View style={styles.durationPill}>
                  <Text style={styles.durationPillText}>
                    {formatDurationLabel(asset.durationDays)}
                  </Text>
                </View>

                {asset.autoEquip ? (
                  <View style={styles.activePill}>
                    <Icon name="checkmark-circle" size={11} color="#059669" />
                    <Text style={styles.activePillText}>Active</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* View CTA */}
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.viewBtn}
              onPress={() => handleViewAsset(asset, meta)}
            >
              <Text style={styles.viewBtnText}>View</Text>
              <Icon name="chevron-forward" size={13} color="#FFFFFF" />
            </TouchableOpacity>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4C1D95',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  myItemsLink: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6366F1',
  },
  assetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
    gap: 10,
  },
  assetRowSpaced: {
    marginTop: 7,
  },
  thumbBox: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  thumbMedia: {
    width: 44,
    height: 44,
  },
  svgaMiniTag: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: 'rgba(124, 58, 237, 0.9)',
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 4,
  },
  svgaMiniTagText: {
    color: '#FFFFFF',
    fontSize: 7,
    fontWeight: '900',
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
  },
  assetName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  catPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  durationPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  durationPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
  },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#6366F1',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  viewBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
});
