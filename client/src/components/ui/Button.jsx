/**
 * Button Component — primary matches guest invite CTA; secondary is dark-surface friendly.
 */
import { forwardRef } from 'react';

export const Button = forwardRef(function Button(
  {
    children,
    onClick,
    disabled = false,
    variant = 'primary',
    type = 'button',
    className = '',
    ...props
  },
  ref,
) {
  const baseClasses =
    'inline-flex items-center justify-center min-h-11 px-4 py-2 rounded-md font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 disabled:opacity-50 disabled:cursor-not-allowed';
  const variants = {
    primary:
      'bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-500 hover:to-purple-500 disabled:from-slate-600 disabled:to-slate-600',
    secondary:
      'bg-white/10 text-white border border-white/15 hover:bg-white/15 disabled:bg-white/5 disabled:text-slate-400',
    danger: 'bg-red-600 text-white hover:bg-red-500 disabled:bg-slate-600',
  };

  return (
    <button
      ref={ref}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${baseClasses} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
});
