export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5000/api';
export const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:5000';

export const colors = {
  ink: '#102A43',
  navy: '#173F5F',
  sky: '#EAF6FF',
  blue: '#2D8CDB',
  cyan: '#8ED8E8',
  white: '#FFFFFF',
  text: '#183B56',
  muted: '#6B8499',
  line: '#D8E6EF',
  green: '#168B62',
  greenSoft: '#E6F7EF',
  amber: '#B56B00',
  amberSoft: '#FFF3D6',
  red: '#C83D4B',
  redSoft: '#FFE8EB',
};

export const typography = {
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '800' },
  caption: { fontSize: 10, lineHeight: 14, fontWeight: '700' },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
};

export const elevation = {
  none: { elevation: 0, shadowOpacity: 0 },
  low: {
    elevation: 2,
    shadowColor: '#102A43',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
};

export const serviceTranslations = {
  OPERATIONAL: { english: 'Operational', telugu: 'సేవ అందుబాటులో ఉంది' },
  TRAFFIC_DELAY: { english: 'Traffic delay', telugu: 'ట్రాఫిక్ ఆలస్యం' },
  VEHICLE_DISABLED: { english: 'Vehicle disabled', telugu: 'బస్సు సేవలో లేదు' },
};

export const telemetryFreshnessLabels = {
  NEVER_SEEN: 'WAITING FOR GPS',
  FRESH: 'LIVE',
  STALE: 'GPS SIGNAL LOST',
};

export const occupancyTranslations = {
  MANY_SEATS_AVAILABLE: { english: 'Seats available', telugu: 'సీట్లు అందుబాటులో ఉన్నాయి' },
  FEW_SEATS_AVAILABLE: { english: 'Few seats available', telugu: 'కొన్ని సీట్లు మాత్రమే ఉన్నాయి' },
  STANDING_ONLY: { english: 'Standing only / full', telugu: 'నిలబడే స్థలం మాత్రమే' },
  NEAR_CAPACITY: { english: 'Near capacity', telugu: 'సీట్లు దాదాపు నిండాయి' },
  OVER_CAPACITY: { english: 'OVER CAPACITY', telugu: 'సామర్థ్యాన్ని మించింది' },
};
