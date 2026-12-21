import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/shared/lib';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold leading-5 border rounded-[0px] select-none',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-brass-subtle)]',
        brass:
          'bg-[var(--accent-brass-soft)] text-[var(--text-brass-badge)] border-[var(--border-brass)]',
        potion:
          'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success-accent-border)]',
        scroll:
          'bg-[var(--magic-bg)] text-[var(--magic-text)] border-[var(--magic-accent-border)]',
        gear: 'bg-[var(--gear-bg)] text-[var(--gear-text)] border-[var(--gear-accent-border)]',
        fighter:
          'bg-[var(--fighter-bg)] text-[var(--fighter-text)] border-[var(--fighter-accent-border)]',
        wizard:
          'bg-[var(--magic-bg)] text-[var(--magic-text)] border-[var(--magic-accent-border)]',
        rogue:
          'bg-[var(--rogue-bg)] text-[var(--rogue-text)] border-[var(--rogue-accent-border)]',
        success:
          'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success-accent)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { badgeVariants };
