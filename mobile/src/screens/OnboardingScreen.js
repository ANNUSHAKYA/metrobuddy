import React, { useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet,
  StatusBar, Dimensions, SafeAreaView,
} from 'react-native';
import { useAuthStore } from '../store/useAuthStore';
import analytics from '../services/analyticsService';

const { width } = Dimensions.get('window');
const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';

const SLIDES = [
  {
    step: 1,
    badge: 'WELCOME TO METRO BUDDY',
    emoji: '🚇',
    title: 'Metro Buddy',
    tagline: 'Find someone traveling your way.',
    description: 'Transform your daily commute into a safer, social experience with fellow Delhi Metro travelers.',
    color: '#008080',
    cardBg: '#e6f5f5',
    featureItems: [
      { icon: '🗺️', text: 'Delhi Metro Network' },
      { icon: '🔒', text: '100% Anonymous & Private' },
      { icon: '⚡', text: 'Instant Smart Matching' },
    ],
  },
  {
    step: 2,
    badge: 'STEP 1 OF COMMUTE',
    emoji: '🧭',
    title: 'Plan your journey',
    tagline: 'Choose your route & schedule.',
    description: 'Set your departure station, destination, and travel time window so our matching engine can pair you accurately.',
    color: '#0284c7',
    cardBg: '#f0f9ff',
    featureItems: [
      { icon: '📍', text: 'Departure station' },
      { icon: '🏁', text: 'Destination station' },
      { icon: '⏰', text: 'Travel time window' },
    ],
  },
  {
    step: 3,
    badge: 'STEP 2 OF COMMUTE',
    emoji: '🤝',
    title: 'Meet & travel together',
    tagline: 'Connect with people taking a similar journey.',
    description: 'Review compatible travelers, send connection requests, and coordinate a safe meeting point at the platform.',
    color: '#7c3aed',
    cardBg: '#f5f3ff',
    featureItems: [
      { icon: '💬', text: 'Real-time text & voice chat' },
      { icon: '📍', text: 'Confirmed platform meeting spots' },
      { icon: '🚆', text: 'Live Journey Mode tracking' },
    ],
  },
  {
    step: 4,
    badge: 'COMMUNITY SAFETY',
    emoji: '🛡️',
    title: 'Your safety comes first',
    tagline: 'Built with safety at every step.',
    description: 'Meet in public places. Never share private contact info. You can block or report anyone at any time with one tap.',
    color: '#0f766e',
    cardBg: '#f0fdfa',
    featureItems: [
      { icon: '🏢', text: 'Always meet in public metro areas' },
      { icon: '🎭', text: 'Zero personal data revealed' },
      { icon: '🚫', text: 'Instant block & confidential reporting' },
    ],
  },
];

export default function OnboardingScreen({ navigation }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef(null);
  const setOnboarded = useAuthStore((s) => s.setOnboarded);

  const handleScroll = (e) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / width);
    if (idx >= 0 && idx < SLIDES.length) {
      setActiveIndex(idx);
    }
  };

  const goNext = () => {
    if (activeIndex < SLIDES.length - 1) {
      scrollRef.current?.scrollTo({ x: (activeIndex + 1) * width, animated: true });
    } else {
      finishOnboarding();
    }
  };

  const finishOnboarding = () => {
    analytics.trackOnboardingComplete();
    setOnboarded(true);
    navigation.replace('Login');
  };

  const handleSkip = () => {
    finishOnboarding();
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header Bar: Skip Button */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <Text style={styles.miniLogo}>🚇</Text>
          <Text style={styles.brandName}>Metro Buddy</Text>
        </View>
        <TouchableOpacity
          style={styles.skipBtn}
          onPress={handleSkip}
          activeOpacity={0.7}
          accessibilityLabel="Skip onboarding"
        >
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Swipable Slides */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      >
        {SLIDES.map((slide, idx) => (
          <View key={idx} style={[styles.slide, { width }]}>
            {/* Top Visual Card */}
            <View style={[styles.illustrationCard, { backgroundColor: slide.cardBg }]}>
              <Text style={styles.mainEmoji}>{slide.emoji}</Text>
              <View style={[styles.badgeChip, { backgroundColor: slide.color + '15' }]}>
                <Text style={[styles.badgeText, { color: slide.color }]}>{slide.badge}</Text>
              </View>
            </View>

            {/* Slide Content */}
            <View style={styles.contentWrap}>
              <Text style={[styles.title, { color: slide.color }]}>{slide.title}</Text>
              <Text style={styles.tagline}>{slide.tagline}</Text>
              <Text style={styles.description}>{slide.description}</Text>

              {/* Feature Highlights */}
              <View style={styles.featureList}>
                {slide.featureItems.map((item, fIdx) => (
                  <View key={fIdx} style={styles.featureRow}>
                    <Text style={styles.featureIcon}>{item.icon}</Text>
                    <Text style={styles.featureText}>{item.text}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Bottom Controls */}
      <View style={styles.bottomBar}>
        {/* Step dots */}
        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                activeIndex === i && styles.dotActive,
              ]}
            />
          ))}
        </View>

        {/* Action Button */}
        <TouchableOpacity
          style={styles.nextBtn}
          onPress={goNext}
          activeOpacity={0.85}
          accessibilityLabel={activeIndex === SLIDES.length - 1 ? 'Continue to login' : 'Next slide'}
        >
          <Text style={styles.nextText}>
            {activeIndex === SLIDES.length - 1 ? 'Continue →' : 'Next →'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 8,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniLogo: { fontSize: 20 },
  brandName: { fontSize: 16, fontWeight: '800', color: TEAL },
  skipBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,128,128,0.1)',
    borderRadius: 20,
  },
  skipText: { color: TEAL, fontWeight: '700', fontSize: 13 },
  slide: {
    paddingHorizontal: 28,
    paddingTop: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  illustrationCard: {
    width: '100%',
    borderRadius: 24,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  mainEmoji: { fontSize: 68, marginBottom: 14 },
  badgeChip: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 16,
  },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  contentWrap: { width: '100%', flex: 1, justifyContent: 'center' },
  title: {
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 16,
    fontWeight: '700',
    color: DARK,
    textAlign: 'center',
    marginBottom: 10,
  },
  description: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  featureList: {
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureIcon: { fontSize: 18 },
  featureText: { fontSize: 14, fontWeight: '600', color: DARK },
  bottomBar: {
    paddingHorizontal: 28,
    paddingBottom: 28,
    paddingTop: 12,
    alignItems: 'center',
    gap: 16,
  },
  dotsRow: { flexDirection: 'row', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#cbd5e1' },
  dotActive: { width: 26, backgroundColor: TEAL },
  nextBtn: {
    width: '100%',
    backgroundColor: TEAL,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  nextText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
