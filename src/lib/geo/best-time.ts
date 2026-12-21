export interface BestTimeStatus {
  state: 'open' | 'closed' | 'upcoming';
  label: string;
}

const DAY_TOKENS: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

function parseMinutes(timeStr: string): number | null {
  const m = timeStr.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!m) return null;
  let hours = Number(m[1]);
  const mins = Number(m[2] ?? '0');
  const meridiem = m[3].toUpperCase();

  if (hours === 12) hours = 0;
  if (meridiem === 'PM') hours += 12;
  return hours * 60 + mins;
}

/**
 * Evaluates a dish's plain-text `best_time` against local IST time
 * (e.g., "7:30 AM – 12:30 PM · Closed Mon") to surface a subtle open/closed hint.
 */
export function getBestTimeStatus(
  bestTime: string | null | undefined,
  now: Date = new Date()
): BestTimeStatus | null {
  if (!bestTime) return null;

  // Convert to IST (+05:30) deterministically
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const istTotalMinutes = utcMinutes + 330;
  const istMinutes = ((istTotalMinutes % 1440) + 1440) % 1440;
  const dayOffset = Math.floor(istTotalMinutes / 1440);
  const istDay = (((now.getUTCDay() + dayOffset) % 7) + 7) % 7;

  // Check "Closed Mon" / "Closed Sun"
  const closedMatch = bestTime.match(/Closed\s+(Sun|Mon|Tue|Wed|Thu|Fri|Sat)/i);
  if (closedMatch) {
    const closedDay = DAY_TOKENS[closedMatch[1].toLowerCase()];
    if (closedDay === istDay) {
      return { state: 'closed', label: `Closed ${closedMatch[1]}` };
    }
  }

  // Extract one or more time ranges like "7:30 AM – 12:30 PM"
  const rangeRegex = /(\d{1,2}(?::\d{2})?\s*(?:AM|PM))\s*[–-]\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM))/gi;
  const ranges: Array<{ start: number; end: number; rawStart: string }> = [];

  for (const match of bestTime.matchAll(rangeRegex)) {
    const start = parseMinutes(match[1]);
    const end = parseMinutes(match[2]);
    if (start !== null && end !== null) {
      ranges.push({ start, end, rawStart: match[1].toUpperCase() });
    }
  }

  if (ranges.length === 0) return null;

  for (const r of ranges) {
    if (r.end > r.start) {
      if (istMinutes >= r.start && istMinutes <= r.end) {
        return { state: 'open', label: 'Open around now' };
      }
    } else {
      // Overnight window (e.g., 6:30 AM – 1:00 AM)
      if (istMinutes >= r.start || istMinutes <= r.end) {
        return { state: 'open', label: 'Open around now' };
      }
    }
  }

  const nextWindow = ranges.find((r) => r.start > istMinutes) ?? ranges[0];
  return { state: 'upcoming', label: `Opens ${nextWindow.rawStart}` };
}
