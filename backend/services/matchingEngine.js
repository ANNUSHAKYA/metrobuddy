const {
  getStationByName,
  getNearbyStations,
  calculateRouteOverlap,
  calculateDistanceKm,
} = require('../data/metroStations');

/**
 * Check if two journeys occur on the same calendar date in local time
 */
function isSameCalendarDate(timeA, timeB) {
  if (!timeA || !timeB) return true; // fallback if date missing
  const dA = new Date(timeA);
  const dB = new Date(timeB);

  return (
    dA.getFullYear() === dB.getFullYear() &&
    dA.getMonth() === dB.getMonth() &&
    dA.getDate() === dB.getDate()
  );
}

/**
 * Check if a journey departure time has passed beyond the grace threshold
 */
function isJourneyExpired(departureTime, thresholdMinutes = 60) {
  if (!departureTime) return false;
  const depTime = new Date(departureTime).getTime();
  const now = Date.now();
  return now - depTime > thresholdMinutes * 60000;
}

/**
 * Compute multi-factor compatibility between two journeys
 */
function evaluateCompatibility(myJourney, candidateJourney) {
  const dep1 = (myJourney.departureStation || '').trim();
  const dest1 = (myJourney.destinationStation || '').trim();
  const dep2 = (candidateJourney.departureStation || '').trim();
  const dest2 = (candidateJourney.destinationStation || '').trim();

  // 1. Calendar Date Validation
  const t1 = new Date(myJourney.departureTime || Date.now()).getTime();
  const t2 = new Date(candidateJourney.departureTime || Date.now()).getTime();
  const sameDate = isSameCalendarDate(myJourney.departureTime, candidateJourney.departureTime);

  if (!sameDate) {
    return {
      score: 0,
      category: 'Incompatible date',
      isCompatible: false,
      explanations: ['Different travel date'],
    };
  }

  let score = 0;
  const explanations = [];

  // 2. Departure Station Compatibility (30 points max)
  const normDep1 = dep1.toLowerCase();
  const normDep2 = dep2.toLowerCase();
  let depMatchStatus = 'none';
  let nearbyDepDistance = null;

  if (normDep1 === normDep2) {
    score += 30;
    depMatchStatus = 'exact';
    explanations.push('Same departure station');
  } else {
    // Check geographic proximity
    const s1 = getStationByName(dep1);
    const s2 = getStationByName(dep2);
    if (s1 && s2 && s1.latitude && s2.latitude) {
      const dist = calculateDistanceKm(s1.latitude, s1.longitude, s2.latitude, s2.longitude);
      if (dist !== null) {
        nearbyDepDistance = dist;
        if (dist <= 2.0) {
          score += 20;
          depMatchStatus = 'nearby';
          explanations.push(`Nearby departure: ${candidateJourney.departureStation} (${dist} km)`);
        } else if (dist <= 3.5) {
          score += 10;
          depMatchStatus = 'nearby';
          explanations.push(`Departure within ${dist} km`);
        }
      }
    }
  }

  // 3. Destination Station Compatibility (35 points max — Strong priority)
  const normDest1 = dest1.toLowerCase();
  const normDest2 = dest2.toLowerCase();
  let destMatchStatus = 'none';

  if (normDest1 === normDest2) {
    score += 35;
    destMatchStatus = 'exact';
    explanations.push('Same destination');
  } else {
    const d1 = getStationByName(dest1);
    const d2 = getStationByName(dest2);
    if (d1 && d2 && d1.latitude && d2.latitude) {
      const dist = calculateDistanceKm(d1.latitude, d1.longitude, d2.latitude, d2.longitude);
      if (dist !== null && dist <= 2.5) {
        score += 22;
        destMatchStatus = 'nearby';
        explanations.push(`Destination nearby (${dist} km)`);
      }
    }
  }

  // 4. Directional Route Overlap (25 points max)
  const overlap = calculateRouteOverlap(dep1, dest1, dep2, dest2);
  if (overlap.percentage >= 80) {
    score += 25;
    if (overlap.percentage === 100 && normDep1 === normDep2 && normDest1 === normDest2) {
      // already highlighted same departure and destination
    } else {
      explanations.push(`${overlap.percentage}% route overlap`);
    }
  } else if (overlap.percentage >= 50) {
    score += 18;
    explanations.push(`${overlap.percentage}% route overlap`);
  } else if (overlap.percentage >= 25) {
    score += 10;
    explanations.push('Shared metro line corridor');
  } else if (overlap.isSameLine) {
    score += 8;
  }

  // 5. Departure Time Proximity (10 points max)
  const diffMinutes = Math.round(Math.abs(t1 - t2) / 60000);

  if (diffMinutes <= 10) {
    score += 10;
    explanations.push(diffMinutes === 0 ? 'Same departure time' : `Departing ${diffMinutes} min apart`);
  } else if (diffMinutes <= 20) {
    score += 7;
    explanations.push(`Departing ${diffMinutes} min apart`);
  } else if (diffMinutes <= 30) {
    score += 5;
    explanations.push(`Within ${diffMinutes} min departure`);
  } else if (diffMinutes <= 60) {
    score += 2;
    explanations.push(`Departing within an hour`);
  }

  // 6. Verification & Trust Indicator bonus (up to 5 points)
  const user = candidateJourney.user || {};
  if ((user.verificationTier || 1) >= 2 || (user.trustScore || 100) >= 90) {
    score += 3;
    explanations.push('Verified commuter');
  }

  // Normalize final score (clamp between 0 and 100)
  const finalScore = Math.min(100, Math.max(0, Math.round(score)));

  let category = 'Possible match';
  if (finalScore >= 85) category = 'Best match';
  else if (finalScore >= 70) category = 'Great match';
  else if (finalScore >= 50) category = 'Good match';

  return {
    score: finalScore,
    category,
    isCompatible: finalScore >= 35,
    explanations: explanations.slice(0, 4), // Keep top 4 clear reasons
    diffMinutes,
    depMatchStatus,
    destMatchStatus,
    overlapPercentage: overlap.percentage,
    overlapLabel: overlap.label,
  };
}

