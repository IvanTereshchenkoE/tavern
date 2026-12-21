import type { LabelHTMLAttributes } from 'react';
import { cn } from '@/shared/lib';

export function Label({
  className,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        'block text-xs font-bold text-[var(--text-label)] leading-snug',
        className,
      )}
      {...props}
    />
  );
}
