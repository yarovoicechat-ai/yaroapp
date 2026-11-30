import React from 'react';
import UniversalShareModal from '../share/UniversalShareModal';

/**
 * RoomShareModal
 * Enhanced to provide full sharing capabilities:
 * 1. Share to Yaro Inbox (multi-select friends search & send)
 * 2. WhatsApp
 * 3. Telegram
 * 4. Facebook
 * 5. Copy Link
 * 6. More Apps (Native system share)
 */
export default function RoomShareModal({
  visible,
  onClose,
  roomName = 'Yaro Voice Room',
  roomId = '',
  roomImage = '',
  onShareWithFriends,
}) {
  return (
    <UniversalShareModal
      visible={visible}
      onClose={onClose}
      kind="room"
      targetId={roomId}
      targetName={roomName}
      targetImage={roomImage}
    />
  );
}
