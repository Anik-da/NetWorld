import { createContext, useContext, useCallback, useState, type ReactNode } from 'react';

type Toast = { id: string; title: string; description?: string; variant?: 'default' | 'destructive' | 'success' };

interface ToastContextType {
  toasts: Toast[];
  add: (toast: Omit<Toast, 'id'>) => void;
  remove: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

const variants: Record<string, string> = {
  default: 'bg-slate-950/90 backdrop-blur-xl border border-slate-700/80 text-slate-100',
  destructive: 'bg-slate-950/90 backdrop-blur-xl border border-red-400/50 text-red-200',
  success: 'bg-slate-950/90 backdrop-blur-xl border border-emerald-400/50 text-emerald-100',
};

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: () => void }) {
  const icon =
    toast.variant === 'destructive' ? (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" /></svg>
    ) : toast.variant === 'success' ? (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168a1 1 0 00-1.414-1.414L5.793 7.372a1 1 0 000 1.414l3.372 3.371a1 1 0 001.414 0l6.256-6.256a1 1 0 10-1.414-1.414L11.414 9.586 8.14 12.852a1 1 0 000 1.414z" /></svg>
    ) : (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" /></svg>
    );

  return (
    <div
      className={`
        pointer-events-auto flex items-center gap-3 w-64 rounded-xl border p-4 shadow-xl
        animate-in slide-in-from-right-2 duration-300 ${variants[toast.variant ?? 'default']}
      `}
    >
      <div className="flex-shrink-0 text-current">{icon}</div>
      <div className="min-w-0 flex-1">
        <h4 className="text-sm font-semibold">{toast.title}</h4>
        {toast.description && <p className="text-xs mt-0.5 opacity-80">{toast.description}</p>}
      </div>
      <button onClick={onRemove} className="text-slate-500 hover:text-slate-300">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
      </button>
    </div>
  );
}

export default function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const add = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  }, []);

  const remove = useCallback((id: string) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  return (
    <ToastContext.Provider value={{ toasts, add, remove }}>
      {children}
      <div className="fixed top-16 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onRemove={() => remove(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
