'use client';

import type { AnalyticsEventType } from '@/types/dish';

/**
 * Lightweight zero-PII event beacon to measure real-world eating intent
 * (Directions click rate, share rate) without cookies, logins, or trackers.
 */
export function trackEvent(event: AnalyticsEventType, dishSlug?: string): void {
  try {
    const payload = JSON.stringify({ event, dish_slug: dishSlug });
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/events', blob);
      return;
    }

    fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt user flows
  }
}
