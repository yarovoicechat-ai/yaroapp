import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Platform,
  Dimensions,
  Animated,
  PanResponder,
  BackHandler,
  ActivityIndicator,
  Image,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

import GiftCategoryTabs from './GiftCategoryTabs';
import GiftCard from './GiftCard';
import ReceiverSelector from './ReceiverSelector';
import { roomGiftRecipients, resolveGiftRecipients } from '../../utils/giftRecipients';
import GiftLevelBar from './GiftLevelBar';
import GiftHistoryModal from './GiftHistoryModal';
import InsufficientBalanceModal from './InsufficientBalanceModal';
import { AlertService } from '../../utils/AlertService';
import { formatCompactBalance } from '../../utils/numberUtil';
import { calculateWealthProgress } from '../../utils/levelEngine';

const { width, height } = Dimensions.get('window');
const SHEET_HEIGHT = Math.min(height * 0.84, 660);

const PRESET_QUANTITIES = [1, 5, 10, 20, 50, 100];

function GiftPanel({
  visible,
  onClose,
  room = {},
  user,
  seats = [],
  diamondBalance = 0,
  onTopUp,
  giftHook,
  bottomSafePadding = 12,
}) {
  const activeBalance = Number(diamondBalance !== undefined ? diamondBalance : 0);
  const userExp = Number(user?.wealthExp ?? 0);
  const wealthProgress = calculateWealthProgress(userExp);
  const userWealthLevel = Number(user?.wealthLevel || wealthProgress.level || 1);
  const userCurrentExp = Number(userExp || 0);
  const userTargetExp = Number(wealthProgress.nextLevelExp || (userCurrentExp + 1000));

  const {
    categories,
    activeCategory,
    setActiveCategory,
    gifts,
    loadingGifts,
    selectedGift,
    setSelectedGift,
    selectedQuantity,
    setSelectedQuantity,
    selectedReceivers,
    setSelectedReceivers,
    isMultiSelectMode,
    setIsMultiSelectMode,
    totalDiamonds,
    hasSufficientDiamonds,
    sending,
    comboCount = 1,
    confirmationPending,
    handleInitiateSend,
    confirmSend,
    cancelConfirmation,
  } = giftHook || {};

  const currentCost = Number(totalDiamonds || 0);
  const isAffordable = Boolean(selectedGift) && hasSufficientDiamonds;

  const refreshCatalog = giftHook?.refreshCatalog;
  useEffect(() => { if (visible) refreshCatalog?.(); }, [visible, refreshCatalog]);

  // Single Source of Truth for Panel Visibility & Animated Progress
  const [mounted, setMounted] = useState(visible);
  const giftPanelProgress = useRef(new Animated.Value(visible ? 1 : 0)).current;

  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [insufficientModalVisible, setInsufficientModalVisible] = useState(false);
  const [quantityPickerOpen, setQuantityPickerOpen] = useState(false);

  // Fast Dismiss helper to eliminate back press or backdrop lag
  const handleImmediateClose = useCallback(() => {
    setMounted(false);
    setQuantityPickerOpen(false);
    onClose && onClose();
  }, [onClose]);

  // Smooth Bottom Sheet Animation (snappy 150-200ms)
  // Avoid resetting selectedGift/selectedQuantity synchronously on open frame to prevent double render jank.
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.spring(giftPanelProgress, {
        toValue: 1,
        friction: 8,
        tension: 70,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(giftPanelProgress, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start(() => {
        setMounted(false);
        setQuantityPickerOpen(false);
        setSelectedGift?.(null);
        setSelectedQuantity?.(1);
      });
    }
  }, [visible, giftPanelProgress, setSelectedGift, setSelectedQuantity]);

  // Pan Responder for swipe-down to dismiss
  const panY = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => gestureState.dy > 6,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) {
          panY.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 60 || gestureState.vy > 0.4) {
          handleImmediateClose();
        } else {
          Animated.spring(panY, {
            toValue: 0,
            friction: 6,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  // Android Back Button closes panel instantly without frame lag
  useEffect(() => {
    if (!visible) return;

    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      handleImmediateClose();
      return true;
    });

    panY.setValue(0);
    return () => backHandler.remove();
  }, [visible, handleImmediateClose, panY]);

  useEffect(() => {
    if (!visible) return;
    setIsMultiSelectMode?.(true);
    const recipients = roomGiftRecipients(room, seats, user);
    const retained = resolveGiftRecipients(selectedReceivers, recipients);
    if (retained.length > 0) {
      setSelectedReceivers(retained);
    } else if (recipients.length > 0) {
      // Default to ALL seated recipients selected when opening Gift Panel
      setSelectedReceivers(recipients);
    } else {
      setSelectedReceivers([{ id: 'all', name: 'All', isAll: true }]);
    }
  }, [visible, room?.hostId, room?.ownerId]);

  const handleSelectReceiver = useCallback(
    (receiver) => {
      if (!receiver) return;
      const recipients = roomGiftRecipients(room, seats, user);

      if (receiver.isAll || receiver.id === 'all') {
        setSelectedReceivers((prev) => {
          const resolvedPrev = resolveGiftRecipients(prev, recipients);
          const allCurrentlySelected =
            recipients.length > 0
              ? resolvedPrev.length >= recipients.length
              : prev.some((r) => r.isAll || r.id === 'all');
          if (allCurrentlySelected) {
            return [];
          }
          return recipients.length > 0 ? recipients : [receiver];
        });
        return;
      }

      if (!isMultiSelectMode) {
        setSelectedReceivers([receiver]);
        return;
      }

      // Multi-select toggle: freely select 1, 2, 3, 5, 7, or All recipients
      setSelectedReceivers((prev) => {
        const hadAllFlag = prev.some((r) => r.isAll || r.id === 'all');
        const baseList = hadAllFlag && recipients.length > 0 ? recipients : prev.filter((r) => !r.isAll && r.id !== 'all');
        const targetId = String(receiver.id || receiver._id || receiver.userId);
        const exists = baseList.some(
          (r) => String(r.id || r._id || r.userId) === targetId
        );
        if (exists) {
          return baseList.filter(
            (r) => String(r.id || r._id || r.userId) !== targetId
          );
        }
        return [...baseList, receiver];
      });
    },
    [isMultiSelectMode, room, seats, user, setSelectedReceivers]
  );

  const handleStepQuantity = useCallback(
    (delta) => {
      setSelectedQuantity((prev) => {
        const next = Math.max(1, Math.min(1000, Number(prev || 1) + delta));
        return next;
      });
    },
    [setSelectedQuantity]
  );

  const sendBtnScale = useRef(new Animated.Value(1)).current;
  const lastSendTimeRef = useRef(0);

  const handleSelectGift = useCallback((gift) => {
    if (!gift) return;
    const tappedKey = gift?._id ? String(gift._id) : (gift?.id ? String(gift.id) : null);
    setSelectedGift?.((current) => {
      const currentKey = current?._id ? String(current._id) : (current?.id ? String(current.id) : null);
      if (currentKey && tappedKey && currentKey === tappedKey) {
        return null;
      }
      return gift;
    });
  }, [setSelectedGift]);

  const renderGiftItem = useCallback(({ item }) => {
    const itemKey = item?._id ? String(item._id) : (item?.id ? String(item.id) : null);
    const selectedKey = selectedGift?._id ? String(selectedGift._id) : (selectedGift?.id ? String(selectedGift.id) : null);
    const isItemSelected = Boolean(selectedGift && selectedKey && itemKey && selectedKey === itemKey);
    return (
      <GiftCard
        gift={item}
        isSelected={isItemSelected}
        onSelect={handleSelectGift}
      />
    );
  }, [selectedGift, handleSelectGift]);

  const giftKeyExtractor = useCallback((item, index) => {
    return item?._id ? String(item._id) : (item?.id ? String(item.id) : `gift-${index}`);
  }, []);

  const giftItemLayout = useCallback((_, index) => ({
    length: 118,
    offset: 118 * Math.floor(index / 4),
    index,
  }), []);

  const handlePressSend = () => {
    if (!selectedGift) {
      AlertService.show('Select Gift', 'Pehle gift catalog se gift select karein.', 'info');
      return;
    }
    if (!selectedReceivers || selectedReceivers.length === 0) {
      AlertService.show('Select Recipient', 'Select a user to send a gift', 'info');
      return;
    }
    if (!isAffordable) {
      setInsufficientModalVisible(true);
      return;
    }

    const now = Date.now();
    if (now - lastSendTimeRef.current < 60) {
      return; // Fast debounce against accidental micro-jitters
    }
    lastSendTimeRef.current = now;

    // Instant tactile bounce on every tap
    sendBtnScale.setValue(0.88);
    Animated.spring(sendBtnScale, {
      toValue: 1,
      friction: 3,
      tension: 100,
      useNativeDriver: true,
    }).start();

    // Fire send and immediately close GiftPanel so room, animation & Combo button are visible (matches reference video)
    handleInitiateSend();
    handleImmediateClose();
  };

  if (!mounted) return null;

  const translateY = Animated.add(
    giftPanelProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [SHEET_HEIGHT, 0],
    }),
    panY
  );

  const backdropOpacity = giftPanelProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.6],
  });

  return (
    <View style={styles.modalBackdrop} pointerEvents="box-none">
        {/* Backdrop touch to dismiss */}
        <Animated.View style={[styles.backdropTouch, { opacity: backdropOpacity }]}>
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            activeOpacity={1}
            onPress={handleImmediateClose}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheetContainer,
            {
              transform: [{ translateY }],
              paddingBottom: Math.max(bottomSafePadding, 10),
            },
          ]}
        >
          {/* 1. Drag Handle & Simple "Gifts" Header matching reference video */}
          <View {...panResponder.panHandlers} style={styles.handleContainer}>
            <View style={styles.sheetHandle} />
          </View>
          <View style={styles.sheetHeaderRow}>
            <Text style={styles.sheetHeaderTitle}>Gifts</Text>
          </View>

          {/* 2. Top Row: Receiver Selector (Avatars + All pill on right) */}
          <ReceiverSelector
            room={room}
            seats={seats}
            user={user}
            selectedReceivers={selectedReceivers}
            onSelectReceiver={handleSelectReceiver}
            isMultiSelectMode={isMultiSelectMode}
            onToggleMultiSelect={() => setIsMultiSelectMode((prev) => !prev)}
          />

          {/* Prompt if no recipient selected */}
          {selectedReceivers.length === 0 && (
            <View style={styles.recipientPromptBox}>
              <MaterialCommunityIcons name="account-alert-outline" size={14} color="#FACC15" />
              <Text style={styles.recipientPromptText}>Please select a user to send the gift to</Text>
            </View>
          )}

          {/* 3. Category Tabs: Gifts | Hot | Luxurious | Country | Custom */}
          <GiftCategoryTabs
            categories={categories}
            activeCategory={activeCategory}
            onSelectCategory={(cat) => {
              setActiveCategory(cat);
              setSelectedGift?.(null);
            }}
          />

          {/* 5. 4-Column Gift Grid */}
          <View style={styles.gridContainer}>
            {loadingGifts && gifts.length === 0 ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color="#FACC15" />
              </View>
            ) : gifts.length === 0 ? (
              <View style={styles.emptyGrid}>
                <Text style={{ fontSize: 32 }}>🎁</Text>
                <Text style={styles.emptyGridText}>No gifts available</Text>
              </View>
            ) : (
              <FlatList
                data={gifts}
                extraData={selectedGift?._id || selectedGift?.id || ''}
                keyExtractor={giftKeyExtractor}
                renderItem={renderGiftItem}
                getItemLayout={giftItemLayout}
                numColumns={4}
                columnWrapperStyle={styles.gridColumnWrapper}
                contentContainerStyle={styles.gridFlatListContent}
                initialNumToRender={12}
                maxToRenderPerBatch={8}
                windowSize={3}
                removeClippedSubviews={Platform.OS === 'android'}
                showsVerticalScrollIndicator={false}
              />
            )}
          </View>

          {/* 6. Quantity Preset Popover Menu (Appears above bottom bar if open) */}
          {quantityPickerOpen && (
            <View style={styles.quantityPopover}>
              <Text style={styles.popoverTitle}>Select Quantity</Text>
              <View style={styles.quantityChipRow}>
                {PRESET_QUANTITIES.map((q) => {
                  const isQSelected = selectedQuantity === q;
                  return (
                    <TouchableOpacity
                      key={`pop-qty-${q}`}
                      style={[styles.popoverChip, isQSelected && styles.popoverChipSelected]}
                      onPress={() => {
                        setSelectedQuantity(q);
                        setQuantityPickerOpen(false);
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.popoverChipText, isQSelected && styles.popoverChipTextSelected]}>
                        x{q}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* 7. Bottom Action Bar (💎 Balance | [- 1 +] Quantity Selector | SEND Button) */}
          <View style={styles.bottomBar}>
            {/* LEFT: Current Coin Balance */}
            <TouchableOpacity
              style={styles.balancePill}
              onPress={() => {
                onClose();
                onTopUp && onTopUp();
              }}
              activeOpacity={0.8}
            >
              <Image source={require('../../assets/icons/coin.png')} style={{ width: 16, height: 16, marginRight: 5 }} resizeMode="contain" />
              <Text style={styles.balanceNum}>
                {formatCompactBalance(activeBalance)}
              </Text>
              <MaterialCommunityIcons name="chevron-right" size={16} color="#94A3B8" />
            </TouchableOpacity>

            {/* CENTER: Quantity Selector [- 1 +] */}
            <View style={styles.quantityStepper}>
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => handleStepQuantity(-1)}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="minus" size={14} color="#94A3B8" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.stepperPill}
                onPress={() => setQuantityPickerOpen((prev) => !prev)}
                activeOpacity={0.8}
              >
                <Text style={styles.stepperPillText}>{selectedQuantity}</Text>
                <MaterialCommunityIcons
                  name={quantityPickerOpen ? 'chevron-down' : 'chevron-up'}
                  size={12}
                  color="#94A3B8"
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => handleStepQuantity(1)}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="plus" size={14} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {/* RIGHT: Simple Purple Send Pill matching reference video */}
            <Animated.View style={{ transform: [{ scale: sendBtnScale }] }}>
              <TouchableOpacity
                style={[
                  styles.sendButton,
                  !isAffordable && styles.sendButtonDisabled,
                ]}
                onPress={handlePressSend}
                disabled={!selectedGift || !isAffordable}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.sendButtonText,
                    !isAffordable && { color: '#FFFFFF', opacity: 0.7 },
                  ]}
                >
                  Send
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </Animated.View>


        {/* Insufficient Coins Modal */}
        <InsufficientBalanceModal
          visible={insufficientModalVisible}
          requiredDiamonds={currentCost}
          availableDiamonds={activeBalance}
          requiredCoins={currentCost}
          availableCoins={activeBalance}
          onTopUp={() => {
            setInsufficientModalVisible(false);
            onClose();
            onTopUp && onTopUp();
          }}
          onCancel={() => setInsufficientModalVisible(false)}
        />

        {/* Gift History Modal */}
        <GiftHistoryModal
          visible={historyModalVisible}
          onClose={() => setHistoryModalVisible(false)}
        />
    </View>
  );
}

