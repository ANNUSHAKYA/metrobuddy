// ─── Delhi NCR Metro Stations & Route Graph Model ────────────────────
// Detailed station model with line sequences, geographic coordinates, and routing utilities.

const METRO_LINES = {
  yellow: { id: 'yellow', name: 'Yellow Line', color: '#FFCF20' },
  blue: { id: 'blue', name: 'Blue Line', color: '#0070BB' },
  red: { id: 'red', name: 'Red Line', color: '#EE1C25' },
  violet: { id: 'violet', name: 'Violet Line', color: '#800080' },
  magenta: { id: 'magenta', name: 'Magenta Line', color: '#93278F' },
  pink: { id: 'pink', name: 'Pink Line', color: '#FF6600' },
  orange: { id: 'orange', name: 'Airport Express', color: '#F99F1B' },
};

// ─── Ordered Line Sequences ────────────────────────────────────
// Ordered from terminus A to terminus B
const LINE_SEQUENCES = {
  yellow: [
    'Samaypur Badli',
    'Rohini Sector 18, 19',
    'Haiderpur Badli Mor',
    'Jahangirpuri',
    'Adarsh Nagar',
    'Azadpur',
    'Model Town',
    'Guru Tegh Bahadur Nagar',
    'Vishwavidyalaya',
    'Vidhan Sabha',
    'Civil Lines',
    'Kashmere Gate',
    'Chandni Chowk',
    'Chawri Bazar',
    'New Delhi',
    'Rajiv Chowk',
    'Patel Chowk',
    'Central Secretariat',
    'Udyog Bhawan',
    'Lok Kalyan Marg',
    'Jorbagh',
    'Dilli Haat - INA',
    'AIIMS',
    'Green Park',
    'Hauz Khas',
    'Malviya Nagar',
    'Saket',
    'Qutab Minar',
    'Chhatarpur',
    'Sultanpur',
    'Ghitorni',
    'Arjan Garh',
    'Guru Dronacharya',
    'Sikanderpur',
    'MG Road',
    'IFFCO Chowk',
    'Millennium City Centre',
  ],
  blue: [
    'Dwarka Sector 21',
    'Dwarka Sector 8',
    'Janakpuri West',
    'Uttam Nagar East',
    'Tilak Nagar',
    'Subhash Nagar',
    'Tagore Garden',
    'Rajouri Garden',
    'Ramesh Nagar',
    'Moti Nagar',
    'Kirti Nagar',
    'Shadipur',
    'Patel Nagar',
    'Rajendra Place',
    'Karol Bagh',
    'Jhandewalan',
    'Ramakrishna Ashram Marg',
    'Rajiv Chowk',
    'Barakhamba Road',
    'Mandi House',
    'Supreme Court',
    'Indraprastha',
    'Yamuna Bank',
    'Akshardham',
    'Mayur Vihar-I',
    'Mayur Vihar Extension',
    'New Ashok Nagar',
    'Noida Sector 15',
    'Noida Sector 16',
    'Noida Sector 18',
    'Botanical Garden',
    'Golf Course',
    'Noida City Centre',
    'Noida Sector 52',
    'Noida Electronic City',
  ],
  violet: [
    'Kashmere Gate',
    'Lal Quila',
    'Jama Masjid',
    'Delhi Gate',
    'ITO',
    'Mandi House',
    'Janpath',
    'Central Secretariat',
    'Khan Market',
    'Jawaharlal Nehru Stadium',
    'Jangpura',
    'Lajpat Nagar',
    'Moolchand',
    'Kailash Colony',
    'Nehru Place',
    'Kalkaji Mandir',
    'Govind Puri',
    'Okhla',
    'Jasola Apollo',
    'Sarita Vihar',
    'Mohan Estate',
    'Tughlakabad',
    'Badarpur Border',
    'Sarai',
    'NHPC Chowk',
    'Mewala Maharajpur',
    'Sector 28',
    'Badkal Mor',
    'Old Faridabad',
    'Neelam Chowk Ajronda',
    'Bata Chowk',
    'Escorts Mujesar',
    'Raja Nahar Singh',
  ],
  magenta: [
    'Janakpuri West',
    'Dabri Mor',
    'Dashrath Puri',
    'Palam',
    'Sadar Bazar Cantonment',
    'Terminal 1 IGI Airport',
    'Shankar Vihar',
    'Vasant Vihar',
    'Munirka',
    'RK Puram',
    'IIT Delhi',
    'Hauz Khas',
    'Panchsheel Park',
    'Chirag Delhi',
    'Greater Kailash',
    'Nehru Enclave',
    'Kalkaji Mandir',
    'Okhla NSIC',
    'Sukhdev Vihar',
    'Jamia Millia Islamia',
    'Okhla Vihar',
    'Jasola Vihar Shaheen Bagh',
    'Kalindi Kunj',
    'Okhla Bird Sanctuary',
    'Botanical Garden',
  ],
  pink: [
    'Majlis Park',
    'Azadpur',
    'Shalimar Bagh',
    'Netaji Subhash Place',
    'Shakurpur',
    'Punjabi Bagh West',
    'ESI Hospital',
    'Rajouri Garden',
    'Maya Puri',
    'Naraina Vihar',
    'Delhi Cantt',
    'Durgabai Deshmukh South Campus',
    'Sir M. Vishweshwaraiah Moti Bagh',
    'Bhikaji Cama Place',
    'Sarojini Nagar',
    'Dilli Haat - INA',
    'South Extension',
    'Lajpat Nagar',
    'Vinobapuri',
    'Ashram',
    'Sarai Kale Khan - Nizamuddin',
    'Mayur Vihar-I',
    'Mayur Vihar Pocket 1',
    'Trilokpuri Sanjay Lake',
    'East Vinod Nagar - Mayur Vihar-II',
    'Mandawali - West Vinod Nagar',
    'IP Extension',
    'Anand Vihar ISBT',
  ],
  orange: [
    'New Delhi',
    'Shivaji Stadium',
    'Dhaula Kuan',
    'Delhi Aerocity',
    'Airport (T-3)',
    'Dwarka Sector 21',
  ],
};

