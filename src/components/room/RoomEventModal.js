import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect, Path, Ellipse, Circle } from 'react-native-svg';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';

const PRESET_BANNERS = [
  { label: 'Singing 🎤', url: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&q=80' },
  { label: 'Party 🎉', url: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=600&q=80' },
  { label: 'Romantic CP ❤️', url: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?w=600&q=80' },
  { label: 'Championship 🏆', url: 'https://images.unsplash.com/photo-1511193311914-0346f16efe90?w=600&q=80' },
];

function EmptyEventIllustration() {
  return (
    <Svg width={190} height={140} viewBox="0 0 190 140">
      <Defs>
        <SvgGradient id="cubeFront" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#D8C9FF" />
          <Stop offset="100%" stopColor="#9B7CFF" />
        </SvgGradient>
        <SvgGradient id="cubeTop" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#EFE9FF" />
          <Stop offset="100%" stopColor="#CBB6FF" />
        </SvgGradient>
        <SvgGradient id="moundGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#EDE8FF" stopOpacity="0.95" />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.1" />
        </SvgGradient>
        <SvgGradient id="leafGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#E1D6FF" />
          <Stop offset="100%" stopColor="#B8A2FF" />
        </SvgGradient>
      </Defs>

      {/* Soft lavender mound */}
      <Ellipse cx="95" cy="112" rx="74" ry="20" fill="url(#moundGrad)" />
      {/* Cube drop shadow */}
      <Ellipse cx="95" cy="108" rx="34" ry="6" fill="#C4B5FD" opacity="0.45" />

      {/* Decorative floating leaf accents */}
      <Path d="M138 106 C135 86 144 68 153 60 C158 74 152 94 143 108 Z" fill="url(#leafGrad)" opacity="0.8" />
      <Path d="M144 107 C148 92 158 82 166 78 C164 90 156 102 146 109 Z" fill="#D5C6FF" opacity="0.7" />
      <Path d="M40 94 C44 88 50 86 52 91 C48 95 43 97 40 94 Z" fill="#D8CCFF" opacity="0.85" />
      <Path d="M136 42 C140 36 145 36 144 42 C141 46 136 46 136 42 Z" fill="#DDD3FF" opacity="0.8" />

      {/* Cube Top Face */}
      <Path d="M62 40 L74 30 L116 30 L128 40 Z" fill="url(#cubeTop)" />
      {/* Cube Front Face */}
      <Rect x="62" y="39" width="66" height="62" rx="10" fill="url(#cubeFront)" />
      {/* Cute white eyes */}
      <Rect x="81" y="57" width="6.5" height="12" rx="3.25" fill="#FFFFFF" />
      <Rect x="103" y="57" width="6.5" height="12" rx="3.25" fill="#FFFFFF" />
      {/* Cute sad mouth */}
      <Path
        d="M84 84 Q95 74 106 84"
        stroke="#FFFFFF"
        strokeWidth="4.2"
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx="130" cy="48" r="2.2" fill="#EDE9FE" opacity="0.7" />
    </Svg>
  );
}

export default function RoomEventModal({
  visible,
  onClose,
  roomId,
  channelName,
  isOwnerOrAdmin,
}) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Form states
  const [eventName, setEventName] = useState('');
  const [eventTime, setEventTime] = useState('Today 8:00 PM');
  const [eventImage, setEventImage] = useState(PRESET_BANNERS[0].url);
  const [eventDesc, setEventDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribingId, setSubscribingId] = useState(null);

  useEffect(() => {
    if (visible && roomId) {
      fetchEvents();
    } else if (visible) {
      setLoading(false);
    }
  }, [visible, roomId]);

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await apiUtil.get(`/room-events/room/${roomId}`, { suppressGlobalError: true });
      if (res.data?.success && Array.isArray(res.data.data?.events)) {
        setEvents(res.data.data.events);
      } else {
        setEvents([]);
      }
    } catch (err) {
      console.warn('Failed to fetch room events:', err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSubscribe = async (eventId) => {
    try {
      setSubscribingId(eventId);
      const res = await apiUtil.post(`/room-events/${eventId}/subscribe`);
      if (res.data?.success) {
        const { isSubscribed, subscribersCount } = res.data.data;
        setEvents((prev) =>
          prev.map((ev) =>
            ev._id === eventId
              ? { ...ev, isSubscribed, subscribersCount }
              : ev
          )
        );
        AlertService.showSuccess(
          isSubscribed ? 'Subscribed!' : 'Unsubscribed',
          isSubscribed
            ? 'You will receive a notification reminder when this event starts.'
            : 'Reminder cancelled.'
        );
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Failed to update subscription');
    } finally {
      setSubscribingId(null);
    }
  };

  const handleCreateEvent = async () => {
    if (!eventName.trim()) {
      AlertService.showError('Required', 'Please enter an Event Name.');
      return;
    }

    try {
      setSubmitting(true);
      const startAtDate = new Date(Date.now() + 2 * 3600000);

      const res = await apiUtil.post('/room-events', {
        roomId,
        title: eventName.trim(),
        description:
          eventDesc.trim() ||
          `Exciting voice party event in room: ${channelName || 'our party room'}! Join and celebrate with us.`,
        imageUrl: eventImage,
        startAt: startAtDate.toISOString(),
      });

      if (res.data?.success) {
        AlertService.showSuccess('Event Created!', 'Your room event has been scheduled. Users can now subscribe!');
        setShowCreateForm(false);
        setEventName('');
        setEventDesc('');
        fetchEvents();
      } else {
        AlertService.showError('Failed', res.data?.message || 'Could not create event.');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || err?.message || 'Failed to create event.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setShowCreateForm(false);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <TouchableOpacity style={styles.backdropTouch} activeOpacity={1} onPress={handleClose} />

        <View style={styles.modalContainer}>
          {/* Header: ONLY "Event" centered with purple underline & left X close */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={showCreateForm ? () => setShowCreateForm(false) : handleClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name={showCreateForm ? 'chevron-back' : 'close'} size={24} color="#9CA3AF" />
            </TouchableOpacity>

            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Event</Text>
              <View style={styles.headerUnderline} />
            </View>

            <View style={styles.headerRightSpacer} />
          </View>

          {/* Create Event Form */}
          {showCreateForm ? (
            <ScrollView contentContainerStyle={styles.formScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Event Name *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Saturday Night Singing Idol"
                  placeholderTextColor="#9CA3AF"
                  value={eventName}
                  onChangeText={setEventName}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Event Timing</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Today 8:00 PM / Tonight"
                  placeholderTextColor="#9CA3AF"
                  value={eventTime}
                  onChangeText={setEventTime}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Select Event Banner Theme</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.themeRow}>
                  {PRESET_BANNERS.map((theme, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.themeItem,
                        eventImage === theme.url && styles.themeItemActive,
                      ]}
                      onPress={() => setEventImage(theme.url)}
                    >
                      <Image source={{ uri: theme.url }} style={styles.themeImage} />
                      <Text
                        style={[
                          styles.themeLabel,
                          eventImage === theme.url && { color: '#7C3AED', fontWeight: '700' },
                        ]}
                      >
                        {theme.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Description (Optional)</Text>
                <TextInput
                  style={[styles.textInput, { height: 84, textAlignVertical: 'top', paddingTop: 12 }]}
                  placeholder="Tell users what will happen in this event..."
                  placeholderTextColor="#9CA3AF"
                  value={eventDesc}
                  onChangeText={setEventDesc}
                  multiline
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryPillWrap, (!eventName.trim() || submitting) && { opacity: 0.6 }]}
                onPress={handleCreateEvent}
                disabled={!eventName.trim() || submitting}
                activeOpacity={0.88}
              >
                <LinearGradient
                  colors={['#7C3AED', '#6D28D9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryPillBtn}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.primaryPillText}>Create my event</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </ScrollView>
          ) : loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color="#7C3AED" />
            </View>
          ) : events.length === 0 ? (
            /* Exact Screenshot Empty State */
            <View style={styles.emptyState}>
              <View style={styles.emptyVisualGroup}>
                <EmptyEventIllustration />
                <Text style={styles.emptyLabel}>No content here</Text>
              </View>

              {isOwnerOrAdmin ? (
                <TouchableOpacity
                  style={styles.emptyActionWrap}
                  activeOpacity={0.88}
                  onPress={() => setShowCreateForm(true)}
                >
                  <LinearGradient
                    colors={['#7C3AED', '#6D28D9']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryPillBtn}
                  >
                    <Text style={styles.primaryPillText}>Create my event</Text>
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              <ScrollView contentContainerStyle={styles.listScroll} showsVerticalScrollIndicator={false}>
                {events.map((ev, idx) => (
                  <View key={ev._id || idx} style={styles.eventCard}>
                    <Image
                      source={{ uri: ev.imageUrl || PRESET_BANNERS[0].url }}
                      style={styles.eventBannerImage}
                    />

                    <View style={styles.eventCardBody}>
                      <View style={styles.eventTagRow}>
                        <View style={styles.eventLiveTag}>
                          <Text style={styles.eventLiveTagText}>
                            {ev.status === 'live' ? 'Live Now' : 'Upcoming'}
                          </Text>
                        </View>
                        <Text style={styles.eventTimeText}>
                          {new Date(ev.startAt).toLocaleString('en-IN', {
                            weekday: 'short',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })}
                        </Text>
                      </View>

                      <Text style={styles.eventTitleText}>{ev.title}</Text>
                      {Boolean(ev.description) && (
                        <Text style={styles.eventDescText} numberOfLines={2}>
                          {ev.description}
                        </Text>
                      )}

                      <View style={styles.eventFooterRow}>
                        <View style={styles.subscriberCountWrap}>
                          <MaterialCommunityIcons name="account-multiple-check" size={16} color="#6B7280" />
                          <Text style={styles.subscriberCountText}>
                            {(ev.subscribersCount || 0).toLocaleString()} Subscribed
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={[
                            styles.subscribeBtn,
                            ev.isSubscribed && styles.subscribedBtn,
                          ]}
                          onPress={() => handleToggleSubscribe(ev._id)}
                          disabled={subscribingId === ev._id}
                          activeOpacity={0.85}
                        >
                          {subscribingId === ev._id ? (
                            <ActivityIndicator size="small" color="#FFF" />
                          ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <Icon
                                name={ev.isSubscribed ? 'checkmark-circle' : 'notifications'}
                                size={14}
                                color="#FFF"
                                style={{ marginRight: 4 }}
                              />
                              <Text style={styles.subscribeBtnText}>
                                {ev.isSubscribed ? 'Subscribed' : 'Subscribe'}
                              </Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {isOwnerOrAdmin ? (
                <View style={styles.bottomCtaBar}>
                  <TouchableOpacity
                    style={styles.bottomCtaWrap}
                    activeOpacity={0.88}
                    onPress={() => setShowCreateForm(true)}
                  >
                    <LinearGradient
                      colors={['#7C3AED', '#6D28D9']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.primaryPillBtn}
                    >
                      <Text style={styles.primaryPillText}>Create my event</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    flex: 1,
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    height: '86%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.1,
  },
  headerUnderline: {
    width: 24,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#7C3AED',
    marginTop: 5,
  },
  headerRightSpacer: {
    width: 36,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 56,
  },
  emptyVisualGroup: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyLabel: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '400',
    marginTop: 14,
  },
  emptyActionWrap: {
    width: '82%',
    marginTop: 72,
    borderRadius: 28,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  primaryPillWrap: {
    width: '100%',
    marginTop: 12,
    borderRadius: 28,
    overflow: 'hidden',
  },
  primaryPillBtn: {
    height: 50,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryPillText: {
    fontSize: 15.5,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  listScroll: {
    padding: 16,
    paddingBottom: 24,
  },
  bottomCtaBar: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    backgroundColor: '#FFFFFF',
  },
  bottomCtaWrap: {
    width: '100%',
    borderRadius: 28,
    overflow: 'hidden',
  },
  eventCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  eventBannerImage: {
    width: '100%',
    height: 112,
    backgroundColor: '#F3F4F6',
  },
  eventCardBody: {
    padding: 14,
  },
  eventTagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  eventLiveTag: {
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  eventLiveTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#7C3AED',
  },
  eventTimeText: {
    fontSize: 11.5,
    color: '#6B7280',
    fontWeight: '600',
  },
  eventTitleText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  eventDescText: {
    fontSize: 12.5,
    color: '#6B7280',
    lineHeight: 18,
    marginBottom: 12,
  },
  eventFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  subscriberCountWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subscriberCountText: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 5,
    fontWeight: '500',
  },
  subscribeBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
  },
  subscribedBtn: {
    backgroundColor: '#10B981',
  },
  subscribeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  formScroll: {
    padding: 18,
    paddingBottom: 32,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
  },
  textInput: {
    height: 46,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#111827',
  },
  themeRow: {
    flexDirection: 'row',
  },
  themeItem: {
    width: 86,
    marginRight: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
  },
  themeItemActive: {
    borderColor: '#7C3AED',
    backgroundColor: '#F5F3FF',
  },
  themeImage: {
    width: '100%',
    height: 52,
  },
  themeLabel: {
    fontSize: 10.5,
    color: '#4B5563',
    paddingVertical: 5,
  },
});
