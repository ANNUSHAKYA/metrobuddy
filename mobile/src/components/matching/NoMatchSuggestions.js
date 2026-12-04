import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

const TEAL = '#008080';
const DARK = '#0f172a';
const MUTED = '#64748b';

export default function NoMatchSuggestions({
  suggestions = {},
  onExpandWindow,
  onSelectAlternativeTime,
  onSelectNearbyStation,
  onChangeRoute,
  currentWindow = 30,
}) {
  const alternativeTimes = suggestions.alternativeTimes || [];
  const nearbyStations = suggestions.nearbyStations || [];

  return (
    <View style={styles.container}>
      <View style={styles.iconCircle}>
        <Text style={styles.iconEmoji}>🚇</Text>
      </View>

      <Text style={styles.title}>No Commuters Matching Exact Time</Text>
      <Text style={styles.subtitle}>
        We couldn't find an active commuter for your exact time and station right now.
      </Text>

      {/* Expand Window Button */}
      {currentWindow < 60 && (
        <TouchableOpacity
          style={styles.expandBtn}
          onPress={() => onExpandWindow && onExpandWindow(60)}
          activeOpacity={0.8}
        >
          <Text style={styles.expandBtnText}>🔍 Expand Search Window to ±60 min</Text>
        </TouchableOpacity>
      )}

      {/* Alternative Departure Times */}
      {alternativeTimes.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>⏰ Suggested Departure Times</Text>
          <View style={styles.chipsRow}>
            {alternativeTimes.map((timeSlot, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.timeChip}
                onPress={() => onSelectAlternativeTime && onSelectAlternativeTime(timeSlot)}
                activeOpacity={0.7}
              >
                <Text style={styles.timeChipText}>{timeSlot}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Nearby Stations */}
      {nearbyStations.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>📍 Nearby Departure Stations (&lt; 2.5 km)</Text>
          <View style={styles.stationList}>
            {nearbyStations.map((st, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.stationCard}
                onPress={() => onSelectNearbyStation && onSelectNearbyStation(st.name)}
                activeOpacity={0.7}
              >
                <View style={styles.stationCardLeft}>
                  <Text style={styles.stationCardName}>{st.name}</Text>
                  <Text style={styles.stationCardLines}>
                    {st.lines ? st.lines.join(' • ') : 'Metro Line'}
                  </Text>
                </View>
                <View style={styles.distanceBadge}>
                  <Text style={styles.distanceText}>{st.distanceKm} km</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Change Route Action */}
      {onChangeRoute && (
        <TouchableOpacity
          style={styles.changeRouteBtn}
          onPress={onChangeRoute}
          activeOpacity={0.7}
        >
          <Text style={styles.changeRouteText}>✏️ Plan a Different Metro Route</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginTop: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#f0fdfa',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  iconEmoji: {
    fontSize: 28,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: DARK,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
    paddingHorizontal: 12,
  },
  expandBtn: {
    backgroundColor: TEAL,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
    marginBottom: 16,
  },
  expandBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    width: '100%',
    marginBottom: 14,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: DARK,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: DARK,
  },
  stationList: {
    gap: 8,
  },
  stationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  stationCardLeft: {
    flex: 1,
  },
  stationCardName: {
    fontSize: 13,
    fontWeight: '700',
    color: DARK,
  },
  stationCardLines: {
    fontSize: 11,
    color: MUTED,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  distanceBadge: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  changeRouteBtn: {
    marginTop: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    width: '100%',
    alignItems: 'center',
  },
  changeRouteText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
});
