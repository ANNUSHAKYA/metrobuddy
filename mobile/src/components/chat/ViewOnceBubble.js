import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

const TEAL = '#008080';

export default function ViewOnceBubble({ message, isMine, onOpenViewOnce }) {
  const isConsumed = !!message.viewOnceConsumedAt;
  const isVideo = message.messageType === 'view_once_video';
  const label = isVideo ? 'Video · View Once' : 'Photo · View Once';

  const handlePress = () => {
    if (isConsumed) return;
    if (isMine) return; // Sender cannot consume their own view-once copy
    if (onOpenViewOnce) {
      onOpenViewOnce(message);
    }
  };

  return (
    <TouchableOpacity
      style={[
        styles.container,
        isMine ? styles.containerMine : styles.containerTheirs,
        isConsumed && styles.containerConsumed,
      ]}
      onPress={handlePress}
      disabled={isConsumed || isMine}
      activeOpacity={0.75}
    >
      <View style={[styles.iconCircle, isConsumed && styles.iconCircleConsumed]}>
        <Text style={styles.iconText}>{isConsumed ? '⊘' : isVideo ? '▶' : '📷'}</Text>
      </View>

      <View style={styles.textCol}>
        <Text
          style={[
            styles.titleText,
            isMine ? styles.textMine : styles.textTheirs,
            isConsumed && styles.textConsumed,
          ]}
        >
          {isConsumed ? 'Opened' : label}
        </Text>

        {!isConsumed && (
          <Text
            style={[
              styles.subText,
              isMine ? styles.subTextMine : styles.subTextTheirs,
            ]}
          >
            {isMine ? 'Single-view media sent' : '🔒 Tap to view once'}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    minWidth: 175,
    gap: 10,
  },
  containerMine: {},
  containerTheirs: {},
  containerConsumed: {
    opacity: 0.6,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,128,128,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: TEAL,
  },
  iconCircleConsumed: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
  },
  iconText: {
    fontSize: 16,
  },
  textCol: {
    flex: 1,
  },
  titleText: {
    fontSize: 14,
    fontWeight: '800',
  },
  textMine: {
    color: '#fff',
  },
  textTheirs: {
    color: '#1e293b',
  },
  textConsumed: {
    fontStyle: 'italic',
    color: '#94a3b8',
    fontWeight: '600',
  },
  subText: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  subTextMine: {
    color: 'rgba(255,255,255,0.7)',
  },
  subTextTheirs: {
    color: TEAL,
  },
});
