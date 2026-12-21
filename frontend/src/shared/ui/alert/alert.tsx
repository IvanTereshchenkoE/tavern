import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/shared/lib';

const alertVariants = cva(
  [
    'rpg-enter relative border-2 rounded-[2px] px-3.5 py-3 text-sm leading-relaxed',
    'shadow-[3px_3px_0_var(--shadow-alert-base)]',
  ].join(' '),
  {
    variants: {
      variant: {
        destructive:
          'bg-[var(--danger-bg)] text-[var(--danger-text)] border-[var(--danger-accent)] shadow-[3px_3px_0_var(--shadow-alert-danger)]',
        warning:
          'bg-[var(--warning-bg)] text-[var(--warning-text)] border-[var(--warning-border)] shadow-[3px_3px_0_var(--shadow-alert-warning)]',
        success:
          'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success-accent)] shadow-[3px_3px_0_var(--shadow-alert-success)]',
        info:
          'bg-[var(--magic-info-bg)] text-[var(--magic-text)] border-[var(--magic-accent)] shadow-[3px_3px_0_var(--shadow-alert-info)]',
      },
    },
    defaultVariants: {
      variant: 'info',
    },
  },
);

export interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return (
    <div className={cn(alertVariants({ variant }), className)} {...props} />
  );
}

export function AlertTitle({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('font-display text-[11px] leading-[1.5] mb-1', className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-sm leading-relaxed max-w-[68ch]', className)}
      {...props}
    />
  );
}
