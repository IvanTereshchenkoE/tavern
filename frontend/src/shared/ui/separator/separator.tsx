import type { HTMLAttributes } from 'react';
import { cn } from '@/shared/lib';

export function Separator({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="separator"
      className={cn(
        'h-0 w-full border-t-2 border-dashed border-[var(--border-parchment)]',
        className,
      )}
      {...props}
    />
  );
}
