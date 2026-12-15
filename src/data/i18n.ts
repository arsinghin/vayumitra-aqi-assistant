import type {
  CommuteMode,
  HouseholdPersona,
  LanguageCode,
  RoutineFocus,
} from '../types/airQuality';

export interface UiCopy {
  brand: string;
  navAirQuality: string;
  navDailyPlan: string;
  navIndoorCare: string;
  navAskAssistant: string;
  refreshLiveAqi: string;
  refreshing: string;
  githubSourceLabel: string;
  switchToDarkMode: string;
  switchToLightMode: string;
  presetsHeading: string;
  languageLabel: string;
  profileHeading: string;
  citySearchLabel: string;
  citySearchPlaceholder: string;
  citySearching: string;
  cityNoResults: string;
  citySearchError: string;
  cityClearSearch: string;
  citySelectLabel: string;
  useMyLocation: string;
  locating: string;
  personaLabel: string;
  commuteLabel: string;
  routineLabel: string;
  purifierLabel: string;
  purifierYes: string;
  purifierNo: string;
  generatePlanBtn: string;
  regeneratePlanBtn: string;
  generatingPlan: string;
  actionPlanReadyTitle: string;
  actionPlanReadyBody: string;
  actionPlanWaitingAqi: string;
  actionPlanSensorOffline: string;
  actionPlanAqiUnavailable: string;
  naqiLabel: string;
  dominantPollutant: string;
  dataSourceLabel: string;
  lastUpdatedLabel: string;
  cachedLabel: string;
  liveFeedLabel: string;
  sensorUnavailableLabel: string;
  sensorUnavailableNote: string;
  pollutantBreakdownTitle: string;
  hourlyOutlookTitle: string;
  routineSectionTitle: string;
  routineSectionSubtitle: string;
  indoorSectionTitle: string;
  alternativesSectionTitle: string;
  whyAndImpactLabel: string;
  commuteShiftLabel: string;
  tripChainingLabel: string;
  bulletinSectionTitle: string;
  copyBulletin: string;
  copiedBulletin: string;
  qaSectionTitle: string;
  qaSectionSubtitle: string;
  qaInputLabel: string;
  qaInputPlaceholder: string;
  qaSubmitBtn: string;
  qaThinking: string;
  qaEmptyPrompt: string;
  retryBtn: string;
  skipToMain: string;
  liveAqiUnavailableTitle: string;
  showingCachedRefreshFailed: string;
  actionPlanFailedTitle: string;
  notReported: string;
  userRoleLabel: string;
  hourlyModelAttribution: string;
  copyManualFallbackError: string;
  geoUnsupportedError: string;
  geoDeniedError: string;
  geoFailedError: string;
  minQuestionLengthError: string;
  announcementPlanReady: string;
  announcementAqiUpdated: string;
  announcementSensorsOffline: string;
  personas: Record<HouseholdPersona, string>;
  commutes: Record<CommuteMode, string>;
  routines: Record<RoutineFocus, string>;
  quickQuestions: readonly string[];
  footerNote: string;
}

