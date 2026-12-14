import React, { useEffect, useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';

export const RELATION_META = {
  cp: {
    key: 'cp',
    label: 'CP',
    shortLabel: 'CP',
    emoji: '❤️',
    iconName: 'heart',
    colors: ['#EC4899', '#BE123C'],
    bridgeColors: ['#F472B6', '#EC4899', '#F43F5E'],
    borderColor: '#F472B6',
    giftHint: 'Send CP gifts to each other to level up!',
  },
  bestfriend: {
    key: 'bestfriend',
    label: 'Best Friend',
    shortLabel: 'BFF',
    emoji: '⭐',
    iconName: 'star-four-points',
    colors: ['#F59E0B', '#D97706'],
    bridgeColors: ['#FDE047', '#F59E0B', '#EA580C'],
    borderColor: '#FBBF24',
    giftHint: 'Send Best Friend gifts to each other to level up!',
  },
  brother_sister: {
    key: 'brother_sister',
    label: 'Brother / Sister',
    shortLabel: 'Bro/Sis',
    emoji: '🛡️',
    iconName: 'shield-crown',
    colors: ['#0EA5E9', '#2563EB'],
    bridgeColors: ['#38BDF8', '#0EA5E9', '#3B82F6'],
    borderColor: '#38BDF8',
    giftHint: 'Send Brother/Sister gifts to each other to level up!',
  },
};

export function getRelationMeta(type) {
  const clean = String(type || 'cp').toLowerCase().replace(/[\s/-]+/g, '_');
  if (clean === 'bestfriend' || clean === 'best_friend' || clean === 'bff') return RELATION_META.bestfriend;
  if (clean === 'brother_sister' || clean === 'brothersister' || clean === 'bro_sis') return RELATION_META.brother_sister;
  return RELATION_META.cp;
}

export function getUserIdSet(u) {
  const ids = new Set();
  if (!u) return ids;
  for (const val of [u._id, u.id, u.userId]) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      ids.add(String(val).trim());
    }
  }
  return ids;
}

export function bondMatchesPair(bond, userA, userB) {
  if (!bond || !userA || !userB) return false;
  const setA = getUserIdSet(userA);
  const setB = getUserIdSet(userB);
  if (setA.size === 0 || setB.size === 0) return false;

  const u1Ids = [bond.user1Id, bond.user1NumericId, bond.user1?._id, bond.user1?.userId]
    .filter(Boolean)
    .map(String);
  const u2Ids = [bond.user2Id, bond.user2NumericId, bond.user2?._id, bond.user2?.userId]
    .filter(Boolean)
    .map(String);

  const aIs1 = u1Ids.some((id) => setA.has(id));
  const bIs2 = u2Ids.some((id) => setB.has(id));
  const aIs2 = u2Ids.some((id) => setA.has(id));
  const bIs1 = u1Ids.some((id) => setB.has(id));
  return (aIs1 && bIs2) || (aIs2 && bIs1);
}

export function findSeatBond(userA, userB, roomBonds = []) {
  if (!Array.isArray(roomBonds) || roomBonds.length === 0) return null;
  // Prioritize CP > Best Friend > Brother/Sister if multiple exist
  const priority = { cp: 0, bestfriend: 1, brother_sister: 2 };
  const matches = roomBonds.filter((b) => bondMatchesPair(b, userA, userB));
  if (matches.length === 0) return null;
  matches.sort((a, b) => (priority[a.relationType] ?? 9) - (priority[b.relationType] ?? 9));
  return matches[0];
}

export function findUserRoomBond(seatUser, roomBonds = []) {
  if (!seatUser || !Array.isArray(roomBonds) || roomBonds.length === 0) return null;
  const uSet = getUserIdSet(seatUser);
  if (uSet.size === 0) return null;
  const priority = { cp: 0, bestfriend: 1, brother_sister: 2 };
  const matches = roomBonds.filter((b) => {
    const ids = [b.user1Id, b.user1NumericId, b.user2Id, b.user2NumericId].filter(Boolean).map(String);
    return ids.some((id) => uSet.has(id));
  });
  if (matches.length === 0) return null;
  matches.sort((a, b) => (priority[a.relationType] ?? 9) - (priority[b.relationType] ?? 9));
  return matches[0];
}

