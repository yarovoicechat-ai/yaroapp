jest.mock('../utils/avatarUtil', () => ({
  getUserAvatar: jest.fn(() => ({ uri: 'https://api.yaroapp.in/uploads/avatars/male_default.webp' })),
  getCachedAvatarSource: jest.fn((uri) => ({ uri })),
}));
jest.mock('../components/SvgaView', () => {
  const React = require('react');
  const { View } = require('react-native');
  return function MockSvgaView(props) {
    return React.createElement(View, { testID: 'mock-svga-view', ...props });
  };
});
jest.mock('react-native-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');
  return function MockLinearGradient(props) {
    return React.createElement(View, props, props.children);
  };
});
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'MaterialCommunityIcons');
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { resolveFrameAsset, resolveEntryAssets, mergeCanonicalUser } from '../utils/cosmeticResolver';
import AvatarWithFrame from '../components/AvatarWithFrame';
import AssetImage from '../components/AssetImage';
import SvgaView from '../components/SvgaView';

test('another member frame is resolved from canonical and nested identity payloads', () => {
  const url = '/api/vip-assets/frame/vip_frame_2.svga';
  expect(resolveFrameAsset({ userId: 'other', effectiveIdentity: { avatarFrame: url } }).animationUrl)
    .toBe('https://api.yaroapp.in' + url);
  expect(resolveFrameAsset({ userId: 'other', equippedFrameAsset: url }).animationUrl)
    .toBe('https://api.yaroapp.in' + url);
});

test('another members entry payload retains their animation and explicit disabled slots', () => {
  const entry = { animationUrl: '/api/vip-assets/entry/vip_entry_2.svga' };
  expect(resolveEntryAssets({ user: { userId: 'other' }, entry }).entry.animationUrl)
    .toBe('https://api.yaroapp.in' + entry.animationUrl);
  expect(resolveEntryAssets({ entry: null, user: { equippedEntryAsset: entry } }).entry).toBeNull();
});

test('mergeCanonicalUser preserves cosmetics and avatar fields across partial seat updates', () => {
  const richPreviousUser = {
    userId: '1000000002',
    name: 'Naruto',
    image: 'https://api.yaroapp.in/uploads/avatar.jpg',
    avatar: 'https://api.yaroapp.in/uploads/avatar.jpg',
    equippedFrame: '/api/vip-assets/frame/vip_frame_5.svga',
    equippedFrameAsset: '/api/vip-assets/frame/vip_frame_5.svga',
    equippedVipId: 'vip_5',
  };
  const partialIncomingUser = {
    userId: '1000000002',
    name: 'Naruto',
  };
  const merged = mergeCanonicalUser(richPreviousUser, partialIncomingUser);
  expect(merged.equippedFrame).toBe('/api/vip-assets/frame/vip_frame_5.svga');
  expect(merged.equippedFrameAsset).toBe('/api/vip-assets/frame/vip_frame_5.svga');
  expect(merged.equippedVipId).toBe('vip_5');
});

test('custom uploaded non-SVGA frame is never overwritten by VIP or keyword SVGA frames', async () => {
  const customPngUrl = 'https://api.yaroapp.in/uploads/frames/golden_crown_custom_99.png';
  const vipUserWithCustomFrame = {
    userId: '1000000009',
    name: 'King Tester',
    vipLevel: 4,
    svipLevel: 2,
    equippedFrame: 'Golden Crown Frame',
    equippedFrameAsset: {
      id: 'frame_99',
      name: 'Golden Crown Frame',
      imageUrl: customPngUrl,
      animationUrl: '',
    },
  };

  const resolved = resolveFrameAsset(vipUserWithCustomFrame);
  expect(resolved.imageUrl).toBe(customPngUrl);
  expect(resolved.animationUrl).toBe('');

  let tree;
  await act(async () => {
    tree = renderer.create(<AvatarWithFrame user={vipUserWithCustomFrame} size={60} showOnlineDot={false} />);
  });

  const svgaViews = tree.root.findAllByType(SvgaView);
  expect(svgaViews.length).toBe(0);
  const frameImg = tree.root.findAllByType(AssetImage).find((node) => node.props.source?.uri === customPngUrl);
  expect(frameImg).toBeDefined();
  await act(async () => tree.unmount());
});
