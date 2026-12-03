import React from 'react';
import { View } from 'react-native';
import {
  UCircle as Circle,
  ULine as Line,
  UPath as Path,
  URect as Rect,
  USvg as Svg,
} from './UniversalSvg';
import { useFifoTheme } from '../utils/theme';

/**
 * Theme-aware vector illustration of an empty open fridge & pantry shelf.
 */
export function EmptyKitchenIllustration() {
  const { isDark, colors } = useFifoTheme();
  const shellFill = isDark ? '#1E293B' : '#F1F5F9';
  const interiorFill = isDark ? '#0F172A' : '#FFFFFF';
  const shelfStroke = isDark ? '#334155' : '#CBD5E1';
  const doorFill = isDark ? '#243247' : '#E2E8F0';

  return (
    <View style={{ marginBottom: 14 }}>
      <Svg width={132} height={116} viewBox="0 0 132 116">
        {/* Soft circular backdrop */}
        <Circle cx="66" cy="58" r="52" fill={colors.accentSoft} />

        {/* Fridge / Pantry outer body */}
        <Rect
          x="33"
          y="16"
          width="54"
          height="84"
          rx="10"
          fill={shellFill}
          stroke={colors.borderStrong}
          strokeWidth="2.2"
        />

        {/* Open interior */}
        <Rect
          x="38"
          y="22"
          width="44"
          height="72"
          rx="6"
          fill={interiorFill}
        />

        {/* Freezer divider & empty shelves */}
        <Line
          x1="39"
          y1="40"
          x2="81"
          y2="40"
          stroke={shelfStroke}
          strokeWidth="2.2"
        />
        <Line
          x1="40"
          y1="59"
          x2="80"
          y2="59"
          stroke={shelfStroke}
          strokeWidth="1.8"
          strokeDasharray="3 3"
        />
        <Line
          x1="40"
          y1="77"
          x2="80"
          y2="77"
          stroke={shelfStroke}
          strokeWidth="1.8"
          strokeDasharray="3 3"
        />

        {/* Slightly ajar fridge door on the right */}
        <Path
          d="M87 18 L102 23 C104 23.7 105 25.2 105 27 V89 C105 90.8 104 92.3 102 93 L87 98 Z"
          fill={doorFill}
          stroke={colors.borderStrong}
          strokeWidth="2"
        />
        {/* Door handle */}
        <Line
          x1="93"
          y1="44"
          x2="93"
          y2="62"
          stroke={colors.accent}
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Subtle sparkle accent showing clean/fresh state */}
        <Path
          d="M23 36 L25 31 L27 36 L32 38 L27 40 L25 45 L23 40 L18 38 Z"
          fill={colors.accent}
        />
        <Circle cx="109" cy="36" r="3" fill={colors.accent} />
      </Svg>
    </View>
  );
}
