import React from 'react';
import {
  UCircle as Circle,
  ULine as Line,
  UPath as Path,
  URect as Rect,
  USvg as Svg,
} from './UniversalSvg';
import { useFifoTheme } from '../utils/theme';

/**
 * Slide 1: Eat Fresh, Waste Less — Urgency rings & FIFO item cards.
 */
export function EatFreshIllustration() {
  const { isDark, colors } = useFifoTheme();
  const cardBg = isDark ? '#1E293B' : '#FFFFFF';

  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Circle cx="100" cy="80" r="68" fill={colors.accentSoft} />
      {/* Back card */}
      <Rect
        x="34"
        y="46"
        width="132"
        height="42"
        rx="14"
        fill={cardBg}
        stroke={colors.borderStrong}
        strokeWidth="1.8"
      />
      <Circle cx="54" cy="67" r="10" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2.5" />
      <Line x1="72" y1="62" x2="128" y2="62" stroke={colors.text} strokeWidth="3.5" strokeLinecap="round" />
      <Line x1="72" y1="72" x2="108" y2="72" stroke={colors.textMuted} strokeWidth="2.5" strokeLinecap="round" />

      {/* Front urgent card */}
      <Rect
        x="26"
        y="80"
        width="148"
        height="48"
        rx="16"
        fill={cardBg}
        stroke={colors.accent}
        strokeWidth="2"
      />
      <Circle cx="48" cy="104" r="12" fill={colors.accentSoft} stroke={colors.accent} strokeWidth="3" />
      <Line x1="68" y1="98" x2="140" y2="98" stroke={colors.text} strokeWidth="4" strokeLinecap="round" />
      <Line x1="68" y1="110" x2="116" y2="110" stroke={colors.accent} strokeWidth="2.8" strokeLinecap="round" />
      <Circle cx="158" cy="36" r="5" fill={colors.accent} />
      <Circle cx="36" cy="38" r="3.5" fill="#F59E0B" />
    </Svg>
  );
}

/**
 * Slide 2: Scan Dates & Barcodes — Viewfinder frame reading an expiry label.
 */
export function ScanDateIllustration() {
  const { isDark, colors } = useFifoTheme();
  const labelBg = isDark ? '#1E293B' : '#FFFFFF';

  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Circle cx="100" cy="80" r="68" fill={colors.accentSoft} />
      {/* Food package label */}
      <Rect
        x="48"
        y="46"
        width="104"
        height="68"
        rx="16"
        fill={labelBg}
        stroke={colors.borderStrong}
        strokeWidth="1.8"
      />
      {/* Barcode lines */}
      <Line x1="68" y1="64" x2="68" y2="82" stroke={colors.textMuted} strokeWidth="2.5" />
      <Line x1="75" y1="64" x2="75" y2="82" stroke={colors.textMuted} strokeWidth="4" />
      <Line x1="83" y1="64" x2="83" y2="82" stroke={colors.textMuted} strokeWidth="2" />
      <Line x1="90" y1="64" x2="90" y2="82" stroke={colors.textMuted} strokeWidth="3.5" />
      <Line x1="98" y1="64" x2="98" y2="82" stroke={colors.textMuted} strokeWidth="2" />
      <Line x1="106" y1="64" x2="106" y2="82" stroke={colors.textMuted} strokeWidth="4" />
      {/* Highlighted expiry pill */}
      <Rect x="64" y="88" width="72" height="16" rx="8" fill={colors.accentSoft} stroke={colors.accent} strokeWidth="1.5" />
      <Line x1="74" y1="96" x2="126" y2="96" stroke={colors.accent} strokeWidth="3" strokeLinecap="round" />

      {/* Viewfinder corners */}
      <Path d="M38 56 V40 C38 36 41 33 45 33 H61" stroke={colors.accent} strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <Path d="M139 33 H155 C159 33 162 36 162 40 V56" stroke={colors.accent} strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <Path d="M38 104 V120 C38 124 41 127 45 127 H61" stroke={colors.accent} strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <Path d="M139 127 H155 C159 127 162 124 162 120 V104" stroke={colors.accent} strokeWidth="3.5" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/**
 * Slide 3: Rescue Before It Expires — Freezer snowflake + opened freshness shield.
 */
export function RescueFoodIllustration() {
  const { isDark, colors } = useFifoTheme();
  const tileBg = isDark ? '#1E293B' : '#FFFFFF';

  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Circle cx="100" cy="80" r="68" fill={colors.infoSoft} />
      {/* Freezer card */}
      <Rect
        x="40"
        y="36"
        width="68"
        height="76"
        rx="18"
        fill={tileBg}
        stroke={colors.infoBorder}
        strokeWidth="2"
      />
      {/* Snowflake inside */}
      <Line x1="74" y1="54" x2="74" y2="94" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
      <Line x1="56" y1="64" x2="92" y2="84" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
      <Line x1="56" y1="84" x2="92" y2="64" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />

      {/* Opened / Freshness card */}
      <Rect
        x="96"
        y="52"
        width="68"
        height="74"
        rx="18"
        fill={tileBg}
        stroke={colors.accent}
        strokeWidth="2"
      />
      <Circle cx="130" cy="82" r="16" fill={colors.accentSoft} />
      <Path
        d="M122 82 L128 88 L139 76"
        stroke={colors.accent}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Line x1="112" y1="108" x2="148" y2="108" stroke={colors.textMuted} strokeWidth="3" strokeLinecap="round" />
    </Svg>
  );
}

/**
 * Slide 4: Stay Ahead of Expiry — Friendly notification bell & green check badge.
 */
export function StayAheadIllustration() {
  const { isDark, colors } = useFifoTheme();
  const bellFill = isDark ? '#1E293B' : '#FFFFFF';

  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Circle cx="100" cy="80" r="68" fill={colors.accentSoft} />
      {/* Bell body */}
      <Path
        d="M100 32 C82 32 70 46 70 64 V86 L60 98 H140 L130 86 V64 C130 46 118 32 100 32 Z"
        fill={bellFill}
        stroke={colors.accent}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Bell clapper */}
      <Path
        d="M90 104 C91.5 110 95.5 114 100 114 C104.5 114 108.5 110 110 104"
        stroke={colors.accent}
        strokeWidth="2.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* Sound waves */}
      <Path d="M52 54 C46 62 46 74 52 82" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <Path d="M148 54 C154 62 154 74 148 82" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      {/* Notification badge */}
      <Circle cx="132" cy="44" r="14" fill={colors.accent} />
      <Path
        d="M126 44 L130 48 L138 40"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
