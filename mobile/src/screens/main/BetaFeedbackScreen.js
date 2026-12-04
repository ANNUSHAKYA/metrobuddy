import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { betaService } from '../../services/betaService';
import analytics from '../../services/analyticsService';

const TEAL = '#008080';
const DARK = '#0f172a';
const BEIGE = '#F5F5DC';
const ACCENT_ORANGE = '#FF6F61';

const CATEGORIES = [
  { id: 'Bug', label: '🐛 Bug / Issue', desc: 'Something not working as expected' },
  { id: 'Matching issue', label: '🚆 Matching Quality', desc: 'Score or route compatibility feedback' },
  { id: 'Suggestion', label: '💡 Idea / Suggestion', desc: 'Feature or workflow enhancement' },
  { id: 'Safety concern', label: '🛡️ Safety Concern', desc: 'Privacy or commuter comfort issue' },
  { id: 'Other', label: '💬 General Feedback', desc: 'Overall thoughts on Delhi Metro Buddy' },
];

export default function BetaFeedbackScreen({ navigation }) {
  const [category, setCategory] = useState('Bug');
  const [rating, setRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!feedbackText.trim()) {
      Alert.alert('Feedback Required', 'Please enter a few words describing your experience or issue.');
      return;
    }

    setSubmitting(true);
    try {
      await betaService.submitFeedback({
        category,
        rating,
        feedbackText: feedbackText.trim(),
        screen: 'BetaFeedbackScreen',
      });

      analytics.trackEvent('feedback_submitted', {
        category,
        rating,
      });

      Alert.alert(
        'Thank You! 🌟',
        'Your feedback has been received. You are helping build a safer commuting network for Delhi NCR.',
        [
          {
            text: 'Back to Settings',
            onPress: () => navigation.goBack(),
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Submission Notice',
        err.error || 'Feedback recorded locally. Thank you for your support!'
      );
      navigation.goBack();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityLabel="Go back"
        >
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Beta Feedback</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Cohort Banner */}
        <View style={styles.cohortCard}>
          <View style={styles.badgeRow}>
            <View style={styles.betaBadge}>
              <Text style={styles.betaBadgeText}>CLOSED BETA 0.1.0</Text>
            </View>
            <Text style={styles.cohortSub}>Delhi NCR Commuter Cohort</Text>
          </View>
          <Text style={styles.cohortDesc}>
            Your insights directly guide route matching algorithms, safety safeguards, and commuter coordination.
          </Text>
        </View>

        {/* Category Picker */}
        <Text style={styles.sectionLabel}>SELECT CATEGORY</Text>
        <View style={styles.categoryContainer}>
          {CATEGORIES.map((cat) => {
            const isSelected = category === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[styles.categoryCard, isSelected && styles.categoryCardSelected]}
                onPress={() => setCategory(cat.id)}
                activeOpacity={0.7}
              >
                <View style={styles.catRadio}>
                  <View style={[styles.catRadioInner, isSelected && styles.catRadioInnerActive]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.catTitle, isSelected && styles.catTitleSelected]}>
                    {cat.label}
                  </Text>
                  <Text style={styles.catDesc}>{cat.desc}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Overall Experience Rating */}
        <Text style={styles.sectionLabel}>EXPERIENCE RATING</Text>
        <View style={styles.ratingCard}>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                style={styles.starBtn}
                onPress={() => setRating(star)}
                activeOpacity={0.7}
              >
                <Text style={[styles.starText, star <= rating && styles.starActive]}>
                  ★
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.ratingLabel}>
            {rating === 5 && '⭐⭐⭐⭐⭐ Exceptional'}
            {rating === 4 && '⭐⭐⭐⭐ Very Good'}
            {rating === 3 && '⭐⭐⭐ Average'}
            {rating === 2 && '⭐⭐ Needs Improvement'}
            {rating === 1 && '⭐ Poor Experience'}
          </Text>
        </View>

        {/* Feedback Input */}
        <Text style={styles.sectionLabel}>DETAILS & OBSERVATIONS</Text>
        <View style={styles.inputCard}>
          <TextInput
            style={styles.textInput}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
            placeholder="Describe what happened, what felt great, or what needs improvement (e.g. 'Station matching was instantaneous', or 'Encountered delay during call setup')..."
            placeholderTextColor="#94a3b8"
            value={feedbackText}
            onChangeText={setFeedbackText}
          />
        </View>

        {/* Privacy Note */}
        <View style={styles.privacyNote}>
          <Text style={styles.privacyIcon}>🔒</Text>
          <Text style={styles.privacyText}>
            Privacy guaranteed: Only device OS ({Platform.OS}) and app version (0.1.0-beta) are attached. Chat logs, voice files, and GPS coords are never sent.
          </Text>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
          activeOpacity={0.8}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.submitBtnText}>Submit Beta Report</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  backBtn: { padding: 4 },
  backIcon: { fontSize: 22, color: TEAL, fontWeight: '700' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: DARK },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 6 },

  cohortCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: TEAL,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  betaBadge: {
    backgroundColor: '#e6fffa',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#38b2ac',
  },
  betaBadgeText: { fontSize: 10, fontWeight: '800', color: TEAL, letterSpacing: 0.5 },
  cohortSub: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  cohortDesc: { fontSize: 13, color: '#475569', lineHeight: 18 },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginLeft: 4,
  },

  categoryContainer: { gap: 8, marginBottom: 20 },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  categoryCardSelected: {
    borderColor: TEAL,
    backgroundColor: '#f0fdf4',
  },
  catRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  catRadioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  catRadioInnerActive: {
    backgroundColor: TEAL,
  },
  catTitle: { fontSize: 14, fontWeight: '700', color: DARK, marginBottom: 2 },
  catTitleSelected: { color: TEAL },
  catDesc: { fontSize: 11, color: '#64748b' },

  ratingCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  starsRow: { flexDirection: 'row', gap: 12, marginBottom: 6 },
  starBtn: { padding: 4 },
  starText: { fontSize: 32, color: '#cbd5e1' },
  starActive: { color: '#f59e0b' },
  ratingLabel: { fontSize: 13, fontWeight: '700', color: '#475569' },

  inputCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minHeight: 130,
    marginBottom: 16,
  },
  textInput: {
    fontSize: 14,
    color: DARK,
    minHeight: 110,
    lineHeight: 20,
  },

  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 24,
    gap: 8,
  },
  privacyIcon: { fontSize: 16 },
  privacyText: { flex: 1, fontSize: 11, color: '#64748b', lineHeight: 16 },

  submitBtn: {
    backgroundColor: TEAL,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
