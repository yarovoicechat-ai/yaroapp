import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Image,
  ImageBackground,
  ActivityIndicator,
  Linking,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import SvgaView from '../SvgaView';
import { resolveMediaUrl } from '../../utils/assetUrl';
import { usePublishedEvents } from './EventBannerSlider';

const REWARD_TYPE_META = {
  frame: { label: 'Frame', icon: 'image-frame', color: '#7C3AED', bg: '#F3E8FF' },
  tag: { label: 'Tag', icon: 'tag-outline', color: '#DB2777', bg: '#FCE7F3' },
  entry: { label: 'Entry', icon: 'star-shooting', color: '#0284C7', bg: '#E0F2FE' },
  badge: { label: 'Badge', icon: 'medal', color: '#D97706', bg: '#FEF3C7' },
  chat_bubble: { label: 'Bubble', icon: 'chat-processing', color: '#059669', bg: '#D1FAE5' },
  unique_id: { label: 'Unique ID', icon: 'card-account-details-star', color: '#4F46E5', bg: '#E0E7FF' },
  coins: { label: 'Coins', icon: 'diamond-stone', color: '#9333EA', bg: '#F3E8FF' },
};

const DEFAULT_BASIC_TASK_BG = require('../../assets/backgraund/party_bg.png');

export default function EventVolunteerModal({
  visible,
  onClose,
  onPressCreateEvent,
  isOwnerOrAdmin,
}) {
  const scrollRef = useRef(null);
  const { events: publishedBanners } = usePublishedEvents();

  const [activeTab, setActiveTab] = useState('basic'); // 'basic' | 'advance'
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState(null);
  const [basicTasks, setBasicTasks] = useState([]);
  const [advanceTasks, setAdvanceTasks] = useState([]);
  const [eventFee, setEventFee] = useState(50);
  const [visuals, setVisuals] = useState({ thumbImageUrl: '', heroBgImageUrl: '', basicTaskBgImageUrl: '' });
  const [previewReward, setPreviewReward] = useState(null);

  const loadVolunteerData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiUtil.get('/room-events/volunteer', { suppressGlobalError: true });
      const data = res?.data?.data || {};
      setBasicTasks(Array.isArray(data.basicTasks) ? data.basicTasks : []);
      setAdvanceTasks(Array.isArray(data.advanceTasks) ? data.advanceTasks : []);
      setEventFee(Number(data.eventCreateFee || 50));
      setVisuals({
        thumbImageUrl: resolveMediaUrl(data.visuals?.thumbImageUrl || ''),
        heroBgImageUrl: resolveMediaUrl(data.visuals?.heroBgImageUrl || ''),
        basicTaskBgImageUrl: resolveMediaUrl(data.visuals?.basicTaskBgImageUrl || ''),
      });
    } catch (err) {
      console.warn('Failed to load Event Volunteer:', err?.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      loadVolunteerData();
    }
  }, [visible, loadVolunteerData]);

  const handleClaimTask = async (task) => {
    if (!task?._id) return;
    try {
      setClaimingId(task._id);
      const res = await apiUtil.post(`/room-events/volunteer/${task._id}/claim`);
      if (res?.data?.success) {
        const msg = res.data.message || 'Rewards added to your account & My Items!';
        AlertService.showSuccess('🎉 Reward Claimed!', msg);
        await loadVolunteerData();
      } else {
        AlertService.showError('Cannot Claim', res?.data?.message || 'Task not yet completed.');
      }
    } catch (err) {
      AlertService.showError(
        'Cannot Claim',
        err?.response?.data?.message || err?.message || 'Only the Event Creator can claim completed tasks.'
      );
    } finally {
      setClaimingId(null);
    }
  };

  const handleGoAction = () => {
    if (!isOwnerOrAdmin) {
      AlertService.showInfo(
        'Owner / Admin Only',
        'Only a Room Owner or Room Admin can create an event (50 Coins). Join your own room to create events and earn volunteer rewards!'
      );
      return;
    }
    onClose();
    if (onPressCreateEvent) onPressCreateEvent();
  };

  const scrollToRules = () => {
    try {
      scrollRef.current?.scrollToEnd({ animated: true });
    } catch (_) {}
  };

  const tasks = activeTab === 'basic' ? basicTasks : advanceTasks;

  const renderRewardTile = (rw, idx) => {
    const meta = REWARD_TYPE_META[rw.rewardType] || REWARD_TYPE_META.frame;
    const rawPreview = resolveMediaUrl(rw.previewUrl || (rw.mediaFormat !== 'svga' ? rw.mediaUrl : ''));
    const rawMedia = resolveMediaUrl(rw.mediaUrl || '');
    const isSvga = rw.mediaFormat === 'svga' || /\.svga(?:[?#]|$)/i.test(rawMedia);
    const isPreviewable = rw.rewardType !== 'coins' && Boolean(rawPreview || rawMedia || rw.uniqueIdValue);

    const subLabel =
      rw.rewardType === 'coins'
        ? `+ ${Number(rw.quantity || 0).toLocaleString()}`
        : `${rw.durationDays > 0 ? `${rw.durationDays} Days` : 'Perm'} × ${rw.quantity || 1}`;

    return (
      <TouchableOpacity
        key={String(rw._id || idx)}
        style={styles.rewardTile}
        activeOpacity={isPreviewable ? 0.78 : 1}
        onPress={() => {
          if (isPreviewable) setPreviewReward({ ...rw, resolvedPreview: rawPreview, resolvedMedia: rawMedia, isSvga, meta });
        }}
      >
        <View style={[styles.rewardIconBox, { backgroundColor: rw.rewardType === 'coins' ? '#F3E8FF' : '#FFF7ED' }]}>
          {rw.rewardType === 'coins' ? (
            <MaterialCommunityIcons name="diamond-stone" size={30} color="#A855F7" />
          ) : rawPreview ? (
            <Image source={{ uri: rawPreview }} style={styles.rewardThumbImg} resizeMode="contain" />
          ) : (
            <MaterialCommunityIcons name={meta.icon} size={26} color={meta.color} />
          )}

          {isSvga || rw.rewardType === 'entry' ? (
            <View style={styles.previewMiniTag}>
              <Text style={styles.previewMiniTagText}>{isSvga ? 'SVGA' : 'Preview'}</Text>
            </View>
          ) : rw.rewardType === 'unique_id' && rw.uniqueIdValue ? (
            <View style={[styles.previewMiniTag, { backgroundColor: '#4F46E5' }]}>
              <Text style={styles.previewMiniTagText}>ID</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.rewardSubLabel} numberOfLines={1}>
          {subLabel}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={styles.sheet}>
          {/* Top Event Strip matching Screenshots 1 & 2 */}
          <View style={styles.topStrip}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.topStripScroll}>
              <View style={[styles.stripThumb, styles.stripThumbActive]}>
                {visuals.thumbImageUrl ? (
                  <ImageBackground
                    source={{ uri: visuals.thumbImageUrl }}
                    style={styles.stripThumbGrad}
                    resizeMode="cover"
                  >
                    <View style={styles.stripThumbScrim}>
                      <Text style={styles.stripThumbLabel} numberOfLines={2}>
                        Become the Event Volunteer
                      </Text>
                    </View>
                  </ImageBackground>
                ) : (
                  <LinearGradient colors={['#DC2626', '#F59E0B']} style={styles.stripThumbGrad}>
                    <Text style={styles.stripThumbLabel} numberOfLines={2}>
                      Become the Event Volunteer
                    </Text>
                  </LinearGradient>
                )}
              </View>

              {publishedBanners.map((b) => (
                <TouchableOpacity
                  key={b.id}
                  style={styles.stripThumb}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (b.actionUrl && b.actionUrl.startsWith('http')) {
                      Linking.openURL(b.actionUrl).catch(() => {});
                    }
                  }}
                >
                  {b.image ? (
                    <Image source={{ uri: b.image }} style={styles.stripThumbImg} resizeMode="cover" />
                  ) : (
                    <LinearGradient colors={['#7C3AED', '#EC4899']} style={styles.stripThumbGrad}>
                      <Text style={styles.stripThumbLabel} numberOfLines={2}>{b.title}</Text>
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity style={styles.closeXBtn} onPress={onClose} activeOpacity={0.8}>
              <Icon name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView ref={scrollRef} style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {/* Festive Hero Banner */}
            {visuals.heroBgImageUrl ? (
              <ImageBackground
                source={{ uri: visuals.heroBgImageUrl }}
                style={styles.heroBanner}
                resizeMode="cover"
              >
                <LinearGradient
                  colors={['rgba(127, 29, 29, 0.45)', 'rgba(190, 18, 60, 0.55)', 'rgba(234, 88, 12, 0.65)']}
                  style={StyleSheet.absoluteFillObject}
                />
                <TouchableOpacity style={styles.rulesPillBtn} onPress={scrollToRules} activeOpacity={0.85}>
                  <Text style={styles.rulesPillText}>Rules</Text>
                </TouchableOpacity>

                <Text style={styles.heroEmoji}>🎈🎉🎂🎉🎈</Text>
                <Text style={styles.heroTitleTop}>Become the</Text>
                <Text style={styles.heroTitleMain}>Event Volunteer</Text>
                <Text style={styles.heroSubtitle}>
                  Create Event ({eventFee} Coins) • Creator Exclusive Rewards
                </Text>

                {/* Tab Switcher matching Yellow/Cream Pills in Screenshots */}
                <View style={styles.tabRow}>
                  <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'basic' ? styles.tabPillActive : styles.tabPillInactive]}
                    onPress={() => setActiveTab('basic')}
                    activeOpacity={0.9}
                  >
                    <Text style={[styles.tabPillText, activeTab === 'basic' && styles.tabPillTextActive]}>
                      Basic Task
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'advance' ? styles.tabPillActive : styles.tabPillInactive]}
                    onPress={() => setActiveTab('advance')}
                    activeOpacity={0.9}
                  >
                    <Text style={[styles.tabPillText, activeTab === 'advance' && styles.tabPillTextActive]}>
                      Advance Task
                    </Text>
                  </TouchableOpacity>
                </View>
              </ImageBackground>
            ) : (
            <LinearGradient
              colors={['#7F1D1D', '#BE123C', '#EA580C', '#FDE68A']}
              locations={[0, 0.38, 0.72, 1]}
              style={styles.heroBanner}
            >
              <TouchableOpacity style={styles.rulesPillBtn} onPress={scrollToRules} activeOpacity={0.85}>
                <Text style={styles.rulesPillText}>Rules</Text>
              </TouchableOpacity>

              <Text style={styles.heroEmoji}>🎈🎉🎂🎉🎈</Text>
              <Text style={styles.heroTitleTop}>Become the</Text>
              <Text style={styles.heroTitleMain}>Event Volunteer</Text>
              <Text style={styles.heroSubtitle}>
                Create Event ({eventFee} Coins) • Creator Exclusive Rewards
              </Text>

              {/* Tab Switcher matching Yellow/Cream Pills in Screenshots */}
              <View style={styles.tabRow}>
                <TouchableOpacity
                  style={[styles.tabPill, activeTab === 'basic' ? styles.tabPillActive : styles.tabPillInactive]}
                  onPress={() => setActiveTab('basic')}
                  activeOpacity={0.9}
                >
                  <Text style={[styles.tabPillText, activeTab === 'basic' && styles.tabPillTextActive]}>
                    Basic Task
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.tabPill, activeTab === 'advance' ? styles.tabPillActive : styles.tabPillInactive]}
                  onPress={() => setActiveTab('advance')}
                  activeOpacity={0.9}
                >
                  <Text style={[styles.tabPillText, activeTab === 'advance' && styles.tabPillTextActive]}>
                    Advance Task
                  </Text>
                </TouchableOpacity>
              </View>
            </LinearGradient>
            )}

            {/* Warm Cream Tasks Container (with background image behind Basic Task) */}
            <ImageBackground
              source={
                activeTab === 'basic'
                  ? (visuals.basicTaskBgImageUrl ? { uri: visuals.basicTaskBgImageUrl } : DEFAULT_BASIC_TASK_BG)
                  : (visuals.basicTaskBgImageUrl ? { uri: visuals.basicTaskBgImageUrl } : undefined)
              }
              style={styles.tasksOuterContainer}
              imageStyle={styles.tasksBgImage}
              resizeMode="cover"
            >
              <View style={styles.tasksBgScrim}>
              {loading ? (
                <ActivityIndicator size="large" color="#D97706" style={{ marginVertical: 40 }} />
              ) : tasks.length === 0 ? (
                <View style={styles.emptyTasksBox}>
                  <Text style={styles.emptyTasksText}>No {activeTab} tasks active right now.</Text>
                </View>
              ) : (
                tasks.map((task) => {
                  const progressLabel = `${task.title}`;
                  const descWithProgress = `${task.description} (${task.progress || 0}/${task.requiredEvents || 1})`;

                  return (
                    <View key={task._id} style={styles.taskSection}>
                      {/* Ornamental Level Header */}
                      <View style={styles.levelHeaderRow}>
                        <View style={styles.levelLine} />
                        <Text style={styles.levelHeaderText}>{progressLabel}</Text>
                        <View style={styles.levelLine} />
                      </View>

                      <View style={styles.taskCard}>
                        <View style={styles.taskTopRow}>
                          <Text style={styles.taskDescText}>{descWithProgress}</Text>

                          {task.canClaim ? (
                            <TouchableOpacity
                              style={styles.claimBtn}
                              onPress={() => handleClaimTask(task)}
                              disabled={claimingId === task._id}
                              activeOpacity={0.85}
                            >
                              {claimingId === task._id ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                              ) : (
                                <Text style={styles.actionBtnText}>Claim</Text>
                              )}
                            </TouchableOpacity>
                          ) : task.isClaimed ? (
                            <View style={styles.claimedBtn}>
                              <Text style={styles.claimedBtnText}>Claimed</Text>
                            </View>
                          ) : (
                            <TouchableOpacity
                              style={styles.goBtn}
                              onPress={handleGoAction}
                              activeOpacity={0.85}
                            >
                              <Text style={styles.actionBtnText}>Go</Text>
                            </TouchableOpacity>
                          )}
                        </View>

                        {/* Rewards Grid */}
                        <View style={styles.rewardsGrid}>
                          {(task.rewards || []).map((rw, idx) => renderRewardTile(rw, idx))}
                        </View>
                      </View>
                    </View>
                  );
                })
              )}

              {/* Rules Footer Card matching Screenshots 1 & 2 */}
              <View style={styles.rulesCard}>
                <View style={styles.levelHeaderRow}>
                  <View style={styles.levelLine} />
                  <Text style={styles.levelHeaderText}>Rules</Text>
                  <View style={styles.levelLine} />
                </View>
                <Text style={styles.ruleBullet}>
                  • The basic task will refresh every natural week at 4 AM of Monday.
                </Text>
                <Text style={styles.ruleBullet}>
                  • The advance task will refresh immediately after you get the reward in the page.
                </Text>
                <Text style={styles.ruleBullet}>
                  • Only the Room Owner or Room Admin who creates the event receives the reward ({eventFee} Coins creation fee).
                </Text>
                <Text style={styles.ruleBullet}>
                  • After you finish the task, click the Claim button on this page to receive your rewards immediately.
                </Text>
                <Text style={styles.ruleBullet}>
                  • Tap any reward icon to preview Frame, Tag, Entry (SVGA/GIF/WebP/PNG), Badge, Chat Bubble or Unique ID.
                </Text>
              </View>
              </View>
            </ImageBackground>
          </ScrollView>
        </View>
      </View>

      {/* Live Reward Preview Modal (Supports SVGA, GIF, WebP, PNG & Unique ID!) */}
      <Modal
        visible={Boolean(previewReward)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewReward(null)}
      >
        <View style={styles.previewOverlay}>
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle} numberOfLines={1}>
                {previewReward?.name || 'Reward Preview'}
              </Text>
              <TouchableOpacity onPress={() => setPreviewReward(null)}>
                <Icon name="close" size={22} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <View style={styles.previewStage}>
              {previewReward?.isSvga && previewReward?.resolvedMedia ? (
                <SvgaView
                  source={previewReward.resolvedMedia}
                  style={styles.previewSvga}
                  loops={0}
                  autoPlay
                />
              ) : previewReward?.resolvedMedia || previewReward?.resolvedPreview ? (
                <Image
                  source={{ uri: previewReward.resolvedMedia || previewReward.resolvedPreview }}
                  style={styles.previewFullImage}
                  resizeMode="contain"
                />
              ) : (
                <MaterialCommunityIcons
                  name={previewReward?.meta?.icon || 'gift'}
                  size={64}
                  color={previewReward?.meta?.color || '#7C3AED'}
                />
              )}
            </View>

            <View style={styles.previewMetaRow}>
              <View style={[styles.previewTypePill, { backgroundColor: previewReward?.meta?.bg || '#F3E8FF' }]}>
                <Text style={[styles.previewTypeText, { color: previewReward?.meta?.color || '#7C3AED' }]}>
                  {previewReward?.meta?.label || previewReward?.rewardType}
                </Text>
              </View>
              {previewReward?.mediaFormat ? (
                <View style={styles.previewFormatPill}>
                  <Text style={styles.previewFormatText}>{String(previewReward.mediaFormat).toUpperCase()}</Text>
                </View>
              ) : null}
              <Text style={styles.previewDaysText}>
                {previewReward?.durationDays > 0
                  ? `${previewReward.durationDays} Days × ${previewReward.quantity || 1}`
                  : `Permanent × ${previewReward?.quantity || 1}`}
              </Text>
            </View>

            {previewReward?.rewardType === 'unique_id' && previewReward?.uniqueIdValue ? (
              <View style={styles.uniqueIdBox}>
                <Text style={styles.uniqueIdLabel}>Special Unique ID</Text>
                <Text style={styles.uniqueIdVal}>{previewReward.uniqueIdValue}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.previewCloseBtn}
              onPress={() => setPreviewReward(null)}
              activeOpacity={0.85}
            >
              <Text style={styles.previewCloseBtnText}>Close Preview</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 24, 0.7)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    height: '10%',
  },
  sheet: {
    height: '90%',
    backgroundColor: '#FFF8E7',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  topStrip: {
    backgroundColor: '#1E1136',
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  topStripScroll: {
    gap: 8,
    paddingRight: 12,
  },
  stripThumb: {
    width: 106,
    height: 46,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  stripThumbActive: {
    borderColor: '#FACC15',
    borderWidth: 2,
  },
  stripThumbGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  stripThumbScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  stripThumbImg: {
    width: '100%',
    height: '100%',
  },
  stripThumbLabel: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  closeXBtn: {
    position: 'absolute',
    right: 10,
    top: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flex: 1,
  },
  heroBanner: {
    paddingTop: 18,
    paddingBottom: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    position: 'relative',
  },
  rulesPillBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#D97706',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
  },
  rulesPillText: {
    color: '#78350F',
    fontSize: 11.5,
    fontWeight: '800',
  },
  heroEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  heroTitleTop: {
    color: '#FEF08A',
    fontSize: 22,
    fontWeight: '900',
    textShadowColor: '#881337',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 4,
  },
  heroTitleMain: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 0.3,
    textShadowColor: '#9D174D',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 5,
  },
  heroSubtitle: {
    color: '#FFFBEB',
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 14,
  },
  tabRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  tabPill: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  tabPillActive: {
    backgroundColor: '#FACC15',
    borderColor: '#B45309',
  },
  tabPillInactive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#E5C48B',
  },
  tabPillText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400E',
  },
  tabPillTextActive: {
    color: '#451A03',
    fontWeight: '800',
  },
  tasksOuterContainer: {
    minHeight: 380,
    backgroundColor: '#FFF8E7',
  },
  tasksBgImage: {
    opacity: 0.34,
  },
  tasksBgScrim: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 32,
    backgroundColor: 'rgba(255, 248, 231, 0.72)',
  },
  creatorStatsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 12,
    marginBottom: 14,
  },
  creatorStatsTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#78350F',
  },
  creatorStatsSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B45309',
    marginTop: 2,
  },
  quickCreateBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  quickCreateText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  emptyTasksBox: {
    padding: 30,
    alignItems: 'center',
  },
  emptyTasksText: {
    color: '#92400E',
    fontSize: 13,
  },
  taskSection: {
    marginBottom: 14,
  },
  levelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    gap: 8,
  },
  levelLine: {
    width: 24,
    height: 2,
    backgroundColor: '#F59E0B',
    borderRadius: 1,
  },
  levelHeaderText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#9A3412',
  },
  taskCard: {
    backgroundColor: '#FFF3DF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE0B5',
    padding: 12,
  },
  taskTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  taskDescText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#431407',
    lineHeight: 17,
  },
  goBtn: {
    backgroundColor: '#38BDF8',
    paddingHorizontal: 20,
    paddingVertical: 7,
    borderRadius: 16,
    minWidth: 72,
    alignItems: 'center',
  },
  claimBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 16,
    minWidth: 76,
    alignItems: 'center',
  },
  claimedBtn: {
    backgroundColor: '#D1D5DB',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    minWidth: 76,
    alignItems: 'center',
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  claimedBtnText: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '700',
  },
  rewardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rewardTile: {
    width: '23%',
    alignItems: 'center',
  },
  rewardIconBox: {
    width: 58,
    height: 58,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  rewardThumbImg: {
    width: 50,
    height: 50,
  },
  previewMiniTag: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingVertical: 1,
    alignItems: 'center',
  },
  previewMiniTagText: {
    color: '#FDE047',
    fontSize: 8.5,
    fontWeight: '800',
  },
  rewardSubLabel: {
    fontSize: 10,
    color: '#78350F',
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
  rulesCard: {
    backgroundColor: '#FFF3DF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE0B5',
    padding: 14,
    marginTop: 6,
  },
  ruleBullet: {
    fontSize: 11.5,
    color: '#78350F',
    lineHeight: 17,
    marginBottom: 5,
  },

  // Preview Modal
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  previewCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  previewTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    flex: 1,
    marginRight: 8,
  },
  previewStage: {
    height: 210,
    borderRadius: 16,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 14,
  },
  previewSvga: {
    width: '100%',
    height: '100%',
  },
  previewFullImage: {
    width: '90%',
    height: '90%',
  },
  previewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  previewTypePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  previewTypeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  previewFormatPill: {
    backgroundColor: '#111827',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  previewFormatText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  previewDaysText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  uniqueIdBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  uniqueIdLabel: {
    fontSize: 10.5,
    color: '#4F46E5',
    fontWeight: '600',
  },
  uniqueIdVal: {
    fontSize: 20,
    fontWeight: '900',
    color: '#312E81',
    letterSpacing: 1.5,
    marginTop: 2,
  },
  previewCloseBtn: {
    backgroundColor: '#7C3AED',
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCloseBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
