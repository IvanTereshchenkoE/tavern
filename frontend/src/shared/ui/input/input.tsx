import type { InputHTMLAttributes } from 'react';
import { cn } from '@/shared/lib';

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        'w-full min-h-[44px] px-3 py-2 font-mono text-base font-medium tabular-nums',
        'bg-[var(--bg-well)] text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)]',
        'border-2 border-[var(--border-wood-mid)] rounded-[0px]',
        'shadow-[inset_2px_2px_0_var(--shadow-inset-input)]',
        'transition-[border-color,background-color,box-shadow] duration-[var(--duration-control)] ease-[var(--ease-snappy)]',
        'hover:border-[var(--border-brass-dark)]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-brass)] focus-visible:border-[var(--border-brass-dark)] focus-visible:bg-[var(--bg-well-focus)]',
        'aria-[invalid=true]:border-[var(--danger-accent)] aria-[invalid=true]:bg-[var(--bg-input-invalid)]',
        'disabled:opacity-60 disabled:bg-[var(--bg-input-disabled)] disabled:cursor-not-allowed',
        className,
      )}
      {...props}
    />
  );
}
