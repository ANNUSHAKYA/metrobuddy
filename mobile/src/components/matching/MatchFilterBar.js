import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';

const TEAL = '#008080';
const DARK = '#0f172a';

export default function MatchFilterBar({
  sortBy = 'best_match',
  onSortChange,
  sameDestinationOnly = false,
  onToggleSameDestination,
  verifiedOnly = false,
  onToggleVerifiedOnly,
  timeWindow = 30,
  onTimeWindowChange,
}) {
  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Sort Options */}
        <TouchableOpacity
          style={[styles.pill, sortBy === 'best_match' && styles.pillActive]}
          onPress={() => onSortChange && onSortChange('best_match')}
          activeOpacity={0.7}
        >
          <Text style={[styles.pillText, sortBy === 'best_match' && styles.pillTextActive]}>
            ⚡ Best Match
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.pill, sortBy === 'time' && styles.pillActive]}
          onPress={() => onSortChange && onSortChange('time')}
          activeOpacity={0.7}
        >
          <Text style={[styles.pillText, sortBy === 'time' && styles.pillTextActive]}>
            ⏱️ Closest Time
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.pill, sortBy === 'overlap' && styles.pillActive]}
          onPress={() => onSortChange && onSortChange('overlap')}
          activeOpacity={0.7}
        >
          <Text style={[styles.pillText, sortBy === 'overlap' && styles.pillTextActive]}>
            🚇 Overlap
          </Text>
        </TouchableOpacity>

        {/* Vertical Divider */}
        <View style={styles.divider} />

        {/* Filter: Same Destination */}
        <TouchableOpacity
          style={[styles.filterPill, sameDestinationOnly && styles.filterPillActive]}
          onPress={onToggleSameDestination}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterPillText, sameDestinationOnly && styles.filterPillTextActive]}>
            📍 Same Destination
          </Text>
        </TouchableOpacity>

        {/* Filter: Verified Commuters */}
        <TouchableOpacity
          style={[styles.filterPill, verifiedOnly && styles.filterPillActive]}
          onPress={onToggleVerifiedOnly}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterPillText, verifiedOnly && styles.filterPillTextActive]}>
            ✓ Verified Only
          </Text>
        </TouchableOpacity>

        {/* Vertical Divider */}
        <View style={styles.divider} />

        {/* Time Window Switcher */}
        <TouchableOpacity
          style={[styles.timePill, timeWindow === 30 && styles.timePillActive]}
          onPress={() => onTimeWindowChange && onTimeWindowChange(30)}
          activeOpacity={0.7}
        >
          <Text style={[styles.timeText, timeWindow === 30 && styles.timeTextActive]}>
            ±30 min
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.timePill, timeWindow === 60 && styles.timePillActive]}
          onPress={() => onTimeWindowChange && onTimeWindowChange(60)}
          activeOpacity={0.7}
        >
          <Text style={[styles.timeText, timeWindow === 60 && styles.timeTextActive]}>
            ±60 min
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  scrollContent: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  pillActive: {
    backgroundColor: TEAL,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  pillTextActive: {
    color: '#ffffff',
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  filterPillActive: {
    backgroundColor: '#f0fdfa',
    borderColor: TEAL,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  filterPillTextActive: {
    color: TEAL,
    fontWeight: '700',
  },
  timePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timePillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  timeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  timeTextActive: {
    color: '#ffffff',
  },
  divider: {
    width: 1,
    height: 18,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 4,
  },
});
