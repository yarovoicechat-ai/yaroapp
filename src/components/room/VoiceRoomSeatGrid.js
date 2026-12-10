import AnimatedSeatReaction from './SeatReaction';
import React from 'react';
import { Dimensions, Image, Text, TouchableOpacity, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import VipMicWave from './VipMicWave';
import IdentityDisplayName from '../identity/IdentityDisplayName';
import AvatarWithFrame from '../AvatarWithFrame';
import SvgaView from '../SvgaView';
import { DEFAULT_SEAT_IMAGE, LOCK_SEAT_IMAGE, getDefaultSeatMicImage, getDefaultSeatLockImage, resolveSeatMicWaveColors } from '../../utils/cosmeticResolver';
import { useVoiceRoomSpeaking } from '../../context/VoiceRoomSpeakingContext';

const { width } = Dimensions.get('window');
const seatNameEffect = user => user?.nameEffect || user?.effectiveIdentity?.nameEffect ||
  ((user?.equippedVipId || user?.equippedSvipId)
    ? { colors: ['#FFE890', '#FFF8D6', '#E9B74D'], animationType: 'shimmer' } : undefined);

const renderSeatPostTag = (seatUser) => {
  if (!seatUser) return null;
  const tagAsset = seatUser.equippedTagAsset;
  const tagMedia = tagAsset?.imageUrl || tagAsset?.animationUrl || tagAsset?.icon || null;
  const tagName = tagAsset?.metadata?.tagText || tagAsset?.name || seatUser.equippedTag || null;
  const role = String(seatUser.role || '').toLowerCase();

  const roleTagText =
    role === 'owner' ? '👑 Owner' :
    role === 'operator' ? '⚙️ Operator' :
    (role === 'countrymanager' || role === 'country-manager') ? '🌐 Country Mgr' :
    (role === 'statemanager' || role === 'state-manager') ? '🏛️ State Mgr' :
    role === 'superadmin' ? '👑 Super Admin' :
    role === 'admin' ? '🛡️ Admin' :
    role === 'official' ? '⚡ Official' : null;

  if (tagMedia) {
    return (
      <Image
        source={{ uri: tagMedia }}
        style={{ width: 44, height: 13, marginTop: 2 }}
        resizeMode="contain"
      />
    );
  }

  const displayText = tagName || roleTagText;
  if (!displayText) return null;

  const isHighPost = role === 'owner' || role === 'countrymanager' || role === 'country-manager' || role === 'statemanager' || role === 'state-manager' || role === 'operator';
  return (
    <LinearGradient
      colors={isHighPost ? ['#F59E0B', '#D97706'] : ['#8B5CF6', '#6D28D9']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{
        paddingHorizontal: 4,
        paddingVertical: 1,
        borderRadius: 5,
        marginTop: 2,
        maxWidth: 58,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFF', fontSize: 7.5, fontWeight: '800' }} numberOfLines={1}>
        {displayText}
      </Text>
    </LinearGradient>
  );
};

function VoiceRoomSeatGrid({
  topTwoSeats,
  bottomSeatRows,
  isCompactLayout,
  isSixPerRow = false,
  speakingSeatIndices: propSpeakingSeatIndices,
  activeSeatSkin,
  user,
  room,
  showSeatCharm,
  handleSeatPress,
  registerGiftAvatarPosition,
  activeSeatReactions,
  styles,
}) {
  const contextSpeakingSeatIndices = useVoiceRoomSpeaking();
  const speakingSeatIndices = propSpeakingSeatIndices || contextSpeakingSeatIndices;
  const seatNodeRefs = React.useRef({});
  return (
      <View style={styles.seatsAreaContainer}>
        {/* 1. TOP ROW: 2 FEATURED SEATS (Centered: Host 👑 & Co-Host 💖) */}
        <View style={styles.topTwoSeatsRow}>
          {topTwoSeats.map((seat) => {
            const isHostSeat = seat.seatIndex === 0;
            const isOccupied = Boolean(seat.user);
            return (
              <TouchableOpacity
                key={`top-seat-${seat.seatIndex}`}
                style={styles.topFeaturedSeatItem}
                onPress={() => {
                  handleSeatPress(seat);
                }}
                activeOpacity={0.85}
              >
                {isOccupied ? (
                  <View style={styles.occupiedSeatWrapper}>
                    <VipMicWave
                      state={seat.isMuted ? 'MUTED' : ((seat.isSpeaking || speakingSeatIndices?.has?.(seat.seatIndex) || speakingSeatIndices?.has?.(Number(seat.seatIndex)) || speakingSeatIndices?.has?.(String(seat.seatIndex))) ? 'SPEAKING' : 'IDLE')}
                      waveColors={typeof resolveSeatMicWaveColors === 'function' ? resolveSeatMicWaveColors(seat.user) : ['#FFFFFF', '#FFFFFF', '#FFFFFF']}
                      intensity={1.15}
                      size={62}
                    >
                      <View
                        ref={(ref) => {
                          if (ref) seatNodeRefs.current[seat.seatIndex] = ref;
                          else delete seatNodeRefs.current[seat.seatIndex];
                        }}
                        onLayout={() => {
                          const node = seatNodeRefs.current[seat.seatIndex];
                          if (node) {
                            registerGiftAvatarPosition?.(node, [
                              seat.user.userId,
                              seat.user.id,
                              seat.user._id,
                              seat.user.name,
                              seat.seatIndex === 0 ? 'host' : null,
                              seat.seatIndex === 1 ? 'cohost' : null,
                              seat.seatIndex === 0 ? room?.hostId : null,
                              seat.seatIndex === 0 ? room?.ownerId : null,
                              seat.seatIndex === 0 ? room?.hostName : null,
                            ], true);
                          }
                        }}
                        style={[styles.topFeaturedAvatarBox, { width: 60, height: 60, borderRadius: 30 }]}
                      >
                        <AvatarWithFrame
                          user={seat.user}
                          frame={seat.user?.equippedFrameAsset || seat.user?.equippedFrame || seat.user?.effectiveIdentity?.avatarFrame || seat.user?.avatarFrame || seat.user?.frameAsset || seat.user?.frame || (seat.user?.isCurrentUser ? (user?.equippedFrameAsset || user?.equippedFrame || user?.effectiveIdentity?.avatarFrame || user?.avatarFrame) : null)}
                          size={54}
                          showOnlineDot={false}
                        />
                          {activeSeatReactions?.[seat.seatIndex] && (
                            <AnimatedSeatReaction
                              key={activeSeatReactions[seat.seatIndex].id}
                              emoji={activeSeatReactions[seat.seatIndex].emoji}
                              gifUrl={activeSeatReactions[seat.seatIndex].gifUrl}
                              emojiData={activeSeatReactions[seat.seatIndex].emojiData}
                              name={activeSeatReactions[seat.seatIndex].name || activeSeatReactions[seat.seatIndex].emojiData?.name}
                              id={activeSeatReactions[seat.seatIndex].id}
                              size={54}
                            />
                          )}
                        {seat.isMuted && (
                          <View style={styles.micMuteBadge}>
                            <Icon name="mic-off" size={7} color="#FFF" />
                          </View>
                        )}
                      </View>
                    </VipMicWave>
                    <IdentityDisplayName name={seat.user.name} effect={seatNameEffect(seat.user)} style={styles.topSeatUserName} />
                    {renderSeatPostTag(seat.user)}
                    {showSeatCharm && (
                      <View style={styles.charmPill}>
                        <Text style={styles.charmFlower}>🌸</Text>
                        <Text style={styles.charmVal}>{seat.charm || 0}</Text>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.emptySeatWrapper}>
                    <View style={[styles.topFeaturedEmptyCircle, { width: 62, height: 62, borderRadius: 31, borderWidth: 0, borderColor: 'transparent', backgroundColor: 'transparent', overflow: 'hidden' }]}>
                      {seat.isLocked ? (
                        <Image
                          source={getDefaultSeatLockImage()}
                          style={{ width: 56, height: 56 }}
                          resizeMode="contain"
                        />
                      ) : activeSeatSkin?.animationUrl ? (
                        <SvgaView
                          source={activeSeatSkin.animationUrl}
                          fallbackImage={activeSeatSkin.imageUrl || getDefaultSeatMicImage()}
                          style={{ width: 56, height: 56 }}
                          resizeMode="contain"
                        />
                      ) : (
                        <Image
                          source={
                            activeSeatSkin?.imageUrl && typeof activeSeatSkin.imageUrl === 'string' && activeSeatSkin.id !== 'default'
                              ? { uri: activeSeatSkin.imageUrl }
                              : getDefaultSeatMicImage()
                          }
                          style={{ width: 56, height: 56 }}
                          resizeMode="contain"
                        />
                      )}
                    </View>
                    <Text style={[styles.topSeatLabel, isHostSeat ? styles.hostLabelColor : styles.cpLabelColor]}>
                      {seat.isLocked ? 'Locked 🔒' : (isHostSeat ? 'Host 👑' : 'Co-Host 💖')}
                    </Text>
                    {showSeatCharm && (
                      <View style={styles.charmPill}>
                        <Text style={styles.charmFlower}>🌸</Text>
                        <Text style={styles.charmVal}>0</Text>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 2. BOTTOM SEAT ROWS: 5 in a line for > 8 seats */}
        {bottomSeatRows.map((row, rowIdx) => (
          <View key={`bottom-row-${rowIdx}`} style={[styles.seatsRow, { marginTop: 10 }]}>
            {row.map((seat) => {
              const seatNum = `No.${seat.seatIndex}`;
              const isOccupied = Boolean(seat.user);
              const seatWidth = isSixPerRow ? (width - 12) / 6 : (isCompactLayout ? (width - 16) / 5 : (width - 24) / 4);
              const circleSize = isSixPerRow ? 44 : (isCompactLayout ? 50 : 58);
              const avatarSize = isSixPerRow ? 40 : (isCompactLayout ? 46 : 54);

              return (
                <TouchableOpacity
                  key={`seat-${seat.seatIndex}`}
                  style={[styles.seatItem, { width: seatWidth }]}
                  onPress={() => {
                    handleSeatPress(seat);
                  }}
                  activeOpacity={0.85}
                >
                  {isOccupied ? (
                    <View style={styles.occupiedSeatWrapper}>
                      <VipMicWave
                        state={seat.isMuted ? 'MUTED' : ((seat.isSpeaking || speakingSeatIndices?.has?.(seat.seatIndex) || speakingSeatIndices?.has?.(Number(seat.seatIndex)) || speakingSeatIndices?.has?.(String(seat.seatIndex))) ? 'SPEAKING' : 'IDLE')}
                        waveColors={typeof resolveSeatMicWaveColors === 'function' ? resolveSeatMicWaveColors(seat.user) : ['#FFFFFF', '#FFFFFF', '#FFFFFF']}
                        intensity={1.1}
                        size={circleSize}
                      >
                        <View
                          ref={(ref) => {
                            if (ref) seatNodeRefs.current[seat.seatIndex] = ref;
                            else delete seatNodeRefs.current[seat.seatIndex];
                          }}
                          onLayout={() => {
                            const node = seatNodeRefs.current[seat.seatIndex];
                            if (node) {
                              registerGiftAvatarPosition?.(node, [
                                seat.user.userId,
                                seat.user.id,
                                seat.user._id,
                                seat.user.name,
                              ], true);
                            }
                          }}
                          style={[
                          styles.occupiedAvatarContainer,
                          {
                            width: circleSize,
                            height: circleSize,
                            borderRadius: circleSize / 2,
                            borderWidth: 0,
                            borderColor: 'transparent',
                            overflow: 'visible',
                          },
                        ]}
                        >
                          <AvatarWithFrame
                            user={seat.user}
                            frame={seat.user?.equippedFrameAsset || seat.user?.equippedFrame || seat.user?.effectiveIdentity?.avatarFrame || seat.user?.avatarFrame || seat.user?.frameAsset || seat.user?.frame || (seat.user?.isCurrentUser ? (user?.equippedFrameAsset || user?.equippedFrame || user?.effectiveIdentity?.avatarFrame || user?.avatarFrame) : null)}
                            size={avatarSize}
                            showOnlineDot={false}
                          />
                          {activeSeatReactions?.[seat.seatIndex] && (
                            <AnimatedSeatReaction
                              key={activeSeatReactions[seat.seatIndex].id}
                              emoji={activeSeatReactions[seat.seatIndex].emoji}
                              gifUrl={activeSeatReactions[seat.seatIndex].gifUrl}
                              emojiData={activeSeatReactions[seat.seatIndex].emojiData}
                              name={activeSeatReactions[seat.seatIndex].name || activeSeatReactions[seat.seatIndex].emojiData?.name}
                              id={activeSeatReactions[seat.seatIndex].id}
                              size={avatarSize}
                            />
                          )}
                          {seat.isMuted && (
                            <View style={styles.micMuteBadge}>
                              <Icon name="mic-off" size={7} color="#FFF" />
                            </View>
                          )}
                        </View>
                      </VipMicWave>
                      <IdentityDisplayName name={seat.user.name} effect={seatNameEffect(seat.user)} isCrowded={isCompactLayout || isSixPerRow} style={[styles.seatUserName, isCompactLayout && { fontSize: 9.5, maxWidth: 66 }, isSixPerRow && { fontSize: 8, maxWidth: 50 }]} />
                      {renderSeatPostTag(seat.user)}
                      {showSeatCharm && (
                        <View style={[styles.charmPill, (isCompactLayout || isSixPerRow) && { paddingHorizontal: 3, paddingVertical: 0 }]}>
                          <Text style={styles.charmFlower}>🌸</Text>
                          <Text style={[styles.charmVal, (isCompactLayout || isSixPerRow) && { fontSize: 8 }]}>{seat.charm || 0}</Text>
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={styles.emptySeatWrapper}>
                      <View style={[
                        styles.emptySeatCircle,
                        {
                          width: circleSize,
                          height: circleSize,
                          borderRadius: circleSize / 2,
                          borderColor: 'transparent',
                          backgroundColor: 'transparent',
                          borderWidth: 0,
                          overflow: 'hidden',
                          alignItems: 'center',
                          justifyContent: 'center',
                        },
                      ]}>
                        {seat.isLocked ? (
                          <Image
                            source={getDefaultSeatLockImage()}
                            style={{
                              width: circleSize,
                              height: circleSize,
                            }}
                            resizeMode="contain"
                          />
                        ) : activeSeatSkin?.animationUrl ? (
                          <SvgaView
                            source={activeSeatSkin.animationUrl}
                            fallbackImage={activeSeatSkin.imageUrl || getDefaultSeatMicImage()}
                            style={{
                              width: circleSize,
                              height: circleSize,
                            }}
                            resizeMode="contain"
                          />
                        ) : (
                          <Image
                            source={
                              activeSeatSkin?.imageUrl && typeof activeSeatSkin.imageUrl === 'string' && activeSeatSkin.id !== 'default'
                                ? { uri: activeSeatSkin.imageUrl }
                                : getDefaultSeatMicImage()
                            }
                            style={{
                              width: circleSize,
                              height: circleSize,
                            }}
                            resizeMode="contain"
                          />
                        )}
                      </View>
                      <Text style={[styles.seatNumText, isCompactLayout && { fontSize: 8.5 }, seat.isLocked && { color: '#F59E0B' }]}>
                        {seat.isLocked ? 'Locked 🔒' : seatNum}
                      </Text>
                      {showSeatCharm && (
                        <View style={[styles.charmPill, isCompactLayout && { paddingHorizontal: 3, paddingVertical: 0 }]}>
                          <Text style={styles.charmFlower}>🌸</Text>
                          <Text style={[styles.charmVal, isCompactLayout && { fontSize: 8 }]}>0</Text>
                        </View>
                      )}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

  );
}

export default React.memo(VoiceRoomSeatGrid);
