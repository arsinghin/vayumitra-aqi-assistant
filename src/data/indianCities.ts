import type { EvaluatorPreset, IndianCity } from '../types/airQuality';

/**
 * 12 major Indian urban centres with verified geographic coordinates for
 * zero-key Open-Meteo real-time pollutant queries and OpenAQ proximity lookup.
 */
export const INDIAN_CITIES: readonly IndianCity[] = [
  {
    id: 'delhi',
    name: 'Delhi',
    nameHi: 'दिल्ली',
    state: 'Delhi NCT',
    latitude: 28.6139,
    longitude: 77.209,
  },
  {
    id: 'noida',
    name: 'Noida',
    nameHi: 'नोएडा',
    state: 'Uttar Pradesh',
    latitude: 28.5355,
    longitude: 77.391,
  },
  {
    id: 'gurugram',
    name: 'Gurugram',
    nameHi: 'गुरुग्राम',
    state: 'Haryana',
    latitude: 28.4595,
    longitude: 77.0266,
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    nameHi: 'मुंबई',
    state: 'Maharashtra',
    latitude: 19.076,
    longitude: 72.8777,
  },
  {
    id: 'kolkata',
    name: 'Kolkata',
    nameHi: 'कोलकाता',
    state: 'West Bengal',
    latitude: 22.5726,
    longitude: 88.3639,
  },
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    nameHi: 'बेंगलुरु',
    state: 'Karnataka',
    latitude: 12.9716,
    longitude: 77.5946,
  },
  {
    id: 'hyderabad',
    name: 'Hyderabad',
    nameHi: 'हैदराबाद',
    state: 'Telangana',
    latitude: 17.385,
    longitude: 78.4867,
  },
  {
    id: 'lucknow',
    name: 'Lucknow',
    nameHi: 'लखनऊ',
    state: 'Uttar Pradesh',
    latitude: 26.8467,
    longitude: 80.9462,
  },
  {
    id: 'chennai',
    name: 'Chennai',
    nameHi: 'चेन्नई',
    state: 'Tamil Nadu',
    latitude: 13.0827,
    longitude: 80.2707,
  },
  {
    id: 'pune',
    name: 'Pune',
    nameHi: 'पुणे',
    state: 'Maharashtra',
    latitude: 18.5204,
    longitude: 73.8567,
  },
  {
    id: 'patna',
    name: 'Patna',
    nameHi: 'पटना',
    state: 'Bihar',
    latitude: 25.5941,
    longitude: 85.1376,
  },
  {
    id: 'ahmedabad',
    name: 'Ahmedabad',
    nameHi: 'अहमदाबाद',
    state: 'Gujarat',
    latitude: 23.0225,
    longitude: 72.5714,
  },
];

/**
 * 4 one-click Evaluator Sample Scenarios pre-filling realistic Indian urban
 * household & community contexts.
 */
export const EVALUATOR_PRESETS: readonly EvaluatorPreset[] = [
  {
    id: 'delhi-family',
    titleEn: 'Delhi Family with 6-year-old child',
    titleHi: 'दिल्ली परिवार (6 वर्षीय बच्चा)',
    subtitleEn: 'Delhi · Parents · Car · Purifier On',
    subtitleHi: 'दिल्ली · माता-पिता · कार · एयर प्यूरीफायर',
    cityId: 'delhi',
    profile: {
      persona: 'parents_young_children',
      commuteMode: 'car',
      routineFocus: 'morning',
      hasAirPurifier: true,
    },
  },
  {
    id: 'mumbai-commuter',
    titleEn: 'Mumbai Daily Office Commuter',
    titleHi: 'मुंबई दैनिक ऑफिस यात्री',
    subtitleEn: 'Mumbai · Commuter · Metro · No Purifier',
    subtitleHi: 'मुंबई · कामकाजी यात्री · मेट्रो · बिना प्यूरीफायर',
    cityId: 'mumbai',
    profile: {
      persona: 'working_commuter',
      commuteMode: 'metro_transit',
      routineFocus: 'evening',
      hasAirPurifier: false,
    },
  },
  {
    id: 'kolkata-senior',
    titleEn: 'Kolkata Senior Citizen Morning Walk',
    titleHi: 'कोलकाता वरिष्ठ नागरिक सुबह की सैर',
    subtitleEn: 'Kolkata · Senior 60+ · Walk · No Purifier',
    subtitleHi: 'कोलकाता · वरिष्ठ 60+ · पैदल · बिना प्यूरीफायर',
    cityId: 'kolkata',
    profile: {
      persona: 'senior_citizens',
      commuteMode: 'walk_cycle',
      routineFocus: 'morning',
      hasAirPurifier: false,
    },
  },
  {
    id: 'lucknow-rwa',
    titleEn: 'Lucknow RWA Community Advisory',
    titleHi: 'लखनऊ RWA सामुदायिक सलाह',
    subtitleEn: 'Lucknow · RWA Lead · Two-Wheeler · Afternoon',
    subtitleHi: 'लखनऊ · RWA समन्वयक · दोपहिया · दोपहर',
    cityId: 'lucknow',
    profile: {
      persona: 'rwa_coordinator',
      commuteMode: 'two_wheeler',
      routineFocus: 'afternoon',
      hasAirPurifier: false,
    },
  },
];

const EARTH_RADIUS_KM = 6_371;
const NEAREST_CITY_RADIUS_KM = 60;

function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinHalfLon * sinHalfLon;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Finds the nearest known Indian city to given coordinates using Haversine
 * great-circle distance, or returns a custom city object if farther than 60 km.
 */
export function resolveCityFromCoords(latitude: number, longitude: number): IndianCity {
  let nearest: IndianCity = INDIAN_CITIES[0];
  let minDistanceKm = Number.POSITIVE_INFINITY;

  for (const city of INDIAN_CITIES) {
    const distanceKm = haversineDistanceKm(
      latitude,
      longitude,
      city.latitude,
      city.longitude,
    );
    if (distanceKm < minDistanceKm) {
      minDistanceKm = distanceKm;
      nearest = city;
    }
  }

  if (minDistanceKm <= NEAREST_CITY_RADIUS_KM) {
    return nearest;
  }

  const latDir = latitude >= 0 ? 'N' : 'S';
  const lonDir = longitude >= 0 ? 'E' : 'W';
  const coordLabel = `${Math.abs(latitude).toFixed(2)}°${latDir}, ${Math.abs(longitude).toFixed(2)}°${lonDir}`;

  return {
    id: `geo-${latitude.toFixed(2)}-${longitude.toFixed(2)}`,
    name: `Your Location (${coordLabel})`,
    nameHi: `आपका स्थान (${coordLabel})`,
    state: 'India (GPS)',
    latitude,
    longitude,
  };
}
