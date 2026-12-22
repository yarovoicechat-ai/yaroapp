import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil, apiPublic } from '../../utils/apiUtil';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function YouTubeSearchModal({
  visible,
  onClose,
  onSelectVideo,
  roomId,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [videos, setVideos] = useState([]);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [error, setError] = useState('');
  const latestRequestIdRef = useRef(0);
  const searchDebounceRef = useRef(null);

  const fetchVideos = useCallback(async (query = '', pageToken = '', isAppend = false) => {
    const requestId = ++latestRequestIdRef.current;
    if (isAppend) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setError('');
    }
    try {
      const q = String(query || '').trim();
      const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
      let res;
      try {
        res = await apiUtil.get(`/voice-club/youtube/search?q=${encodeURIComponent(q)}${tokenParam}`);
      } catch (firstErr) {
        try {
          res = await apiUtil.get(`/youtube/search?q=${encodeURIComponent(q)}${tokenParam}`);
        } catch (secondErr) {
          // Public unauthenticated fallback if auth token is invalid or expired
          res = await apiPublic.get(`/youtube/search?q=${encodeURIComponent(q)}${tokenParam}`);
        }
      }

      if (requestId !== latestRequestIdRef.current) return;

      const list = res?.data?.data?.items || res?.data?.items || [];
      const items = Array.isArray(list) ? list : [];
      const nextToken = res?.data?.data?.nextPageToken || res?.data?.nextPageToken || null;
      setNextPageToken(nextToken);

      if (isAppend) {
        setVideos(prev => {
          const existingIds = new Set(prev.map(v => v.videoId));
          const newItems = items.filter(v => !existingIds.has(v.videoId));
          return [...prev, ...newItems];
        });
      } else {
        setVideos(items);
        if (items.length === 0 && q) {
          setError('No videos found for this search. Try searching another song or artist.');
        }
      }
    } catch (err) {
      if (requestId !== latestRequestIdRef.current) return;
      if (err?.response?.status === 401) {
        try {
          const q = String(query || '').trim();
          const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
          const publicRes = await apiPublic.get(`/youtube/search?q=${encodeURIComponent(q)}${tokenParam}`);
          if (requestId !== latestRequestIdRef.current) return;
          const pList = publicRes?.data?.data?.items || publicRes?.data?.items || [];
          setVideos(Array.isArray(pList) ? pList : []);
          setNextPageToken(publicRes?.data?.data?.nextPageToken || publicRes?.data?.nextPageToken || null);
          return;
        } catch {}
      }
      if (err?.code === 'ECONNABORTED' || String(err?.message || '').toLowerCase().includes('network')) {
        setError('Internet connection unavailable. Please check your network.');
      } else if (err?.response?.status === 403) {
        setError(err?.response?.data?.message || 'Video Access Denied: You do not have permission to search or play videos. Please request permission from Admin Panel.');
      } else if (err?.response?.status === 500) {
        setError('Search service temporarily unavailable. Please try again.');
      } else {
        setError(err?.response?.data?.message || 'Unable to load YouTube videos. Tap Retry to try again.');
      }
    } finally {
      if (requestId === latestRequestIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  const handleLoadMore = () => {
    if (loading || loadingMore || !nextPageToken) return;
    fetchVideos(searchQuery, nextPageToken, true);
  };

  useEffect(() => {
    if (!visible) return undefined;
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    const trimmed = String(searchQuery || '').trim();
    if (!trimmed) {
      fetchVideos('', '', false);
      return undefined;
    }
    searchDebounceRef.current = setTimeout(() => {
      setNextPageToken(null);
      fetchVideos(trimmed, '', false);
    }, 450);
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [visible, searchQuery, fetchVideos]);

  const handleCategoryPress = (cat) => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    const query = cat === 'All' ? '' : cat;
    setSearchQuery(query);
    setNextPageToken(null);
    fetchVideos(query, '', false);
  };

  const handleSearchSubmit = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    Keyboard.dismiss();
    setNextPageToken(null);
    fetchVideos(searchQuery, '', false);
  };

  const handleClear = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setSearchQuery('');
    setNextPageToken(null);
    fetchVideos('', '', false);
  };

  const handleSelect = (video) => {
    if (!video?.videoId) return;
    onSelectVideo && onSelectVideo(video);
    onClose && onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.container}>
        {/* Header Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Icon name="arrow-back" size={24} color="#1E293B" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Watch video together</Text>
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={() => fetchVideos(searchQuery)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Icon name="refresh" size={22} color="#1E293B" />
          </TouchableOpacity>
        </View>

        {/* Search Bar Input */}
        <View style={styles.searchBarContainer}>
          <View style={styles.searchInputRow}>
            <TouchableOpacity onPress={handleSearchSubmit} style={{ marginRight: 8 }}>
              <Icon name="search" size={20} color="#64748B" />
            </TouchableOpacity>
            <TextInput
              style={styles.searchInput}
              placeholder="Search Youtube Videos"
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearchSubmit}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {Boolean(searchQuery) && (
              <TouchableOpacity onPress={handleClear} style={{ padding: 4 }}>
                <Icon name="close-circle" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={handleSearchSubmit}
              activeOpacity={0.8}
              style={{
                backgroundColor: '#EF4444',
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
                marginLeft: 6,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Search</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Filter Category Pills */}
        <View style={{ marginBottom: 6 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryPillsScroll}>
            {['All', 'Trending', 'Hindi Hits', 'Punjabi', 'Party Songs', 'Romantic', 'Arijit Singh', 'Honey Singh', 'Lo-Fi', 'English'].map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.categoryPill,
                  (searchQuery === cat || (!searchQuery && cat === 'All')) && styles.categoryPillActive,
                ]}
                onPress={() => handleCategoryPress(cat)}
              >
                <Text
                  style={[
                    styles.categoryPillText,
                    (searchQuery === cat || (!searchQuery && cat === 'All')) && styles.categoryPillTextActive,
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Section Heading */}
        <View style={styles.sectionHeadingRow}>
          <Text style={styles.sectionHeadingText}>
            {searchQuery.trim() ? 'Search results' : 'Trending'}
          </Text>
        </View>

        {/* Loading Spinner */}
        {loading && (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#EF4444" />
            <Text style={styles.loadingText}>Searching YouTube...</Text>
          </View>
        )}

        {/* Error Alert */}
        {Boolean(error) && !loading && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => fetchVideos(searchQuery)} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Video Results List with Infinite Scroll */}
        {!loading && (
          <FlatList
            style={styles.videoList}
            contentContainerStyle={styles.videoListContent}
            showsVerticalScrollIndicator={false}
            data={videos}
            keyExtractor={(item) => String(item.videoId)}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.5}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.videoCard}
                onPress={() => handleSelect(item)}
                activeOpacity={0.8}
              >
                {/* Thumbnail with duration badge */}
                <View style={styles.thumbnailWrapper}>
                  <Image
                    source={{ uri: item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg` }}
                    style={styles.thumbnail}
                    resizeMode="cover"
                  />
                  <View style={styles.durationBadge}>
                    <Text style={styles.durationText}>{item.duration || '03:45'}</Text>
                  </View>
                </View>

                {/* Video Info: Title & Subtitle */}
                <View style={styles.videoInfo}>
                  <Text style={styles.videoTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.channelTitle} numberOfLines={1}>
                    {item.channelTitle || 'YouTube'}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
            ListFooterComponent={
              loadingMore ? (
                <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color="#EF4444" />
                </View>
              ) : null
            }
            ListEmptyComponent={
              !error ? (
                <View style={styles.emptyBox}>
                  <MaterialCommunityIcons name="youtube" size={48} color="#CBD5E1" />
                  <Text style={styles.emptyText}>No videos found</Text>
                </View>
              ) : null
            }
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: 44,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  refreshBtn: {
    padding: 4,
  },
  searchBarContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  categoryPillsScroll: {
    paddingHorizontal: 16,
    gap: 8,
    paddingBottom: 6,
  },
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryPillActive: {
    backgroundColor: '#EF4444',
    borderColor: '#DC2626',
  },
  categoryPillText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#0F172A',
    padding: 0,
  },
  sectionHeadingRow: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  sectionHeadingText: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  videoList: {
    flex: 1,
  },
  videoListContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  videoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  thumbnailWrapper: {
    position: 'relative',
    width: 140,
    height: 84,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  durationBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  durationText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  videoInfo: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'center',
  },
  videoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    lineHeight: 19,
    marginBottom: 4,
  },
  channelTitle: {
    fontSize: 12,
    color: '#64748B',
  },
  loadingBox: {
    paddingTop: 60,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#64748B',
  },
  errorBox: {
    padding: 24,
    alignItems: 'center',
  },
  errorText: {
    color: '#EF4444',
    fontSize: 14,
    marginBottom: 12,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
  },
  retryText: {
    color: '#0F172A',
    fontWeight: 'bold',
  },
  emptyBox: {
    paddingTop: 80,
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 8,
    color: '#94A3B8',
    fontSize: 14,
  },
});
