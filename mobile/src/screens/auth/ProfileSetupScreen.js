import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Alert,
  SafeAreaView, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, ActivityIndicator, Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import client from '../../api/client';
import { useAuthStore } from '../../store/useAuthStore';
import { uploadProfilePhoto } from '../../services/profileService';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';

export default function ProfileSetupScreen() {
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [photoUri, setPhotoUri] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const { token, user, updateUser, setOnboarded } = useAuthStore();

  const handlePickPhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Needed', 'Photo library access is needed to select a profile picture.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
      }
    } catch (err) {
      console.warn('Error picking image:', err.message);
    }
  };

  const handleSkipPhoto = () => {
    setPhotoUri(null);
  };

  const generateHandle = () => {
    const lines = ['Teal', 'Amber', 'Coral', 'Blue', 'Red', 'Silver', 'Gold'];
    const animals = ['Fox', 'Owl', 'Wolf', 'Bear', 'Hawk', 'Lynx'];
    const randomLine = lines[Math.floor(Math.random() * lines.length)];
    const randomAnimal = animals[Math.floor(Math.random() * animals.length)];
    const randomNum = Math.floor(Math.random() * 1000);
    setHandle(`${randomLine}${randomAnimal}_${randomNum}`);
  };

  const handleSubmit = async () => {
    if (!handle || handle.trim().length < 3) {
      Alert.alert('Handle Required', 'Please enter a commuter handle with at least 3 characters. This is required for matching.');
      return;
    }

    setLoading(true);
    try {
      let uploadedPath = null;
      if (photoUri && user?.id) {
        try {
          setUploadingPhoto(true);
          const uploadRes = await uploadProfilePhoto(user.id, photoUri);
          uploadedPath = uploadRes.photoUrl || uploadRes.profilePhotoPath;
        } catch (uploadErr) {
          console.warn('Photo upload warning:', uploadErr.message);
        } finally {
          setUploadingPhoto(false);
        }
      }

      const res = await client.post('/auth/profile', {
        token,
        handle: handle.trim(),
        bio: bio.trim() || null,
        age: age ? parseInt(age, 10) : null,
        gender: gender || null,
        profilePhotoPath: uploadedPath,
      });

      const updated = res.data.user;
      updateUser({ ...updated, hasOnboarded: true });
      setOnboarded(true);
    } catch (err) {
      Alert.alert('Setup Failed', err.response?.data?.error || 'Could not complete profile setup. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inner}
      >
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.badgeChip}>
              <Text style={styles.badgeText}>FINAL STEP · CREATE PROFILE</Text>
            </View>
            <Text style={styles.title}>Welcome Commuter! 🚇</Text>
            <Text style={styles.subtitle}>
              Set up your public commuter identity. Required fields are clearly marked; optional fields can be skipped anytime.
            </Text>
          </View>

          {/* Avatar Section */}
          <View style={styles.avatarSection}>
            <TouchableOpacity style={styles.avatarCircle} onPress={handlePickPhoto} activeOpacity={0.8}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.avatarImg} />
              ) : (
                <Text style={styles.avatarPlaceholder}>📷</Text>
              )}
            </TouchableOpacity>
            <View style={styles.photoActions}>
              <TouchableOpacity onPress={handlePickPhoto} style={styles.photoBtn}>
                <Text style={styles.photoBtnText}>{photoUri ? 'Change Photo' : 'Add Photo (Optional)'}</Text>
              </TouchableOpacity>
              {photoUri && (
                <TouchableOpacity onPress={handleSkipPhoto} style={styles.skipPhotoBtn}>
                  <Text style={styles.skipPhotoText}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Display Name / Handle (Required) */}
          <View style={styles.fieldCard}>
            <View style={styles.fieldLabelRow}>
              <Text style={styles.fieldLabel}>Display Name / Handle</Text>
              <Text style={styles.requiredBadge}>Required</Text>
            </View>
            <Text style={styles.fieldHint}>
              Shown to fellow commuters. Keeps your real name private.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. TealFox_42"
              placeholderTextColor="#94a3b8"
              value={handle}
              onChangeText={setHandle}
              autoCapitalize="none"
              maxLength={24}
            />
            <TouchableOpacity style={styles.generateBtn} onPress={generateHandle} activeOpacity={0.7}>
              <Text style={styles.generateText}>🎲 Generate Random Handle</Text>
            </TouchableOpacity>
          </View>

          {/* Short Bio (Optional) */}
          <View style={styles.fieldCard}>
            <View style={styles.fieldLabelRow}>
              <Text style={styles.fieldLabel}>Short Bio</Text>
              <Text style={styles.optionalBadge}>Optional</Text>
            </View>
            <Text style={styles.fieldHint}>
              Share a line about your commute, hobbies, or preferred metro line.
            </Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="e.g. Daily commuter on Yellow Line. Love tech & reading 📖"
              placeholderTextColor="#94a3b8"
              value={bio}
              onChangeText={setBio}
              multiline
              numberOfLines={3}
              maxLength={140}
            />
            <Text style={styles.charCount}>{bio.length}/140</Text>
          </View>

          {/* Age & Gender (Optional) */}
          <View style={styles.fieldCard}>
            <View style={styles.fieldLabelRow}>
              <Text style={styles.fieldLabel}>Demographics</Text>
              <Text style={styles.optionalBadge}>Optional</Text>
            </View>
            <View style={styles.rowInputs}>
              <View style={styles.halfCol}>
                <Text style={styles.subLabel}>Age</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 24"
                  placeholderTextColor="#94a3b8"
                  value={age}
                  onChangeText={setAge}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.halfCol}>
                <Text style={styles.subLabel}>Gender</Text>
                <View style={styles.genderRow}>
                  {['Female', 'Male', 'Other'].map((g) => (
                    <TouchableOpacity
                      key={g}
                      style={[styles.genderChip, gender === g && styles.genderChipSelected]}
                      onPress={() => setGender(gender === g ? '' : g)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.genderText, gender === g && styles.genderTextSelected]}>
                        {g}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={styles.submitText}>
                  {uploadingPhoto ? 'Uploading photo…' : 'Setting up profile…'}
                </Text>
              </View>
            ) : (
              <Text style={styles.submitText}>Create Profile & Start Commuting 🚀</Text>
            )}
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BEIGE },
  inner: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 16 },
  header: { alignItems: 'center', marginBottom: 20 },
  badgeChip: {
    backgroundColor: 'rgba(0,128,128,0.12)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    marginBottom: 10,
  },
  badgeText: { color: TEAL, fontWeight: '800', fontSize: 11, letterSpacing: 0.5 },
  title: { fontSize: 26, fontWeight: '900', color: TEAL, marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 20 },
  avatarSection: { alignItems: 'center', marginBottom: 20 },
  avatarCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: TEAL,
    overflow: 'hidden',
    marginBottom: 8,
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarPlaceholder: { fontSize: 36 },
  photoActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photoBtn: { paddingVertical: 4 },
  photoBtnText: { color: TEAL, fontWeight: '700', fontSize: 13 },
  skipPhotoBtn: { paddingVertical: 4 },
  skipPhotoText: { color: '#ef4444', fontWeight: '600', fontSize: 13 },
  fieldCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  fieldLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  fieldLabel: { fontSize: 15, fontWeight: '800', color: DARK },
  requiredBadge: { fontSize: 11, fontWeight: '800', color: TEAL, backgroundColor: '#f0fdfa', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  optionalBadge: { fontSize: 11, fontWeight: '600', color: '#94a3b8' },
  fieldHint: { fontSize: 12, color: '#64748b', marginBottom: 12 },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: DARK,
  },
  textArea: { height: 74, textAlignVertical: 'top' },
  charCount: { alignSelf: 'flex-end', fontSize: 11, color: '#94a3b8', marginTop: 4 },
  generateBtn: { alignSelf: 'flex-end', marginTop: 8 },
  generateText: { color: TEAL, fontWeight: '700', fontSize: 13 },
  rowInputs: { flexDirection: 'row', gap: 12 },
  halfCol: { flex: 1 },
  subLabel: { fontSize: 13, fontWeight: '700', color: DARK, marginBottom: 6 },
  genderRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  genderChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  genderChipSelected: { backgroundColor: TEAL, borderColor: TEAL },
  genderText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  genderTextSelected: { color: '#fff' },
  submitBtn: {
    backgroundColor: TEAL,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
    marginTop: 8,
  },
  submitBtnDisabled: { opacity: 0.7 },
  submitText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
