import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/shared/lib';

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap font-mono text-sm font-bold',
    'min-h-[44px] px-4 py-2 select-none cursor-pointer rounded-[2px]',
    'border-2 transition-[background-color,border-color,color,transform,box-shadow] duration-[var(--duration-ui)] ease-[var(--ease-snappy)]',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-brass-light)]',
    'active:duration-[var(--duration-press)] active:translate-x-[2px] active:translate-y-[2px]',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:shadow-none',
  ].join(' '),
  {
    variants: {
      variant: {
        default: [
          'bg-[var(--bg-oak)] text-[var(--text-on-dark)] border-[var(--border-dark)]',
          'shadow-[3px_3px_0_var(--border-dark),inset_0_1px_0_var(--border-brass-inset-soft)]',
          'hover:bg-[var(--bg-oak-hover)] hover:border-[var(--border-brass)]',
          'active:shadow-[1px_1px_0_var(--border-dark)]',
        ].join(' '),
        brass: [
          'bg-[var(--accent-brass)] text-[var(--text-primary)] border-[var(--border-brass-deep)]',
          'shadow-[3px_3px_0_var(--shadow-brass-deep),inset_0_2px_0_var(--accent-brass-light),inset_0_-2px_0_var(--accent-brass-shade)]',
          'hover:bg-[var(--accent-brass-hover)] hover:border-[var(--border-brass-deep-hover)]',
          'active:shadow-[1px_1px_0_var(--shadow-brass-deep)]',
        ].join(' '),
        secondary: [
          'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-wood-mid)]',
          'shadow-[3px_3px_0_var(--shadow-wood),inset_0_2px_0_var(--border-highlight),inset_0_-2px_0_var(--border-brass-shadow-btn)]',
          'hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-brass-dark)]',
          'active:shadow-[1px_1px_0_var(--shadow-wood)]',
        ].join(' '),
        destructive: [
          'bg-[var(--danger-accent)] text-[var(--text-on-danger)] border-[var(--border-danger-deep)]',
          'shadow-[3px_3px_0_var(--shadow-danger),inset_0_2px_0_var(--border-danger-highlight)]',
          'hover:bg-[var(--danger-hover)]',
          'active:shadow-[1px_1px_0_var(--shadow-danger)]',
        ].join(' '),
        outline: [
          'bg-[var(--bg-well)] text-[var(--text-primary)] border-[var(--text-secondary)]',
          'shadow-[2px_2px_0_var(--shadow-wood)]',
          'hover:bg-[var(--bg-surface)] hover:border-[var(--bg-oak)]',
          'active:shadow-[0px_0px_0_var(--shadow-wood)]',
        ].join(' '),
        ghost: [
          'bg-transparent text-[var(--text-on-dark)] border-[var(--border-brass-tint)]',
          'shadow-[2px_2px_0_var(--shadow-hard)]',
          'hover:bg-[var(--bg-oak-ghost-hover)] hover:border-[var(--border-brass-light)] hover:text-[var(--text-on-dark-hover)]',
          'active:shadow-[0px_0px_0_var(--shadow-hard)]',
        ].join(' '),
      },
      size: {
        default: 'min-h-[44px] px-4 py-2 text-sm',
        sm: 'min-h-[38px] px-3 py-1.5 text-xs',
        icon: 'min-h-[44px] min-w-[44px] p-0 text-base',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({
  className,
  variant,
  size,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { buttonVariants };
