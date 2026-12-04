import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import mediaService from '../../services/mediaService';
import chatService from '../../services/chatService';

const TEAL = '#008080';

export default function AudioBubble({ message, isMine }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);

  const durationSec = message.duration || 5;

  const handlePlayToggle = async () => {
    if (isPlaying) {
      await mediaService.pauseAudio();
      setIsPlaying(false);
      return;
    }

    setIsLoading(true);
    try {
      // Get signed URL for audio
      const signedUrl = await chatService.getMediaUrl(message.conversationId, message.id);
      if (!signedUrl) {
        setIsLoading(false);
        return;
      }

      setIsLoading(false);
      setIsPlaying(true);

      await mediaService.playAudio(
        signedUrl,
        (status) => {
          if (status.isLoaded && status.durationMillis) {
            const current = status.positionMillis / 1000;
            setCurrentSec(Math.round(current));
            setProgress(status.positionMillis / status.durationMillis);
          }
        },
        () => {
          setIsPlaying(false);
          setProgress(0);
          setCurrentSec(0);
        }
      );
    } catch (err) {
      setIsLoading(false);
      setIsPlaying(false);
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.playBtn, isMine ? styles.playBtnMine : styles.playBtnTheirs]}
        onPress={handlePlayToggle}
        disabled={isLoading}
        activeOpacity={0.8}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color={isMine ? '#fff' : TEAL} />
        ) : (
          <Text style={[styles.playIcon, isMine ? styles.playIconMine : styles.playIconTheirs]}>
            {isPlaying ? '⏸' : '▶'}
          </Text>
        )}
      </TouchableOpacity>

      <View style={styles.waveformCol}>
        {/* Waveform visual bars */}
        <View style={styles.waveBars}>
          {Array.from({ length: 18 }).map((_, i) => {
            const barProgress = i / 18;
            const isFilled = barProgress <= progress;
            const barHeight = 6 + Math.abs(Math.sin(i * 0.9 + (Number(message.id.slice(-2)) || 1))) * 14;

            return (
              <View
                key={i}
                style={[
                  styles.waveBar,
                  {
                    height: barHeight,
                    backgroundColor: isFilled
                      ? isMine ? '#fff' : TEAL
                      : isMine ? 'rgba(255,255,255,0.35)' : '#cbd5e1',
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Duration Timer */}
        <View style={styles.timeRow}>
          <Text style={[styles.timeLabel, isMine ? styles.timeLabelMine : styles.timeLabelTheirs]}>
            {isPlaying ? formatTime(currentSec) : formatTime(durationSec)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 190,
    paddingVertical: 2,
    gap: 10,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtnMine: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  playBtnTheirs: {
    backgroundColor: '#f0fdfa',
    borderWidth: 1,
    borderColor: '#ccfbf1',
  },
  playIcon: {
    fontSize: 14,
    fontWeight: '800',
  },
  playIconMine: {
    color: '#fff',
    marginLeft: 2,
  },
  playIconTheirs: {
    color: TEAL,
    marginLeft: 2,
  },
  waveformCol: {
    flex: 1,
  },
  waveBars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    height: 22,
  },
  waveBar: {
    width: 3,
    borderRadius: 1.5,
  },
  timeRow: {
    marginTop: 2,
  },
  timeLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  timeLabelMine: {
    color: 'rgba(255,255,255,0.7)',
  },
  timeLabelTheirs: {
    color: '#94a3b8',
  },
});
