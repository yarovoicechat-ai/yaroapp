import React, { useState, useEffect, useCallback } from 'react';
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
  Alert,
  Dimensions,
  Linking,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import EventBannerSlider from './EventBannerSlider';

const PRESET_BANNERS = [
  { label: 'Singing 🎤', url: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&q=80' },
  { label: 'Party 🎉', url: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=600&q=80' },
  { label: 'Romantic CP ❤️', url: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?w=600&q=80' },
  { label: 'Championship 🏆', url: 'https://images.unsplash.com/photo-1511193311914-0346f16efe90?w=600&q=80' },
];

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
    }
  }, [visible, roomId]);

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await apiUtil.get(`/room-events/room/${roomId}`, { suppressGlobalError: true });
      if (res.data?.success && res.data.data?.events) {
        setEvents(res.data.data.events);
      }
    } catch (err) {
      console.warn("Failed to fetch room events:", err?.message);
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
        setEvents(prev =>
          prev.map(ev =>
            ev._id === eventId
              ? { ...ev, isSubscribed, subscribersCount }
              : ev
          )
        );
        AlertService.showSuccess(
          isSubscribed ? "Subscribed!" : "Unsubscribed",
          isSubscribed
            ? "You will receive a notification reminder when this event starts."
            : "Reminder cancelled."
        );
      }
    } catch (err) {
      AlertService.showError("Error", err?.response?.data?.message || "Failed to update subscription");
    } finally {
      setSubscribingId(null);
    }
  };

  const handleCreateEvent = async () => {
    if (!eventName.trim()) {
      AlertService.showError("Required", "Please enter an Event Name.");
      return;
    }

    try {
      setSubmitting(true);
      // Calculate startAt from input or default 2 hours from now
      const startAtDate = new Date(Date.now() + 2 * 3600000);

      const res = await apiUtil.post('/room-events', {
        roomId,
        title: eventName.trim(),
        description: eventDesc.trim() || `Exciting voice party event in room: ${channelName || 'our party room'}! Join and celebrate with us.`,
        imageUrl: eventImage,
        startAt: startAtDate.toISOString(),
      });

      if (res.data?.success) {
        AlertService.showSuccess("Event Created!", "Your room event has been scheduled. Users can now subscribe!");
        setShowCreateForm(false);
        setEventName('');
        setEventDesc('');
        fetchEvents();
      } else {
        AlertService.showError("Failed", res.data?.message || "Could not create event.");
      }
    } catch (err) {
      AlertService.showError("Error", err?.response?.data?.message || err?.message || "Failed to create event.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 20, marginRight: 8 }}>🎪</Text>
              <Text style={styles.headerTitle}>Room Events</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Icon name="close" size={22} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {/* Create Form vs List */}
          {showCreateForm ? (
            <ScrollView contentContainerStyle={styles.formScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.formHeaderRow}>
                <Text style={styles.formSectionTitle}>Create New Event</Text>
                <TouchableOpacity onPress={() => setShowCreateForm(false)}>
                  <Text style={styles.cancelFormText}>Cancel</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Event Name *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Saturday Night Singing Idol"
                  placeholderTextColor="#94A3B8"
                  value={eventName}
                  onChangeText={setEventName}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Event Timing</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Today 8:00 PM / Tonight"
                  placeholderTextColor="#94A3B8"
                  value={eventTime}
                  onChangeText={setEventTime}
                />
              </View>

              {/* Event Image Theme Selector */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Select Event Banner Theme</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.themeRow}>
                  {PRESET_BANNERS.map((theme, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.themeItem,
                        eventImage === theme.url && styles.themeItemActive
                      ]}
                      onPress={() => setEventImage(theme.url)}
                    >
                      <Image source={{ uri: theme.url }} style={styles.themeImage} />
                      <Text style={[styles.themeLabel, eventImage === theme.url && { color: '#F59E0B', fontWeight: 'bold' }]}>
                        {theme.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Description (Optional)</Text>
                <TextInput
                  style={[styles.textInput, { height: 70, textAlignVertical: 'top', paddingTop: 10 }]}
                  placeholder="Tell users what will happen in this event..."
                  placeholderTextColor="#94A3B8"
                  value={eventDesc}
                  onChangeText={setEventDesc}
                  multiline
                />
              </View>

              <TouchableOpacity
                style={[styles.createSubmitBtn, (!eventName.trim() || submitting) && { opacity: 0.6 }]}
                onPress={handleCreateEvent}
                disabled={!eventName.trim() || submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.createSubmitText}>Publish Event & Notify</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={styles.listScroll} showsVerticalScrollIndicator={false}>
              {/* Official Management Panel Sliding Event Banners */}
              <EventBannerSlider
                variant="banner"
                cardWidth={Dimensions.get('window').width - 32}
                onPressEvent={(ev) => {
                  if (ev?.actionUrl && (ev.actionUrl.startsWith('http://') || ev.actionUrl.startsWith('https://'))) {
                    Linking.openURL(ev.actionUrl).catch(() => {});
                  } else if (ev?.title) {
                    AlertService.showSuccess(ev.title, ev.description || 'Official Event is Live!');
                  }
                }}
              />

              {/* Admin Create Event CTA */}
              {isOwnerOrAdmin && (
                <TouchableOpacity
                  style={styles.createBannerBtn}
                  onPress={() => setShowCreateForm(true)}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#F59E0B', '#D97706']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.createBannerGradient}
                  >
                    <MaterialCommunityIcons name="calendar-plus" size={20} color="#000" style={{ marginRight: 8 }} />
                    <Text style={styles.createBannerText}>+ Create Room Event (Admin & Owner)</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}

              {loading ? (
                <ActivityIndicator size="large" color="#F59E0B" style={{ marginVertical: 40 }} />
              ) : events.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <MaterialCommunityIcons name="calendar-blank" size={54} color="#64748B" />
                  <Text style={styles.emptyTitle}>No Events Scheduled</Text>
                  <Text style={styles.emptySub}>
                    {isOwnerOrAdmin
                      ? 'As room owner/admin, you can create exciting events and invite listeners!'
                      : 'Stay tuned! The host will schedule events soon.'}
                  </Text>
                  {isOwnerOrAdmin && (
                    <TouchableOpacity
                      style={styles.emptyCreateBtn}
                      onPress={() => setShowCreateForm(true)}
                    >
                      <Text style={styles.emptyCreateBtnText}>Create Event</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                events.map((ev, idx) => (
                  <View key={ev._id || idx} style={styles.eventCard}>
                    <Image
                      source={{ uri: ev.imageUrl || PRESET_BANNERS[0].url }}
                      style={styles.eventBannerImage}
                    />

                    <View style={styles.eventCardBody}>
                      <View style={styles.eventTagRow}>
                        <View style={styles.eventLiveTag}>
                          <Text style={styles.eventLiveTagText}>Upcoming</Text>
                        </View>
                        <Text style={styles.eventTimeText}>
                          🕒 {new Date(ev.startAt).toLocaleString('en-IN', {
                            weekday: 'short',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true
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
                          <MaterialCommunityIcons name="account-multiple-check" size={16} color="#94A3B8" />
                          <Text style={styles.subscriberCountText}>
                            {(ev.subscribersCount || 0).toLocaleString()} Subscribed
                          </Text>
                        </View>

                        {/* CRUCIAL REQUIREMENT: event subscribe option dena hai */}
                        <TouchableOpacity
                          style={[
                            styles.subscribeBtn,
                            ev.isSubscribed && styles.subscribedBtn
                          ]}
                          onPress={() => handleToggleSubscribe(ev._id)}
                          disabled={subscribingId === ev._id}
                        >
                          {subscribingId === ev._id ? (
                            <ActivityIndicator size="small" color="#FFF" />
                          ) : (
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <Icon
                                name={ev.isSubscribed ? "checkmark-circle" : "notifications"}
                                size={14}
                                color="#FFF"
                                style={{ marginRight: 4 }}
                              />
                              <Text style={styles.subscribeBtnText}>
                                {ev.isSubscribed ? "Subscribed" : "Subscribe"}
                              </Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#111827',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    minHeight: '55%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1F2937',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
  },
  closeBtn: {
    padding: 4,
  },
  listScroll: {
    padding: 16,
  },
  formScroll: {
    padding: 16,
  },
  createBannerBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 16,
  },
  createBannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  createBannerText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#000',
  },
  eventCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#374151',
  },
  eventBannerImage: {
    width: '100%',
    height: 100,
    backgroundColor: '#374151',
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
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  eventLiveTagText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#F59E0B',
  },
  eventTimeText: {
    fontSize: 11,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  eventTitleText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 4,
  },
  eventDescText: {
    fontSize: 12,
    color: '#94A3B8',
    lineHeight: 17,
    marginBottom: 12,
  },
  eventFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  subscriberCountWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subscriberCountText: {
    fontSize: 12,
    color: '#94A3B8',
    marginLeft: 4,
  },
  subscribeBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  subscribedBtn: {
    backgroundColor: '#059669',
  },
  subscribeBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFF',
  },
  formHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  formSectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },
  cancelFormText: {
    fontSize: 13,
    color: '#94A3B8',
    fontWeight: '600',
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBD5E1',
    marginBottom: 6,
  },
  textInput: {
    height: 46,
    backgroundColor: '#1F2937',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#FFF',
  },
  themeRow: {
    flexDirection: 'row',
  },
  themeItem: {
    width: 80,
    marginRight: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#374151',
    overflow: 'hidden',
    alignItems: 'center',
  },
  themeItemActive: {
    borderColor: '#F59E0B',
  },
  themeImage: {
    width: '100%',
    height: 50,
  },
  themeLabel: {
    fontSize: 10,
    color: '#CBD5E1',
    paddingVertical: 4,
  },
  createSubmitBtn: {
    height: 48,
    backgroundColor: '#F59E0B',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  createSubmitText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#000',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 240,
  },
  emptyCreateBtn: {
    marginTop: 16,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
  },
  emptyCreateBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#000',
  },
});