export default React.memo(GiftPanel);

const styles = StyleSheet.create({
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10200,
    elevation: 12,
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
  sheetContainer: {
    width: '100%',
    backgroundColor: '#F3ECF9',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: SHEET_HEIGHT,
    minHeight: 460,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 12,
  },
  handleContainer: {
    width: '100%',
    paddingTop: 8,
    paddingBottom: 2,
    alignItems: 'center',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1C4E9',
  },
  sheetHeaderRow: {
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  sheetHeaderTitle: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '800',
  },
  recipientPromptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(250, 204, 21, 0.1)',
    paddingVertical: 4,
    paddingHorizontal: 12,
    marginHorizontal: 14,
    borderRadius: 8,
    gap: 6,
    marginBottom: 4,
  },
  recipientPromptText: {
    color: '#FACC15',
    fontSize: 11,
    fontWeight: '700',
  },
  gridContainer: {
    flex: 1,
    minHeight: 240,
  },
  gridColumnWrapper: {
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    marginBottom: 7,
  },
  gridFlatListContent: {
    paddingTop: 6,
    paddingBottom: 8,
  },
  gridScrollView: {
    flex: 1,
  },
  gridContent: {
    paddingHorizontal: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 8,
  },
  loadingBox: {
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyGrid: {
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyGridText: {
    color: '#64748B',
    fontSize: 12,
  },
  quantityPopover: {
    position: 'absolute',
    bottom: 64,
    alignSelf: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
    zIndex: 60,
  },
  popoverTitle: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  quantityChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 190,
    gap: 6,
    justifyContent: 'center',
  },
  popoverChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  popoverChipSelected: {
    backgroundColor: '#FACC15',
    borderColor: '#FACC15',
  },
  popoverChipText: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontWeight: '700',
  },
  popoverChipTextSelected: {
    color: '#0F172A',
    fontWeight: '900',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(124, 58, 237, 0.1)',
    backgroundColor: '#FFFFFF',
  },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 4,
  },
  diamondEmoji: {
    fontSize: 12,
  },
  balanceNum: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '800',
  },
  quantityStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  stepperBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 3,
    backgroundColor: '#FFFFFF',
  },
  stepperPillText: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '700',
    minWidth: 18,
    textAlign: 'center',
  },
  sendButton: {
    borderRadius: 20,
    backgroundColor: '#8B5CF6',
    paddingHorizontal: 24,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 82,
  },
  sendButtonDisabled: {
    backgroundColor: '#C4B5FD',
  },
  sendButtonGradient: {
    paddingHorizontal: 22,
    paddingVertical: 8.5,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 80,
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
