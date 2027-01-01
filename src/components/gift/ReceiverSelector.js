import React from 'react';
import { roomGiftRecipients } from '../../utils/giftRecipients';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

function ReceiverSelector({
  room = {},
  user = {},
  seats = [],
  selectedReceivers = [],
  onSelectReceiver,
  isMultiSelectMode = true,
  onToggleMultiSelect,
}) {
  const recipients = roomGiftRecipients(room, seats, user);

  const isAllFlag = selectedReceivers.some((r) => r.isAll || r.id === 'all');

  const isSelected = (id) => {
    if (!id || id === 'all') return false;
    return (
      isAllFlag ||
      selectedReceivers.some(
        (r) => !r.isAll && r.id !== 'all' && (String(r.id) === String(id) || String(r.userId) === String(id))
      )
    );
  };

  const selectedCount = isAllFlag
    ? recipients.length
    : recipients.filter((r) => isSelected(r.id)).length;

  const isAllSelected =
    recipients.length > 0 ? selectedCount >= recipients.length : isAllFlag;

  const handleSelect = (receiver) => {
    onSelectReceiver(receiver);
  };

  const allOption = {
    id: 'all',
    name: 'All',
    isAll: true,
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.receiversScroll}
        style={styles.scrollArea}
      >
        {recipients.map((receiverObj) => {
          const active = isSelected(receiverObj.id);

          return (
            <TouchableOpacity
              key={`seat-${receiverObj.id}`}
              style={styles.recipientBtn}
              onPress={() => handleSelect(receiverObj)}
              activeOpacity={0.8}
            >
              <View style={[styles.avatarRing, active && styles.avatarRingSelected]}>
                <Image source={{ uri: receiverObj.avatar }} style={styles.avatarImage} fadeDuration={0} />
                <View style={styles.seatBadge}>
                  <Text style={styles.seatBadgeText}>{receiverObj.seatNumber}</Text>
                </View>
                {active ? (
                  <View style={styles.selectedCheckBadge}>
                    <MaterialCommunityIcons name="check" size={9} color="#FFFFFF" />
                  </View>
                ) : null}
              </View>
              <Text style={[styles.nameText, active && styles.nameTextSelected]} numberOfLines={1}>
                {receiverObj.isSelf ? `${receiverObj.name} (You)` : receiverObj.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Simple "All" pill on right matching reference video */}
      <TouchableOpacity
        style={[styles.allPill, isAllSelected && styles.allPillActive]}
        onPress={() => handleSelect(allOption)}
        activeOpacity={0.8}
      >
        <Text style={[styles.allPillText, isAllSelected && styles.allPillTextActive]}>All</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 8,
    backgroundColor: '#F3ECF9',
  },
  scrollArea: {
    flex: 1,
    marginRight: 10,
  },
  selectedCheckBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#7C3AED',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  receiversScroll: {
    gap: 10,
    alignItems: 'center',
  },
  recipientBtn: {
    alignItems: 'center',
    width: 46,
  },
  allPill: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8B4FE',
  },
  allPillActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#7C3AED',
  },
  allPillText: {
    color: '#4B5563',
    fontSize: 12.5,
    fontWeight: '700',
  },
  allPillTextActive: {
    color: '#FFFFFF',
  },
  avatarRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarRingSelected: {
    borderColor: '#7C3AED',
  },
  avatarImage: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E5E7EB',
  },
  seatBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#7C3AED',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  seatBadgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
  },
  allRing: {
    backgroundColor: '#E9D5FF',
  },
  allCircleInner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameText: {
    color: '#4B5563',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  nameTextSelected: {
    color: '#7C3AED',
    fontWeight: '800',
  },
});

export default React.memo(ReceiverSelector);
