import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, SafeAreaView,
  StyleSheet, StatusBar, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { useAuthStore } from '../../store/useAuthStore';
import { getMyProfile, updateMyProfile, uploadProfilePhoto } from '../../services/profileService';

const TEAL = '#008080';
const DARK = '#0f172a';
const BEIGE = '#F5F5DC';

const GENDER_OPTIONS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];

export default function EditProfileScreen({ navigation }) {
  const { user, setAuth } = useAuthStore();
  const token = useAuthStore((s) => s.token);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const data = await getMyProfile(user.id);
        setHandle(data.anonymousHandle || '');
        setBio(data.bio || '');
        setAge(data.age ? String(data.age) : '');
        setGender(data.gender || '');
      } catch (err) {
        console.warn('[EditProfile] load error:', err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id]);

  const handleSave = async () => {
    if (!handle.trim() || handle.trim().length < 2) {
      Alert.alert('Invalid Handle', 'Display name must be at least 2 characters.');
      return;
    }
    if (bio.length > 200) {
      Alert.alert('Bio too long', 'Bio must be at most 200 characters.');
      return;
    }
    if (age && (isNaN(parseInt(age)) || parseInt(age) < 18 || parseInt(age) > 99)) {
      Alert.alert('Invalid Age', 'Age must be between 18 and 99.');
      return;
    }

    setSaving(true);
    try {
      const result = await updateMyProfile(user.id, {
        handle: handle.trim(),
        bio: bio.trim() || null,
        age: age ? parseInt(age) : null,
        gender: gender || null,
      });

      if (result.success) {
        // Update auth store handle
        setAuth(token, { ...user, anonymousHandle: result.user.anonymousHandle });
        Alert.alert('Saved', 'Profile updated successfully.', [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'Failed to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color={TEAL} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel="Go back">
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
        <TouchableOpacity onPress={handleSave} style={styles.saveBtn} disabled={saving} accessibilityLabel="Save profile">
          {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.saveBtnText}>Save</Text>}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Handle */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>DISPLAY NAME</Text>
          <TextInput
            style={styles.input}
            value={handle}
            onChangeText={setHandle}
            placeholder="Your Metro Buddy name"
            placeholderTextColor="#94a3b8"
            maxLength={30}
            autoCorrect={false}
            accessibilityLabel="Display name"
          />
          <Text style={styles.fieldHint}>{handle.length}/30 — shown to your buddy. No real name needed.</Text>
        </View>

        {/* Bio */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>SHORT BIO</Text>
          <TextInput
            style={[styles.input, styles.inputMultiline]}
            value={bio}
            onChangeText={setBio}
            placeholder="Share a little about your commute or interests..."
            placeholderTextColor="#94a3b8"
            maxLength={200}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            accessibilityLabel="Short bio"
          />
          <Text style={styles.fieldHint}>{bio.length}/200 characters</Text>
        </View>

        {/* Age */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>AGE (optional)</Text>
          <TextInput
            style={styles.input}
            value={age}
            onChangeText={(t) => setAge(t.replace(/[^0-9]/g, ''))}
            placeholder="18–99"
            placeholderTextColor="#94a3b8"
            keyboardType="number-pad"
            maxLength={2}
            accessibilityLabel="Age"
          />
        </View>

        {/* Gender */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>GENDER (optional)</Text>
          <View style={styles.genderRow}>
            {GENDER_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.genderChip, gender === opt && styles.genderChipSelected]}
                onPress={() => setGender(gender === opt ? '' : opt)}
                accessibilityLabel={`Gender option: ${opt}`}
              >
                <Text style={[styles.genderChipText, gender === opt && styles.genderChipTextSelected]}>
                  {opt}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Privacy note */}
        <View style={styles.privacyNote}>
          <Text style={styles.privacyIcon}>🔒</Text>
          <Text style={styles.privacyText}>
            Your phone number, email, and exact location are never shared with other commuters.
          </Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14, backgroundColor: BEIGE,
  },
  backBtn: { padding: 4 },
  backIcon: { fontSize: 22, color: TEAL, fontWeight: '700' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: DARK },
  saveBtn: { backgroundColor: TEAL, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 8, minWidth: 70, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 8 },

  fieldGroup: { marginBottom: 20 },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: '#94a3b8', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 },
  input: {
    backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 15, fontWeight: '600', color: DARK, borderWidth: 1.5, borderColor: '#e2e8f0',
  },
  inputMultiline: { minHeight: 100, paddingTop: 14 },
  fieldHint: { fontSize: 12, color: '#94a3b8', marginTop: 6, fontWeight: '500' },

  genderRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  genderChip: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 24,
    borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#fff',
  },
  genderChipSelected: { borderColor: TEAL, backgroundColor: '#f0fdfa' },
  genderChipText: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  genderChipTextSelected: { color: TEAL, fontWeight: '800' },

  privacyNote: {
    flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#fff',
    borderRadius: 14, padding: 16, gap: 10, marginTop: 12,
  },
  privacyIcon: { fontSize: 20 },
  privacyText: { flex: 1, fontSize: 13, color: '#64748b', lineHeight: 19, fontWeight: '500' },
});
