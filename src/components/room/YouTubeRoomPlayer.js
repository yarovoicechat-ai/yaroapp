import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Dimensions,
  Image,
  Linking,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getSocket } from '../../sockets';
import { apiUtil } from '../../utils/apiUtil';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const PLAYER_HEIGHT = Math.round((SCREEN_WIDTH * 9) / 16);

function formatTime(secs) {
  if (!secs || isNaN(secs) || secs < 0) return '00:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function YouTubeRoomPlayer({
  roomId,
  isHost = false,
  currentUser = null,
  initialSession = null,
  onOpenSearch,
  onClosePlayer,
  onFullscreenChange,
}) {
  const webViewRef = useRef(null);
  const [session, setSession] = useState(initialSession?.videoId ? initialSession : null);
  const [isPlaying, setIsPlaying] = useState(initialSession?.status ? initialSession.status === 'playing' : true);
  const [currentTime, setCurrentTime] = useState(Number(initialSession?.expectedCurrentTime || initialSession?.currentTime || 0));
  const [duration, setDuration] = useState(Number(initialSession?.durationSeconds || 0));
  const [playerReady, setPlayerReady] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [embedError, setEmbedError] = useState(false);
  const [useDirectMobileWeb, setUseDirectMobileWeb] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [progressBarWidth, setProgressBarWidth] = useState(SCREEN_WIDTH - 32);

  const onClosePlayerRef = useRef(onClosePlayer);
  onClosePlayerRef.current = onClosePlayer;
  const onFullscreenChangeRef = useRef(onFullscreenChange);
  onFullscreenChangeRef.current = onFullscreenChange;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const initialWebUriParamsRef = useRef({ key: '', start: 0, autoplay: 1 });
  const pendingSeekRef = useRef(null);
  const lastControlActionAtRef = useRef(0);

  const stopCurrentWebViewMedia = useCallback(() => {
    try {
      webViewRef.current?.injectJavaScript?.(`
        (function() {
          try {
            if (typeof window.__yaroStopAllMedia === 'function') {
              window.__yaroStopAllMedia();
            }
            if (window.player) {
              try { if (window.player.mute) window.player.mute(); } catch (e) {}
              try { if (window.player.pauseVideo) window.player.pauseVideo(); } catch (e) {}
              try { if (window.player.stopVideo) window.player.stopVideo(); } catch (e) {}
              try { if (window.player.destroy) window.player.destroy(); } catch (e) {}
              window.player = null;
            }
            var mediaEls = document.querySelectorAll('video, audio');
            for (var i = 0; i < mediaEls.length; i++) {
              try {
                mediaEls[i].muted = true;
                mediaEls[i].volume = 0;
                mediaEls[i].pause();
                mediaEls[i].removeAttribute('src');
                mediaEls[i].load();
              } catch (e) {}
            }
          } catch (e) {}
        })();
        true;
      `);
    } catch (_) {}
  }, []);

  useEffect(() => {
    onFullscreenChangeRef.current?.(isFullscreen);
  }, [isFullscreen]);

  useEffect(() => {
    return () => {
      stopCurrentWebViewMedia();
      onFullscreenChangeRef.current?.(false);
    };
  }, [stopCurrentWebViewMedia]);

  useEffect(() => {
    if (initialSession?.videoId) {
      setSession((prev) => {
        const sameVideo = prev?.videoId === initialSession.videoId;
        if (!sameVideo) {
          setEmbedError(false);
          setUseDirectMobileWeb(false);
          setPlayerReady(false);
          setLoading(true);
          pendingSeekRef.current = null;
        }
        return initialSession;
      });
      setIsPlaying(initialSession.status !== 'paused');
      if (typeof initialSession.expectedCurrentTime === 'number') {
        setCurrentTime(initialSession.expectedCurrentTime);
      } else if (typeof initialSession.currentTime === 'number') {
        setCurrentTime(initialSession.currentTime);
      }
      if (initialSession.durationSeconds) {
        setDuration(Number(initialSession.durationSeconds));
      }
    }
  }, [initialSession]);

  const controlsTimeoutRef = useRef(null);
  const lastSyncTimeRef = useRef(0);
  const currentRoomIdRef = useRef(roomId);
  currentRoomIdRef.current = roomId;

  // Auto-hide controls overlay after 4.5 seconds
  const pokeControls = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false);
    }, 4500);
  }, []);

  const toggleControls = useCallback(() => {
    setShowControls((prev) => {
      if (prev) {
        if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        return false;
      }
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 4500);
      return true;
    });
  }, []);

  useEffect(() => {
    pokeControls();
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [session?.videoId, pokeControls]);

  // Hardware back button handler: when in fullscreen, exit fullscreen instead of leaving room
  useEffect(() => {
    if (!isFullscreen) return;
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      setIsFullscreen(false);
      return true; // Prevent default room exit
    });
    return () => backHandler.remove();
  }, [isFullscreen]);

  // Auto-fallback to mobile YouTube web player if iframe embed hangs >10s without onReady
  useEffect(() => {
    if (!session?.videoId || playerReady || useDirectMobileWeb || embedError) return undefined;
    const t = setTimeout(() => {
      stopCurrentWebViewMedia();
      setUseDirectMobileWeb(true);
      setLoading(false);
    }, 10000);
    return () => clearTimeout(t);
  }, [session?.videoId, playerReady, useDirectMobileWeb, embedError, stopCurrentWebViewMedia]);

  // Fetch initial session state
  const syncWithServer = useCallback(async () => {
    if (!roomId) return;
    try {
      const res = await apiUtil.get(`/voice-club/rooms/${roomId}/watch`);
      const data = res?.data?.data || res?.data;
      if (data && data.videoId) {
        setSession(data);
        setIsPlaying(data.status === 'playing');
        if (typeof data.expectedCurrentTime === 'number') {
          setCurrentTime(data.expectedCurrentTime);
        }
      }
    } catch {
      // Ignore background sync errors
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  // Socket.IO real-time synchronization
  useEffect(() => {
    if (!roomId) return;
    let alive = true;
    syncWithServer();

    const socket = getSocket();
    if (!socket) return;

    const handleVideoSelected = (data) => {
      if (!alive || !data?.videoId) return;
      const sameVideo = sessionRef.current?.videoId === data.videoId;
      if (sameVideo) {
        // Ignore duplicate roomWatch:videoSelected echo for the already-active video to prevent double audio
        setSession((prev) => ({ ...(prev || {}), ...data }));
        return;
      }
      // Stop existing WebView media before switching key={webUriKey} so old audio never overlaps new video
      stopCurrentWebViewMedia();
      setSession(data);
      setEmbedError(false);
      setUseDirectMobileWeb(false);
      setPlayerReady(false);
      setIsPlaying(true);
      setCurrentTime(0);
      setLoading(true);
    };

    const handlePlaybackUpdated = (data) => {
      if (!alive || !data) return;
      if (data.action === 'play') {
        setIsPlaying(true);
        if (webViewRef.current?.injectJavaScript) {
          webViewRef.current.injectJavaScript(`
            if (window.player && window.player.playVideo) window.player.playVideo();
            true;
          `);
        }
      } else if (data.action === 'pause') {
        setIsPlaying(false);
        if (webViewRef.current?.injectJavaScript) {
          webViewRef.current.injectJavaScript(`
            if (window.player && window.player.pauseVideo) window.player.pauseVideo();
            true;
          `);
        }
      } else if (data.action === 'seek') {
        setCurrentTime(data.currentTime || 0);
        if (webViewRef.current?.injectJavaScript) {
          webViewRef.current.injectJavaScript(`
            if (window.player && window.player.seekTo) window.player.seekTo(${data.currentTime || 0}, true);
            true;
          `);
        }
      }
    };

    const handleSessionClosed = () => {
      if (!alive) return;
      setIsFullscreen(false);
      setSession(null);
      onClosePlayerRef.current && onClosePlayerRef.current();
    };

    const handleSyncState = (data) => {
      if (!alive || !data) return;
      const prevVid = sessionRef.current?.videoId;
      setSession(data);
      const shouldPlay = data.status !== 'paused';
      if (data.status === 'playing' || data.status === 'paused') {
        setIsPlaying(shouldPlay);
      }
      if (prevVid && data.videoId && prevVid === data.videoId && webViewRef.current?.injectJavaScript) {
        const targetTime = Number(data.expectedCurrentTime ?? data.currentTime ?? 0);
        webViewRef.current.injectJavaScript(`
          (function() {
            if (window.player) {
              try {
                var cur = window.player.getCurrentTime ? window.player.getCurrentTime() : 0;
                if (${targetTime} > 0 && Math.abs(cur - ${targetTime}) > 4 && window.player.seekTo) {
                  window.player.seekTo(${targetTime}, true);
                }
                if (${shouldPlay ? 'true' : 'false'}) {
                  if (window.player.playVideo) window.player.playVideo();
                } else {
                  if (window.player.pauseVideo) window.player.pauseVideo();
                }
              } catch (e) {}
            }
          })();
          true;
        `);
      }
    };

    socket.on('roomWatch:videoSelected', handleVideoSelected);
    socket.on('roomWatch:playbackUpdated', handlePlaybackUpdated);
    socket.on('roomWatch:sessionClosed', handleSessionClosed);
    socket.on('roomWatch:syncState', handleSyncState);

    // Initial sync request
    socket.emit('roomWatch:requestSync', { roomId });

    return () => {
      alive = false;
      socket.off('roomWatch:videoSelected', handleVideoSelected);
      socket.off('roomWatch:playbackUpdated', handlePlaybackUpdated);
      socket.off('roomWatch:sessionClosed', handleSessionClosed);
      socket.off('roomWatch:syncState', handleSyncState);
    };
  }, [roomId, syncWithServer]);

  // Play / Pause toggle (with clean replay from start when video reached the end)
  const handleTogglePlayPause = async () => {
    pokeControls();
    lastControlActionAtRef.current = Date.now();
    const totalDur = duration || session?.durationSeconds || 0;
    const isAtEnd = totalDur > 0 && currentTime >= totalDur - 1;
    const nextAction = isAtEnd ? 'play' : (isPlaying ? 'pause' : 'play');
    const nextTime = isAtEnd ? 0 : currentTime;
    if (isAtEnd) {
      setCurrentTime(0);
    }
    setIsPlaying(nextAction === 'play');

    // Direct local player command (never reloads WebView)
    if (webViewRef.current?.injectJavaScript) {
      if (nextAction === 'play') {
        webViewRef.current.injectJavaScript(`
          (function() {
            if (window.player) {
              ${isAtEnd ? 'if (window.player.seekTo) window.player.seekTo(0, true);' : ''}
              if (window.player.playVideo) window.player.playVideo();
            }
          })();
          true;
        `);
      } else {
        webViewRef.current.injectJavaScript('if (window.player && window.player.pauseVideo) window.player.pauseVideo(); true;');
      }
    }

    // Broadcast through backend API (server emits roomWatch:playbackUpdated once); fallback to socket only if HTTP fails
    try {
      if (isAtEnd) {
        await apiUtil.post(`/voice-club/rooms/${roomId}/watch/playback`, {
          action: 'seek',
          currentTime: 0,
        });
      }
      await apiUtil.post(`/voice-club/rooms/${roomId}/watch/playback`, {
        action: nextAction,
        currentTime: nextTime,
      });
    } catch {
      try {
        const socket = getSocket();
        if (socket) {
          if (isAtEnd) socket.emit('roomWatch:seek', { roomId, currentTime: 0 });
          socket.emit(`roomWatch:${nextAction}`, { roomId, currentTime: nextTime });
        }
      } catch (_) {}
    }
  };

  // Seek by offset (+10s / -10s)
  const handleSeekOffset = (seconds) => {
    pokeControls();
    const maxDur = duration || session?.durationSeconds || 9999;
    const target = Math.max(0, Math.min(currentTime + seconds, maxDur));
    setCurrentTime(target);

    if (webViewRef.current?.injectJavaScript) {
      webViewRef.current.injectJavaScript(`if (window.player && window.player.seekTo) window.player.seekTo(${target}, true); true;`);
    }

    try {
      const socket = getSocket();
      if (socket) {
        socket.emit('roomWatch:seek', { roomId, currentTime: target });
      }
      apiUtil.post(`/voice-club/rooms/${roomId}/watch/playback`, {
        action: 'seek',
        currentTime: target,
      });
    } catch {
      // Ignore
    }
  };

  // Direct Seek to specific second (from Progress Bar touch/scrub)
  const handleSeekTo = (targetSeconds) => {
    pokeControls();
    const maxDur = duration || session?.durationSeconds || 9999;
    const target = Math.max(0, Math.min(targetSeconds, maxDur));
    setCurrentTime(target);

    if (webViewRef.current?.injectJavaScript) {
      webViewRef.current.injectJavaScript(`if (window.player && window.player.seekTo) window.player.seekTo(${target}, true); true;`);
    }

    try {
      const socket = getSocket();
      if (socket) {
        socket.emit('roomWatch:seek', { roomId, currentTime: target });
      }
      apiUtil.post(`/voice-club/rooms/${roomId}/watch/playback`, {
        action: 'seek',
        currentTime: target,
      });
    } catch {
      // Ignore
    }
  };

  // Close Watch Session
  const handleClose = async () => {
    stopCurrentWebViewMedia();
    if (!isHost) {
      setIsFullscreen(false);
      onClosePlayer && onClosePlayer();
      return;
    }

    try {
      await apiUtil.post(`/voice-club/rooms/${roomId}/watch/close`, {});
    } catch {
      try {
        const socket = getSocket();
        if (socket) socket.emit('roomWatch:close', { roomId });
      } catch (_) {}
    } finally {
      setIsFullscreen(false);
      setSession(null);
      onClosePlayerRef.current && onClosePlayerRef.current();
    }
  };

  // Handle suggested video clicks inside player without leaving room
  const handleSuggestedVideoSelected = useCallback(async (newVideoId) => {
    if (!newVideoId || newVideoId === session?.videoId) return;
    stopCurrentWebViewMedia();
    setEmbedError(false);
    setUseDirectMobileWeb(false);
    setPlayerReady(false);
    setIsPlaying(true);
    setCurrentTime(0);
    setLoading(true);

    const newSessionData = {
      videoId: newVideoId,
      videoTitle: 'Suggested Video',
      channelTitle: 'YouTube',
      status: 'playing',
      currentTime: 0,
      selectedBy: currentUser?.name || 'Room Member',
    };
    setSession(prev => ({ ...(prev || {}), ...newSessionData }));

    try {
      await apiUtil.post(`/voice-club/rooms/${roomId}/watch/select`, newSessionData);
    } catch (err) {
      try {
        const socket = getSocket();
        if (socket) {
          socket.emit('roomWatch:selectVideo', { roomId, videoData: newSessionData });
        }
      } catch (_) {}
      console.warn('[YouTubeRoomPlayer] failed to sync suggested video selection:', err);
    }
  }, [session?.videoId, currentUser, roomId, stopCurrentWebViewMedia]);

  // Handle messages from WebView
  const handleMessage = (event) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.event === 'onSelectSuggestedVideo' && msg.videoId) {
        handleSuggestedVideoSelected(msg.videoId);
      } else if (msg.event === 'onReady') {
        setPlayerReady(true);
        setLoading(false);
        if (msg.duration) setDuration(msg.duration);
        const latestSession = sessionRef.current;
        const targetStart = pendingSeekRef.current ?? latestSession?.expectedCurrentTime;
        pendingSeekRef.current = null;
        if (targetStart && targetStart > 2) {
          webViewRef.current?.injectJavaScript(`
            if (window.player && window.player.seekTo) window.player.seekTo(${targetStart}, true);
            true;
          `);
        }
      } else if (msg.event === 'onCurrentTime') {
        setCurrentTime(msg.currentTime || 0);
        if (msg.duration && !durationRef.current) setDuration(msg.duration);

        // Drift check for normal members (non-host)
        const latestSession = sessionRef.current;
        if (!isHost && latestSession?.status === 'playing') {
          const now = Date.now();
          if (now - lastSyncTimeRef.current > 6000) {
            lastSyncTimeRef.current = now;
            const elapsed = (now - new Date(latestSession.lastUpdatedAt).getTime()) / 1000;
            const expected = (latestSession.currentTime || 0) + elapsed;
            const drift = Math.abs((msg.currentTime || 0) - expected);
            if (drift > 3 && expected < (durationRef.current || 9999)) {
              webViewRef.current?.injectJavaScript(`
                if (window.player && window.player.seekTo) window.player.seekTo(${expected}, true);
                true;
              `);
            }
          }
        }
      } else if (msg.event === 'onStateChange') {
        // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
        if (msg.videoId && msg.videoId !== sessionRef.current?.videoId) {
          handleSuggestedVideoSelected(msg.videoId);
        }
        const recentlyToggledLocally = Date.now() - lastControlActionAtRef.current < 900;
        if (!recentlyToggledLocally) {
          if (msg.data === 1) setIsPlaying(true);
          else if (msg.data === 2) setIsPlaying(false);
          else if (msg.data === 0) {
            setIsPlaying(false);
          }
        }
      } else if (msg.event === 'onError') {
        const code = Number(msg.code);
        let errorMsg = 'Playback error occurred';
        let isRestricted = false;

        if (code === 101 || code === 150 || code === 153) {
          // Uploader blocked iframe embedding or Error 153 -> stop iframe media first, then switch to m.youtube.com
          stopCurrentWebViewMedia();
          setUseDirectMobileWeb(true);
          setEmbedError(false);
          setLoading(false);
          return;
        }
        if (code === 2) {
          errorMsg = 'Invalid video ID or parameter.';
        } else if (code === 5) {
          stopCurrentWebViewMedia();
          setUseDirectMobileWeb(true);
          setEmbedError(false);
          setLoading(false);
          return;
        } else if (code === 100) {
          errorMsg = 'This video is unavailable, removed or private.';
          isRestricted = true;
        } else {
          errorMsg = `Playback error code: ${code}`;
        }

        setErrorMessage(errorMsg);
        setEmbedError(isRestricted);
        setLoading(false);
      }
    } catch {
      // Ignore non-json messages
    }
  };

  // Fallback if no active video selected
  if (!session?.videoId) {
    return (
      <View style={styles.placeholderContainer}>
        <View style={styles.placeholderContent}>
          <MaterialCommunityIcons name="youtube" size={42} color="#EF4444" />
          <Text style={styles.placeholderTitle}>YouTube Watch Together</Text>
          <Text style={styles.placeholderSub}>Watch and listen to YouTube videos with room members in real time</Text>
          {Boolean(isHost) && (
            <TouchableOpacity style={styles.searchPromptBtn} onPress={onOpenSearch} activeOpacity={0.85}>
              <Icon name="search" size={16} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.searchPromptText}>Search Video</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const embedHostBase = String(apiUtil?.defaults?.baseURL || 'https://api.yaroapp.in/api').replace(/\/api\/?$/, '');
  const webUriKey = `${session.videoId}-${useDirectMobileWeb ? 'mweb' : 'embed'}`;
  if (initialWebUriParamsRef.current.key !== webUriKey) {
    initialWebUriParamsRef.current = {
      key: webUriKey,
      start: Math.max(0, Math.floor(session?.expectedCurrentTime || currentTime || 0)),
      autoplay: isPlaying ? 1 : 0,
    };
  }
  const embedPlayerUrl = `${embedHostBase}/api/youtube/embed-player?videoId=${encodeURIComponent(session.videoId)}&start=${initialWebUriParamsRef.current.start}&autoplay=${initialWebUriParamsRef.current.autoplay}`;
  const mobileWatchUrl = `https://m.youtube.com/watch?v=${encodeURIComponent(session.videoId)}`;
  const mobileWebBridgeScript = useDirectMobileWeb
    ? `
      (function() {
        try {
          if (!document.getElementById('yaro-mweb-style')) {
            var st = document.createElement('style');
            st.id = 'yaro-mweb-style';
            st.innerHTML = 'html,body{background:#000!important;margin:0!important;padding:0!important;overflow:hidden!important;} ytm-mobile-topbar-renderer,.mobile-topbar-header,ytm-slim-video-information-renderer,ytm-item-section-renderer,ytm-comments-entry-point-header-renderer,.ytp-open-app-button,[data-open-app]{display:none!important;} #player-container-id,#player,.player-container,video{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:100vh!important;background:#000!important;object-fit:contain!important;}';
            document.head.appendChild(st);
          }
          function attachVideoBridge() {
            var videos = document.querySelectorAll('video');
            var v = videos[0];
            if (!v) return false;
            // Ensure no secondary/preview <video> plays alongside the main player
            for (var idx = 1; idx < videos.length; idx++) {
              try { videos[idx].muted = true; videos[idx].pause(); } catch (e) {}
            }
            try {
              var unmuteBtn = document.querySelector('.ytp-unmute, button[aria-label*="Unmute"], button[aria-label*="unmute"]');
              if (unmuteBtn) unmuteBtn.click();
              v.muted = false;
              v.volume = 1;
            } catch (e) {}
            if (!window.__yaroMwebBound) {
              window.__yaroMwebBound = true;
              window.__yaroStopAllMedia = function() {
                var allV = document.querySelectorAll('video, audio');
                for (var j = 0; j < allV.length; j++) {
                  try { allV[j].muted = true; allV[j].pause(); allV[j].removeAttribute('src'); allV[j].load(); } catch (e) {}
                }
              };
              window.player = {
                playVideo: function() { try { var el = document.querySelector('video'); if (el) { el.muted = false; el.play(); } } catch (e) {} },
                pauseVideo: function() { try { var el = document.querySelector('video'); if (el) el.pause(); } catch (e) {} },
                stopVideo: function() { try { window.__yaroStopAllMedia(); } catch (e) {} },
                seekTo: function(s) { try { var el = document.querySelector('video'); if (el && !isNaN(s)) el.currentTime = Number(s); } catch (e) {} },
                getCurrentTime: function() { var el = document.querySelector('video'); return el ? (el.currentTime || 0) : 0; },
                getDuration: function() { var el = document.querySelector('video'); return el && isFinite(el.duration) ? el.duration : 0; },
              };
              var send = function(obj) {
                try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch (e) {}
              };
              send({ event: 'onReady', duration: isFinite(v.duration) ? v.duration : 0 });
              v.addEventListener('play', function() { send({ event: 'onStateChange', data: 1, currentTime: v.currentTime || 0 }); });
              v.addEventListener('pause', function() { send({ event: 'onStateChange', data: 2, currentTime: v.currentTime || 0 }); });
              v.addEventListener('ended', function() { send({ event: 'onStateChange', data: 0, currentTime: v.currentTime || 0 }); });
              setInterval(function() {
                var el = document.querySelector('video');
                if (el) send({ event: 'onCurrentTime', currentTime: el.currentTime || 0, duration: isFinite(el.duration) ? el.duration : 0 });
              }, 1000);
            }
            return true;
          }
          if (!attachVideoBridge()) {
            var retries = 0;
            var t = setInterval(function() {
              retries += 1;
              if (attachVideoBridge() || retries > 20) clearInterval(t);
            }, 400);
          }
        } catch (e) {}
      })();
      true;
    `
    : undefined;

  const totalDur = duration || session?.durationSeconds || 0;
  const progressPercent = totalDur > 0 ? Math.min(100, Math.max(0, (currentTime / totalDur) * 100)) : 0;

  return (
    <View style={isFullscreen ? styles.fullscreenContainer : styles.playerContainer}>
      {isFullscreen && <StatusBar hidden={true} />}

      {/* Native YouTube WebView (HTTPS wrapper with automatic mobile-web fallback) */}
      {!embedError ? (
        <View style={styles.webContainer}>
          <WebView
            key={webUriKey}
            ref={webViewRef}
            source={{ uri: useDirectMobileWeb ? mobileWatchUrl : embedPlayerUrl }}
            originWhitelist={['*']}
            style={styles.webView}
            allowsInlineMediaPlayback={true}
            mediaPlaybackRequiresUserAction={false}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            thirdPartyCookiesEnabled={true}
            sharedCookiesEnabled={true}
            mixedContentMode="always"
            androidLayerType="hardware"
            allowsFullscreenVideo={true}
            injectedJavaScript={mobileWebBridgeScript}
            onLoadEnd={() => {
              if (useDirectMobileWeb) {
                setLoading(false);
                if (mobileWebBridgeScript) {
                  webViewRef.current?.injectJavaScript(mobileWebBridgeScript);
                }
              }
            }}
            onMessage={handleMessage}
            scrollEnabled={useDirectMobileWeb}
            bounces={false}
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={(request) => {
              const { url } = request;
              if (!url) return true;

              // 1. Core origins and hosted player wrapper
              if (
                url === 'about:blank' ||
                url.startsWith('https://api.yaroapp.in') ||
                url.startsWith('https://www.youtube.com') ||
                url.startsWith('https://m.youtube.com') ||
                url.startsWith('https://youtube.com') ||
                url.startsWith('https://yaroapp.in') ||
                url.startsWith('data:') ||
                url.startsWith('blob:')
              ) {
                // If playing in embedded mode and user taps a DIFFERENT suggested video link, sync it
                if (!useDirectMobileWeb) {
                  const ytWatchMatch = url.match(/(?:watch\?.*v=|youtu\.be\/)([\w-]{11})/);
                  if (ytWatchMatch && ytWatchMatch[1] && ytWatchMatch[1] !== session?.videoId) {
                    handleSuggestedVideoSelected(ytWatchMatch[1]);
                    return false;
                  }
                }
                return true;
              }

              // 2. YouTube iframe API, embed frames, video stream chunks, and assets MUST be allowed
              if (
                url.includes('/iframe_api') ||
                url.includes('/embed/') ||
                url.includes('/s/player/') ||
                url.includes('googlevideo.com') ||
                url.includes('ytimg.com') ||
                url.includes('ggpht.com') ||
                url.includes('googleapis.com') ||
                url.includes('gstatic.com') ||
                url.includes('youtube-nocookie.com') ||
                url.includes('doubleclick.net') ||
                url.includes('google.com/generate_204') ||
                url.includes('/api/stats/')
              ) {
                return true;
              }

              // 3. User clicked a video link / suggested video (e.g. youtu.be/...)
              const ytWatchMatch = url.match(/(?:watch\?.*v=|youtu\.be\/)([\w-]{11})/);
              if (ytWatchMatch && ytWatchMatch[1]) {
                const newId = ytWatchMatch[1];
                if (newId !== session?.videoId) {
                  handleSuggestedVideoSelected(newId);
                }
                return useDirectMobileWeb;
              }

              // 4. Block external navigation away from YARO (channels, external links, apps)
              if (
                url.startsWith('intent:') ||
                url.startsWith('vnd.youtube:') ||
                url.includes('/channel/') ||
                url.includes('/user/') ||
                url.includes('/c/') ||
                url.includes('accounts.google.com')
              ) {
                return false;
              }

              return true;
            }}
          />
        </View>
      ) : (
        /* Non-embeddable error card */
        <View style={styles.embedErrorContainer}>
          <MaterialCommunityIcons name="alert-circle-outline" size={36} color="#EF4444" />
          <Text style={styles.embedErrorTitle}>Playback Restricted</Text>
          <Text style={styles.embedErrorSub}>{errorMessage || 'This video cannot be played inside YARO. Open it on YouTube.'}</Text>
          <View style={styles.embedErrorActions}>
            <TouchableOpacity
              style={styles.openYtBtn}
              onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${session.videoId}`)}
            >
              <Text style={styles.openYtText}>Open in YouTube</Text>
            </TouchableOpacity>
            {Boolean(isHost) && (
              <TouchableOpacity style={styles.changeVideoBtn} onPress={onOpenSearch}>
                <Text style={styles.changeVideoText}>Pick Another</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* Tap catcher so users can always toggle controls back on after auto-hide */}
      {!embedError && (
        <TouchableWithoutFeedback testID="yt-touch-capture" onPress={toggleControls}>
          <View style={styles.touchCaptureLayer} />
        </TouchableWithoutFeedback>
      )}

      {/* Loading overlay */}
      {loading && (
        <View style={styles.playerLoadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color="#FFF" />
          <Text style={styles.playerLoadingText}>Connecting YouTube...</Text>
        </View>
      )}

      {/* Controls Overlay (Shown on tap, auto-hides after 4.5s) */}
      {showControls && (
        <View style={styles.controlsOverlay} pointerEvents="box-none">
          {/* Top Bar */}
          <View style={styles.topControlBar} pointerEvents="box-none">
            {isFullscreen ? (
              <TouchableOpacity
                style={styles.topRoundBtn}
                onPress={() => setIsFullscreen(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Icon name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <View style={styles.watchingTogetherBadge}>
                <View style={styles.liveRedDot} />
                <Text style={styles.watchingTogetherText}>Watching Together</Text>
              </View>
            )}

            <View style={styles.topTitleWrapper}>
              <Text style={styles.topVideoTitle} numberOfLines={1}>
                {session.videoTitle || session.title || 'YouTube Video'}
              </Text>
            </View>

            <View style={styles.topActionsRow}>
              {/* Search Video */}
              {Boolean(isHost) && (
                <TouchableOpacity
                  style={styles.topRoundBtn}
                  onPress={onOpenSearch}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Icon name="search" size={17} color="#FFFFFF" />
                </TouchableOpacity>
              )}

              {/* Toggle Fullscreen Button */}
              <TouchableOpacity
                style={styles.topRoundBtn}
                onPress={() => setIsFullscreen(!isFullscreen)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialCommunityIcons
                  name={isFullscreen ? 'fullscreen-exit' : 'fullscreen'}
                  size={20}
                  color="#FFFFFF"
                />
              </TouchableOpacity>

              {/* Close Button */}
              <TouchableOpacity
                style={styles.topRoundBtn}
                onPress={handleClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Center Playback Controls (Rewind 10s, Play/Pause, Forward 10s) */}
          {Boolean(isHost) && (
            <View style={styles.centerControlsRow} pointerEvents="box-none">
              <TouchableOpacity
                style={styles.centerSkipBtn}
                onPress={() => handleSeekOffset(-10)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="rewind-10" size={30} color="#FFFFFF" />
              </TouchableOpacity>

              <TouchableOpacity
                testID="yt-play-pause-btn"
                style={styles.centerPlayPauseBtn}
                onPress={handleTogglePlayPause}
                activeOpacity={0.85}
              >
                <Icon name={isPlaying ? 'pause' : 'play'} size={28} color="#FFFFFF" style={{ marginLeft: isPlaying ? 0 : 3 }} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.centerSkipBtn}
                onPress={() => handleSeekOffset(10)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="fast-forward-10" size={30} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}

          {/* Bottom Scrubber & Time Bar */}
          <View style={styles.bottomBarContainer} pointerEvents="box-none">
            {/* Scrubber Progress Bar Track */}
            <TouchableOpacity
              style={styles.progressBarTouchArea}
              activeOpacity={isHost ? 1 : 0.9}
              onLayout={(e) => {
                const w = e?.nativeEvent?.layout?.width;
                if (w > 0) setProgressBarWidth(w);
              }}
              onPress={(e) => {
                if (!isHost) return;
                const clickX = e.nativeEvent.locationX;
                const barWidth = progressBarWidth > 0 ? progressBarWidth : SCREEN_WIDTH - 32;
                if (barWidth > 0 && totalDur > 0) {
                  const ratio = Math.max(0, Math.min(1, clickX / barWidth));
                  handleSeekTo(ratio * totalDur);
                }
              }}
            >
              <View style={styles.progressBarTrack}>
                <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
                <View style={[styles.progressBarThumb, { left: `${Math.max(0, progressPercent - 2)}%` }]} />
              </View>
            </TouchableOpacity>

            {/* Time & Fullscreen Row */}
            <View style={styles.timeInfoRow}>
              <Text style={styles.timeLabel}>
                {formatTime(currentTime)} / {formatTime(totalDur)}
              </Text>

              <TouchableOpacity
                onPress={() => setIsFullscreen(!isFullscreen)}
                style={styles.bottomFullscreenBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <MaterialCommunityIcons
                  name={isFullscreen ? 'fullscreen-exit' : 'fullscreen'}
                  size={19}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  playerContainer: {
    width: SCREEN_WIDTH,
    height: PLAYER_HEIGHT,
    backgroundColor: '#000000',
    position: 'relative',
    overflow: 'hidden',
  },
  fullscreenContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
    zIndex: 99999,
    elevation: 999,
  },
  webContainer: {
    flex: 1,
    position: 'relative',
  },
  webView: {
    flex: 1,
    backgroundColor: '#000000',
  },
  touchCaptureLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    zIndex: 5,
  },
  controlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.40)',
    justifyContent: 'space-between',
    padding: 12,
    zIndex: 10,
  },
  topControlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  watchingTogetherBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  liveRedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EF4444',
    marginRight: 5,
  },
  watchingTogetherText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  topTitleWrapper: {
    flex: 1,
    marginHorizontal: 8,
  },
  topVideoTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topRoundBtn: {
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: 16,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  centerSkipBtn: {
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 22,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerPlayPauseBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(239, 68, 68, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#EF4444',
    shadowOpacity: 0.6,
    shadowRadius: 10,
  },
  bottomBarContainer: {
    width: '100%',
  },
  progressBarTouchArea: {
    width: '100%',
    paddingVertical: 8,
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 2,
    position: 'relative',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#EF4444',
    borderRadius: 2,
  },
  progressBarThumb: {
    position: 'absolute',
    top: -4,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  timeInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -2,
  },
  timeLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  bottomFullscreenBtn: {
    padding: 4,
  },
  playerLoadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 15,
  },
  playerLoadingText: {
    color: '#FFFFFF',
    fontSize: 12,
    marginTop: 8,
  },
  embedErrorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    padding: 16,
  },
  embedErrorTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 8,
  },
  embedErrorSub: {
    color: '#94A3B8',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  embedErrorActions: {
    flexDirection: 'row',
    gap: 10,
  },
  openYtBtn: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  openYtText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  changeVideoBtn: {
    backgroundColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  changeVideoText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  placeholderContainer: {
    width: SCREEN_WIDTH - 24,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    marginVertical: 6,
    padding: 16,
  },
  placeholderContent: {
    alignItems: 'center',
  },
  placeholderTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 6,
  },
  placeholderSub: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  searchPromptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EF4444',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  searchPromptText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
});
