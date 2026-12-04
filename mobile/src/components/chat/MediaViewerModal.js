import React, { useState } from 'react';
import {
  Modal, View, Text, TouchableOpacity, Image,
  StyleSheet, SafeAreaView, useWindowDimensions,
  ActivityIndicator,
} from 'react-native';

const TEAL = '#008080';

export default function MediaViewerModal({
  visible,
  mediaData, // { url, type: 'image' | 'video', isViewOnce, message }
  onClose,
}) {
  const [loading, setLoading] = useState(true);
  const { width, height } = useWindowDimensions();

  if (!mediaData) return null;

  const isVideo = mediaData.type === 'video';
  const isViewOnce = !!mediaData.isViewOnce;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        {/* Top Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.closeBtnText}>✕ Close</Text>
          </TouchableOpacity>

          {isViewOnce && (
            <View style={styles.viewOnceBanner}>
              <Text style={styles.viewOnceBannerText}>🔒 View-Once (Will expire upon closing)</Text>
            </View>
          )}

          <View style={{ width: 60 }} />
        </View>

        {/* Media Content Display */}
        <View style={styles.contentArea}>
          {loading && (
            <View style={styles.loaderBox}>
              <ActivityIndicator size="large" color="#fff" />
            </View>
          )}

          <Image
            source={{ uri: mediaData.url }}
            style={[styles.fullImage, { width: width - 20, height: height * 0.75 }]}
            resizeMode="contain"
            onLoadEnd={() => setLoading(false)}
          />
        </View>

        {/* Bottom Safety Info */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            {isViewOnce
              ? 'This photo cannot be reopened after you leave this screen.'
              : 'Metro Buddy Protected Media'}
          </Text>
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
    paddingVertical: 10,
  },
  closeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  closeBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },
  viewOnceBanner: {
    backgroundColor: 'rgba(239,68,68,0.25)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  viewOnceBannerText: {
    color: '#fca5a5',
    fontSize: 11,
    fontWeight: '800',
  },
  contentArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  loaderBox: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    borderRadius: 8,
  },
  footer: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  footerText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
});
