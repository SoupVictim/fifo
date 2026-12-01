export interface ParsedExpiryResult {
  isoDate: string; // YYYY-MM-DD
  matchedText: string;
  confidence: 'high' | 'medium';
}

const MONTH_LOOKUP: Record<string, number> = {
  JAN: 1,
  JANUARY: 1,
  FEB: 2,
  FEBRUARY: 2,
  MAR: 3,
  MARCH: 3,
  APR: 4,
  APRIL: 4,
  MAY: 5,
  JUN: 6,
  JUNE: 6,
  JUL: 7,
  JULY: 7,
  AUG: 8,
  AUGUST: 8,
  SEP: 9,
  SEPT: 9,
  SEPTEMBER: 9,
  OCT: 10,
  OCTOBER: 10,
  NOV: 11,
  NOVEMBER: 11,
  DEC: 12,
  DECEMBER: 12,
};

// Supermarket 1-letter & 2-letter shorthand month codes (e.g. "D 03" = Dec 3, "DE 03" = Dec 3)
const SHORTHAND_MONTH_LOOKUP: Record<string, number[]> = {
  // 2-letter unambiguous retailer codes
  JA: [1],
  FE: [2],
  MR: [3],
  AP: [4],
  MY: [5],
  JN: [6],
  JL: [7],
  AU: [8],
  SE: [9],
  OC: [10],
  NV: [11],
  DE: [12],
  // 1-letter codes (F/S/O/N/D are unambiguous; J/M/A resolve to closest upcoming month)
  J: [1, 6, 7],
  F: [2],
  M: [3, 5],
  A: [4, 8],
  S: [9],
  O: [10],
  N: [11],
  D: [12],
};

export function toIsoDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayIso(): string {
  return toIsoDateString(new Date());
}

