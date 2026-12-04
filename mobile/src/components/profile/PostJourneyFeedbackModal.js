import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, Modal, StyleSheet,
  TextInput, ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { submitFeedback } from '../../services/profileService';
import { useAuthStore } from '../../store/useAuthStore';

const TEAL = '#008080';
const DARK = '#0f172a';

const TAGS = ['Friendly', 'On time', 'Respectful', 'Good conversation', 'Punctual', 'Safe'];

export default function PostJourneyFeedbackModal({
  visible, journeySessionId, toUserId, buddyHandle, onClose,
}) {
  const { user } = useAuthStore();
  const [rating, setRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async () => {
    if (rating === 0) {
      Alert.alert('Rating Required', 'Please select a star rating before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedback(user.id, {
        journeySessionId,
        toUserId,
        rating,
        tags: selectedTags,
        comment: comment.trim() || null,
      });
      Alert.alert('Thanks!', 'Your feedback helps keep Metro Buddy safe.', [
        { text: 'OK', onPress: onClose },
      ]);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to submit feedback.';
      if (msg.includes('already submitted')) {
        onClose();
      } else {
        Alert.alert('Error', msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.handle} />

          <Text style={styles.title}>How was your journey with{'\n'}{buddyHandle || 'your buddy'}?</Text>

          {/* Star Rating */}
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity key={star} onPress={() => setRating(star)} accessibilityLabel={`${star} star rating`}>
                <Text style={[styles.star, star <= rating && styles.starActive]}>★</Text>
              </TouchableOpacity>
            ))}
          </View>
          {rating > 0 && (
            <Text style={styles.ratingLabel}>
              {rating === 5 ? 'Excellent!' : rating === 4 ? 'Great' : rating === 3 ? 'Good' : rating === 2 ? 'Okay' : 'Not great'}
            </Text>
          )}

          {/* Compliment Tags */}
          {rating >= 3 && (
            <>
              <Text style={styles.tagsLabel}>What stood out? (optional)</Text>
              <View style={styles.tagsWrap}>
                {TAGS.map((tag) => (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.tag, selectedTags.includes(tag) && styles.tagSelected]}
                    onPress={() => toggleTag(tag)}
                    accessibilityLabel={`Tag: ${tag}`}
                  >
                    <Text style={[styles.tagText, selectedTags.includes(tag) && styles.tagTextSelected]}>
                      {tag}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {/* Optional Comment */}
          <TextInput
            style={styles.commentInput}
            value={comment}
            onChangeText={setComment}
            placeholder="Add a note (optional)..."
            placeholderTextColor="#94a3b8"
            maxLength={300}
            multiline
            numberOfLines={2}
            textAlignVertical="top"
            accessibilityLabel="Feedback comment"
          />

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity style={styles.skipBtn} onPress={onClose} accessibilityLabel="Skip feedback">
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.submitBtn, rating === 0 && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={submitting || rating === 0}
              accessibilityLabel="Submit feedback"
            >
              {submitting
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={styles.submitText}>Submit</Text>
              }
            </TouchableOpacity>
          </View>

          <Text style={styles.privacyNote}>🔒 Feedback is anonymous to the commuter. No personal info is shared.</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  card: {
    backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 24, paddingBottom: 32, paddingTop: 12,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#e2e8f0', alignSelf: 'center', marginBottom: 20 },
  title: { fontSize: 20, fontWeight: '900', color: DARK, textAlign: 'center', lineHeight: 28, marginBottom: 20 },

  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 8 },
  star: { fontSize: 40, color: '#e2e8f0' },
  starActive: { color: '#f59e0b' },
  ratingLabel: { textAlign: 'center', fontSize: 14, fontWeight: '700', color: '#f59e0b', marginBottom: 16 },

  tagsLabel: { fontSize: 13, fontWeight: '700', color: '#64748b', marginBottom: 10 },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  tag: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#f8fafc',
  },
  tagSelected: { borderColor: TEAL, backgroundColor: '#f0fdfa' },
  tagText: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  tagTextSelected: { color: TEAL, fontWeight: '800' },

  commentInput: {
    borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 14,
    color: DARK, fontWeight: '500', minHeight: 70, marginBottom: 20,
  },

  actions: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  skipBtn: {
    flex: 1, paddingVertical: 14, borderRadius: 14, borderWidth: 1.5,
    borderColor: '#e2e8f0', alignItems: 'center',
  },
  skipText: { fontSize: 15, fontWeight: '700', color: '#94a3b8' },
  submitBtn: { flex: 2, paddingVertical: 14, borderRadius: 14, backgroundColor: TEAL, alignItems: 'center' },
  submitBtnDisabled: { backgroundColor: '#94a3b8' },
  submitText: { fontSize: 15, fontWeight: '800', color: '#fff' },

  privacyNote: { textAlign: 'center', fontSize: 11, color: '#94a3b8', fontWeight: '500', lineHeight: 16 },
});
