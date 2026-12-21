import type { ButtonHTMLAttributes, HTMLAttributes, PropsWithChildren } from 'react';

/** Dependency-free, accessible primitives used where a shadcn-style surface is needed. */
export function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`${props.disabled ? '' : 'focus-ring'} ${className}`.trim()} />;
}

export function Card({ className = '', ...props }: HTMLAttributes<HTMLElement>) {
  return <section {...props} className={`evidence-card ${className}`.trim()} />;
}

export function Stack({ children, className = '', ...props }: PropsWithChildren<HTMLAttributes<HTMLDivElement>>) {
  return <div {...props} className={`stack ${className}`.trim()}>{children}</div>;
}