const COPY_EN: UiCopy = {
  brand: 'VayuMitra',
  navAirQuality: 'Air Quality',
  navDailyPlan: 'Action Plan',
  navIndoorCare: 'Indoor Care',
  navAskAssistant: 'Ask Assistant',
  refreshLiveAqi: 'Refresh Live AQI',
  refreshing: 'Refreshing…',
  githubSourceLabel: 'View source code on GitHub',
  switchToDarkMode: 'Switch to dark mode',
  switchToLightMode: 'Switch to light mode',
  presetsHeading: 'Sample Scenarios',
  languageLabel: 'Language',
  profileHeading: 'Household & Commute Profile',
  citySearchLabel: 'Search any Indian city',
  citySearchPlaceholder: 'Search Kochi, Delhi, Shimla…',
  citySearching: 'Searching Indian cities…',
  cityNoResults: 'No matching Indian cities found.',
  citySearchError: 'Live city search is temporarily unavailable.',
  cityClearSearch: 'Clear search',
  citySelectLabel: 'Quick Select City',
  useMyLocation: 'Use My Location',
  locating: 'Locating…',
  personaLabel: 'Household Persona',
  commuteLabel: 'Primary Commute Mode',
  routineLabel: 'Key Routine Window',
  purifierLabel: 'Home Air Purifier',
  purifierYes: 'Has Air Purifier',
  purifierNo: 'No Air Purifier',
  generatePlanBtn: 'Generate Action Plan',
  regeneratePlanBtn: 'Regenerate Action Plan',
  generatingPlan: 'Generating Plan…',
  actionPlanReadyTitle: 'Personalized Action Plan',
  actionPlanReadyBody:
    'Live air quality data is loaded above. Click below whenever you want VayuMitra to generate a tailored daily routine, indoor air care plan, and community bulletin for this location and household profile.',
  actionPlanWaitingAqi:
    'Loading live air quality readings for this location before enabling plan generation…',
  actionPlanSensorOffline:
    'Live pollutant sensors are currently offline for this location, so an action plan cannot be generated right now.',
  actionPlanAqiUnavailable:
    'Live air quality data is unavailable right now. Retry the AQI reading above before generating a plan.',
  naqiLabel: 'Indian National AQI (NAQI)',
  dominantPollutant: 'Dominant Pollutant',
  dataSourceLabel: 'Source',
  lastUpdatedLabel: 'Updated',
  cachedLabel: '15-min cache',
  liveFeedLabel: 'Live reading',
  sensorUnavailableLabel: 'Sensor Unavailable',
  sensorUnavailableNote:
    'All five pollutant sensors are currently offline for this location. Try refreshing shortly or choose a nearby city.',
  pollutantBreakdownTitle: 'Live Pollutant Readings & NAQI Sub-Indices',
  hourlyOutlookTitle: 'Next 12-Hour NAQI Trajectory (IST)',
  routineSectionTitle: 'Low-Emission Daily Routine Planner',
  routineSectionSubtitle:
    'Safe vs. high-risk outdoor windows, commute shifts, and trip-chaining actions tailored to your city and household.',
  indoorSectionTitle: 'Indoor Air Quality (IAQ) Action Hacks',
  alternativesSectionTitle: 'Sustainable Alternatives & Emission Impact',
  whyAndImpactLabel: 'Why & Direct Impact',
  commuteShiftLabel: 'Commute Shift',
  tripChainingLabel: 'Trip-Chaining Tip',
  bulletinSectionTitle: 'Community / RWA Smog Bulletin',
  copyBulletin: 'Copy Bulletin',
  copiedBulletin: 'Copied to Clipboard',
  qaSectionTitle: 'Context-Aware Air Quality Q&A',
  qaSectionSubtitle:
    'Ask practical questions grounded in your city’s live pollutant readings and household profile.',
  qaInputLabel: 'Ask a question about today’s air quality',
  qaInputPlaceholder: 'e.g. Can my kids play cricket outside at 5 PM today?',
  qaSubmitBtn: 'Ask VayuMitra',
  qaThinking: 'Checking live AQI context…',
  qaEmptyPrompt: 'Pick a quick question or type your own below.',
  retryBtn: 'Try Again',
  skipToMain: 'Skip to main content',
  liveAqiUnavailableTitle: 'Live Air Quality Unavailable',
  showingCachedRefreshFailed: 'Showing last cached reading. Refresh failed:',
  actionPlanFailedTitle: 'Action Plan Generation Failed',
  notReported: 'Not reported',
  userRoleLabel: 'You',
  hourlyModelAttribution: 'Open-Meteo hourly model',
  copyManualFallbackError:
    'Unable to copy automatically. Please select and copy the text manually.',
  geoUnsupportedError: 'Browser geolocation is not supported on this device.',
  geoDeniedError: 'Location permission denied. Please choose a city from the list.',
  geoFailedError: 'Could not determine your location. Please select a city manually.',
  minQuestionLengthError: 'Please enter at least 3 characters for your question.',
  announcementPlanReady: 'Action plan ready for {city}. {summary}',
  announcementAqiUpdated:
    'Updated live air quality for {city}: Indian NAQI {aqi}, category {category}.',
  announcementSensorsOffline:
    'Live pollutant sensors are currently unavailable for {city}.',
  personas: {
    parents_young_children: 'Parents with Young Children',
    senior_citizens: 'Senior Citizens (60+)',
    working_commuter: 'Working Professional Commuter',
    student_athlete: 'Student / Outdoor Athlete',
    rwa_coordinator: 'Community / RWA Coordinator',
  },
  commutes: {
    car: 'Car',
    two_wheeler: 'Two-Wheeler',
    metro_transit: 'Metro / Transit',
    walk_cycle: 'Walk / Cycle',
  },
  routines: {
    morning: 'Morning',
    afternoon: 'Afternoon',
    evening: 'Evening',
  },
  quickQuestions: [
    'Can my kids play cricket outside at 5 PM today?',
    'When is the safest 30-minute window to open windows for ventilation?',
    'Should I wear an N95 mask for a 20-minute commute right now?',
  ],
  footerNote:
    'VayuMitra calculates official CPCB Indian NAQI sub-indices strictly from live Open-Meteo / OpenAQ sensor feeds. Always follow local medical advice for respiratory emergencies.',
};

