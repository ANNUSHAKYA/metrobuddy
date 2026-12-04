import React, { useState } from 'react';
import {
  Modal, View, Text, TouchableOpacity, Image,
  StyleSheet, SafeAreaView, ActivityIndicator,
  useWindowDimensions,
} from 'react-native';

const TEAL = '#008080';
const DARK = '#0f172a';

export default function MediaPreviewModal({
  visible,
  mediaAsset, // { uri, type: 'image' | 'video', duration, fileName, mimeType }
  isUploading,
  onSend,     // ({ isViewOnce })
  onCancel,
}) {
  const [isViewOnce, setIsViewOnce] = useState(false);
  const { width, height } = useWindowDimensions();

  if (!mediaAsset) return null;

  const isVideo = mediaAsset.type === 'video';

  const handleSend = () => {
    onSend({ isViewOnce });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.closeBtn} onPress={onCancel} disabled={isUploading}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            Preview {isVideo ? 'Video' : 'Photo'}
          </Text>
          <View style={{ width: 36 }} />
        </View>

        {/* Media Preview Box */}
        <View style={styles.previewArea}>
          <View style={[styles.mediaCard, { width: Math.min(width - 32, 400), height: Math.min(height * 0.55, 480) }]}>
            <Image
              source={{ uri: mediaAsset.uri }}
              style={styles.image}
              resizeMode="contain"
            />

            {isVideo && (
              <View style={styles.videoBadge}>
                <Text style={styles.videoBadgeText}>🎬 Video ({mediaAsset.duration || 0}s)</Text>
              </View>
            )}
          </View>
        </View>

        {/* Bottom Options & Actions */}
        <View style={styles.bottomCard}>
          {/* View-Once Toggle Selector */}
          <Text style={styles.modeLabel}>SENDING MODE</Text>
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeOption, !isViewOnce && styles.modeOptionActive]}
              onPress={() => setIsViewOnce(false)}
              activeOpacity={0.8}
            >
              <Text style={[styles.modeRadio, !isViewOnce && styles.modeRadioActive]}>
                {!isViewOnce ? '●' : '○'}
              </Text>
              <View>
                <Text style={[styles.modeTitle, !isViewOnce && styles.modeTitleActive]}>
                  Normal
                </Text>
                <Text style={styles.modeSub}>Can be opened anytime</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeOption, isViewOnce && styles.modeOptionActive]}
              onPress={() => setIsViewOnce(true)}
              activeOpacity={0.8}
            >
              <Text style={[styles.modeRadio, isViewOnce && styles.modeRadioActive]}>
                {isViewOnce ? '●' : '○'}
              </Text>
              <View>
                <Text style={[styles.modeTitle, isViewOnce && styles.modeTitleActive]}>
                  🔒 View Once
                </Text>
                <Text style={styles.modeSub}>Expires after 1 open</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} disabled={isUploading}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.sendBtn, isUploading && styles.sendBtnDisabled]}
              onPress={handleSend}
              disabled={isUploading}
            >
              {isUploading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.sendBtnText}>
                  Send {isViewOnce ? '🔒 View Once' : ''}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  previewArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  mediaCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  videoBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  bottomCard: {
    backgroundColor: '#1e293b',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  modeLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#334155',
    padding: 12,
    borderRadius: 12,
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  modeOptionActive: {
    borderColor: TEAL,
    backgroundColor: 'rgba(0,128,128,0.15)',
  },
  modeRadio: {
    fontSize: 16,
    color: '#94a3b8',
  },
  modeRadioActive: {
    color: TEAL,
    fontWeight: '900',
  },
  modeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  modeTitleActive: {
    color: '#fff',
  },
  modeSub: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: '#cbd5e1',
    fontWeight: '800',
    fontSize: 15,
  },
  sendBtn: {
    flex: 2,
    backgroundColor: TEAL,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.6,
  },
  sendBtnText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 15,
  },
});
