import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Switch,
  Image,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getUserAvatar } from '../../utils/avatarUtil';

export default function LivePKMatchSheet({
  visible,
  onClose,
  hostUser,
  allowRandomPK = true,
  onToggleRandomPK,
  allowHostPK = true,
  onToggleHostPK,
  followedLiveRooms = [],
  loading = false,
  matchingRandom = false,
  onStartRandomBattle,
  onInviteHost,
  bottomPadding = 16,
}) {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Close PK match sheet"
        />

        <View style={[styles.sheet, { paddingBottom: bottomPadding + 20 }]}>
          {/* 1. Allow Random PK Toggle Row */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Allow random pk invitation</Text>
              <Text style={styles.toggleSubtitle}>
                You'll receive PK invitation from strangers
              </Text>
            </View>
            <Switch
              value={allowRandomPK}
              onValueChange={onToggleRandomPK}
              trackColor={{ false: '#3F3A52', true: '#FF2D75' }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* 2. Random Battle Gradient Card */}
          <LinearGradient
            colors={['#B8A9FF', '#C4B5FD', '#A78BFA']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.randomCard}
          >
            <View style={styles.randomAvatarsRow}>
              <View style={styles.avatarRing}>
                <Image
                  source={getUserAvatar(hostUser)}
                  style={styles.hostAvatar}
                />
              </View>

              <View style={styles.pkEmblemWrap}>
                <LinearGradient
                  colors={['#FF2D75', '#7C3AED', '#0EA5E9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.pkEmblemCircle}
                >
                  <Text style={styles.pkEmblemText}>PK</Text>
                </LinearGradient>
              </View>

              <View style={styles.questionCircle}>
                {matchingRandom ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.questionText}>?</Text>
                )}
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={matchingRandom}
              onPress={onStartRandomBattle}
              style={styles.randomBattleBtn}
            >
              <LinearGradient
                colors={['#FF2D75', '#FF4D8D']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.randomBattleGradient}
              >
                <Text style={styles.randomBattleText}>
                  {matchingRandom ? 'Matching...' : 'Random Battle'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </LinearGradient>

          {/* 3. Allow Host PK Toggle Row */}
          <View style={[styles.toggleRow, { marginTop: 18 }]}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Allow host pk invitation</Text>
              <Text style={styles.toggleSubtitle}>
                Only friends followed back will be shown below
              </Text>
            </View>
            <Switch
              value={allowHostPK}
              onValueChange={onToggleHostPK}
              trackColor={{ false: '#3F3A52', true: '#FF2D75' }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* 4. Followed Live Hosts List */}
          <View style={styles.listContainer}>
            {loading ? (
              <View style={styles.emptyWrap}>
                <ActivityIndicator color="#FF2D75" size="small" />
                <Text style={styles.emptyText}>Loading followed live hosts...</Text>
              </View>
            ) : !followedLiveRooms.length ? (
              <View style={styles.emptyWrap}>
                <View style={styles.emptyBoxIcon}>
                  <MaterialCommunityIcons
                    name="package-variant"
                    size={54}
                    color="#64748B"
                  />
                </View>
                <Text style={styles.emptyText}>
                  No request, need to follow each other
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.followedScroll}
                showsVerticalScrollIndicator={false}
              >
                {followedLiveRooms.map(item => {
                  const h = item.host || {};
                  return (
                    <View key={String(item._id)} style={styles.hostRow}>
                      <View style={styles.hostRowAvatarWrap}>
                        <Image
                          source={getUserAvatar(h)}
                          style={styles.hostRowAvatar}
                        />
                        <View style={styles.liveDot} />
                      </View>
                      <View style={styles.hostRowInfo}>
                        <Text style={styles.hostRowName} numberOfLines={1}>
                          {h.name || item.title || 'Live Host'}
                        </Text>
                        <Text style={styles.hostRowSub} numberOfLines={1}>
                          LIVE · {item.viewerCount || 0} watching
                        </Text>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => onInviteHost?.(item)}
                        style={styles.inviteBtn}
                      >
                        <LinearGradient
                          colors={['#FF2D75', '#A855F7']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.inviteGradient}
                        >
                          <Text style={styles.inviteText}>Invite</Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#241B2F',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 20,
    minHeight: 460,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  toggleTextCol: {
    flex: 1,
    paddingRight: 12,
  },
  toggleTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  toggleSubtitle: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 2,
  },
  randomCard: {
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  randomAvatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  avatarRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    backgroundColor: '#1E1B4B',
  },
  hostAvatar: {
    width: '100%',
    height: '100%',
  },
  pkEmblemWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pkEmblemCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    elevation: 6,
    shadowColor: '#FF2D75',
    shadowOpacity: 0.65,
    shadowRadius: 10,
  },
  pkEmblemText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 1,
  },
  questionCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#2B2D3E',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  questionText: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
  },
  randomBattleBtn: {
    width: '62%',
    borderRadius: 24,
    overflow: 'hidden',
    elevation: 5,
    shadowColor: '#FF2D75',
    shadowOpacity: 0.45,
    shadowRadius: 8,
  },
  randomBattleGradient: {
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  randomBattleText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  listContainer: {
    minHeight: 170,
    maxHeight: 240,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
  },
  emptyBoxIcon: {
    marginBottom: 10,
    opacity: 0.75,
  },
  emptyText: {
    color: '#8B859A',
    fontSize: 13,
    textAlign: 'center',
  },
  followedScroll: {
    maxHeight: 220,
  },
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    padding: 10,
    marginBottom: 10,
  },
  hostRowAvatarWrap: {
    position: 'relative',
    marginRight: 10,
  },
  hostRowAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FF2D75',
  },
  liveDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#241B2F',
  },
  hostRowInfo: {
    flex: 1,
    paddingRight: 8,
  },
  hostRowName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  hostRowSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  inviteBtn: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  inviteGradient: {
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  inviteText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});
