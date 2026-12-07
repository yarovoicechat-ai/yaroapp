import React from 'react';
import Renderer, { act } from 'react-test-renderer';

const mockPick = jest.fn();
const mockKeepLocalCopy = jest.fn();
jest.mock('@react-native-documents/picker', () => ({
  pick: (...args) => mockPick(...args),
  keepLocalCopy: (...args) => mockKeepLocalCopy(...args),
}));

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(),
  launchImageLibrary: jest.fn(),
}));

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-vector-icons/MaterialIcons', () => 'MaterialIcons');
jest.mock('react-native-vector-icons/Ionicons', () => 'Ionicons');

import { pickAvatarGif, MAX_AVATAR_SIZE_BYTES } from '../utils/avatarMedia';
import AvatarSourceModal from '../components/profile/AvatarSourceModal';
import AssetImage from '../components/AssetImage';

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  mockPick.mockReset();
  mockKeepLocalCopy.mockReset();
  mockKeepLocalCopy.mockResolvedValue([{ status: 'success', localUri: 'file:///cache/cool.gif' }]);
});

describe('GIF Avatar Upload Support (up to 5 MB)', () => {
  test('enforces 5 MB max avatar constant', () => {
    expect(MAX_AVATAR_SIZE_BYTES).toBe(5 * 1024 * 1024);
  });

  test('pickAvatarGif accepts valid .gif up to 5 MB', async () => {
    mockPick.mockResolvedValueOnce([
      {
        uri: 'content://media/external/file/animated.gif',
        name: 'cool.gif',
        type: 'image/gif',
        size: 4.5 * 1024 * 1024,
      },
    ]);

    const picked = await pickAvatarGif();
    expect(mockPick).toHaveBeenCalledWith({
      type: ['image/gif'],
      allowMultiSelection: false,
    });
    expect(picked).toEqual({
      uri: 'file:///cache/cool.gif',
      type: 'image/gif',
      name: 'cool.gif',
      fileSize: 4.5 * 1024 * 1024,
      base64: null,
    });
  });

  test('pickAvatarGif rejects GIF larger than 5 MB', async () => {
    mockPick.mockResolvedValueOnce([
      {
        uri: 'content://media/external/file/huge.gif',
        name: 'huge.gif',
        type: 'image/gif',
        size: 5 * 1024 * 1024 + 1,
      },
    ]);

    await expect(pickAvatarGif()).rejects.toThrow(/5 MB size limit/i);
  });

  test('pickAvatarGif rejects non-GIF files and returns null on cancel', async () => {
    mockPick.mockResolvedValueOnce([
      {
        uri: 'content://media/external/file/photo.png',
        name: 'photo.png',
        type: 'image/png',
        size: 1024,
      },
    ]);
    await expect(pickAvatarGif()).rejects.toThrow(/valid animated GIF/i);

    mockPick.mockRejectedValueOnce({ code: 'OPERATION_CANCELED' });
    await expect(pickAvatarGif()).resolves.toBeNull();
  });

  test('AvatarSourceModal renders GIF option only when allowGif is true', async () => {
    const emptyStyles = {};
    const onSelectSource = jest.fn();
    let treeWithGif;
    let treeWithoutGif;
    try {
      await act(async () => {
        treeWithGif = Renderer.create(
          <AvatarSourceModal visible={true} onClose={jest.fn()} onSelectSource={onSelectSource} allowGif={true} styles={emptyStyles} />
        );
        treeWithoutGif = Renderer.create(
          <AvatarSourceModal visible={true} onClose={jest.fn()} onSelectSource={onSelectSource} allowGif={false} styles={emptyStyles} />
        );
      });
      expect(JSON.stringify(treeWithGif.toJSON())).toContain('Upload Animated GIF');
      expect(JSON.stringify(treeWithGif.toJSON())).toContain('5 MB');
      expect(JSON.stringify(treeWithoutGif.toJSON())).not.toContain('Upload Animated GIF');
    } finally {
      if (treeWithGif) await act(async () => treeWithGif.unmount());
      if (treeWithoutGif) await act(async () => treeWithoutGif.unmount());
    }
  });

  test('AssetImage disables software resize downsampling for animated GIFs', async () => {
    let gifTree;
    let jpgTree;
    try {
      await act(async () => {
        gifTree = Renderer.create(
          <AssetImage source={{ uri: 'https://res.cloudinary.com/yaro/image/upload/v1/anim.gif' }} resizeMethod="resize" style={{ width: 64, height: 64 }} />
        );
        jpgTree = Renderer.create(
          <AssetImage source={{ uri: 'https://res.cloudinary.com/yaro/image/upload/v1/pic.jpg' }} resizeMethod="resize" style={{ width: 64, height: 64 }} />
        );
      });
      const gifImg = gifTree.root.findByType('Image');
      const jpgImg = jpgTree.root.findByType('Image');
      expect(gifImg.props.resizeMethod).toBe('auto');
      expect(jpgImg.props.resizeMethod).toBe('resize');
    } finally {
      if (gifTree) await act(async () => gifTree.unmount());
      if (jpgTree) await act(async () => jpgTree.unmount());
    }
  });
});
