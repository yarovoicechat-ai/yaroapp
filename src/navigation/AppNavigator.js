import React, { useContext, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  Animated,
  Dimensions,
  StatusBar,
  Easing,
} from "react-native";
import { AuthContext } from "../context/AuthProvider";
import AuthStack from "./AuthNavigation";
import AppStack from "./AppStack";
import LinearGradient from "react-native-linear-gradient";

const AppLogo = require("../assets/app_icon.png");
const AuthWelcomeBackground = require("../assets/auth-welcome-collage.png");
const { width, height } = Dimensions.get("window");

const AnimatedSplash = ({ onFinish }) => {
  const scaleAnim = useRef(new Animated.Value(0.4)).current;
  const pulseGlow = useRef(new Animated.Value(1)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const fadeOutAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // 1. Unique Spring Bounce Entrance for Logo (0.4 -> 1.05 -> 1.0)
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 4,
      tension: 35,
      useNativeDriver: true,
    }).start();

    // 2. Continuous Glowing Pulsing Breathing Loop
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseGlow, {
          toValue: 1.18,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseGlow, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // 3. Floating Motion Loop
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -12,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // 4. Continuous Rotation for Background Aura Ring
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 5000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // 5. 5-Second Progress Bar Fill Animation (0% to 100%)
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 1800,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    // Fade out cleanly after 1s so startup feels fast and smooth
    const timer = setTimeout(() => {
      Animated.timing(fadeOutAnim, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true,
      }).start(() => {
        if (onFinish) onFinish();
      });
    }, 1000);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <Animated.View style={[styles.splashContainer, { opacity: fadeOutAnim }]}>
      <StatusBar barStyle="light-content" transparent backgroundColor="transparent" translucent />

      {/* Deep Rich Background with Scrim Overlay */}
      <Image source={AuthWelcomeBackground} style={styles.splashBgImage} resizeMode="cover" />
      <LinearGradient
        colors={["rgba(15, 8, 38, 0.42)", "rgba(30, 12, 66, 0.56)", "rgba(10, 5, 28, 0.82)"]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Animated Glowing Background Aura Ring */}
      <Animated.View
        style={[
          styles.glowAura,
          {
            transform: [
              { scale: pulseGlow },
              { rotate: spin },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={["rgba(192, 38, 211, 0.55)", "rgba(255, 45, 135, 0.30)", "rgba(124, 58, 237, 0.15)", "transparent"]}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      {/* Animated Floating Logo Section */}
      <Animated.View
        style={[
          styles.logoWrapper,
          {
            transform: [
              { scale: scaleAnim },
              { translateY: floatAnim },
            ],
          },
        ]}
      >
        {/* Neon Glow Box Shadow behind Logo */}
        <Animated.View
          style={[
            styles.logoGlowBackdrop,
            { transform: [{ scale: pulseGlow }] },
          ]}
        />

        {/* Official App Logo app_icon.png */}
        <Image source={AppLogo} style={styles.logoImage} resizeMode="contain" />
      </Animated.View>

      {/* Unique Progress Bar & Tagline Section at Bottom */}
      <View style={styles.loaderSection}>
        <Text style={styles.brandTitle}>Yaro</Text>
        <Text style={styles.taglineText}>Voice • Video • Live • Club</Text>

        {/* 5-Second Animated Progress Bar */}
      </View>
    </Animated.View>
  );
};

import { AppState } from "react-native";
import InAppUpdateService from "../services/InAppUpdateService";
import MandatoryUpdateScreen from "../components/MandatoryUpdateScreen";
import MaintenanceScreen from "../components/MaintenanceScreen";
import { executePendingDeepLink } from "../utils/deepLinkHandler";

export default function AppNavigator() {
  const { user, loading, isAuthenticated, maintenanceConfig, refreshSystemConfig } = useContext(AuthContext);
  const [splashFinished, setSplashFinished] = useState(false);
  const [updateStatus, setUpdateStatus] = useState({
    checking: true,
    needsUpdate: false,
    updateInfo: null,
  });

  const checkAppUpdate = async () => {
    try {
      const result = await InAppUpdateService.checkUpdateStatus();
      setUpdateStatus({
        checking: false,
        needsUpdate: result.needsUpdate,
        updateInfo: result,
      });
    } catch (err) {
      console.log('[APP_NAVIGATOR] Update check error:', err);
      setUpdateStatus((prev) => ({ ...prev, checking: false }));
    }
  };

  useEffect(() => {
    checkAppUpdate();

    // Re-check update status when application returns to active foreground
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        checkAppUpdate();
      }
    });

    return () => {
      subscription.remove();
      InAppUpdateService.removeListeners();
    };
  }, []);

  useEffect(() => {
    if (splashFinished && isAuthenticated && !updateStatus.needsUpdate) {
      const timer = setTimeout(() => {
        executePendingDeepLink();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [splashFinished, isAuthenticated, updateStatus.needsUpdate]);

  // Splash screen will show while checking update or while splash animation completes
  if (loading || !splashFinished || updateStatus.checking) {
    return <AnimatedSplash onFinish={() => setSplashFinished(true)} />;
  }

  // MANDATORY UPDATE GATE: Block application completely if update is required
  if (updateStatus.needsUpdate) {
    return (
      <MandatoryUpdateScreen
        updateInfo={updateStatus.updateInfo}
        onUpdateCompleted={() => checkAppUpdate()}
      />
    );
  }

  // MAINTENANCE MODE GATE: Show scheduled maintenance screen & resume countdown
  if (maintenanceConfig?.maintenanceMode) {
    return (
      <MaintenanceScreen
        message={maintenanceConfig.maintenanceMessage}
        resumeAt={maintenanceConfig.maintenanceResumeAt}
        onRetry={refreshSystemConfig}
      />
    );
  }

  return isAuthenticated ? <AppStack /> : <AuthStack />;
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0F0826",
  },
  splashBgImage: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
  },
  glowAura: {
    position: "absolute",
    width: width * 0.82,
    height: width * 0.82,
    borderRadius: (width * 0.82) / 2,
    overflow: "hidden",
    opacity: 0.45,
  },
  logoWrapper: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: height * 0.08,
  },
  logoGlowBackdrop: {
    position: "absolute",
    width: 174,
    height: 174,
    borderRadius: 46,
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    shadowColor: "#FF2D87",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 24,
    elevation: 18,
  },
  logoImage: {
    width: 156,
    height: 156,
    borderRadius: 36,
  },
  loaderSection: {
    alignItems: "center",
    position: "absolute",
    bottom: height * 0.08,
    width: "82%",
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: "900",
    color: "#FFFFFF",
    letterSpacing: 1.5,
    marginBottom: 6,
    textShadowColor: "rgba(192, 38, 211, 0.75)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  taglineText: {
    fontSize: 13,
    color: "#E9D5FF",
    fontWeight: "600",
    letterSpacing: 0.8,
    marginBottom: 16,
    textAlign: "center",
  },
  progressTrack: {
    width: "100%",
    height: 6,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 3,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    borderRadius: 3,
  },
});