// ─── Station Master Catalog with Coordinates ───────────────────
const METRO_STATIONS = [
  {
    id: 'millennium_city_centre',
    name: 'Millennium City Centre',
    aliases: ['HUDA City Centre', 'Millennium City Centre Gurugram', 'Huda'],
    city: 'Gurugram',
    lines: ['yellow'],
    latitude: 28.4593,
    longitude: 77.0725,
    isInterchange: false,
  },
  {
    id: 'iffco_chowk',
    name: 'IFFCO Chowk',
    aliases: ['Iffco'],
    city: 'Gurugram',
    lines: ['yellow'],
    latitude: 28.4721,
    longitude: 77.0726,
    isInterchange: false,
  },
  {
    id: 'mg_road',
    name: 'MG Road',
    aliases: ['Mall Mile'],
    city: 'Gurugram',
    lines: ['yellow'],
    latitude: 28.4797,
    longitude: 77.0801,
    isInterchange: false,
  },
  {
    id: 'sikanderpur',
    name: 'Sikanderpur',
    aliases: ['Sikandarpur'],
    city: 'Gurugram',
    lines: ['yellow'],
    latitude: 28.4818,
    longitude: 77.0927,
    isInterchange: true,
  },
  {
    id: 'guru_dronacharya',
    name: 'Guru Dronacharya',
    aliases: ['Dronacharya'],
    city: 'Gurugram',
    lines: ['yellow'],
    latitude: 28.4944,
    longitude: 77.1017,
    isInterchange: false,
  },
  {
    id: 'arjan_garh',
    name: 'Arjan Garh',
    aliases: ['Aya Nagar'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.4807,
    longitude: 77.1264,
    isInterchange: false,
  },
  {
    id: 'chhatarpur',
    name: 'Chhatarpur',
    aliases: ['Chattarpur'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.5065,
    longitude: 77.1742,
    isInterchange: false,
  },
  {
    id: 'qutab_minar',
    name: 'Qutab Minar',
    aliases: ['Qutub Minar'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.5133,
    longitude: 77.186,
    isInterchange: false,
  },
  {
    id: 'saket',
    name: 'Saket',
    aliases: ['Select Citywalk'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.5204,
    longitude: 77.2014,
    isInterchange: false,
  },
  {
    id: 'malviya_nagar',
    name: 'Malviya Nagar',
    aliases: ['Geetanjali'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.5282,
    longitude: 77.2065,
    isInterchange: false,
  },
  {
    id: 'hauz_khas',
    name: 'Hauz Khas',
    aliases: ['HKV', 'IIT'],
    city: 'Delhi',
    lines: ['yellow', 'magenta'],
    latitude: 28.5432,
    longitude: 77.2066,
    isInterchange: true,
  },
  {
    id: 'green_park',
    name: 'Green Park',
    aliases: [],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.5588,
    longitude: 77.2064,
    isInterchange: false,
  },
  {
    id: 'aiims',
    name: 'AIIMS',
    aliases: ['Safdarjung'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.5686,
    longitude: 77.2078,
    isInterchange: false,
  },
  {
    id: 'dilli_haat_ina',
    name: 'Dilli Haat - INA',
    aliases: ['INA', 'Dilli Haat'],
    city: 'Delhi',
    lines: ['yellow', 'pink'],
    latitude: 28.5744,
    longitude: 77.2098,
    isInterchange: true,
  },
  {
    id: 'central_secretariat',
    name: 'Central Secretariat',
    aliases: ['Central Sec'],
    city: 'Delhi',
    lines: ['yellow', 'violet'],
    latitude: 28.6148,
    longitude: 77.2119,
    isInterchange: true,
  },
  {
    id: 'patel_chowk',
    name: 'Patel Chowk',
    aliases: [],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.6231,
    longitude: 77.2144,
    isInterchange: false,
  },
  {
    id: 'rajiv_chowk',
    name: 'Rajiv Chowk',
    aliases: ['Connaught Place', 'CP'],
    city: 'Delhi',
    lines: ['yellow', 'blue'],
    latitude: 28.6328,
    longitude: 77.2195,
    isInterchange: true,
  },
  {
    id: 'barakhamba_road',
    name: 'Barakhamba Road',
    aliases: ['Barakhamba', 'Statesman House'],
    city: 'Delhi',
    lines: ['blue'],
    latitude: 28.6305,
    longitude: 77.2274,
    isInterchange: false,
  },
  {
    id: 'mandi_house',
    name: 'Mandi House',
    aliases: ['National School of Drama'],
    city: 'Delhi',
    lines: ['blue', 'violet'],
    latitude: 28.6258,
    longitude: 77.2342,
    isInterchange: true,
  },
  {
    id: 'new_delhi',
    name: 'New Delhi',
    aliases: ['NDLS', 'New Delhi Railway Station'],
    city: 'Delhi',
    lines: ['yellow', 'orange'],
    latitude: 28.6431,
    longitude: 77.2224,
    isInterchange: true,
  },
  {
    id: 'chandni_chowk',
    name: 'Chandni Chowk',
    aliases: ['Old Delhi'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.6578,
    longitude: 77.2304,
    isInterchange: false,
  },
  {
    id: 'kashmere_gate',
    name: 'Kashmere Gate',
    aliases: ['ISBT Kashmere Gate'],
    city: 'Delhi',
    lines: ['red', 'yellow', 'violet'],
    latitude: 28.6675,
    longitude: 77.2285,
    isInterchange: true,
  },
  {
    id: 'vishwavidyalaya',
    name: 'Vishwavidyalaya',
    aliases: ['Delhi University', 'DU North Campus'],
    city: 'Delhi',
    lines: ['yellow'],
    latitude: 28.6946,
    longitude: 77.2144,
    isInterchange: false,
  },
  {
    id: 'karol_bagh',
    name: 'Karol Bagh',
    aliases: ['Ghaffar Market'],
    city: 'Delhi',
    lines: ['blue'],
    latitude: 28.6441,
    longitude: 77.1904,
    isInterchange: false,
  },
  {
    id: 'rajouri_garden',
    name: 'Rajouri Garden',
    aliases: ['Rajouri'],
    city: 'Delhi',
    lines: ['blue', 'pink'],
    latitude: 28.6493,
    longitude: 77.1228,
    isInterchange: true,
  },
  {
    id: 'janakpuri_west',
    name: 'Janakpuri West',
    aliases: ['Janakpuri'],
    city: 'Delhi',
    lines: ['blue', 'magenta'],
    latitude: 28.6294,
    longitude: 77.0778,
    isInterchange: true,
  },
  {
    id: 'noida_sector_18',
    name: 'Noida Sector 18',
    aliases: ['Atta Market', 'Mall of India'],
    city: 'Noida',
    lines: ['blue'],
    latitude: 28.5708,
    longitude: 77.3261,
    isInterchange: false,
  },
  {
    id: 'botanical_garden',
    name: 'Botanical Garden',
    aliases: ['Botanical'],
    city: 'Noida',
    lines: ['blue', 'magenta'],
    latitude: 28.5641,
    longitude: 77.3343,
    isInterchange: true,
  },
  {
    id: 'noida_electronic_city',
    name: 'Noida Electronic City',
    aliases: ['Sector 62 Noida'],
    city: 'Noida',
    lines: ['blue'],
    latitude: 28.6277,
    longitude: 77.3734,
    isInterchange: false,
  },
  {
    id: 'lajpat_nagar',
    name: 'Lajpat Nagar',
    aliases: ['Central Market'],
    city: 'Delhi',
    lines: ['violet', 'pink'],
    latitude: 28.5707,
    longitude: 77.2374,
    isInterchange: true,
  },
  {
    id: 'kalkaji_mandir',
    name: 'Kalkaji Mandir',
    aliases: ['Kalkaji', 'Lotus Temple'],
    city: 'Delhi',
    lines: ['violet', 'magenta'],
    latitude: 28.5497,
    longitude: 77.2588,
    isInterchange: true,
  },
  {
    id: 'nehru_place',
    name: 'Nehru Place',
    aliases: ['IT Hub'],
    city: 'Delhi',
    lines: ['violet'],
    latitude: 28.5516,
    longitude: 77.2519,
    isInterchange: false,
  },
];

// ─── Distance Calculation (Haversine Formula) ──────────────────
function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return null;
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

// ─── Lookup Helper ─────────────────────────────────────────────
function getStationByName(name) {
  if (!name) return null;
  const norm = name.toLowerCase().trim();

  return (
    METRO_STATIONS.find(
      (s) =>
        s.name.toLowerCase() === norm ||
        s.id === norm ||
        s.aliases.some((a) => a.toLowerCase() === norm)
    ) || null
  );
}

// ─── Find Nearby Stations (within maxDistanceKm) ───────────────
function getNearbyStations(stationName, maxDistanceKm = 3.0) {
  const station = getStationByName(stationName);
  if (!station || station.latitude === undefined) return [];

  const nearby = [];
  for (const s of METRO_STATIONS) {
    if (s.id === station.id) continue;
    const dist = calculateDistanceKm(station.latitude, station.longitude, s.latitude, s.longitude);
    if (dist !== null && dist <= maxDistanceKm) {
      nearby.push({
        id: s.id,
        name: s.name,
        distanceKm: dist,
        lines: s.lines,
      });
    }
  }

  nearby.sort((a, b) => a.distanceKm - b.distanceKm);
  return nearby;
}

// ─── Route Overlap Engine ──────────────────────────────────────
/**
 * Calculates directional route overlap between two metro journeys.
 * Evaluates:
 * 1. Same line presence
 * 2. Same direction (e.g. both northbound or both southbound)
 * 3. Shared station interval length / traveler A's journey length
 * 4. Transfer interchanges if multi-line
 */
function calculateRouteOverlap(depA, destA, depB, destB) {
  const normDepA = (depA || '').trim();
  const normDestA = (destA || '').trim();
  const normDepB = (depB || '').trim();
  const normDestB = (destB || '').trim();

  // If exact same origin and destination
  if (
    normDepA.toLowerCase() === normDepB.toLowerCase() &&
    normDestA.toLowerCase() === normDestB.toLowerCase()
  ) {
    return {
      percentage: 100,
      label: 'Identical route',
      isSameLine: true,
      isSameDirection: true,
      sharedStationsCount: null,
    };
  }

  let bestOverlapPercentage = 0;
  let bestSharedCount = 0;
  let isSameLine = false;
  let isSameDirection = false;
  let matchedLine = null;

  // Search each line sequence
  for (const [lineId, stations] of Object.entries(LINE_SEQUENCES)) {
    const findIndex = (name) => {
      const target = name.toLowerCase().trim();
      return stations.findIndex((s) => {
        const sNorm = s.toLowerCase().trim();
        if (sNorm === target) return true;
        const meta = getStationByName(s);
        return meta && meta.aliases.some((a) => a.toLowerCase().trim() === target);
      });
    };

    const iDepA = findIndex(normDepA);
    const iDestA = findIndex(normDestA);
    const iDepB = findIndex(normDepB);
    const iDestB = findIndex(normDestB);

    // If journey A is on this line
    if (iDepA !== -1 && iDestA !== -1) {
      const dirA = iDestA > iDepA ? 1 : -1;
      const startA = Math.min(iDepA, iDestA);
      const endA = Math.max(iDepA, iDestA);
      const totalLenA = endA - startA + 1;

      // If journey B is also on this line
      if (iDepB !== -1 && iDestB !== -1) {
        isSameLine = true;
        matchedLine = lineId;
        const dirB = iDestB > iDepB ? 1 : -1;

        // Check same direction
        if (dirA === dirB) {
          isSameDirection = true;
          const startB = Math.min(iDepB, iDestB);
          const endB = Math.max(iDepB, iDestB);

          // Shared corridor segment
          const sharedStart = Math.max(startA, startB);
          const sharedEnd = Math.min(endA, endB);

          if (sharedEnd >= sharedStart) {
            const sharedStations = sharedEnd - sharedStart + 1;
            const pct = Math.min(100, Math.round((sharedStations / totalLenA) * 100));
            if (pct > bestOverlapPercentage) {
              bestOverlapPercentage = pct;
              bestSharedCount = sharedStations;
            }
          }
        }
      }
    }
  }

  // If on the same line and same direction with overlap
  if (isSameLine && isSameDirection && bestOverlapPercentage > 0) {
    let label = `${bestOverlapPercentage}% route overlap`;
    if (bestOverlapPercentage >= 80) label = 'High route overlap';
    else if (bestOverlapPercentage >= 50) label = 'Partial route overlap';

    return {
      percentage: bestOverlapPercentage,
      label,
      isSameLine: true,
      isSameDirection: true,
      sharedStationsCount: bestSharedCount,
      line: matchedLine,
    };
  }

  // If on the same line but going in opposite directions, overlap is 0%
  if (isSameLine && !isSameDirection) {
    return {
      percentage: 0,
      label: 'Opposite travel direction',
      isSameLine: true,
      isSameDirection: false,
      sharedStationsCount: 0,
      line: matchedLine,
    };
  }

  // Check for shared interchange station
  const stationA_dep = getStationByName(normDepA);
  const stationA_dest = getStationByName(normDestA);
  const stationB_dep = getStationByName(normDepB);
  const stationB_dest = getStationByName(normDestB);

  const linesA = [...(stationA_dep?.lines || []), ...(stationA_dest?.lines || [])];
  const linesB = [...(stationB_dep?.lines || []), ...(stationB_dest?.lines || [])];
  const sharedLine = linesA.find((l) => linesB.includes(l));

  if (sharedLine) {
    return {
      percentage: 35,
      label: 'Shared metro corridor',
      isSameLine: true,
      isSameDirection: false,
      sharedStationsCount: 1,
    };
  }

  return {
    percentage: 10,
    label: 'Connecting route',
    isSameLine: false,
    isSameDirection: false,
    sharedStationsCount: 0,
  };
}

module.exports = {
  METRO_LINES,
  METRO_STATIONS,
  LINE_SEQUENCES,
  calculateDistanceKm,
  getStationByName,
  getNearbyStations,
  calculateRouteOverlap,
};
