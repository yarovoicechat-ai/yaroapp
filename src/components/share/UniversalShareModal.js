import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Share,
  Clipboard,
  ScrollView,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertService } from '../../utils/AlertService';
import ShareToInboxModal from './ShareToInboxModal';

export default function UniversalShareModal({
  visible,
  onClose,
  kind = 'room', // 'room' | 'user'
  targetId = '',
  targetName = '',
  targetImage = '',
}) {
  const insets = useSafeAreaInsets() || { bottom: 0 };
  const [inboxModalVisible, setInboxModalVisible] = useState(false);

  if (!visible && !inboxModalVisible) return null;

  const isRoom = kind === 'room';
  const cleanId = String(targetId || '').trim();
  const label = targetName || (isRoom ? 'Yaro Voice Room' : 'Yaro User');
  const shareUrl = `https://yaroapp.in/${isRoom ? 'room/' : 'user/'}${encodeURIComponent(cleanId)}`;

  // Exact required format
  const shareText = isRoom
    ? `I'm in room ${label} ID ${cleanId} in Yaro, click the link to join me!\n\n${shareUrl}`
    : `I made a lot of new friends in Yaro, so come and have a look. Download Yaro to find me!\n${label} | ID: ${cleanId}\n\n${shareUrl}`;

  const sharePayload = {
    title: isRoom ? label : `${label}'s Profile`,
    message: shareText,
    url: shareUrl,
  };

  const handleShareToInbox = () => {
    setInboxModalVisible(true);
  };

  const handleWhatsApp = async () => {
    try {
      const url = `whatsapp://send?text=${encodeURIComponent(shareText)}`;
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        await Share.share(sharePayload);
      }
      onClose();
    } catch {
      Share.share(sharePayload).catch(() => {});
      onClose();
    }
  };

  const handleTelegram = async () => {
    try {
      const tgUrl = `tg://msg?text=${encodeURIComponent(shareText)}`;
      const webUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
      const canOpen = await Linking.canOpenURL(tgUrl);
      if (canOpen) {
        await Linking.openURL(tgUrl);
      } else {
        await Linking.openURL(webUrl).catch(() => Share.share(sharePayload));
      }
      onClose();
    } catch {
      Share.share(sharePayload).catch(() => {});
      onClose();
    }
  };

  const handleFacebook = async () => {
    try {
      const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
      await Linking.openURL(fbUrl).catch(() => Share.share(sharePayload));
      onClose();
    } catch {
      Share.share(sharePayload).catch(() => {});
      onClose();
    }
  };

  const handleCopyLink = () => {
    Clipboard.setString(shareUrl);
    AlertService.showSuccess('Link Copied! 📋', 'Share link copied to your clipboard.');
    onClose();
  };

  const handleMoreApps = async () => {
    try {
      await Share.share(sharePayload);
      onClose();
    } catch {
      onClose();
    }
  };

  return (
    <>
      <Modal
        visible={visible && !inboxModalVisible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={onClose}
        >
          <TouchableOpacity
            style={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Handle bar */}
            <View style={styles.handleBar} />

            <Text style={styles.sheetTitle}>
              Share {isRoom ? 'Voice Room' : 'Profile'}
            </Text>
            <Text style={styles.sheetSubtitle} numberOfLines={1}>
              {label} {cleanId ? `(#${cleanId})` : ''}
            </Text>

            {/* Share Options Grid */}
            <View style={styles.optionsGrid}>
              {/* 1. Yaro Inbox */}
              <TouchableOpacity
                style={styles.optionItem}
                onPress={handleShareToInbox}
                activeOpacity={0.8}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#7C3AED' }]}>
                  <Icon name="chatbubble-ellipses" size={24} color="#FFFFFF" />
                </View>
                <Text style={styles.optionLabel}>Yaro Inbox</Text>
              </TouchableOpacity>

              {/* 2. WhatsApp */}
              <TouchableOpacity
                style={styles.optionItem}
                onPress={handleWhatsApp}
                activeOpacity={0.8}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#25D366' }]}>
                  <MaterialCommunityIcons name="whatsapp" size={26} color="#FFFFFF" />
                </View>
                <Text style={styles.optionLabel}>WhatsApp</Text>
              </TouchableOpacity>

              {/* 3. Telegram */}
              <TouchableOpacity
                style={styles.optionItem}
                onPress={handleTelegram}
                activeOpacity={0.8}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#0088CC' }]}>
                  <Icon name="paper-plane" size={22} color="#FFFFFF" />
                </View>
                <Text style={styles.optionLabel}>Telegram</Text>
              </TouchableOpacity>

              {/* 4. Facebook */}
              <TouchableOpacity
                style={styles.optionItem}
                onPress={handleFacebook}
                activeOpacity={0.8}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#1877F2' }]}>
                  <Icon name="logo-facebook" size={24} color="#FFFFFF" />
                </View>
                <Text style={styles.optionLabel}>Facebook</Text>
              </TouchableOpacity>

              {/* 5. Copy Link */}
              <TouchableOpacity
                style={styles.optionItem}
                onPress={handleCopyLink}
                activeOpacity={0.8}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#F59E0B' }]}>
                  <Icon name="link" size={22} color="#FFFFFF" />
                </View>
                <Text style={styles.optionLabel}>Copy Link</Text>
              </TouchableOpacity>

              {/* 6. More / Other Apps */}
              <TouchableOpacity
                style={styles.optionItem}
                onPress={handleMoreApps}
                activeOpacity={0.8}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#64748B' }]}>
                  <Icon name="share-social" size={22} color="#FFFFFF" />
                </View>
                <Text style={styles.optionLabel}>More Apps</Text>
              </TouchableOpacity>
            </View>

            {/* Cancel Button */}
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Share to Yaro Inbox Selection Sheet */}
      <ShareToInboxModal
        visible={inboxModalVisible}
        onClose={() => {
          setInboxModalVisible(false);
          onClose();
        }}
        shareData={{
          kind,
          id: cleanId,
          name: label,
          image: targetImage,
          url: shareUrl,
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheetContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    alignItems: 'center',
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  sheetSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 18,
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    width: '100%',
    rowGap: 16,
    marginBottom: 20,
  },
  optionItem: {
    alignItems: 'center',
    width: '30%',
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  optionLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
    marginTop: 6,
    textAlign: 'center',
  },
  cancelBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
});
