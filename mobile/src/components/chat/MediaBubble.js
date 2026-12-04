import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, ActivityIndicator } from 'react-native';
import chatService from '../../services/chatService';

const TEAL = '#008080';

export default function MediaBubble({ message, isMine, onPressMedia }) {
  const [signedUrl, setSignedUrl] = useState(null);
  const [loading, setLoading] = useState(true);

  const isVideo = message.messageType === 'video';

  useEffect(() => {
    let isMounted = true;
    async function loadUrl() {
      try {
        const url = await chatService.getMediaUrl(message.conversationId, message.id);
        if (isMounted) {
          setSignedUrl(url);
          setLoading(false);
        }
      } catch {
        if (isMounted) setLoading(false);
      }
    }
    loadUrl();
    return () => { isMounted = false; };
  }, [message.id, message.conversationId]);

  const handlePress = () => {
    if (signedUrl && onPressMedia) {
      onPressMedia({
        url: signedUrl,
        type: isVideo ? 'video' : 'image',
        message,
      });
    }
  };

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={handlePress}
      activeOpacity={0.88}
      disabled={loading || !signedUrl}
    >
      {loading ? (
        <View style={styles.placeholderBox}>
          <ActivityIndicator size="small" color={isMine ? '#fff' : TEAL} />
          <Text style={[styles.loadingLabel, isMine && { color: '#fff' }]}>
            Loading {isVideo ? 'video' : 'photo'}...
          </Text>
        </View>
      ) : signedUrl ? (
        <View style={styles.imageWrapper}>
          <Image
            source={{ uri: signedUrl }}
            style={styles.mediaImage}
            resizeMode="cover"
          />

          {isVideo && (
            <View style={styles.videoOverlay}>
              <View style={styles.playBadge}>
                <Text style={styles.playIcon}>▶</Text>
              </View>
              {message.duration && (
                <View style={styles.durationBadge}>
                  <Text style={styles.durationText}>{message.duration}s</Text>
                </View>
              )}
            </View>
          )}
        </View>
      ) : (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>⚠️ Failed to load media</Text>
        </View>
      )}

      {message.content && !isVideo && (
        <Text style={[styles.captionText, isMine ? styles.captionMine : styles.captionTheirs]}>
          {message.content}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  placeholderBox: {
    width: 200,
    height: 140,
    backgroundColor: 'rgba(0,0,0,0.06)',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingLabel: {
    marginTop: 6,
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  imageWrapper: {
    width: 210,
    height: 160,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#000',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  videoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  playIcon: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    marginLeft: 3,
  },
  durationBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  durationText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  errorBox: {
    padding: 16,
    alignItems: 'center',
  },
  errorText: {
    fontSize: 12,
    color: '#ef4444',
    fontWeight: '600',
  },
  captionText: {
    fontSize: 13,
    marginTop: 6,
  },
  captionMine: {
    color: '#fff',
  },
  captionTheirs: {
    color: '#1e293b',
  },
});
