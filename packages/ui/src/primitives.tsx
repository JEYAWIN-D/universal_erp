import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8652B] disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes = size === 'sm' ? 'px-3 py-1.5 text-xs min-h-[34px]' : 'px-4 py-2 text-sm min-h-[40px]';
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[#064E3B] bg-gradient-to-r from-[#064E3B] to-[#047857] text-[#FAF7F2] shadow-sm shadow-[#064E3B]/20 hover:bg-[#04392B] hover:from-[#04392B] hover:to-[#065F46]',
    secondary:
      'bg-[#FFFDF9] text-[#14241E] border border-[#E5DDD0] shadow-xs hover:bg-[#F4EFE6] hover:border-[#B8652B]/50',
    danger: 'bg-rose-700 text-[#FAF7F2] shadow-xs hover:bg-rose-800',
    ghost: 'bg-transparent text-[#465952] hover:bg-[#F4EFE6] hover:text-[#14241E]',
  };

  return (
    <button className={`${base} ${sizes} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Card({
  title,
  actions,
  children,
  className = '',
}: {
  title?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] shadow-xs transition-shadow hover:shadow-sm ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DC] px-5 py-3.5">
          {title && <h2 className="text-sm font-semibold tracking-tight text-[#14241E]">{title}</h2>}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}