export function addDaysToIso(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  const d =
    parts.length === 3 && !parts.some(isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setDate(d.getDate() + deltaDays);
  return toIsoDateString(d);
}

export function getDaysRemaining(isoDate: string): number {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return 0;
  const targetMidnight = new Date(parts[0], parts[1] - 1, parts[2]);
  const diffMs = targetMidnight.getTime() - todayMidnight.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function formatReadableDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

export interface UrgencyRingTheme {
  strokeColor: string;
  trackColor: string;
  bgTint: string;
  textColor: string;
  shortText: string;
  statusLabel: string;
  progress: number;
}

export function getExpiryCircleTheme(
  daysRemaining: number,
  isFrozen: boolean
): UrgencyRingTheme {
  if (daysRemaining < 0) {
    return {
      strokeColor: '#E11D48',
      trackColor: '#FFE4E6',
      bgTint: '#FFF1F2',
      textColor: '#BE123C',
      shortText: `${Math.abs(daysRemaining)}d ago`,
      statusLabel: 'Expired',
      progress: 1,
    };
  }
  if (daysRemaining === 0) {
    return {
      strokeColor: '#E11D48',
      trackColor: '#FFE4E6',
      bgTint: '#FFF1F2',
      textColor: '#BE123C',
      shortText: 'Today',
      statusLabel: 'Use Today',
      progress: 0.95,
    };
  }
  if (daysRemaining === 1) {
    return {
      strokeColor: '#F43F5E',
      trackColor: '#FFE4E6',
      bgTint: '#FFF1F2',
      textColor: '#E11D48',
      shortText: '1d',
      statusLabel: 'Tomorrow',
      progress: 0.85,
    };
  }
  if (daysRemaining <= 3) {
    return {
      strokeColor: '#F59E0B',
      trackColor: '#FEF3C7',
      bgTint: '#FFFBEB',
      textColor: '#B45309',
      shortText: `${daysRemaining}d`,
      statusLabel: `${daysRemaining} days left`,
      progress: Math.max(0.35, 1 - daysRemaining / 7),
    };
  }
  if (isFrozen) {
    return {
      strokeColor: '#0284C7',
      trackColor: '#E0F2FE',
      bgTint: '#F0F9FF',
      textColor: '#0369A1',
      shortText: `${daysRemaining}d`,
      statusLabel: `${daysRemaining} days left`,
      progress: Math.min(0.85, Math.max(0.25, daysRemaining / 90)),
    };
  }
  return {
    strokeColor: '#10B981',
    trackColor: '#D1FAE5',
    bgTint: '#ECFDF5',
    textColor: '#047857',
    shortText: `${daysRemaining}d`,
    statusLabel: `${daysRemaining} days left`,
    progress: Math.min(0.9, Math.max(0.3, daysRemaining / 14)),
  };
}

function normalizeYear(rawYear?: string): number {
  const currentYear = new Date().getFullYear();
  if (!rawYear) return currentYear;
  const num = parseInt(rawYear, 10);
  if (rawYear.length === 2) {
    return 2000 + num;
  }
  return num;
}

function buildValidDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (year < 2024 || year > 2038) return null;
  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return candidate;
}

/**
 * Corrects common dot-matrix OCR misreads inside numeric date tokens
 * (e.g. "24/1O/26" -> "24/10/26", "2S.11.26" -> "25.11.26", "2 4 / 1 0 / 2 6" -> "24/10/26")
 * while avoiding corrupting alphabetic month names (SEP, OCT, DEC, AUG).
 */
function cleanOcrNumericNoise(line: string): string {
  // Collapse stray spaces between single digits in dot-matrix dates (e.g. "2 4 / 1 0 / 2 6" -> "24/10/26")
  let cleaned = line.replace(/(?<=\b\d)\s+(?=\d\b)/g, '');

  // Fix O/D/Q -> 0 and I/L/| -> 1 inside or adjacent to numbers
  cleaned = cleaned
    .replace(/(?<=\d)[ODQ](?=\d|[./\s-])/g, '0')
    .replace(/(?:^|(?<=[./\s-]))[ODQ](?=\d)/g, '0')
    .replace(/(?<=\d)[IL|](?=\d|[./\s-])/g, '1')
    .replace(/(?:^|(?<=[./\s-]))[IL|](?=\d)/g, '1');

  // Fix S->5, B->8, Z->2, G->6 only when bounded by digits or numeric separators (never inside month words)
  cleaned = cleaned
    .replace(/(?<=\d)S(?=\d|[./-])/g, '5')
    .replace(/(?<=[./-])S(?=\d)/g, '5')
    .replace(/(?<=\d)B(?=\d|[./-])/g, '8')
    .replace(/(?<=[./-])B(?=\d)/g, '8')
    .replace(/(?<=\d)Z(?=\d|[./-])/g, '2')
    .replace(/(?<=[./-])Z(?=\d)/g, '2')
    .replace(/(?<=\d)G(?=\d|[./-])/g, '6')
    .replace(/(?<=[./-])G(?=\d)/g, '6');

  return cleaned;
}

interface ScoredDateCandidate extends ParsedExpiryResult {
  score: number;
}

function buildEndOfMonthDate(year: number, month: number): Date | null {
  if (month < 1 || month > 12 || year < 2024 || year > 2038) return null;
  // Day 0 of next month gives the last day of `month`
  return new Date(year, month, 0);
}

/**
 * Resolves a 1-letter or 2-letter supermarket month code + day (e.g. "D 03" -> Dec 3)
 * to the closest upcoming valid date (allowing up to 30 days in the past for expired items).
 */
function resolveShorthandMonthDate(
  code: string,
  day: number
): { date: Date; isAmbiguous: boolean } | null {
  const months = SHORTHAND_MONTH_LOOKUP[code];
  if (!months || day < 1 || day > 31) return null;

  const now = Date.now();
  const currentYear = new Date().getFullYear();
  let bestDate: Date | null = null;
  let bestDiffDays = Infinity;

  for (const month of months) {
    for (const year of [currentYear, currentYear + 1]) {
      const candidate = buildValidDate(year, month, day);
      if (!candidate) continue;
      const diffDays = (candidate.getTime() - now) / (1000 * 3600 * 24);
      if (diffDays >= -30 && diffDays < bestDiffDays) {
        bestDiffDays = diffDays;
        bestDate = candidate;
      }
    }
  }

  if (!bestDate) return null;
  return { date: bestDate, isAmbiguous: months.length > 1 };
}

/**
 * Parses raw OCR text from food packaging to extract expiry / best before dates.
 * Collects all candidate dates across lines, scores them (boosting expiry keywords,
 * penalizing MFG/PKD lines, preferring plausible future shelf-life), and returns the best match.
 *
 * Supports:
 * - "USE BY 24 OCT 2026", "BB 24 NOV 26", "EXP: 14 DEC", "24OCT26", "24OCT26A"
 * - "24/10/2026", "24.10.26", "24-10-2026", "24 10 26"
 * - "BEST BEFORE END NOV 2026", "BBE 10/26", "EXP 11/2026", "OCT 2026"
 * - Compact "241026", "24102026", "20261024"
 * - ISO "2026-10-24"
 * - Supermarket shorthand "D 03", "DE 03", "N 14"
 */
export function parseExpiryDateFromText(rawText: string): ParsedExpiryResult | null {
  if (!rawText || !rawText.trim()) return null;

  const lines = rawText
    .toUpperCase()
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Also include a joined single-line version in case OCR split "24" and "OCT 2026" across lines
  const allCandidates = [...lines, lines.join(' ')];
  const candidates: ScoredDateCandidate[] = [];

  const pushCandidate = (
    dateObj: Date | null,
    matchedText: string,
    confidence: 'high' | 'medium',
    baseScore: number,
    hasExpiryKeyword: boolean,
    hasMfgKeyword: boolean
  ) => {
    if (!dateObj) return;
    const diffDays = (dateObj.getTime() - Date.now()) / (1000 * 3600 * 24);
    let score = baseScore;
    if (hasExpiryKeyword) score += 45;
    if (hasMfgKeyword && !hasExpiryKeyword) score -= 55;
    if (diffDays >= -7 && diffDays <= 1825) score += 15;
    else if (diffDays < -30) score -= 25;

    candidates.push({
      isoDate: toIsoDateString(dateObj),
      matchedText: matchedText.trim(),
      confidence: hasExpiryKeyword ? 'high' : confidence,
      score,
    });
  };

  for (const rawLine of allCandidates) {
    const line = cleanOcrNumericNoise(rawLine);
    const hasExpiryKeyword =
      /(EXP|EXPIRY|BB|BBE|BEST\s*BEFORE|USE\s*BY|SELL\s*BY|DISPLAY\s*UNTIL)/.test(line);
    const hasMfgKeyword = /\b(MFG|MFD|PROD|PACKED|PKD)\b/.test(line);

    // 1. DD MMM YYYY or DD MMM YY or DD MMM (supports "24OCT26", "24OCT26A", "24 OCT")
    const alphaMatches = line.matchAll(
      /(?:^|[^A-Z0-9])(\d{1,2})[\s./-]*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*(?:[\s./,-]*(\d{2,4}))?(?=$|[^0-9])/g
    );
    for (const m of alphaMatches) {
      const day = parseInt(m[1], 10);
      const month = MONTH_LOOKUP[m[2]];
      let year = normalizeYear(m[3]);
      let dateObj = buildValidDate(year, month, day);
      if (dateObj && !m[3]) {
        const diffDays = (dateObj.getTime() - Date.now()) / (1000 * 3600 * 24);
        if (diffDays < -30) {
          year += 1;
          dateObj = buildValidDate(year, month, day);
        }
      }
      pushCandidate(dateObj, m[0], 'high', 30, hasExpiryKeyword, hasMfgKeyword);
    }

    // 2. MMM DD YYYY (e.g., "OCT 24 2026" or "NOV 15, 26")
    const monthFirstMatches = line.matchAll(
      /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*[\s./-]+(\d{1,2})(?:[\s./,-]+(\d{2,4}))?\b/g
    );
    for (const m of monthFirstMatches) {
      const month = MONTH_LOOKUP[m[1]];
      const day = parseInt(m[2], 10);
      let year = normalizeYear(m[3]);
      let dateObj = buildValidDate(year, month, day);
      if (dateObj && !m[3]) {
        const diffDays = (dateObj.getTime() - Date.now()) / (1000 * 3600 * 24);
        if (diffDays < -30) {
          year += 1;
          dateObj = buildValidDate(year, month, day);
        }
      }
      pushCandidate(dateObj, m[0], 'high', 28, hasExpiryKeyword, hasMfgKeyword);
    }

    // 3. ISO YYYY-MM-DD or YYYY.MM.DD or YYYY/MM/DD
    const isoMatches = line.matchAll(
      /\b(20\d{2})[\s./-]+(\d{1,2})[\s./-]+(\d{1,2})\b/g
    );
    for (const m of isoMatches) {
      const dateObj = buildValidDate(
        parseInt(m[1], 10),
        parseInt(m[2], 10),
        parseInt(m[3], 10)
      );
      pushCandidate(dateObj, m[0], 'high', 28, hasExpiryKeyword, hasMfgKeyword);
    }

    // 4. Numeric DD/MM/YYYY or DD.MM.YY or DD-MM-YYYY or DD MM YY
    const numMatches = line.matchAll(
      /\b(\d{1,2})[./\s-](\d{1,2})[./\s-](\d{2,4})\b/g
    );
    for (const m of numMatches) {
      const first = parseInt(m[1], 10);
      const second = parseInt(m[2], 10);
      const year = normalizeYear(m[3]);

      let day = first;
      let month = second;
      if (second > 12 && first <= 12) {
        month = first;
        day = second;
      }

      const dateObj = buildValidDate(year, month, day);
      pushCandidate(
        dateObj,
        m[0],
        hasExpiryKeyword ? 'high' : 'medium',
        22,
        hasExpiryKeyword,
        hasMfgKeyword
      );
    }

    // 5. Month + Year only (e.g., "BBE 10/26", "11/2026", "BEST BEFORE END NOV 2026", "OCT26")
    const alphaMonthYearMatches = line.matchAll(
      /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*[\s./-]*(\d{2,4})\b/g
    );
    for (const m of alphaMonthYearMatches) {
      const month = MONTH_LOOKUP[m[1]];
      const year = normalizeYear(m[2]);
      const dateObj = buildEndOfMonthDate(year, month);
      pushCandidate(dateObj, m[0], 'medium', 16, hasExpiryKeyword, hasMfgKeyword);
    }

    const numMonthYearMatches = line.matchAll(/\b(\d{1,2})[./-](\d{2,4})\b/g);
    for (const m of numMonthYearMatches) {
      const a = parseInt(m[1], 10);
      const bStr = m[2];
      // Case A: MM/YYYY (e.g., "11/2026")
      if (bStr.length === 4 && a >= 1 && a <= 12) {
        const dateObj = buildEndOfMonthDate(parseInt(bStr, 10), a);
        pushCandidate(dateObj, m[0], 'medium', 15, hasExpiryKeyword, hasMfgKeyword);
      } else if (bStr.length === 2 && hasExpiryKeyword) {
        const b = parseInt(bStr, 10);
        // Case B: BBE MM/YY (where YY is 24..38) vs short DD/MM
        if (b >= 24 && b <= 38 && a >= 1 && a <= 12) {
          const dateObj = buildEndOfMonthDate(2000 + b, a);
          pushCandidate(dateObj, m[0], 'medium', 14, hasExpiryKeyword, hasMfgKeyword);
        } else {
          let year = new Date().getFullYear();
          let dateObj = buildValidDate(year, b, a);
          if (dateObj && (dateObj.getTime() - Date.now()) / (1000 * 3600 * 24) < -30) {
            year += 1;
            dateObj = buildValidDate(year, b, a);
          }
          pushCandidate(dateObj, m[0], 'medium', 12, hasExpiryKeyword, hasMfgKeyword);
        }
      }
    }

    // 6. Compact no-separator 6-digit (DDMMYY) or 8-digit (DDMMYYYY / YYYYMMDD) dates
    const compactMatches = line.matchAll(/\b(\d{6}|\d{8})\b/g);
    for (const m of compactMatches) {
      const token = m[1];
      let dateObj: Date | null = null;
      if (token.length === 8) {
        if (token.startsWith('20')) {
          dateObj = buildValidDate(
            parseInt(token.slice(0, 4), 10),
            parseInt(token.slice(4, 6), 10),
            parseInt(token.slice(6, 8), 10)
          );
        } else {
          dateObj = buildValidDate(
            parseInt(token.slice(4, 8), 10),
            parseInt(token.slice(2, 4), 10),
            parseInt(token.slice(0, 2), 10)
          );
        }
      } else if (token.length === 6) {
        dateObj = buildValidDate(
          2000 + parseInt(token.slice(4, 6), 10),
          parseInt(token.slice(2, 4), 10),
          parseInt(token.slice(0, 2), 10)
        );
      }

      if (dateObj) {
        const diffDays = (dateObj.getTime() - Date.now()) / (1000 * 3600 * 24);
        if (hasExpiryKeyword || (diffDays >= -7 && diffDays <= 1825)) {
          pushCandidate(
            dateObj,
            token,
            hasExpiryKeyword ? 'high' : 'medium',
            hasExpiryKeyword ? 18 : 8,
            hasExpiryKeyword,
            hasMfgKeyword
          );
        }
      }
    }

    // 7. Supermarket 1-letter / 2-letter month codes (e.g. "D 03", "DE 03", "N 14")
    const shorthandMatches = line.matchAll(
      /(?:^|[^A-Z0-9])([A-Z]{1,2})[\s./-]+(\d{1,2})(?=$|[^A-Z0-9])/g
    );
    for (const m of shorthandMatches) {
      const code = m[1];
      const day = parseInt(m[2], 10);
      const resolved = resolveShorthandMonthDate(code, day);
      if (resolved) {
        pushCandidate(
          resolved.date,
          `${code} ${m[2]}`,
          'medium',
          resolved.isAmbiguous ? 10 : 14,
          hasExpiryKeyword,
          hasMfgKeyword
        );
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  return {
    isoDate: best.isoDate,
    matchedText: best.matchedText,
    confidence: best.confidence,
  };
}
