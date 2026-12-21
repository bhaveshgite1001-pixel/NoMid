import type { DietaryType } from '@/types/dish';

interface DietaryDotProps {
  type: DietaryType;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}

const CONFIG: Record<DietaryType, { border: string; fill: string; label: string }> = {
  veg: {
    border: 'border-[var(--color-success)]',
    fill: 'bg-[var(--color-success)]',
    label: 'Vegetarian',
  },
  egg: {
    border: 'border-[var(--color-warning)]',
    fill: 'bg-[var(--color-warning)]',
    label: 'Contains egg',
  },
  non_veg: {
    border: 'border-[var(--color-danger)]',
    fill: 'bg-[var(--color-danger)]',
    label: 'Non-vegetarian',
  },
};

export function DietaryDot({ type, size = 'md', showLabel = false }: DietaryDotProps) {
  const { border, fill, label } = CONFIG[type];
  const outer = size === 'sm' ? 'h-3.5 w-3.5 rounded-[3px]' : 'h-4 w-4 rounded-[3px]';
  const inner = size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2';

  return (
    <span
      className="inline-flex items-center gap-2 shrink-0"
      title={label}
      aria-label={label}
    >
      <span
        className={`inline-flex items-center justify-center border-[1.5px] bg-[var(--color-surface-elevated)] ${outer} ${border}`}
      >
        <span className={`rounded-full ${inner} ${fill}`} />
      </span>
      {showLabel && (
        <span className="text-xs font-medium text-[var(--color-text-muted)]">{label}</span>
      )}
    </span>
  );
}
