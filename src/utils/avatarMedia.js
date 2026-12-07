import { PermissionsAndroid, Platform } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { pick, keepLocalCopy } from '@react-native-documents/picker';

export const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Standard, non-verification camera capture for user avatar/profile picture.
 */
export const pickAvatarCamera = async (cameraType = 'front') => {
  if (Platform.OS === 'android') {
    const permission = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      {
        title: 'Camera Permission',
        message: 'Camera access is required to take a profile photo.',
        buttonPositive: 'OK',
        buttonNegative: 'Cancel',
      },
    );
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error('Camera permission denied.');
    }
  }

  const result = await launchCamera({
    mediaType: 'photo',
    cameraType,
    quality: 0.85,
    maxWidth: 1200,
    maxHeight: 1200,
    saveToPhotos: false,
    includeBase64: true,
  });

  if (result.didCancel) return null;
  if (result.errorCode) throw new Error(result.errorMessage || 'Camera could not capture the photo.');
  const asset = result.assets?.[0];
  if (!asset?.uri) throw new Error('No photo was captured.');

  if ((asset.fileSize || 0) > MAX_AVATAR_SIZE_BYTES) {
    throw new Error('Selected photo exceeds the 5 MB size limit.');
  }

  return {
    uri: asset.uri,
    type: asset.type || 'image/jpeg',
    name: asset.fileName || `avatar-${Date.now()}.jpg`,
    width: asset.width,
    height: asset.height,
    fileSize: asset.fileSize,
    base64: asset.base64 || null,
  };
};

/**
 * Standard gallery picker for user avatar/profile picture.
 */
export const pickAvatarGallery = async () => {
  const result = await launchImageLibrary({
    mediaType: 'photo',
    quality: 0.85,
    maxWidth: 1200,
    maxHeight: 1200,
    includeBase64: true,
  });

  if (result.didCancel) return null;
  if (result.errorCode) throw new Error(result.errorMessage || 'Could not pick image from gallery.');
  const asset = result.assets?.[0];
  if (!asset?.uri) throw new Error('No image was selected.');

  if ((asset.fileSize || 0) > MAX_AVATAR_SIZE_BYTES) {
    throw new Error('Selected image exceeds the 5 MB size limit.');
  }

  const isGifAsset =
    String(asset.type || '').toLowerCase() === 'image/gif' ||
    /\.gif(?:[?#]|$)/i.test(String(asset.fileName || asset.uri || ''));

  return {
    uri: asset.uri,
    type: isGifAsset ? 'image/gif' : (asset.type || 'image/jpeg'),
    name: asset.fileName || `avatar-${Date.now()}.${isGifAsset ? 'gif' : 'jpg'}`,
    width: asset.width,
    height: asset.height,
    fileSize: asset.fileSize,
    base64: asset.base64 || null,
  };
};

/**
 * Animated GIF picker for avatar upload up to 5 MB.
 * Uses document picker so Android preserves all GIF frames without JPEG transcoding.
 */
const hasGifMagicHeader = async (uri) => {
  if (!uri || typeof fetch !== 'function') return null;
  try {
    const response = await fetch(uri);
    if (!response || typeof response.arrayBuffer !== 'function') return null;
    const buffer = await response.arrayBuffer();
    if (!buffer || buffer.byteLength < 4) return false;
    const bytes = new Uint8Array(buffer.slice(0, 4));
    // Match ASCII "GIF8" (GIF87a / GIF89a)
    return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
  } catch (_err) {
    return null;
  }
};

export const pickAvatarGif = async () => {
  try {
    const [result] = await pick({
      type: ['image/gif'],
      allowMultiSelection: false,
    });
    if (!result?.uri) return null;

    const rawName = String(result.name || result.fileName || '').trim();
    const mimeCandidates = [result.type, result.mimeType, result.nativeType]
      .map((val) => String(val || '').toLowerCase().trim().split(';')[0].trim())
      .filter(Boolean);
    const hasGifMime = mimeCandidates.some((mime) => mime === 'image/gif' || mime === 'gif');
    const hasExplicitNonGifMime = mimeCandidates.some(
      (mime) => mime !== 'image/gif' && mime !== 'gif' && mime !== 'application/octet-stream'
    );
    const hasGifExtension =
      /\.gif(?:[?#]|$)/i.test(rawName) || /\.gif(?:[?#]|$)/i.test(String(result.uri || ''));

    if (hasExplicitNonGifMime && !hasGifMime) {
      throw new Error('Please select a valid animated GIF (.gif) file.');
    }

    const fileSize = Number(result.size ?? result.fileSize ?? 0);
    if (fileSize > MAX_AVATAR_SIZE_BYTES) {
      throw new Error('Selected GIF exceeds the 5 MB size limit.');
    }

    const safeName = /\.gif$/i.test(rawName) ? rawName : `avatar-${Date.now()}.gif`;
    let resolvedUri = result.uri;

    // Convert Android content:// document URI into a real local file:// path for reliable FormData uploads
    if (typeof keepLocalCopy === 'function' && !String(result.uri).startsWith('file://')) {
      try {
        const copies = await keepLocalCopy({
          files: [{ uri: result.uri, fileName: safeName }],
          destination: 'cachesDirectory',
        });
        const firstCopy = Array.isArray(copies) ? copies[0] : copies;
        if (firstCopy?.status === 'success' && firstCopy?.localUri) {
          resolvedUri = firstCopy.localUri;
        }
      } catch (_copyErr) {
        // Fallback to original content:// URI if keepLocalCopy is unavailable
      }
    }

    if (!hasGifMime && !hasGifExtension) {
      const magicIsGif = await hasGifMagicHeader(resolvedUri);
      const trustedByPicker = result.hasRequestedType === true && !hasExplicitNonGifMime;
      if (magicIsGif === false || (magicIsGif === null && !trustedByPicker)) {
        throw new Error('Please select a valid animated GIF (.gif) file.');
      }
    }

    return {
      uri: resolvedUri,
      type: 'image/gif',
      name: safeName,
      fileSize,
      base64: null,
    };
  } catch (err) {
    const code = String(err?.code || '');
    if (code === 'DOCUMENT_PICKER_CANCELED' || code === 'OPERATION_CANCELED' || code === 'CANCELED') {
      return null;
    }
    throw err;
  }
};