const COPY_HI: UiCopy = {
  brand: 'वायुमित्र',
  navAirQuality: 'वायु गुणवत्ता',
  navDailyPlan: 'कार्य योजना',
  navIndoorCare: 'घर की हवा',
  navAskAssistant: 'प्रश्न पूछें',
  refreshLiveAqi: 'लाइव AQI रीफ्रेश करें',
  refreshing: 'रीफ्रेश हो रहा है…',
  githubSourceLabel: 'GitHub पर सोर्स कोड देखें',
  switchToDarkMode: 'डार्क मोड चालू करें',
  switchToLightMode: 'लाइट मोड चालू करें',
  presetsHeading: 'त्वरित परिदृश्य',
  languageLabel: 'भाषा',
  profileHeading: 'परिवार और यात्रा विवरण',
  citySearchLabel: 'कोई भी भारतीय शहर खोजें',
  citySearchPlaceholder: 'कोच्चि, दिल्ली, शिमला खोजें…',
  citySearching: 'भारतीय शहर खोज रहे हैं…',
  cityNoResults: 'कोई मिलता-जुलता भारतीय शहर नहीं मिला।',
  citySearchError: 'लाइव शहर खोज अभी उपलब्ध नहीं है।',
  cityClearSearch: 'खोज साफ़ करें',
  citySelectLabel: 'त्वरित शहर चयन',
  useMyLocation: 'मेरा स्थान उपयोग करें',
  locating: 'स्थान खोज रहे हैं…',
  personaLabel: 'पारिवारिक श्रेणी',
  commuteLabel: 'मुख्य यात्रा माध्यम',
  routineLabel: 'प्रमुख समय खंड',
  purifierLabel: 'घर में एयर प्यूरीफायर',
  purifierYes: 'एयर प्यूरीफायर है',
  purifierNo: 'एयर प्यूरीफायर नहीं है',
  generatePlanBtn: 'कार्य योजना बनाएं',
  regeneratePlanBtn: 'कार्य योजना फिर से बनाएं',
  generatingPlan: 'योजना तैयार हो रही है…',
  actionPlanReadyTitle: 'व्यक्तिगत कार्य योजना',
  actionPlanReadyBody:
    'ऊपर लाइव वायु गुणवत्ता डेटा लोड हो चुका है। इस स्थान और पारिवारिक प्रोफ़ाइल के लिए दैनिक दिनचर्या, घरेलू स्वच्छ हवा उपाय और सामुदायिक बुलेटिन तैयार करने के लिए नीचे क्लिक करें।',
  actionPlanWaitingAqi:
    'योजना बनाने से पहले इस स्थान के लाइव वायु गुणवत्ता डेटा को लोड किया जा रहा है…',
  actionPlanSensorOffline:
    'इस स्थान के सभी प्रदूषक सेंसर अभी ऑफ़लाइन हैं, इसलिए अभी कार्य योजना नहीं बनाई जा सकती।',
  actionPlanAqiUnavailable:
    'अभी लाइव वायु गुणवत्ता डेटा उपलब्ध नहीं है। योजना बनाने से पहले ऊपर AQI रीडिंग पुनः लोड करें।',
  naqiLabel: 'भारतीय राष्ट्रीय AQI (NAQI)',
  dominantPollutant: 'प्रमुख प्रदूषक',
  dataSourceLabel: 'स्रोत',
  lastUpdatedLabel: 'अपडेट',
  cachedLabel: '15-मिनट कैश',
  liveFeedLabel: 'लाइव रीडिंग',
  sensorUnavailableLabel: 'सेंसर उपलब्ध नहीं',
  sensorUnavailableNote:
    'इस स्थान के सभी पाँच प्रदूषक सेंसर फिलहाल ऑफ़लाइन हैं। कृपया थोड़ी देर बाद पुनः प्रयास करें या नजदीकी शहर चुनें।',
  pollutantBreakdownTitle: 'लाइव प्रदूषक स्तर और NAQI सब-इंडेक्स',
  hourlyOutlookTitle: 'अगले 12 घंटे का NAQI रुझान (IST)',
  routineSectionTitle: 'कम-उत्सर्जन दैनिक दिनचर्या योजना',
  routineSectionSubtitle:
    'आपके शहर और परिवार के लिए सुरक्षित बाहरी समय, स्मार्ट यात्रा बदलाव और ट्रिप-चेनिंग सुझाव।',
  indoorSectionTitle: 'घर के अंदर स्वच्छ हवा (IAQ) के उपाय',
  alternativesSectionTitle: 'टिकाऊ विकल्प और सीधा प्रभाव',
  whyAndImpactLabel: 'क्यों ज़रूरी है और सीधा प्रभाव',
  commuteShiftLabel: 'यात्रा बदलाव',
  tripChainingLabel: 'ट्रिप-चेनिंग सुझाव',
  bulletinSectionTitle: 'सामुदायिक / RWA स्मॉग बुलेटिन',
  copyBulletin: 'बुलेटिन कॉपी करें',
  copiedBulletin: 'क्लिपबोर्ड पर कॉपी हो गया',
  qaSectionTitle: 'लाइव AQI आधारित प्रश्नोत्तर सहायक',
  qaSectionSubtitle:
    'अपने शहर के ताज़ा प्रदूषक स्तर और परिवार की ज़रूरत के आधार पर व्यावहारिक सवाल पूछें।',
  qaInputLabel: 'आज की वायु गुणवत्ता के बारे में प्रश्न पूछें',
  qaInputPlaceholder: 'जैसे: क्या मेरे बच्चे आज शाम 5 बजे बाहर क्रिकेट खेल सकते हैं?',
  qaSubmitBtn: 'वायुमित्र से पूछें',
  qaThinking: 'लाइव AQI जांच रहे हैं…',
  qaEmptyPrompt: 'नीचे दिए सुझाव चुनें या अपना प्रश्न लिखें।',
  retryBtn: 'पुनः प्रयास करें',
  skipToMain: 'मुख्य सामग्री पर जाएं',
  liveAqiUnavailableTitle: 'लाइव वायु गुणवत्ता उपलब्ध नहीं है',
  showingCachedRefreshFailed: 'अंतिम कैश्ड रीडिंग दिखाई जा रही है। रीफ्रेश विफल:',
  actionPlanFailedTitle: 'कार्य योजना बनाना विफल रहा',
  notReported: 'उपलब्ध नहीं',
  userRoleLabel: 'आप',
  hourlyModelAttribution: 'Open-Meteo प्रति घंटा मॉडल',
  copyManualFallbackError: 'स्वतः कॉपी नहीं हो सका। कृपया टेक्स्ट चुनकर मैन्युअल रूप से कॉपी करें।',
  geoUnsupportedError: 'इस डिवाइस पर ब्राउज़र लोकेशन सुविधा उपलब्ध नहीं है।',
  geoDeniedError: 'लोकेशन अनुमति अस्वीकार की गई। कृपया सूची से शहर चुनें।',
  geoFailedError: 'आपका स्थान पता नहीं चल सका। कृपया मैन्युअल रूप से शहर चुनें।',
  minQuestionLengthError: 'कृपया अपने प्रश्न के लिए कम से कम 3 अक्षर लिखें।',
  announcementPlanReady: '{city} के लिए कार्य योजना तैयार है। {summary}',
  announcementAqiUpdated:
    '{city} की ताज़ा वायु गुणवत्ता: भारतीय NAQI {aqi}, श्रेणी {category}।',
  announcementSensorsOffline: '{city} के लिए लाइव प्रदूषक सेंसर अभी उपलब्ध नहीं हैं।',
  personas: {
    parents_young_children: 'छोटे बच्चों के माता-पिता',
    senior_citizens: 'वरिष्ठ नागरिक (60+)',
    working_commuter: 'कामकाजी यात्री',
    student_athlete: 'छात्र / बाहरी खिलाड़ी',
    rwa_coordinator: 'सामुदायिक / RWA समन्वयक',
  },
  commutes: {
    car: 'कार',
    two_wheeler: 'दोपहिया वाहन',
    metro_transit: 'मेट्रो / सार्वजनिक परिवहन',
    walk_cycle: 'पैदल / साइकिल',
  },
  routines: {
    morning: 'सुबह',
    afternoon: 'दोपहर',
    evening: 'शाम',
  },
  quickQuestions: [
    'क्या मेरे बच्चे आज शाम 5 बजे बाहर क्रिकेट खेल सकते हैं?',
    'घर में वेंटिलेशन के लिए खिड़कियां खोलने का सबसे सुरक्षित समय क्या है?',
    'क्या अभी 20 मिनट की यात्रा के लिए N95 मास्क पहनना ज़रूरी है?',
  ],
  footerNote:
    'वायुमित्र आधिकारिक CPCB भारतीय NAQI की गणना सीधे लाइव Open-Meteo / OpenAQ सेंसर डेटा से करता है। श्वसन आपातकाल में चिकित्सकीय सलाह लें।',
};

export function getUiCopy(language: LanguageCode): UiCopy {
  return language === 'hi' ? COPY_HI : COPY_EN;
}