/**
 * Generate sensible suggestions when no exact matches exist
 */
function generateNoMatchSuggestions(myJourney, availableJourneys = []) {
  const depStation = myJourney.departureStation;
  const depTime = new Date(myJourney.departureTime || Date.now());

  // 1. Alternative departure times: -15m, +15m, +30m
  const formatSlot = (d) => {
    let h = d.getHours();
    const m = d.getMinutes();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m.toString().padStart(2, '0')} ${ampm}`;
  };

  const alternativeTimes = [
    formatSlot(new Date(depTime.getTime() - 15 * 60000)),
    formatSlot(new Date(depTime.getTime() + 15 * 60000)),
    formatSlot(new Date(depTime.getTime() + 30 * 60000)),
    formatSlot(new Date(depTime.getTime() + 45 * 60000)),
  ];

  // 2. Nearby departure stations within 2.5 km
  const nearbyStations = getNearbyStations(depStation, 2.5).slice(0, 3);

  // 3. Can expand time check
  const hasBroaderCandidates = availableJourneys.some((j) => {
    if (j.userId === myJourney.userId) return false;
    const diff = Math.abs(new Date(j.departureTime).getTime() - depTime.getTime()) / 60000;
    return diff > 30 && diff <= 90;
  });

  return {
    alternativeTimes,
    nearbyStations,
    canExpandTime: hasBroaderCandidates || true,
  };
}

/**
 * Filter and sort matches based on user selections
 */
function filterAndSortMatches(matches, { sortBy = 'best_match', sameDestinationOnly = false, verifiedOnly = false } = {}) {
  let filtered = [...matches];

  if (sameDestinationOnly) {
    filtered = filtered.filter((m) => m.destMatchStatus === 'exact');
  }

  if (verifiedOnly) {
    filtered = filtered.filter((m) => (m.verificationTier || 1) >= 2);
  }

  // Sort
  if (sortBy === 'time') {
    filtered.sort((a, b) => a.diffMinutes - b.diffMinutes);
  } else if (sortBy === 'overlap') {
    filtered.sort((a, b) => (b.overlapPercentage || 0) - (a.overlapPercentage || 0));
  } else if (sortBy === 'verified') {
    filtered.sort((a, b) => (b.verificationTier || 1) - (a.verificationTier || 1) || b.matchScore - a.matchScore);
  } else {
    // Default: best_match (score descending, then time ascending)
    filtered.sort((a, b) => b.matchScore - a.matchScore || a.diffMinutes - b.diffMinutes);
  }

  return filtered;
}

module.exports = {
  evaluateCompatibility,
  generateNoMatchSuggestions,
  filterAndSortMatches,
  isSameCalendarDate,
  isJourneyExpired,
};
