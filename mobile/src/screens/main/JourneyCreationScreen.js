import React, { useState, useMemo, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, SafeAreaView,
  Alert, StyleSheet, Modal, TextInput, FlatList,
  StatusBar, useWindowDimensions,
} from 'react-native';
import {
  METRO_STATIONS,
  POPULAR_ORIGIN_AREAS,
  searchStations,
  getStationByName,
  getPopularStations,
} from '../../data/metroStations';

const TEAL = '#008080';
const BEIGE = '#F5F5DC';
const DARK = '#0f172a';
const LIGHT_TEAL = '#f0fdfa';

const TIME_OPTIONS = [
  { id: 'now', label: 'Leaving now', icon: '⚡', offsetMinutes: 0 },
  { id: '15m', label: 'Within 15 mins', icon: '⏱️', offsetMinutes: 15 },
  { id: '30m', label: 'Within 30 mins', icon: '⌛', offsetMinutes: 30 },
  { id: 'later', label: 'Later today', icon: '⏰', offsetMinutes: 60 },
];

export default function JourneyCreationScreen({ route, navigation }) {
  const { prefillDeparture, prefillDestination } = route.params || {};

  // ─── Journey Form State ───
  const [currentLocation, setCurrentLocation] = useState('Near Sector 29 / Gurugram');
  const [locationMode, setLocationMode] = useState('current'); // 'current' | 'manual'
  const [locationModalVisible, setLocationModalVisible] = useState(false);

  const [departure, setDeparture] = useState(prefillDeparture || 'Millennium City Centre');
  const [destination, setDestination] = useState(prefillDestination || 'Rajiv Chowk');

  const [timeOption, setTimeOption] = useState('now');
  const [customHour, setCustomHour] = useState(new Date().getHours());
  const [customMinute, setCustomMinute] = useState(Math.ceil(new Date().getMinutes() / 5) * 5 % 60);

  // ─── Station Picker Modal State ───
  const [stationPickerVisible, setStationPickerVisible] = useState(false);
  const [pickerTarget, setPickerTarget] = useState(null); // 'departure' | 'destination'
  const [searchQuery, setSearchQuery] = useState('');

  const { width } = useWindowDimensions();
  const isTablet = width >= 480;
  const contentMaxWidth = isTablet ? 520 : '100%';

  useEffect(() => {
    if (prefillDeparture) setDeparture(prefillDeparture);
    if (prefillDestination) setDestination(prefillDestination);
  }, [prefillDeparture, prefillDestination]);

  // ─── Filter Stations ───
  const filteredStations = useMemo(() => {
    return searchStations(searchQuery);
  }, [searchQuery]);

  const popularStations = useMemo(() => {
    return getPopularStations();
  }, []);

  // ─── Handlers ───
  const openStationPicker = (target) => {
    setPickerTarget(target);
    setSearchQuery('');
    setStationPickerVisible(true);
  };

  const handleSelectStation = (stationName) => {
    if (pickerTarget === 'departure') {
      if (stationName === destination) {
        Alert.alert('Invalid Selection', 'Departure and destination cannot be the same station.');
        return;
      }
      setDeparture(stationName);
    } else {
      if (stationName === departure) {
        Alert.alert('Invalid Selection', 'Destination and departure cannot be the same station.');
        return;
      }
      setDestination(stationName);
    }
    setStationPickerVisible(false);
  };

  const swapStations = () => {
    if (!departure || !destination) return;
    const temp = departure;
    setDeparture(destination);
    setDestination(temp);
  };

  const handleUseGPSLocation = () => {
    setLocationMode('current');
    setCurrentLocation('Near Sector 29 / Leisure Valley (GPS Approx)');
    setLocationModalVisible(false);
  };

  const handleSelectManualLocation = (area) => {
    setLocationMode('manual');
    setCurrentLocation(area.name);
    if (!departure && area.nearestStation) {
      setDeparture(area.nearestStation);
    }
    setLocationModalVisible(false);
  };

  // ─── Compute Effective Departure Date ───
  const getDepartureDate = () => {
    const d = new Date();
    if (timeOption === 'now') {
      return d;
    } else if (timeOption === '15m') {
      return new Date(d.getTime() + 15 * 60000);
    } else if (timeOption === '30m') {
      return new Date(d.getTime() + 30 * 60000);
    } else {
      d.setHours(customHour, customMinute, 0, 0);
      if (d.getTime() < Date.now() - 2 * 60 * 60 * 1000) {
        d.setDate(d.getDate() + 1);
      }
      return d;
    }
  };

  const formatDisplayTime = () => {
    const d = getDepartureDate();
    let hours = d.getHours();
    const minutes = d.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const strMinutes = minutes < 10 ? '0' + minutes : minutes;
    const opt = TIME_OPTIONS.find((t) => t.id === timeOption);
    return `${opt ? opt.label : ''} (${hours}:${strMinutes} ${ampm})`;
  };

  // ─── Navigate to Matching Animation & Results ───
  const handleFindBuddy = async () => {
    if (!departure) {
      Alert.alert('Missing Departure', 'Please choose your departure metro station.');
      return;
    }
    if (!destination) {
      Alert.alert('Missing Destination', 'Please choose your destination metro station.');
      return;
    }
    if (departure.toLowerCase() === destination.toLowerCase()) {
      Alert.alert('Invalid Route', 'Departure and destination cannot be the same station.');
      return;
    }

    const departureDate = getDepartureDate();
    const departureTimeIso = departureDate.toISOString();
    const windowEndIso = new Date(departureDate.getTime() + 30 * 60000).toISOString();

    // Create real journey in Supabase
    let journeyRecord = null;
    try {
      journeyRecord = await matchingService.createJourney({
        currentLocation,
        departureStation: departure,
        destinationStation: destination,
        departureTime: departureTimeIso,
        departureTimeWindow: { start: departureTimeIso, end: windowEndIso },
        timeOption,
      });
    } catch (err) {
      console.warn('⚠️ Journey creation fallback:', err.message);
    }

    navigation.navigate('MatchingStatus', {
      journeyData: {
        journeyId: journeyRecord?.id,
        currentLocation,
        departureStation: departure,
        destinationStation: destination,
        departureTime: departureTimeIso,
        timeOption,
        formattedTime: formatDisplayTime(),
      },
    });
  };

  const departureStationObj = getStationByName(departure);
  const destinationStationObj = getStationByName(destination);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={BEIGE} />

      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Plan your journey</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, isTablet && { alignItems: 'center' }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, { maxWidth: contentMaxWidth, width: '100%' }]}>

          {/* Subtitle */}
          <Text style={styles.subtitle}>
            Tell us where you're headed and we'll find people travelling your way.
          </Text>

          {/* ─── SECTION 1: CURRENT LOCATION ─── */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionIcon}>📍</Text>
              <Text style={styles.cardSectionTitle}>CURRENT LOCATION (APPROXIMATE)</Text>
            </View>

            <TouchableOpacity
              style={styles.locationSelectorBtn}
              onPress={() => setLocationModalVisible(true)}
              activeOpacity={0.75}
            >
              <View style={styles.locationLeft}>
                <View style={styles.locationIconBadge}>
                  <Text style={{ fontSize: 16 }}>{locationMode === 'current' ? '📡' : '📌'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.locationModeLabel}>
                    {locationMode === 'current' ? 'Approximate GPS Location' : 'Manual Location Area'}
                  </Text>
                  <Text style={styles.locationText} numberOfLines={1}>
                    {currentLocation}
                  </Text>
                </View>
              </View>
              <Text style={styles.changeActionText}>Change</Text>
            </TouchableOpacity>

            <Text style={styles.privacyNote}>
              🔒 Your exact GPS coordinates are kept private and never shared with other users.
            </Text>
          </View>

          {/* ─── SECTION 2: METRO STATIONS SELECTORS ─── */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionIcon}>🚇</Text>
              <Text style={styles.cardSectionTitle}>METRO ROUTE</Text>
            </View>

            {/* Departure station box */}
            <TouchableOpacity
              style={[styles.stationSelector, departure && styles.stationSelectorActive]}
              onPress={() => openStationPicker('departure')}
              activeOpacity={0.8}
            >
              <View style={styles.stationIconCol}>
                <View style={[styles.stationDot, { backgroundColor: '#10b981' }]} />
              </View>
              <View style={styles.stationInfoCol}>
                <Text style={styles.stationTypeLabel}>DEPARTURE METRO STATION</Text>
                <Text style={[styles.stationNameText, !departure && styles.placeholderText]}>
                  {departure || 'Select departure station...'}
                </Text>
                {departureStationObj && (
                  <View style={styles.lineBadgesRow}>
                    {departureStationObj.lines.map((l) => (
                      <View key={l.id} style={[styles.badge, { backgroundColor: l.color + '22', borderColor: l.color }]}>
                        <View style={[styles.miniDot, { backgroundColor: l.color }]} />
                        <Text style={[styles.badgeText, { color: l.color }]}>{l.name}</Text>
                      </View>
                    ))}
                    <Text style={styles.stationCityTag}>{departureStationObj.city}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.chevronIcon}>›</Text>
            </TouchableOpacity>

            {/* Swap button in between */}
            <View style={styles.swapWrapper}>
              <View style={styles.swapLine} />
              <TouchableOpacity style={styles.swapBtn} onPress={swapStations} activeOpacity={0.7}>
                <Text style={styles.swapIconText}>⇅</Text>
              </TouchableOpacity>
            </View>

            {/* Destination station box */}
            <TouchableOpacity
              style={[styles.stationSelector, destination && styles.stationSelectorActive]}
              onPress={() => openStationPicker('destination')}
              activeOpacity={0.8}
            >
              <View style={styles.stationIconCol}>
                <View style={[styles.stationDot, { backgroundColor: '#ef4444' }]} />
              </View>
              <View style={styles.stationInfoCol}>
                <Text style={styles.stationTypeLabel}>DESTINATION METRO STATION</Text>
                <Text style={[styles.stationNameText, !destination && styles.placeholderText]}>
                  {destination || 'Select destination station...'}
                </Text>
                {destinationStationObj && (
                  <View style={styles.lineBadgesRow}>
                    {destinationStationObj.lines.map((l) => (
                      <View key={l.id} style={[styles.badge, { backgroundColor: l.color + '22', borderColor: l.color }]}>
                        <View style={[styles.miniDot, { backgroundColor: l.color }]} />
                        <Text style={[styles.badgeText, { color: l.color }]}>{l.name}</Text>
                      </View>
                    ))}
                    <Text style={styles.stationCityTag}>{destinationStationObj.city}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.chevronIcon}>›</Text>
            </TouchableOpacity>
          </View>

          {/* ─── SECTION 3: TRAVEL TIME SELECTOR ─── */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionIcon}>⏰</Text>
              <Text style={styles.cardSectionTitle}>DEPARTURE TIME</Text>
            </View>

            {/* 4 Time Chips */}
            <View style={styles.timeOptionsGrid}>
              {TIME_OPTIONS.map((opt) => {
                const isSelected = timeOption === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.timeChip, isSelected && styles.timeChipSelected]}
                    onPress={() => setTimeOption(opt.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.timeChipIcon}>{opt.icon}</Text>
                    <Text style={[styles.timeChipLabel, isSelected && styles.timeChipLabelSelected]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom Hour/Minute Selector if 'Later' is selected */}
            {timeOption === 'later' && (
              <View style={styles.customTimePickerBox}>
                <Text style={styles.customTimeTitle}>Choose departure time:</Text>
                <View style={styles.customTimeRow}>
                  {/* Hour */}
                  <View style={styles.customTimeCol}>
                    <TouchableOpacity style={styles.arrowBtn} onPress={() => setCustomHour((h) => (h + 1) % 24)}>
                      <Text style={styles.arrowText}>▲</Text>
                    </TouchableOpacity>
                    <Text style={styles.timeDigits}>{String(customHour).padStart(2, '0')}</Text>
                    <TouchableOpacity style={styles.arrowBtn} onPress={() => setCustomHour((h) => (h - 1 + 24) % 24)}>
                      <Text style={styles.arrowText}>▼</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.timeDivider}>:</Text>

                  {/* Minute */}
                  <View style={styles.customTimeCol}>
                    <TouchableOpacity style={styles.arrowBtn} onPress={() => setCustomMinute((m) => (m + 5) % 60)}>
                      <Text style={styles.arrowText}>▲</Text>
                    </TouchableOpacity>
                    <Text style={styles.timeDigits}>{String(customMinute).padStart(2, '0')}</Text>
                    <TouchableOpacity style={styles.arrowBtn} onPress={() => setCustomMinute((m) => (m - 5 + 60) % 60)}>
                      <Text style={styles.arrowText}>▼</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.ampmBadge}>
                    <Text style={styles.ampmText}>{customHour >= 12 ? 'PM' : 'AM'}</Text>
                  </View>
                </View>
              </View>
            )}

            <View style={styles.selectedTimePreview}>
              <Text style={styles.selectedTimeText}>
                🕒 Commute Window: <Text style={{ fontWeight: '800', color: DARK }}>{formatDisplayTime()}</Text>
              </Text>
            </View>
          </View>

          {/* ─── SECTION 4: STEP 5 CONFIRMATION CARD ("YOUR JOURNEY") ─── */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryHeaderEmoji}>📋</Text>
              <Text style={styles.summaryHeaderTitle}>YOUR JOURNEY</Text>
            </View>

            <View style={styles.summaryList}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Current location:</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{currentLocation}</Text>
                <TouchableOpacity onPress={() => setLocationModalVisible(true)}>
                  <Text style={styles.editLink}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Departure:</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{departure || 'Not chosen'}</Text>
                <TouchableOpacity onPress={() => openStationPicker('departure')}>
                  <Text style={styles.editLink}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Destination:</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{destination || 'Not chosen'}</Text>
                <TouchableOpacity onPress={() => openStationPicker('destination')}>
                  <Text style={styles.editLink}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Departure time:</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>{formatDisplayTime()}</Text>
                <TouchableOpacity onPress={() => setTimeOption('later')}>
                  <Text style={styles.editLink}>Edit</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Primary Action Button */}
            <TouchableOpacity
              style={styles.findBuddyActionBtn}
              onPress={handleFindBuddy}
              activeOpacity={0.88}
            >
              <Text style={styles.findBuddyActionText}>Find My Buddy</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>

      {/* ─── LOCATION MODAL ─── */}
      <Modal
        visible={locationModalVisible}
        animationType="slide"
        onRequestClose={() => setLocationModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setLocationModalVisible(false)}>
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Choose Approximate Location</Text>
          </View>

          <ScrollView style={styles.modalBody}>
            <TouchableOpacity
              style={styles.gpsOptionCard}
              onPress={handleUseGPSLocation}
              activeOpacity={0.75}
            >
              <Text style={styles.gpsIcon}>📡</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpsTitle}>Use my current approximate location</Text>
                <Text style={styles.gpsSubtitle}>Detects nearby NCR hub without pinpointing exact address</Text>
              </View>
            </TouchableOpacity>

            <Text style={styles.modalSectionLabel}>OR CHOOSE A POPULAR NCR AREA</Text>

            {POPULAR_ORIGIN_AREAS.map((area) => (
              <TouchableOpacity
                key={area.id}
                style={styles.locationAreaCard}
                onPress={() => handleSelectManualLocation(area)}
                activeOpacity={0.7}
              >
                <Text style={styles.areaIcon}>{area.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.areaName}>{area.name}</Text>
                  <Text style={styles.areaStation}>Nearest: {area.nearestStation}</Text>
                </View>
                <Text style={styles.areaSelectArrow}>›</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ─── SEARCHABLE STATION PICKER MODAL ─── */}
      <Modal
        visible={stationPickerVisible}
        animationType="slide"
        onRequestClose={() => setStationPickerVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setStationPickerVisible(false)}>
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {pickerTarget === 'departure' ? '📍 Select Departure Station' : '🏁 Select Destination Station'}
            </Text>
          </View>

          {/* Search bar */}
          <View style={styles.searchBar}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search station or line (e.g. Millennium City Centre, Rajiv Chowk)..."
              placeholderTextColor="#94a3b8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
              clearButtonMode="while-editing"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Text style={styles.clearSearchBtn}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={filteredStations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.stationList}
            ListHeaderComponent={
              !searchQuery ? (
                <View style={styles.quickPicksHeader}>
                  <Text style={styles.quickPicksLabel}>POPULAR DELHI NCR STATIONS</Text>
                  <View style={styles.popularGrid}>
                    {popularStations.slice(0, 6).map((station) => (
                      <TouchableOpacity
                        key={station.id}
                        style={styles.popularChip}
                        onPress={() => handleSelectStation(station.name)}
                      >
                        <Text style={styles.popularChipText}>{station.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={[styles.quickPicksLabel, { marginTop: 16 }]}>ALL STATIONS</Text>
                </View>
              ) : null
            }
            renderItem={({ item }) => {
              const isSelected =
                (pickerTarget === 'departure' && departure === item.name) ||
                (pickerTarget === 'destination' && destination === item.name);
              const isDisabled =
                (pickerTarget === 'departure' && destination === item.name) ||
                (pickerTarget === 'destination' && departure === item.name);

              return (
                <TouchableOpacity
                  style={[
                    styles.stationListItem,
                    isSelected && styles.stationListItemSelected,
                    isDisabled && styles.stationListItemDisabled,
                  ]}
                  onPress={() => !isDisabled && handleSelectStation(item.name)}
                  disabled={isDisabled}
                  activeOpacity={0.7}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.stationListTitle, isSelected && styles.stationListTitleSelected]}>
                      {item.name}
                    </Text>
                    <Text style={styles.stationListArea}>{item.area} • {item.city}</Text>
                    <View style={styles.stationListLines}>
                      {item.lines.map((line) => (
                        <View key={line.id} style={[styles.badge, { backgroundColor: line.color + '22', borderColor: line.color }]}>
                          <View style={[styles.miniDot, { backgroundColor: line.color }]} />
                          <Text style={[styles.badgeText, { color: line.color }]}>{line.name}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  {isDisabled && (
                    <Text style={styles.disabledLabel}>Already chosen</Text>
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BEIGE,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtnText: {
    fontSize: 20,
    fontWeight: '700',
    color: DARK,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: DARK,
  },
  scroll: {
    paddingBottom: 24,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  subtitle: {
    fontSize: 14,
    color: '#64748b',
    lineHeight: 20,
    marginBottom: 20,
  },

  // ─── Cards ───
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 6,
  },
  sectionIcon: {
    fontSize: 14,
  },
  cardSectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.8,
  },

  // ─── Location Selector ───
  locationSelectorBtn: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  locationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  locationIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: LIGHT_TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  locationModeLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  locationText: {
    fontSize: 14,
    fontWeight: '800',
    color: DARK,
    marginTop: 2,
  },
  changeActionText: {
    fontSize: 12,
    fontWeight: '800',
    color: TEAL,
  },
  privacyNote: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 8,
    lineHeight: 16,
  },

  // ─── Station Selectors ───
  stationSelector: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  stationSelectorActive: {
    backgroundColor: '#fff',
    borderColor: TEAL,
  },
  stationIconCol: {
    marginRight: 12,
  },
  stationDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  stationInfoCol: {
    flex: 1,
  },
  stationTypeLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  stationNameText: {
    fontSize: 16,
    fontWeight: '800',
    color: DARK,
    marginTop: 2,
  },
  placeholderText: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 14,
  },
  chevronIcon: {
    fontSize: 22,
    color: '#cbd5e1',
    fontWeight: '400',
  },
  swapWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
    position: 'relative',
    height: 32,
  },
  swapLine: {
    position: 'absolute',
    left: 20,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#e2e8f0',
  },
  swapBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: TEAL,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  swapIconText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  lineBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  miniDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  stationCityTag: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
  },

  // ─── Time Chips ───
  timeOptionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  timeChip: {
    flex: 1,
    minWidth: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  timeChipSelected: {
    backgroundColor: LIGHT_TEAL,
    borderColor: TEAL,
  },
  timeChipIcon: {
    fontSize: 16,
  },
  timeChipLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  timeChipLabelSelected: {
    color: TEAL,
    fontWeight: '800',
  },
  customTimePickerBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    alignItems: 'center',
  },
  customTimeTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 10,
  },
  customTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  customTimeCol: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  arrowBtn: {
    padding: 4,
  },
  arrowText: {
    color: TEAL,
    fontWeight: '800',
    fontSize: 12,
  },
  timeDigits: {
    fontSize: 22,
    fontWeight: '900',
    color: DARK,
    marginVertical: 2,
    minWidth: 30,
    textAlign: 'center',
  },
  timeDivider: {
    fontSize: 24,
    fontWeight: '900',
    color: '#94a3b8',
    marginHorizontal: 10,
  },
  ampmBadge: {
    marginLeft: 14,
    backgroundColor: TEAL,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  ampmText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 13,
  },
  selectedTimePreview: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  selectedTimeText: {
    fontSize: 12,
    color: '#64748b',
  },

  // ─── STEP 5: CONFIRMATION SUMMARY CARD ───
  summaryCard: {
    backgroundColor: DARK,
    borderRadius: 22,
    padding: 20,
    marginBottom: 20,
    shadowColor: DARK,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  summaryHeaderEmoji: {
    fontSize: 16,
  },
  summaryHeaderTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: '#2dd4bf',
    letterSpacing: 1,
  },
  summaryList: {
    gap: 12,
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  summaryLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    width: 105,
  },
  summaryValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
    marginRight: 10,
  },
  editLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2dd4bf',
  },
  findBuddyActionBtn: {
    backgroundColor: '#2dd4bf',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#2dd4bf',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  findBuddyActionText: {
    color: '#0f172a',
    fontWeight: '900',
    fontSize: 16,
    letterSpacing: 0.5,
  },

  // ─── Modal Styles ───
  modalContainer: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  modalCloseText: {
    fontSize: 16,
    color: '#64748b',
    fontWeight: '700',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: DARK,
  },
  modalBody: {
    padding: 16,
  },
  gpsOptionCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: TEAL,
    gap: 12,
  },
  gpsIcon: {
    fontSize: 24,
  },
  gpsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: DARK,
  },
  gpsSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  modalSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  locationAreaCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    gap: 12,
  },
  areaIcon: {
    fontSize: 20,
  },
  areaName: {
    fontSize: 14,
    fontWeight: '700',
    color: DARK,
  },
  areaStation: {
    fontSize: 12,
    color: TEAL,
    marginTop: 2,
    fontWeight: '600',
  },
  areaSelectArrow: {
    fontSize: 20,
    color: '#cbd5e1',
  },

  // ─── Searchable Station List ───
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    margin: 16,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    height: 48,
  },
  searchIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: DARK,
  },
  clearSearchBtn: {
    fontSize: 16,
    color: '#94a3b8',
    padding: 4,
  },
  stationList: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  quickPicksHeader: {
    marginBottom: 12,
  },
  quickPicksLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  popularGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  popularChip: {
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  popularChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: DARK,
  },
  stationListItem: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stationListItemSelected: {
    backgroundColor: LIGHT_TEAL,
    borderColor: TEAL,
  },
  stationListItemDisabled: {
    opacity: 0.4,
  },
  stationListTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: DARK,
  },
  stationListTitleSelected: {
    color: TEAL,
  },
  stationListArea: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  stationListLines: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  disabledLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#ef4444',
  },
});
