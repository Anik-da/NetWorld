import type { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className, id, ...props }: InputProps) {
  const inputId = id || (label ? `input-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
  return (
    <div className="mb-4">
      {label && <label htmlFor={inputId} className="block text-xs font-medium text-slate-300 mb-1">{label}</label>}
      <input
        id={inputId}
        name={props.name || inputId}
        className={`
          w-full h-10 px-3 rounded-xl border border-slate-700 bg-slate-900/50 text-white
          placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent
          transition-all
          ${error ? 'border-red-500' : ''}
          ${className ?? ''}
        `}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
}
