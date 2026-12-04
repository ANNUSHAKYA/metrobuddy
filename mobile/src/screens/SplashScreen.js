import React, { useEffect, useRef } from 'react';
import {
  View, Text, Animated, StyleSheet, StatusBar, Dimensions,
} from 'react-native';
import { useAuthStore } from '../store/useAuthStore';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';

export default function SplashScreen({ navigation }) {
  const { isAuthenticated, user, hasOnboarded, logout } = useAuthStore();

  const logoScale   = useRef(new Animated.Value(0.3)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const titleTY     = useRef(new Animated.Value(24)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const subtitleOpacity = useRef(new Animated.Value(0)).current;
  const pulse       = useRef(new Animated.Value(1)).current;
  const bgOpacity   = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale, { toValue: 1, tension: 80, friction: 6, useNativeDriver: true }),
        Animated.timing(logoOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(titleTY, { toValue: 0, duration: 340, useNativeDriver: true }),
        Animated.timing(titleOpacity, { toValue: 1, duration: 340, useNativeDriver: true }),
      ]),
      Animated.timing(subtitleOpacity, { toValue: 1, duration: 280, useNativeDriver: true }),
    ]).start(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.07, duration: 700, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        ])
      ).start();

      setTimeout(() => {
        Animated.timing(bgOpacity, { toValue: 0, duration: 350, useNativeDriver: true }).start(() => {
          if (isAuthenticated) {
            if (user?.isDeactivated) {
              logout();
              navigation.replace('Login');
            } else if (!user?.anonymousHandle || !user?.hasOnboarded) {
              navigation.replace('ProfileSetup');
            } else {
              navigation.replace('Home');
            }
          } else if (hasOnboarded) {
            navigation.replace('Login');
          } else {
            navigation.replace('Onboarding');
          }
        });
      }, 1800);
    });
  }, []);

  return (
    <Animated.View style={[styles.container, { opacity: bgOpacity }]}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />
      <View style={styles.blobTop} />
      <View style={styles.blobBottom} />

      <View style={styles.center}>
        <Animated.View style={[styles.logoWrap, { opacity: logoOpacity, transform: [{ scale: Animated.multiply(logoScale, pulse) }] }]}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoEmoji}>🚇</Text>
          </View>
          <View style={styles.glowRing} />
        </Animated.View>

        <Animated.Text style={[styles.title, { opacity: titleOpacity, transform: [{ translateY: titleTY }] }]}>
          Metro Buddy
        </Animated.Text>

        <Animated.Text style={[styles.subtitle, { opacity: subtitleOpacity }]}>
          Find your commute companion
        </Animated.Text>

        <Animated.View style={[styles.cityChip, { opacity: subtitleOpacity }]}>
          <Text style={styles.cityText}>🗺️  Delhi Metro Network</Text>
        </Animated.View>
      </View>

      <Animated.Text style={[styles.footer, { opacity: subtitleOpacity }]}>
        Safe · Anonymous · Social
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE, justifyContent: 'center', alignItems: 'center' },
  blobTop: { position: 'absolute', top: -80, right: -80, width: 260, height: 260, borderRadius: 130, backgroundColor: TEAL + '18' },
  blobBottom: { position: 'absolute', bottom: -100, left: -100, width: 320, height: 320, borderRadius: 160, backgroundColor: TEAL + '12' },
  center: { alignItems: 'center' },
  logoWrap: { alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  logoCircle: { width: 110, height: 110, borderRadius: 55, backgroundColor: TEAL, justifyContent: 'center', alignItems: 'center', shadowColor: TEAL, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.4, shadowRadius: 20, elevation: 12 },
  glowRing: { position: 'absolute', width: 132, height: 132, borderRadius: 66, borderWidth: 2, borderColor: TEAL + '40' },
  logoEmoji: { fontSize: 52 },
  title: { fontSize: 38, fontWeight: '900', color: TEAL, letterSpacing: -1, marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#64748b', fontWeight: '500', marginBottom: 16 },
  cityChip: { backgroundColor: TEAL + '18', paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: TEAL + '30' },
  cityText: { fontSize: 13, color: TEAL, fontWeight: '700', letterSpacing: 0.3 },
  footer: { position: 'absolute', bottom: 48, fontSize: 12, color: '#94a3b8', letterSpacing: 2, textTransform: 'uppercase', fontWeight: '600' },
});
