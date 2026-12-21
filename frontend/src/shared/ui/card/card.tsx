import type { HTMLAttributes } from 'react';
import { cn } from '@/shared/lib';

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        'rpg-card relative bg-[var(--bg-card)] text-[var(--text-primary)] border-2 border-[var(--border-wood)] rounded-[2px]',
        'shadow-[4px_4px_0_var(--shadow-hard),inset_0_2px_0_var(--border-highlight),inset_0_-2px_0_var(--border-brass-shadow-soft)]',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3 border-b-2 border-dashed border-[var(--border-parchment)]',
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn(
        'font-display text-[13px] leading-[1.45] text-[var(--text-primary)] tracking-normal',
        className,
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        'text-xs leading-relaxed text-[var(--text-secondary)]',
        className,
      )}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-4', className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 px-4 pt-0 pb-4',
        className,
      )}
      {...props}
    />
  );
}
