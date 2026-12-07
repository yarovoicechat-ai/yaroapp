import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  Dimensions,
  PanResponder,
  StatusBar,
  Alert,
  Animated,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, {
  Defs,
  LinearGradient as SvgGradient,
  Stop,
  Rect,
  Path,
  Ellipse,
  Circle,
} from 'react-native-svg';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { launchImageLibrary } from 'react-native-image-picker';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { uploadToCloudinary } from '../../utils/cloudinaryUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import YaroCoinIcon from '../YaroCoinIcon';
import { formatCompactBalance } from '../../utils/numberUtil';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CROP_BOX_WIDTH = SCREEN_WIDTH;
const CROP_BOX_HEIGHT = Math.round(SCREEN_WIDTH * 0.625); // 16:10 event cover ratio
const EVENT_COIN_FEE = 50;

const EVENT_TAGS = [
  'Talent show',
  'Voice Prank',
  'IPL Party 2026',
  '1v1 Charm PK',
  'Family king',
  'Legend Queen',
  'Birthday Party',
  "King's Order",
  'Game Party',
  'Blind date',
];

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const WHEEL_ITEM_H = 44;

const pad2 = (n) => String(n).padStart(2, '0');

const formatDayPrefix = (dateObj) => {
  const d = new Date(dateObj);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((target - today) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const formatDateTimeLabel = (dateObj) => {
  const d = new Date(dateObj);
  if (Number.isNaN(d.getTime())) return 'Today 00:00';
  return `${formatDayPrefix(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

const formatTimeRangeLabel = (startAt, endAt) => {
  const s = new Date(startAt);
  if (Number.isNaN(s.getTime())) return 'Today 00:00';
  const startStr = `${formatDayPrefix(s)} ${pad2(s.getHours())}:${pad2(s.getMinutes())}`;
  if (!endAt) return startStr;
  const e = new Date(endAt);
  if (Number.isNaN(e.getTime())) return startStr;
  return `${startStr}-${pad2(e.getHours())}:${pad2(e.getMinutes())}`;
};

const applyCloudinaryCrop = (secureUrl, cropMeta) => {
  if (!secureUrl || !cropMeta || !secureUrl.includes('/upload/')) return secureUrl;
  const { x, y, w, h } = cropMeta;
  if (!w || !h) return secureUrl;
  const transform = `c_crop,x_${Math.max(0, Math.round(x))},y_${Math.max(0, Math.round(y))},w_${Math.max(10, Math.round(w))},h_${Math.max(10, Math.round(h))}/c_fill,w_960,h_600,q_auto,f_auto`;
  return secureUrl.replace('/upload/', `/upload/${transform}/`);
};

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

      <Ellipse cx="95" cy="112" rx="74" ry="20" fill="url(#moundGrad)" />
      <Ellipse cx="95" cy="108" rx="34" ry="6" fill="#C4B5FD" opacity="0.45" />
      <Path d="M138 106 C135 86 144 68 153 60 C158 74 152 94 143 108 Z" fill="url(#leafGrad)" opacity="0.8" />
      <Path d="M144 107 C148 92 158 82 166 78 C164 90 156 102 146 109 Z" fill="#D5C6FF" opacity="0.7" />
      <Path d="M40 94 C44 88 50 86 52 91 C48 95 43 97 40 94 Z" fill="#D8CCFF" opacity="0.85" />
      <Path d="M136 42 C140 36 145 36 144 42 C141 46 136 46 136 42 Z" fill="#DDD3FF" opacity="0.8" />
      <Path d="M62 40 L74 30 L116 30 L128 40 Z" fill="url(#cubeTop)" />
      <Rect x="62" y="39" width="66" height="62" rx="10" fill="url(#cubeFront)" />
      <Rect x="81" y="57" width="6.5" height="12" rx="3.25" fill="#FFFFFF" />
      <Rect x="103" y="57" width="6.5" height="12" rx="3.25" fill="#FFFFFF" />
      <Path d="M84 84 Q95 74 106 84" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" fill="none" />
      <Circle cx="130" cy="48" r="2.2" fill="#EDE9FE" opacity="0.7" />
    </Svg>
  );
}

/**
 * Screenshot 5: Smooth 60fps Interactive Cover Cropper Modal
 * Uses stable refs + Animated values so 1-finger pan and 2-finger pinch-to-zoom never drop!
 */
function CoverImageCropperModal({ visible, asset, onCancel, onDone }) {
  const [scaleDisplay, setScaleDisplay] = useState(1);

  const imgW = asset?.width || 1000;
  const imgH = asset?.height || 1000;
  const imgAspect = imgW / Math.max(1, imgH);
  const cropAspect = CROP_BOX_WIDTH / CROP_BOX_HEIGHT;

  const baseDims = useMemo(() => {
    if (imgAspect > cropAspect) {
      const h = CROP_BOX_HEIGHT;
      const w = h * imgAspect;
      return { w, h };
    }
    const w = CROP_BOX_WIDTH;
    const h = w / imgAspect;
    return { w, h };
  }, [imgAspect, cropAspect]);

  const baseDimsRef = useRef(baseDims);
  baseDimsRef.current = baseDims;

  const panAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const offsetRef = useRef({ x: 0, y: 0 });
  const grantOffsetRef = useRef({ x: 0, y: 0 });
  const scaleRef = useRef(1);
  const pinchStartDistRef = useRef(0);
  const pinchStartScaleRef = useRef(1);

  const clampOffset = (nx, ny, s) => {
    const dims = baseDimsRef.current;
    const maxX = Math.max(0, (dims.w * s - CROP_BOX_WIDTH) / 2);
    const maxY = Math.max(0, (dims.h * s - CROP_BOX_HEIGHT) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const applyTransform = (x, y, s) => {
    const clamped = clampOffset(x, y, s);
    offsetRef.current = clamped;
    scaleRef.current = s;
    panAnim.setValue(clamped);
    scaleAnim.setValue(s);
  };

  useEffect(() => {
    if (visible) {
      pinchStartDistRef.current = 0;
      applyTransform(0, 0, 1);
      setScaleDisplay(1);
    }
  }, [visible, asset?.uri]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        grantOffsetRef.current = { ...offsetRef.current };
        const touches = evt.nativeEvent.touches || [];
        if (touches.length >= 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          pinchStartDistRef.current = Math.hypot(dx, dy);
          pinchStartScaleRef.current = scaleRef.current;
        } else {
          pinchStartDistRef.current = 0;
        }
      },
      onPanResponderMove: (evt, g) => {
        const touches = evt.nativeEvent.touches || [];
        if (touches.length >= 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          const dist = Math.hypot(dx, dy);
          if (!pinchStartDistRef.current) {
            pinchStartDistRef.current = dist;
            pinchStartScaleRef.current = scaleRef.current;
            return;
          }
          const rawScale = pinchStartScaleRef.current * (dist / Math.max(1, pinchStartDistRef.current));
          const nextScale = Math.max(1, Math.min(3, rawScale));
          applyTransform(offsetRef.current.x, offsetRef.current.y, nextScale);
          setScaleDisplay(nextScale);
          return;
        }

        if (pinchStartDistRef.current > 0) {
          // Switching back from 2 fingers to 1 finger
          pinchStartDistRef.current = 0;
          grantOffsetRef.current = { ...offsetRef.current };
          return;
        }

        const next = clampOffset(
          grantOffsetRef.current.x + g.dx,
          grantOffsetRef.current.y + g.dy,
          scaleRef.current
        );
        offsetRef.current = next;
        panAnim.setValue(next);
      },
      onPanResponderRelease: () => {
        pinchStartDistRef.current = 0;
        grantOffsetRef.current = { ...offsetRef.current };
      },
      onPanResponderTerminate: () => {
        pinchStartDistRef.current = 0;
        grantOffsetRef.current = { ...offsetRef.current };
      },
    })
  ).current;

  const adjustScale = (delta) => {
    const nextScale = Math.max(1, Math.min(3, Number((scaleRef.current + delta).toFixed(2))));
    applyTransform(offsetRef.current.x, offsetRef.current.y, nextScale);
    grantOffsetRef.current = { ...offsetRef.current };
    setScaleDisplay(nextScale);
  };

  const resetCrop = () => {
    applyTransform(0, 0, 1);
    grantOffsetRef.current = { x: 0, y: 0 };
    setScaleDisplay(1);
  };

  const handleConfirmCrop = () => {
    const s = scaleRef.current;
    const off = offsetRef.current;
    const dispW = baseDims.w * s;
    const dispH = baseDims.h * s;
    const cropLeftDisp = (dispW - CROP_BOX_WIDTH) / 2 - off.x;
    const cropTopDisp = (dispH - CROP_BOX_HEIGHT) / 2 - off.y;

    const ratioX = imgW / dispW;
    const ratioY = imgH / dispH;

    const cropMeta = {
      x: Math.max(0, cropLeftDisp * ratioX),
      y: Math.max(0, cropTopDisp * ratioY),
      w: Math.min(imgW, CROP_BOX_WIDTH * ratioX),
      h: Math.min(imgH, CROP_BOX_HEIGHT * ratioY),
      scale: s,
      offsetX: off.x,
      offsetY: off.y,
      baseW: baseDims.w,
      baseH: baseDims.h,
    };
    onDone(cropMeta);
  };

  if (!visible || !asset?.uri) return null;

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onCancel}>
      <View style={styles.cropScreen}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        {/* Top White Bar matching Screenshot 5 */}
        <View style={styles.cropHeader}>
          <TouchableOpacity onPress={onCancel} style={styles.cropBackCircle}>
            <Icon name="arrow-back" size={20} color="#374151" />
          </TouchableOpacity>
          <Text style={styles.cropHeaderHint}>Crop Event Cover</Text>
          <TouchableOpacity onPress={handleConfirmCrop} style={styles.cropDoneBtn} activeOpacity={0.85}>
            <Text style={styles.cropDoneText}>Done</Text>
          </TouchableOpacity>
        </View>

        {/* Gray Canvas + Interactive Cover Crop Window */}
        <View style={styles.cropWorkspace} {...panResponder.panHandlers}>
          <View style={styles.cropMaskTop} pointerEvents="none" />

          <View style={styles.cropWindowOuter} pointerEvents="none">
            <View style={styles.cropImageClip}>
              <Animated.Image
                source={{ uri: asset.uri }}
                style={{
                  width: baseDims.w,
                  height: baseDims.h,
                  transform: [
                    { translateX: panAnim.x },
                    { translateY: panAnim.y },
                    { scale: scaleAnim },
                  ],
                }}
                resizeMode="cover"
              />
            </View>
            {/* Subtle crop guide border + 4 white corner dots matching Screenshot 5 */}
            <View style={styles.cropGuideBorder} />
            <View style={[styles.cropCornerDot, { top: -6, left: 6 }]} />
            <View style={[styles.cropCornerDot, { top: -6, right: 6 }]} />
            <View style={[styles.cropCornerDot, { bottom: -6, left: 6 }]} />
            <View style={[styles.cropCornerDot, { bottom: -6, right: 6 }]} />
          </View>

          <View style={styles.cropMaskBottom}>
            <Text style={styles.cropDragTip}>Drag or pinch to adjust cover framing</Text>
            <View style={styles.cropZoomBar}>
              <TouchableOpacity
                style={styles.cropZoomBtn}
                onPress={() => adjustScale(-0.2)}
                activeOpacity={0.8}
              >
                <Icon name="remove" size={18} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity onPress={resetCrop} activeOpacity={0.7}>
                <Text style={styles.cropZoomLabel}>{Math.round(scaleDisplay * 100)}%</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cropZoomBtn}
                onPress={() => adjustScale(0.2)}
                activeOpacity={0.8}
              >
                <Icon name="add" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function WheelColumn({ items, selectedIndex, onSelectIndex, style }) {
  const scrollRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        scrollRef.current?.scrollTo({
          y: Math.max(0, selectedIndex) * WHEEL_ITEM_H,
          animated: false,
        });
      } catch (_) {}
    }, 35);
    return () => clearTimeout(timer);
  }, [selectedIndex]);

  const handleMomentumEnd = (e) => {
    const y = e?.nativeEvent?.contentOffset?.y || 0;
    const idx = Math.max(0, Math.min(items.length - 1, Math.round(y / WHEEL_ITEM_H)));
    if (idx !== selectedIndex) {
      onSelectIndex(idx);
    }
  };

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.wheelCol, style]}
      showsVerticalScrollIndicator={false}
      snapToInterval={WHEEL_ITEM_H}
      decelerationRate="fast"
      nestedScrollEnabled
      contentContainerStyle={{ paddingVertical: WHEEL_ITEM_H * 2 }}
      onMomentumScrollEnd={handleMomentumEnd}
      onScrollEndDrag={(e) => {
        const y = e?.nativeEvent?.contentOffset?.y || 0;
        const idx = Math.max(0, Math.min(items.length - 1, Math.round(y / WHEEL_ITEM_H)));
        onSelectIndex(idx);
      }}
    >
      {items.map((item, idx) => {
        const distance = Math.abs(idx - selectedIndex);
        return (
          <TouchableOpacity
            key={String(item.value ?? item.label ?? idx)}
            style={styles.wheelItem}
            activeOpacity={0.75}
            onPress={() => {
              onSelectIndex(idx);
              scrollRef.current?.scrollTo({ y: idx * WHEEL_ITEM_H, animated: true });
            }}
          >
            <Text
              style={[
                styles.wheelItemText,
                distance === 0 && styles.wheelItemTextSelected,
                distance === 1 && styles.wheelItemTextNear,
                distance >= 2 && styles.wheelItemTextFar,
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

/**
 * Screenshot 2: 3-Column Wheel Date & Time Picker Bottom Sheet for Step 3
 */
function DateTimePickerSheet({ visible, title, value, onCancel, onConfirm }) {
  const initialDate = value ? new Date(value) : new Date();
  const [dayOffset, setDayOffset] = useState(0);
  const [hour, setHour] = useState(initialDate.getHours());
  const [minuteIndex, setMinuteIndex] = useState(
    Math.min(MINUTES.length - 1, Math.round(initialDate.getMinutes() / 5))
  );

  const dayOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      return {
        value: i,
        label:
          i === 0
            ? 'Today'
            : i === 1
              ? 'Tomorrow'
              : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        date: d,
      };
    });
  }, [visible]);

  const hourOptions = useMemo(
    () => HOURS.map((h) => ({ value: h, label: pad2(h) })),
    []
  );

  const minuteOptions = useMemo(
    () => MINUTES.map((m) => ({ value: m, label: pad2(m) })),
    []
  );

  useEffect(() => {
    if (visible && value) {
      const d = new Date(value);
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const diff = Math.max(0, Math.min(13, Math.round((target - today) / 86400000)));
      setDayOffset(diff);
      setHour(d.getHours());
      const nearestMin = Math.floor(d.getMinutes() / 5) * 5;
      const idx = MINUTES.indexOf(nearestMin);
      setMinuteIndex(idx >= 0 ? idx : 0);
    }
  }, [visible, value]);

  if (!visible) return null;

  const confirmSelection = () => {
    const baseDay = dayOptions[dayOffset]?.date || new Date();
    const minVal = MINUTES[minuteIndex] ?? 0;
    const result = new Date(
      baseDay.getFullYear(),
      baseDay.getMonth(),
      baseDay.getDate(),
      hour,
      minVal,
      0,
      0
    );
    onConfirm(result);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.pickerOverlay}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onCancel} />
        <View style={styles.pickerSheet}>
          {/* Screenshot 2 Top Header: X | Title | Purple Done Pill */}
          <View style={styles.wheelHeader}>
            <TouchableOpacity onPress={onCancel} style={styles.wheelCloseBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="close" size={22} color="#9CA3AF" />
            </TouchableOpacity>
            <Text style={styles.wheelTitle}>{title}</Text>
            <TouchableOpacity onPress={confirmSelection} style={styles.wheelDoneBtn} activeOpacity={0.86}>
              <Text style={styles.wheelDoneText}>Done</Text>
            </TouchableOpacity>
          </View>

          {/* 3-Column Scroll Wheel with Centered Highlight Band */}
          <View style={styles.wheelBody}>
            <View style={styles.wheelHighlightBand} pointerEvents="none" />
            <WheelColumn
              items={dayOptions}
              selectedIndex={dayOffset}
              onSelectIndex={setDayOffset}
              style={{ flex: 1.45 }}
            />
            <WheelColumn
              items={hourOptions}
              selectedIndex={hour}
              onSelectIndex={setHour}
              style={{ flex: 0.7 }}
            />
            <WheelColumn
              items={minuteOptions}
              selectedIndex={minuteIndex}
              onSelectIndex={setMinuteIndex}
              style={{ flex: 0.7 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function RoomEventModal({
  visible,
  onClose,
  roomId,
  channelName,
  roomTitle,
  roomCoverImage,
  roomDisplayId,
  currentUser,
  isOwnerOrAdmin,
  initialMode = 'list',
  onShareEventRoom,
}) {
  // Navigation state inside modal: 'list' | 'create' | 'detail'
  const [viewMode, setViewMode] = useState('list');
  const [createStep, setCreateStep] = useState(1); // 1 | 2 | 3 | 4

  // Events list & selected detail event
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [subscribingId, setSubscribingId] = useState(null);

  // Step 1: Name & Description
  const [eventName, setEventName] = useState('');
  const [eventDesc, setEventDesc] = useState('');

  // Step 2: Room & Tag
  const defaultRoom = useMemo(
    () => ({
      _id: roomId,
      channelName: channelName || String(roomDisplayId || roomId || ''),
      title: roomTitle || channelName || 'My Voice Room',
      coverImage: roomCoverImage || '',
      displayId: String(roomDisplayId || channelName || roomId || '').replace(/^room_/, ''),
    }),
    [roomId, channelName, roomTitle, roomCoverImage, roomDisplayId]
  );
  const [selectedRoom, setSelectedRoom] = useState(defaultRoom);
  const [managedRooms, setManagedRooms] = useState([]);
  const [roomSelectorOpen, setRoomSelectorOpen] = useState(false);
  const [selectedTag, setSelectedTag] = useState(EVENT_TAGS[0]);

  // Step 3: Start & End Time
  const getDefaultStart = () => {
    const d = new Date(Date.now() + 30 * 60000);
    d.setMinutes(Math.ceil(d.getMinutes() / 10) * 10, 0, 0);
    return d;
  };
  const [startDate, setStartDate] = useState(getDefaultStart);
  const [endDate, setEndDate] = useState(() => new Date(getDefaultStart().getTime() + 40 * 60000));
  const [timePickerTarget, setTimePickerTarget] = useState(null); // 'start' | 'end' | null

  // Step 4 & 5: Cover photo + Cropper
  const [pickedAsset, setPickedAsset] = useState(null);
  const [cropMeta, setCropMeta] = useState(null);
  const [cropperVisible, setCropperVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    setSelectedRoom(defaultRoom);
  }, [defaultRoom]);

  useEffect(() => {
    if (visible) {
      if (initialMode === 'create' && isOwnerOrAdmin) {
        openCreateWizard();
      } else {
        setViewMode('list');
      }
      if (roomId) {
        fetchEvents();
      } else {
        setLoading(false);
      }
    }
  }, [visible, roomId, initialMode]);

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

  const openCreateWizard = () => {
    const start = getDefaultStart();
    setCreateStep(1);
    setEventName('');
    setEventDesc('');
    setSelectedRoom(defaultRoom);
    setSelectedTag(EVENT_TAGS[0]);
    setStartDate(start);
    setEndDate(new Date(start.getTime() + 40 * 60000));
    setPickedAsset(null);
    setCropMeta(null);
    setViewMode('create');

    // Pre-fetch managed rooms silently
    apiUtil
      .get('/room-events/my-rooms', { suppressGlobalError: true })
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.data?.rooms)) {
          setManagedRooms(res.data.data.rooms);
        }
      })
      .catch(() => {});
  };

  const handlePickCoverPhoto = async () => {
    try {
      setSubmitError('');
      const res = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        quality: 0.85,
        maxWidth: 1400,
        maxHeight: 1400,
        includeBase64: true,
      });
      if (res?.didCancel) return;
      const asset = res?.assets?.[0];
      if (!asset?.uri) {
        Alert.alert('Error', 'Could not read selected image.');
        return;
      }
      setPickedAsset(asset);
      setCropperVisible(true);
    } catch (err) {
      Alert.alert('Error', err?.message || 'Unable to open gallery');
    }
  };

  const handleSubmitCreateEvent = async () => {
    setSubmitError('');
    if (!eventName.trim()) {
      Alert.alert('Required', 'Please enter an event name.');
      return;
    }
    if (!pickedAsset?.uri) {
      Alert.alert('Cover Photo Required', 'Please add an event cover photo.');
      return;
    }

    try {
      setSubmitting(true);
      let uploadedUrl = '';
      try {
        const rawUrl = await uploadToCloudinary(
          {
            uri: pickedAsset.uri,
            type: pickedAsset.type || 'image/jpeg',
            name: pickedAsset.fileName || `event_cover_${Date.now()}.jpg`,
          },
          'banner'
        );
        uploadedUrl = applyCloudinaryCrop(rawUrl, cropMeta);
      } catch (uploadErr) {
        console.warn('Event cover banner upload failed, retrying with help:', uploadErr?.message);
        try {
          const rawUrl = await uploadToCloudinary(
            {
              uri: pickedAsset.uri,
              type: pickedAsset.type || 'image/jpeg',
              name: pickedAsset.fileName || `event_cover_${Date.now()}.jpg`,
            },
            'help'
          );
          uploadedUrl = applyCloudinaryCrop(rawUrl, cropMeta);
        } catch (secondErr) {
          console.warn('Secondary Cloudinary upload failed, falling back to base64:', secondErr?.message);
          if (pickedAsset.base64) {
            uploadedUrl = `data:${pickedAsset.type || 'image/jpeg'};base64,${pickedAsset.base64}`;
          } else {
            uploadedUrl = selectedRoom?.coverImage || roomCoverImage || '';
          }
        }
      }

      const targetRoomId = selectedRoom?._id || selectedRoom?.channelName || roomId || channelName;
      const res = await apiUtil.post(
        '/room-events',
        {
          roomId: targetRoomId,
          title: eventName.trim(),
          description: eventDesc.trim(),
          tag: selectedTag,
          imageUrl: uploadedUrl,
          startAt: startDate.toISOString(),
          endAt: endDate.toISOString(),
        },
        { suppressGlobalError: true }
      );

      if (res.data?.success && res.data.data?.event) {
        const createdEv = res.data.data.event;
        setEvents((prev) => [createdEv, ...prev.filter((e) => e._id !== createdEv._id)]);
        setSelectedEvent(createdEv);
        setViewMode('detail');
      } else {
        const errMsg = res.data?.message || 'Could not create event.';
        setSubmitError(errMsg);
        Alert.alert('Cannot Create Event', errMsg);
      }
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to create event.';
      setSubmitError(errMsg);
      Alert.alert('Cannot Create Event', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSubscribe = async (eventObj) => {
    if (!eventObj?._id) return;
    try {
      setSubscribingId(eventObj._id);
      const res = await apiUtil.post(`/room-events/${eventObj._id}/subscribe`);
      if (res.data?.success) {
        const { isSubscribed, subscribersCount, subscribers } = res.data.data;
        const patch = (ev) =>
          ev._id === eventObj._id
            ? {
                ...ev,
                isSubscribed,
                subscribersCount,
                subscribers: Array.isArray(subscribers) ? subscribers : ev.subscribers,
              }
            : ev;
        setEvents((prev) => prev.map(patch));
        setSelectedEvent((prev) => (prev ? patch(prev) : prev));
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Failed to update subscription');
    } finally {
      setSubscribingId(null);
    }
  };

  const handleCloseAll = () => {
    setViewMode('list');
    setCreateStep(1);
    onClose();
  };

  const handleWizardBack = () => {
    if (createStep > 1) {
      setCreateStep((s) => s - 1);
    } else {
      setViewMode('list');
    }
  };

  // =========================================================================
  // RENDER: SCREENSHOT 6 — EVENT DETAIL FULL SCREEN
  // =========================================================================
  if (viewMode === 'detail' && selectedEvent) {
    const ev = selectedEvent;
    const creator = typeof ev.createdBy === 'object' && ev.createdBy ? ev.createdBy : currentUser || {};
    const creatorName = creator.name || creator.userName || 'Host';
    const roomObj = typeof ev.roomId === 'object' && ev.roomId ? ev.roomId : selectedRoom || defaultRoom;
    const displayRoomName = roomObj?.title || defaultRoom.title;
    const displayRoomId = String(roomObj?.channelName || defaultRoom.displayId || '').replace(/^room_/, '');
    const displayRoomImg = roomObj?.coverImage || defaultRoom.coverImage;
    const subscribersList = Array.isArray(ev.subscribers)
      ? ev.subscribers.filter((s) => typeof s === 'object' && s !== null)
      : [];
    const subCount = ev.subscribersCount ?? subscribersList.length;

    return (
      <Modal visible={visible} animationType="slide" onRequestClose={() => setViewMode('list')}>
        <View style={styles.detailScreen}>
          <StatusBar barStyle="light-content" backgroundColor="#0F172A" />
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            {/* Top Cover Photo */}
            <View style={styles.detailCoverWrap}>
              {ev.imageUrl ? (
                <Image source={{ uri: ev.imageUrl }} style={styles.detailCoverImage} resizeMode="cover" />
              ) : (
                <LinearGradient colors={['#4C1D95', '#7C3AED']} style={styles.detailCoverImage} />
              )}

              <TouchableOpacity
                style={styles.detailBackBtn}
                onPress={() => setViewMode('list')}
                activeOpacity={0.85}
              >
                <Icon name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>

              {ev.status === 'in_review' ? (
                <View style={styles.inReviewBadge}>
                  <Text style={styles.inReviewText}>Event in review</Text>
                </View>
              ) : null}
            </View>

            {/* Detail White Body */}
            <View style={styles.detailBody}>
              <View style={styles.detailTimeRow}>
                <Icon name="time-outline" size={16} color="#2563EB" />
                <Text style={styles.detailTimeText}>
                  {formatTimeRangeLabel(ev.startAt, ev.endAt)}
                </Text>
              </View>

              <Text style={styles.detailTitle}>{ev.title}</Text>
              {ev.description ? <Text style={styles.detailDesc}>{ev.description}</Text> : null}

              {/* Live Event Coins Sending Tracker */}
              <View style={styles.sendingStatsBanner}>
                <MaterialCommunityIcons name="fire" size={18} color="#EA580C" />
                <Text style={styles.sendingStatsText}>
                  Event Sending: <Text style={styles.sendingStatsValue}>{formatCompactBalance(ev.totalCoinsSent || 0)} Coins</Text>
                </Text>
              </View>

              {/* Creator Row */}
              <View style={styles.detailCreatorRow}>
                <Image source={getUserAvatar(creator)} style={styles.detailCreatorAvatar} />
                <Text style={styles.detailCreatorName}>{creatorName}</Text>
              </View>

              {/* Room Card with purple Enter button */}
              <View style={styles.detailRoomCard}>
                {displayRoomImg ? (
                  <Image source={{ uri: displayRoomImg }} style={styles.detailRoomImg} />
                ) : (
                  <Image source={getUserAvatar(creator)} style={styles.detailRoomImg} />
                )}
                <View style={{ flex: 1, marginHorizontal: 12 }}>
                  <Text style={styles.detailRoomTitle} numberOfLines={1}>
                    {displayRoomName}
                  </Text>
                  <View style={styles.roomIdRow}>
                    <View style={styles.roomIdBadge}>
                      <Text style={styles.roomIdBadgeText}>ID</Text>
                    </View>
                    <Text style={styles.roomIdNum}>{displayRoomId || '—'}</Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.enterRoomBtn}
                  activeOpacity={0.85}
                  onPress={handleCloseAll}
                >
                  <Text style={styles.enterRoomBtnText}>Enter</Text>
                </TouchableOpacity>
              </View>

              {/* Subscribers Section */}
              <View style={styles.subscribedHeaderRow}>
                <Text style={styles.subscribedHeaderText}>{subCount} Subscribed</Text>
                <TouchableOpacity
                  style={[styles.detailSubBtn, ev.isSubscribed && styles.detailSubBtnActive]}
                  onPress={() => handleToggleSubscribe(ev)}
                  disabled={subscribingId === ev._id}
                >
                  <MaterialCommunityIcons
                    name={ev.isSubscribed ? 'bell-check-outline' : 'bell-plus-outline'}
                    size={15}
                    color={ev.isSubscribed ? '#7C3AED' : '#FFFFFF'}
                  />
                  <Text
                    style={[
                      styles.detailSubBtnText,
                      ev.isSubscribed && { color: '#7C3AED' },
                    ]}
                  >
                    {ev.isSubscribed ? 'Subscribed' : 'Subscribe'}
                  </Text>
                </TouchableOpacity>
              </View>

              {(subscribersList.length > 0 ? subscribersList : [creator]).map((sub, i) => {
                const subName = sub?.name || sub?.userName || 'User';
                const isFemale = String(sub?.gender || '').toLowerCase() === 'female';
                const ageVal = sub?.age || 19;
                return (
                  <View key={String(sub?._id || i)} style={styles.subscriberRow}>
                    <Image source={getUserAvatar(sub)} style={styles.subscriberAvatar} />
                    <Text style={styles.subscriberName}>{subName}</Text>
                    <View
                      style={[
                        styles.genderAgeBadge,
                        { backgroundColor: isFemale ? '#EC4899' : '#0EA5E9' },
                      ]}
                    >
                      <Text style={styles.genderAgeText}>
                        {isFemale ? '♀' : '♂'} {ageVal}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </Modal>
    );
  }

  // =========================================================================
  // RENDER: SCREENSHOTS 1-4 — 4-STEP CREATE EVENT WIZARD
  // =========================================================================
  if (viewMode === 'create') {
    const canProceedStep1 = eventName.trim().length > 0;
    const canSubmitStep4 = Boolean(pickedAsset?.uri) && !submitting;

    return (
      <Modal visible={visible} animationType="slide" onRequestClose={handleWizardBack}>
        <View style={styles.wizardScreen}>
          <StatusBar barStyle="dark-content" backgroundColor="#F5F3FF" />

          {/* Soft Pastel Lavender Header with Back Arrow + 4-Segment Progress Bar */}
          <LinearGradient colors={['#F3EEFF', '#FAF8FF', '#FFFFFF']} style={styles.wizardTopBg}>
            <View style={styles.wizardNavRow}>
              <TouchableOpacity
                onPress={handleWizardBack}
                style={styles.wizardBackBtn}
                activeOpacity={0.8}
              >
                <Icon name="arrow-back" size={20} color="#111827" />
              </TouchableOpacity>
              <View style={{ flex: 1 }} />
            </View>

            {/* 4-Step Segmented Progress Bar */}
            <View style={styles.progressTrackRow}>
              {[1, 2, 3, 4].map((step) => (
                <View
                  key={step}
                  style={[
                    styles.progressSegment,
                    step <= createStep && styles.progressSegmentActive,
                  ]}
                />
              ))}
            </View>
          </LinearGradient>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.wizardBody}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* STEP 1: Event name & Description (Screenshot 1) */}
            {createStep === 1 ? (
              <View>
                <Text style={styles.stepHeading}>Event details</Text>

                <Text style={styles.fieldLabel}>Event name</Text>
                <View style={styles.inlineInputBox}>
                  <TextInput
                    style={styles.inlineTextInput}
                    placeholder="Enter event name"
                    placeholderTextColor="#9CA3AF"
                    maxLength={30}
                    value={eventName}
                    onChangeText={setEventName}
                  />
                  <Text style={styles.counterText}>
                    <Text style={styles.counterCount}>{eventName.length}</Text>/30
                  </Text>
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 22 }]}>Description</Text>
                <Text style={styles.fieldSubLabel}>
                  More information, make guest know your event details.
                </Text>
                <View style={styles.multilineBox}>
                  <TextInput
                    style={styles.multilineInput}
                    placeholder="Write event details..."
                    placeholderTextColor="#9CA3AF"
                    maxLength={500}
                    multiline
                    textAlignVertical="top"
                    value={eventDesc}
                    onChangeText={setEventDesc}
                  />
                  <Text style={styles.multilineCounter}>
                    <Text style={styles.counterCount}>{eventDesc.length}</Text>/500
                  </Text>
                </View>
              </View>
            ) : null}

            {/* STEP 2: Select room & Event tag (Screenshot 2) */}
            {createStep === 2 ? (
              <View>
                <Text style={styles.stepHeading}>Event details</Text>

                <View style={styles.selectRoomHeaderRow}>
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text style={styles.fieldLabel}>Select room</Text>
                    <Text style={styles.fieldSubLabel}>
                      You can create event for your manage room.
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.selectRoomPillBtn}
                    activeOpacity={0.85}
                    onPress={() => setRoomSelectorOpen(true)}
                  >
                    <Text style={styles.selectRoomPillText}>Select</Text>
                  </TouchableOpacity>
                </View>

                {/* Selected Room Preview Card */}
                <View style={styles.selectedRoomCard}>
                  {selectedRoom?.coverImage ? (
                    <Image source={{ uri: selectedRoom.coverImage }} style={styles.selectedRoomImg} />
                  ) : (
                    <Image source={getUserAvatar(currentUser)} style={styles.selectedRoomImg} />
                  )}
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.selectedRoomName} numberOfLines={1}>
                      {selectedRoom?.title || 'Voice Room'}
                    </Text>
                    <View style={styles.roomIdRow}>
                      <View style={styles.roomIdBadge}>
                        <Text style={styles.roomIdBadgeText}>ID</Text>
                      </View>
                      <Text style={styles.roomIdNum}>
                        {String(selectedRoom?.displayId || selectedRoom?.channelName || '').replace(/^room_/, '')}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 22, marginBottom: 12 }]}>Event tag</Text>
                <View style={styles.tagsWrap}>
                  {EVENT_TAGS.map((tag) => {
                    const active = selectedTag === tag;
                    return (
                      <TouchableOpacity
                        key={tag}
                        style={[styles.tagChip, active && styles.tagChipActive]}
                        onPress={() => setSelectedTag(tag)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.tagChipText, active && styles.tagChipTextActive]}>
                          {tag}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* STEP 3: Event time (Screenshot 3) */}
            {createStep === 3 ? (
              <View>
                <Text style={styles.stepHeading}>Event time</Text>

                <Text style={styles.timeFieldLabel}>
                  <Text style={{ color: '#2563EB', fontWeight: '600' }}>Start</Text> date and time
                </Text>
                <TouchableOpacity
                  style={styles.timeSelectorBox}
                  activeOpacity={0.8}
                  onPress={() => setTimePickerTarget('start')}
                >
                  <Icon name="calendar-outline" size={20} color="#9CA3AF" style={{ marginRight: 10 }} />
                  <Text style={styles.timeSelectorValue}>{formatDateTimeLabel(startDate)}</Text>
                  <Icon name="caret-down" size={14} color="#9CA3AF" />
                </TouchableOpacity>

                <Text style={[styles.timeFieldLabel, { marginTop: 22 }]}>
                  <Text style={{ color: '#EC4899', fontWeight: '600' }}>End</Text> date and time
                </Text>
                <TouchableOpacity
                  style={styles.timeSelectorBox}
                  activeOpacity={0.8}
                  onPress={() => setTimePickerTarget('end')}
                >
                  <Icon name="calendar-outline" size={20} color="#9CA3AF" style={{ marginRight: 10 }} />
                  <Text style={styles.timeSelectorValue}>{formatDateTimeLabel(endDate)}</Text>
                  <Icon name="caret-down" size={14} color="#9CA3AF" />
                </TouchableOpacity>
              </View>
            ) : null}

            {/* STEP 4: Review event & Add cover photo (Screenshot 4) */}
            {createStep === 4 ? (
              <View>
                <Text style={styles.stepHeading}>Review event</Text>

                <TouchableOpacity
                  style={styles.coverUploadBox}
                  activeOpacity={0.88}
                  onPress={handlePickCoverPhoto}
                >
                  {pickedAsset?.uri ? (
                    <View style={styles.coverPreviewWrap}>
                      {cropMeta && cropMeta.baseW && cropMeta.baseH ? (
                        <View style={styles.coverCroppedContainer}>
                          <Image
                            source={{ uri: pickedAsset.uri }}
                            style={{
                              width: cropMeta.baseW * ((SCREEN_WIDTH - 36) / CROP_BOX_WIDTH),
                              height: cropMeta.baseH * ((SCREEN_WIDTH - 36) / CROP_BOX_WIDTH),
                              transform: [
                                { translateX: (cropMeta.offsetX || 0) * ((SCREEN_WIDTH - 36) / CROP_BOX_WIDTH) },
                                { translateY: (cropMeta.offsetY || 0) * ((SCREEN_WIDTH - 36) / CROP_BOX_WIDTH) },
                                { scale: cropMeta.scale || 1 },
                              ],
                            }}
                            resizeMode="cover"
                          />
                        </View>
                      ) : (
                        <Image
                          source={{ uri: pickedAsset.uri }}
                          style={styles.coverPreviewImg}
                          resizeMode="cover"
                        />
                      )}
                      <View style={styles.coverActionRow}>
                        <TouchableOpacity
                          style={styles.reCropBadge}
                          onPress={() => setCropperVisible(true)}
                        >
                          <Icon name="crop" size={14} color="#FFFFFF" />
                          <Text style={styles.reCropBadgeText}>Crop</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.reCropBadge}
                          onPress={handlePickCoverPhoto}
                        >
                          <Icon name="image-outline" size={14} color="#FFFFFF" />
                          <Text style={styles.reCropBadgeText}>Change</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.coverEmptyInner}>
                      <Icon name="add" size={38} color="#9CA3AF" />
                      <Text style={styles.coverEmptyText}>Add cover photo</Text>
                    </View>
                  )}
                </TouchableOpacity>

                {submitError ? (
                  <Text style={styles.submitErrorText}>{submitError}</Text>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          {/* Bottom Pinned Action Button */}
          <View style={styles.wizardBottomBar}>
            {createStep < 4 ? (
              <TouchableOpacity
                style={[
                  styles.wizardNextWrap,
                  createStep === 1 && !canProceedStep1 && { opacity: 0.45 },
                ]}
                disabled={createStep === 1 && !canProceedStep1}
                activeOpacity={0.88}
                onPress={() => setCreateStep((s) => s + 1)}
              >
                <LinearGradient
                  colors={['#7C3AED', '#6D28D9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryPillBtn}
                >
                  <Text style={styles.primaryPillText}>Next</Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.wizardNextWrap, !canSubmitStep4 && { opacity: 0.48 }]}
                disabled={!canSubmitStep4}
                activeOpacity={0.88}
                onPress={handleSubmitCreateEvent}
              >
                <LinearGradient
                  colors={['#7C3AED', '#6D28D9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryPillBtn}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryPillText}>
                      Create({EVENT_COIN_FEE} Coins)
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>

          {/* Room Picker Sub-Modal */}
          <Modal
            visible={roomSelectorOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setRoomSelectorOpen(false)}
          >
            <View style={styles.pickerOverlay}>
              <TouchableOpacity
                style={{ flex: 1 }}
                activeOpacity={1}
                onPress={() => setRoomSelectorOpen(false)}
              />
              <View style={styles.pickerSheet}>
                <View style={styles.pickerHeader}>
                  <Text style={styles.pickerTitle}>Select Room</Text>
                  <TouchableOpacity onPress={() => setRoomSelectorOpen(false)}>
                    <Icon name="close" size={22} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={{ maxHeight: 280 }}>
                  {[defaultRoom, ...managedRooms.filter((r) => String(r._id) !== String(defaultRoom._id))].map(
                    (rm, idx) => {
                      const isSelected = String(rm._id || rm.channelName) === String(selectedRoom?._id || selectedRoom?.channelName);
                      return (
                        <TouchableOpacity
                          key={String(rm._id || rm.channelName || idx)}
                          style={[styles.roomPickItem, isSelected && styles.roomPickItemActive]}
                          onPress={() => {
                            setSelectedRoom({
                              ...rm,
                              displayId: String(rm.displayId || rm.channelName || rm._id || '').replace(/^room_/, ''),
                            });
                            setRoomSelectorOpen(false);
                          }}
                        >
                          <Image
                            source={rm.coverImage ? { uri: rm.coverImage } : getUserAvatar(currentUser)}
                            style={styles.roomPickAvatar}
                          />
                          <View style={{ flex: 1, marginLeft: 12 }}>
                            <Text style={styles.selectedRoomName} numberOfLines={1}>
                              {rm.title || rm.channelName || 'Voice Room'}
                            </Text>
                            <Text style={styles.roomIdNum}>
                              ID {String(rm.displayId || rm.channelName || '').replace(/^room_/, '')}
                            </Text>
                          </View>
                          {isSelected ? <Icon name="checkmark-circle" size={22} color="#7C3AED" /> : null}
                        </TouchableOpacity>
                      );
                    }
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Date & Time Picker Sheet */}
          <DateTimePickerSheet
            visible={Boolean(timePickerTarget)}
            title={timePickerTarget === 'start' ? 'Start Date & Time' : 'End Date & Time'}
            value={timePickerTarget === 'start' ? startDate : endDate}
            onCancel={() => setTimePickerTarget(null)}
            onConfirm={(pickedDate) => {
              if (timePickerTarget === 'start') {
                setStartDate(pickedDate);
                if (endDate <= pickedDate) {
                  setEndDate(new Date(pickedDate.getTime() + 40 * 60000));
                }
              } else {
                setEndDate(pickedDate <= startDate ? new Date(startDate.getTime() + 40 * 60000) : pickedDate);
              }
              setTimePickerTarget(null);
            }}
          />

          {/* Screenshot 5: Interactive Cover Cropper */}
          <CoverImageCropperModal
            visible={cropperVisible}
            asset={pickedAsset}
            onCancel={() => setCropperVisible(false)}
            onDone={(meta) => {
              setCropMeta(meta);
              setCropperVisible(false);
            }}
          />
        </View>
      </Modal>
    );
  }

  // =========================================================================
  // RENDER: EVENT BOTTOM SHEET LIST (Empty State + Screenshot 7 Cards)
  // Header has ONLY "Event"!
  // =========================================================================
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleCloseAll}>
      <View style={styles.modalOverlay}>
        <TouchableOpacity style={styles.backdropTouch} activeOpacity={1} onPress={handleCloseAll} />

        <View style={styles.modalContainer}>
          {/* Header: ONLY "Event" centered with purple underline & left X close */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={handleCloseAll}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="close" size={24} color="#9CA3AF" />
            </TouchableOpacity>

            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Event</Text>
              <View style={styles.headerUnderline} />
            </View>

            <View style={styles.headerRightSpacer} />
          </View>

          {loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color="#7C3AED" />
            </View>
          ) : events.length === 0 ? (
            /* Empty State matching first screenshot */
            <View style={styles.emptyState}>
              <View style={styles.emptyVisualGroup}>
                <EmptyEventIllustration />
                <Text style={styles.emptyLabel}>No content here</Text>
              </View>

              {isOwnerOrAdmin ? (
                <TouchableOpacity
                  style={styles.emptyActionWrap}
                  activeOpacity={0.88}
                  onPress={openCreateWizard}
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
            /* Screenshot 1 & 7: Event Cards List + Create my event CTA */
            <View style={{ flex: 1 }}>
              <ScrollView contentContainerStyle={styles.listScroll} showsVerticalScrollIndicator={false}>
                {events.map((ev, idx) => {
                  const creator = typeof ev.createdBy === 'object' && ev.createdBy ? ev.createdBy : currentUser || {};
                  const creatorName = creator.name || creator.userName || 'Host';
                  const evStatus = String(ev.status || '').toLowerCase();
                  const isLive = evStatus === 'live';
                  const isEnded = evStatus === 'ended' || evStatus === 'cancelled';
                  const isPendingReview = evStatus === 'in_review';
                  const isRejected = evStatus === 'rejected';

                  return (
                    <TouchableOpacity
                      key={ev._id || idx}
                      style={styles.eventCard}
                      activeOpacity={0.92}
                      onPress={() => {
                        setSelectedEvent(ev);
                        setViewMode('detail');
                      }}
                    >
                      <View style={styles.cardCoverBox}>
                        {ev.imageUrl ? (
                          <Image source={{ uri: ev.imageUrl }} style={styles.eventBannerImage} resizeMode="cover" />
                        ) : (
                          <LinearGradient colors={['#4C1D95', '#7C3AED']} style={styles.eventBannerImage} />
                        )}

                        {ev.tag ? (
                          <View style={styles.cardTagPill}>
                            <Text style={styles.cardTagText}>{ev.tag}</Text>
                          </View>
                        ) : null}

                        {isPendingReview ? (
                          <View style={styles.cardInReviewPill}>
                            <Text style={styles.cardInReviewText}>Event in review</Text>
                          </View>
                        ) : null}

                        <LinearGradient
                          colors={['transparent', 'rgba(0,0,0,0.72)']}
                          style={styles.cardCoverBottomScrim}
                        >
                          {isLive ? (
                            <View style={styles.liveNowRow}>
                              <View style={styles.liveGreenDot} />
                              <Text style={styles.liveNowText}>Live Now</Text>
                            </View>
                          ) : isEnded ? (
                            <View style={styles.liveNowRow}>
                              <Icon name="time-outline" size={14} color="#E5E7EB" />
                              <Text style={styles.cardCoverTimeText}>Ended</Text>
                            </View>
                          ) : (
                            <View style={styles.liveNowRow}>
                              <Icon name="time-outline" size={14} color="#E5E7EB" />
                              <Text style={styles.cardCoverTimeText}>
                                {formatDateTimeLabel(ev.startAt)}
                              </Text>
                            </View>
                          )}

                          {Number(ev.totalCoinsSent || 0) > 0 ? (
                            <View style={[styles.cardCoinsSentPill, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                              <YaroCoinIcon size={13} />
                              <Text style={styles.cardCoinsSentText}>
                                {formatCompactBalance(ev.totalCoinsSent || 0)}
                              </Text>
                            </View>
                          ) : null}
                        </LinearGradient>
                      </View>

                      <View style={styles.eventCardBody}>
                        <Text style={styles.eventTitleText} numberOfLines={1}>
                          {ev.title}
                        </Text>
                        {Boolean(ev.description) ? (
                          <Text style={styles.eventDescText} numberOfLines={1}>
                            {ev.description}
                          </Text>
                        ) : null}

                        <View style={styles.eventFooterRow}>
                          <View style={styles.cardCreatorRow}>
                            <Image source={getUserAvatar(creator)} style={styles.cardCreatorAvatar} />
                            <Text style={styles.cardCreatorName} numberOfLines={1}>
                              {creatorName}
                            </Text>
                          </View>

                          <TouchableOpacity
                            style={styles.cardBellBtn}
                            onPress={() => handleToggleSubscribe(ev)}
                            disabled={subscribingId === ev._id}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            {subscribingId === ev._id ? (
                              <ActivityIndicator size="small" color="#7C3AED" />
                            ) : (
                              <>
                                <MaterialCommunityIcons
                                  name={ev.isSubscribed ? 'bell-check-outline' : 'bell-outline'}
                                  size={18}
                                  color={ev.isSubscribed ? '#7C3AED' : '#9CA3AF'}
                                />
                                <Text
                                  style={[
                                    styles.cardBellCount,
                                    ev.isSubscribed && { color: '#7C3AED' },
                                  ]}
                                >
                                  {ev.subscribersCount || 0}
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </View>

                        {/* Screenshot 1 Action Row: Green "Live" / Gray "Ended" + Square Share Button */}
                        <View style={styles.cardBottomActionRow}>
                          {isLive ? (
                            <TouchableOpacity
                              style={styles.cardLiveActionBtn}
                              activeOpacity={0.86}
                              onPress={handleCloseAll}
                            >
                              <MaterialCommunityIcons name="equalizer" size={16} color="#FFFFFF" />
                              <Text style={styles.cardLiveActionText}>Live</Text>
                            </TouchableOpacity>
                          ) : isEnded ? (
                            <View style={styles.cardEndedActionBtn}>
                              <Text style={styles.cardEndedActionText}>Ended</Text>
                            </View>
                          ) : isPendingReview ? (
                            <View style={styles.cardReviewActionBtn}>
                              <Text style={styles.cardReviewActionText}>Event in review</Text>
                            </View>
                          ) : isRejected ? (
                            <View style={styles.cardRejectedActionBtn}>
                              <Text style={styles.cardRejectedActionText}>Rejected</Text>
                            </View>
                          ) : (
                            <TouchableOpacity
                              style={styles.cardUpcomingActionBtn}
                              activeOpacity={0.86}
                              onPress={() => {
                                setSelectedEvent(ev);
                                setViewMode('detail');
                              }}
                            >
                              <Text style={styles.cardUpcomingActionText}>Upcoming</Text>
                            </TouchableOpacity>
                          )}

                          <TouchableOpacity
                            style={styles.cardShareSquareBtn}
                            activeOpacity={0.8}
                            onPress={() => {
                              handleCloseAll();
                              if (onShareEventRoom) onShareEventRoom(ev);
                            }}
                          >
                            <Icon name="share-outline" size={20} color="#4B5563" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {isOwnerOrAdmin ? (
                <View style={styles.bottomCtaBar}>
                  <TouchableOpacity
                    style={styles.bottomCtaWrap}
                    activeOpacity={0.88}
                    onPress={openCreateWizard}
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
    paddingHorizontal: 28,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
  },
  bottomCtaWrap: {
    width: '100%',
    borderRadius: 28,
    overflow: 'hidden',
  },

  // Screenshot 7 Event Card
  eventCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  cardCoverBox: {
    width: '100%',
    height: 175,
    backgroundColor: '#1E1B4B',
    position: 'relative',
  },
  eventBannerImage: {
    width: '100%',
    height: '100%',
  },
  cardTagPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  cardTagText: {
    color: '#E5E7EB',
    fontSize: 11.5,
    fontWeight: '600',
  },
  cardInReviewPill: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
  },
  cardInReviewText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  cardCoverBottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cardCoverTimeText: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '500',
  },
  eventCardBody: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#F9FAFB',
  },
  eventTitleText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#111827',
  },
  eventDescText: {
    fontSize: 12.5,
    color: '#9CA3AF',
    marginTop: 2,
  },
  eventFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  cardCreatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  cardCreatorAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 8,
    backgroundColor: '#E5E7EB',
  },
  cardCreatorName: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
  },
  cardBellBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cardBellCount: {
    fontSize: 13,
    color: '#9CA3AF',
    fontWeight: '600',
  },

  // 4-Step Create Wizard (Screenshots 1-4)
  wizardScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  wizardTopBg: {
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  wizardNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  wizardBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrackRow: {
    flexDirection: 'row',
    gap: 6,
  },
  progressSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#EDE9FE',
  },
  progressSegmentActive: {
    backgroundColor: '#7C3AED',
  },
  wizardBody: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 32,
  },
  stepHeading: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 20,
  },
  fieldLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 8,
  },
  fieldSubLabel: {
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 12,
    lineHeight: 18,
  },
  inlineInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F6FA',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  inlineTextInput: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
  },
  counterText: {
    fontSize: 13,
    color: '#9CA3AF',
    marginLeft: 8,
  },
  counterCount: {
    color: '#7C3AED',
    fontWeight: '600',
  },
  multilineBox: {
    backgroundColor: '#F5F6FA',
    borderRadius: 14,
    padding: 14,
    height: 140,
    justifyContent: 'space-between',
  },
  multilineInput: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
  },
  multilineCounter: {
    fontSize: 13,
    color: '#9CA3AF',
    textAlign: 'right',
  },
  selectRoomHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  selectRoomPillBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 22,
  },
  selectRoomPillText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  selectedRoomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F6FA',
    borderRadius: 14,
    padding: 14,
  },
  selectedRoomImg: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
  },
  selectedRoomName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 5,
  },
  roomIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  roomIdBadge: {
    backgroundColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  roomIdBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  roomIdNum: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tagChip: {
    backgroundColor: '#F5F6FA',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tagChipActive: {
    backgroundColor: '#EDE9FE',
    borderColor: '#7C3AED',
  },
  tagChipText: {
    fontSize: 13.5,
    color: '#374151',
    fontWeight: '500',
  },
  tagChipTextActive: {
    color: '#7C3AED',
    fontWeight: '700',
  },
  timeFieldLabel: {
    fontSize: 15,
    color: '#1F2937',
    marginBottom: 10,
  },
  timeSelectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F6FA',
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 54,
  },
  timeSelectorValue: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
    fontWeight: '500',
  },
  coverUploadBox: {
    width: '100%',
    height: Math.round((SCREEN_WIDTH - 36) * 0.625),
    backgroundColor: '#F5F6FA',
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverEmptyInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverEmptyText: {
    fontSize: 14,
    color: '#9CA3AF',
    marginTop: 8,
  },
  coverPreviewWrap: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  coverCroppedContainer: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
  },
  coverPreviewImg: {
    width: '100%',
    height: '100%',
  },
  coverActionRow: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reCropBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  submitErrorText: {
    marginTop: 12,
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  cropGuideBorder: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  reCropBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  wizardBottomBar: {
    paddingHorizontal: 28,
    paddingVertical: 18,
    backgroundColor: '#FFFFFF',
  },
  wizardNextWrap: {
    width: '100%',
    borderRadius: 28,
    overflow: 'hidden',
  },

  // Screenshot 5 Cropper Styles
  cropScreen: {
    flex: 1,
    backgroundColor: '#9CA3AF',
  },
  cropHeader: {
    height: 60,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  cropBackCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropHeaderHint: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  cropDoneBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  cropDoneText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cropWorkspace: {
    flex: 1,
    backgroundColor: '#8E949E',
    justifyContent: 'space-between',
  },
  cropMaskTop: {
    flex: 1,
    backgroundColor: 'rgba(120, 125, 134, 0.65)',
  },
  cropWindowOuter: {
    width: CROP_BOX_WIDTH,
    height: CROP_BOX_HEIGHT,
    position: 'relative',
    backgroundColor: '#000000',
  },
  cropImageClip: {
    width: CROP_BOX_WIDTH,
    height: CROP_BOX_HEIGHT,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropCornerDot: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    elevation: 4,
  },
  cropMaskBottom: {
    flex: 1,
    backgroundColor: 'rgba(120, 125, 134, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  cropDragTip: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 14,
  },
  cropZoomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 24,
  },
  cropZoomBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropZoomLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    minWidth: 46,
    textAlign: 'center',
  },

  // Screenshot 6 Detail Screen
  detailScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  detailCoverWrap: {
    width: '100%',
    height: 225,
    backgroundColor: '#111827',
    position: 'relative',
  },
  detailCoverImage: {
    width: '100%',
    height: '100%',
  },
  detailBackBtn: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inReviewBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '44%',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 18,
  },
  inReviewText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  detailBody: {
    padding: 18,
  },
  detailTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  detailTimeText: {
    fontSize: 14.5,
    color: '#2563EB',
    fontWeight: '500',
  },
  detailTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  detailDesc: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
    marginBottom: 14,
  },
  detailCreatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  detailCreatorAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 8,
  },
  detailCreatorName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1F2937',
  },
  detailRoomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F6FA',
    borderRadius: 14,
    padding: 14,
    marginBottom: 24,
  },
  detailRoomImg: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
  },
  detailRoomTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 5,
  },
  enterRoomBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 22,
    paddingVertical: 9,
    borderRadius: 20,
  },
  enterRoomBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  subscribedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  subscribedHeaderText: {
    fontSize: 15.5,
    fontWeight: '600',
    color: '#111827',
  },
  detailSubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
  },
  detailSubBtnActive: {
    backgroundColor: '#EDE9FE',
  },
  detailSubBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  subscriberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  subscriberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
    backgroundColor: '#E5E7EB',
  },
  subscriberName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#1F2937',
    marginRight: 8,
  },
  genderAgeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  genderAgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },

  // Bottom Picker Sheets
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 28,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  pickerCancelText: {
    fontSize: 14,
    color: '#6B7280',
  },
  pickerDoneText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#7C3AED',
  },
  pickerSubLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#6B7280',
    marginTop: 8,
    marginBottom: 8,
  },
  pickerChipRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  pickerChip: {
    backgroundColor: '#F5F6FA',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    marginRight: 8,
  },
  pickerNumChip: {
    backgroundColor: '#F5F6FA',
    width: 44,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  pickerChipActive: {
    backgroundColor: '#7C3AED',
  },
  pickerChipText: {
    fontSize: 13.5,
    color: '#374151',
    fontWeight: '600',
  },
  pickerChipTextActive: {
    color: '#FFFFFF',
  },
  pickerMinRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roomPickItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#F9FAFB',
  },
  roomPickItemActive: {
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#7C3AED',
  },
  roomPickAvatar: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
  },
  sendingStatsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  sendingStatsText: {
    fontSize: 13,
    color: '#9A3412',
    fontWeight: '600',
  },
  sendingStatsValue: {
    color: '#EA580C',
    fontWeight: '800',
  },
  cardCoinsSentPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  cardCoinsSentText: {
    color: '#FDE047',
    fontSize: 11,
    fontWeight: '800',
  },
  volunteerLinkPill: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
  },
  volunteerLinkText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#92400E',
  },
  // Screenshot 2 Wheel Picker Styles
  wheelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  wheelCloseBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  wheelDoneBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
  },
  wheelDoneText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  wheelBody: {
    height: WHEEL_ITEM_H * 5,
    flexDirection: 'row',
    position: 'relative',
    alignItems: 'center',
  },
  wheelHighlightBand: {
    position: 'absolute',
    left: 6,
    right: 6,
    top: WHEEL_ITEM_H * 2,
    height: WHEEL_ITEM_H,
    backgroundColor: '#E5E7EB',
    borderRadius: 12,
  },
  wheelCol: {
    height: WHEEL_ITEM_H * 5,
  },
  wheelItem: {
    height: WHEEL_ITEM_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelItemText: {
    fontSize: 15,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  wheelItemTextSelected: {
    fontSize: 17.5,
    color: '#111827',
    fontWeight: '700',
  },
  wheelItemTextNear: {
    fontSize: 15,
    color: '#6B7280',
  },
  wheelItemTextFar: {
    fontSize: 12.5,
    color: '#D1D5DB',
  },

  // Screenshot 1 Live / Ended Card Row Styles
  liveNowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  liveGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10B981',
  },
  liveNowText: {
    color: '#10B981',
    fontSize: 12.5,
    fontWeight: '700',
  },
  cardBottomActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  cardLiveActionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cardLiveActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cardEndedActionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardEndedActionText: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '600',
  },
  cardReviewActionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardReviewActionText: {
    color: '#B45309',
    fontSize: 13.5,
    fontWeight: '700',
  },
  cardRejectedActionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardRejectedActionText: {
    color: '#DC2626',
    fontSize: 13.5,
    fontWeight: '700',
  },
  cardUpcomingActionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardUpcomingActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cardShareSquareBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