export function RelationshipJointCards({
  userId,
  selfUser,
  onPressCard,
  showEmptyCta = false,
  darkTheme = false,
}) {
  const [enabled, setEnabled] = useState(true);
  const [relationships, setRelationships] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    const cleanId = String(userId || selfUser?._id || selfUser?.userId || '').trim();
    if (!cleanId) return undefined;
    apiUtil
      .get(`/couple/user/${encodeURIComponent(cleanId)}`, { suppressGlobalError: true })
      .then((res) => {
        if (!alive) return;
        const payload = res?.data?.data || res?.data || {};
        setEnabled(payload.isCpEnabled !== false);
        setRelationships(Array.isArray(payload.relationships) ? payload.relationships : []);
        setLoaded(true);
      })
      .catch(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [userId, selfUser?._id, selfUser?.userId]);

  if (!loaded || !enabled) return null;
  if (relationships.length === 0 && !showEmptyCta) return null;

  return (
    <View style={[styles.container, darkTheme ? styles.containerDark : styles.containerLight]}>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <MaterialCommunityIcons name="heart-multiple" size={18} color="#EC4899" />
          <Text style={[styles.headerTitle, darkTheme && { color: '#FFFFFF' }]}>
            CP &amp; Relationships
          </Text>
        </View>
        {onPressCard ? (
          <TouchableOpacity onPress={() => onPressCard(null)} activeOpacity={0.75}>
            <Text style={styles.headerAction}>Manage ›</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {relationships.length === 0 ? (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => onPressCard?.(null)}
          style={[styles.emptyCard, darkTheme && styles.emptyCardDark]}
        >
          <Text style={styles.emptyEmoji}>❤️ ⭐ 🛡️</Text>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[styles.emptyTitle, darkTheme && { color: '#F8FAFC' }]}>
              Connect CP, Best Friend or Bro/Sis
            </Text>
            <Text style={styles.emptySub}>
              Show joint badges in voice rooms &amp; profile. Level up with relation gifts!
            </Text>
          </View>
        </TouchableOpacity>
      ) : (
        <View style={{ gap: 10 }}>
          {relationships.map((rel) => {
            const meta = getRelationMeta(rel.relationType);
            const leftUser = rel.selfUser || selfUser || rel.user1;
            const rightUser = rel.partner || rel.user2;
            const lvl = Number(rel.cpLevel || rel.level || 1);
            return (
              <TouchableOpacity
                key={rel._id}
                activeOpacity={0.88}
                onPress={() => onPressCard?.(rel)}
              >
                <LinearGradient
                  colors={meta.colors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.jointCard}
                >
                  {/* Left User */}
                  <View style={styles.userCol}>
                    <Image
                      source={getUserAvatar(leftUser)}
                      style={[styles.avatar, { borderColor: meta.borderColor }]}
                    />
                    <Text style={styles.userName} numberOfLines={1}>
                      {leftUser?.name || leftUser?.userName || 'User'}
                    </Text>
                  </View>

                  {/* Joint Bridge + Relation Icon + Level */}
                  <View style={styles.bridgeCol}>
                    <View style={styles.bridgeLineWrap}>
                      <View style={styles.bridgeLine} />
                      <View style={styles.centerIconCircle}>
                        <Text style={styles.centerEmoji}>{meta.emoji}</Text>
                      </View>
                      <View style={styles.bridgeLine} />
                    </View>
                    <View style={styles.levelBadge}>
                      <Text style={styles.levelBadgeText}>
                        {meta.shortLabel} • Lv.{lvl}
                      </Text>
                    </View>
                    <Text style={styles.daysText}>
                      {Number(rel.daysTogether || 1)}d • {Number(rel.intimacyScore || 0).toLocaleString()} EXP
                    </Text>
                  </View>

                  {/* Right Partner */}
                  <View style={styles.userCol}>
                    <Image
                      source={getUserAvatar(rightUser)}
                      style={[styles.avatar, { borderColor: meta.borderColor }]}
                    />
                    <Text style={styles.userName} numberOfLines={1}>
                      {rightUser?.name || rightUser?.userName || 'Partner'}
                    </Text>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
  },
  containerLight: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    elevation: 2,
  },
  containerDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(236, 72, 153, 0.28)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerAction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EC4899',
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF2F8',
    borderRadius: 14,
    padding: 12,
  },
  emptyCardDark: {
    backgroundColor: 'rgba(236, 72, 153, 0.12)',
  },
  emptyEmoji: {
    fontSize: 18,
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  emptySub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  jointCard: {
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userCol: {
    width: 72,
    alignItems: 'center',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    backgroundColor: '#1E293B',
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  bridgeCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  bridgeLineWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  bridgeLine: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: 1,
  },
  centerIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  centerEmoji: {
    fontSize: 14,
  },
  levelBadge: {
    marginTop: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  levelBadgeText: {
    color: '#FEF08A',
    fontSize: 10,
    fontWeight: '900',
  },
  daysText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 3,
  },
});
