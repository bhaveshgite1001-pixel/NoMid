'use client';

import { useState } from 'react';
import { Check, Flag, Loader2, X } from 'lucide-react';
import type { ReportReason } from '@/types/dish';

interface FlagIssuePopoverProps {
  dishId: string;
  onClose: () => void;
}

const REASONS: Array<{ value: ReportReason; label: string; hint: string }> = [
  { value: 'closed', label: 'Permanently closed', hint: 'Stall shut down or moved' },
  { value: 'wrong_location', label: 'Wrong location', hint: 'Pin points elsewhere' },
  { value: 'wrong_timing', label: 'Timings changed', hint: 'Hours look outdated' },
];

export function FlagIssuePopover({ dishId, onClose }: FlagIssuePopoverProps) {
  const [submitting, setSubmitting] = useState<ReportReason | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitReport = async (reason: ReportReason) => {
    setSubmitting(reason);
    setError(null);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dish_id: dishId, reason }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not send report');
      }
      setDone(true);
      setTimeout(onClose, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div
      className="absolute bottom-[calc(100%+8px)] right-0 z-20 w-64 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-2 shadow-[0_14px_36px_rgba(12,12,9,0.16)]"
      role="dialog"
      aria-label="Report an issue"
    >
      <div className="flex items-center justify-between px-2 py-1">
        <span className="flex items-center gap-2 font-display text-xs font-bold text-[var(--color-text)]">
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          Report quietly
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close report menu"
          className="rounded-full p-1 text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface)] hover:text-[var(--color-text)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {done ? (
        <div
          role="status"
          className="mt-1 flex items-center gap-2 rounded-xl bg-[var(--color-success)]/10 px-3 py-3 text-xs font-semibold text-[var(--color-success)]"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Thanks. We will verify this.</span>
        </div>
      ) : (
        <div className="mt-1 space-y-1">
          {REASONS.map((r) => (
            <button
              key={r.value}
              type="button"
              disabled={submitting !== null}
              onClick={() => submitReport(r.value)}
              className="flex w-full items-center justify-between rounded-xl p-2 text-left transition hover:bg-[var(--color-surface)] active:bg-[var(--color-border)]/50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <div>
                <div className="font-display text-[13px] font-bold text-[var(--color-text)]">
                  {r.label}
                </div>
                <div className="text-[11px] text-[var(--color-text-muted)]">{r.hint}</div>
              </div>
              {submitting === r.value && (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--color-secondary)]" aria-label="Sending" />
              )}
            </button>
          ))}
          {error && (
            <p role="alert" className="px-2 pt-1 text-[11px] font-medium text-[var(--color-danger)]">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
