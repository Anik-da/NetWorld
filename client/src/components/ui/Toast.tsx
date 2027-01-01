import { createContext, useContext, useCallback, useState, type ReactNode } from 'react';
import { Info, CheckCircle2, AlertCircle, X } from 'lucide-react';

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
  default: 'bg-slate-950/92 backdrop-blur-xl border border-slate-600/60 text-slate-100',
  destructive: 'bg-slate-950/92 backdrop-blur-xl border border-red-400/50 text-red-200',
  success: 'bg-slate-950/92 backdrop-blur-xl border border-emerald-400/50 text-emerald-100',
};

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: () => void }) {
  const icon =
    toast.variant === 'destructive' ? (
      <AlertCircle className="w-4 h-4 text-rose-400" />
    ) : toast.variant === 'success' ? (
      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
    ) : (
      <Info className="w-4 h-4 text-sky-300" />
    );

  return (
    <div
      className={`
        pointer-events-auto flex items-center gap-2.5 w-auto max-w-[min(92vw,340px)] rounded-xl border px-3.5 py-2.5 shadow-xl
        animate-in fade-in slide-in-from-top-2 duration-200 ${variants[toast.variant ?? 'default']}
      `}
    >
      <div className="flex-shrink-0">{icon}</div>
      <div className="min-w-0 flex-1">
        <h4 className="text-xs font-semibold leading-tight">{toast.title}</h4>
        {toast.description && <p className="text-[11px] mt-0.5 opacity-80 leading-tight">{toast.description}</p>}
      </div>
      <button onClick={onRemove} className="text-slate-400 hover:text-white shrink-0" aria-label="Dismiss notification">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export default function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const add = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2, 9);
    // Keep at most 2 compact notifications at top-center so they NEVER overlap the Leaderboard, Circle pill, or side panels!
    setToasts((prev) => [...prev.slice(-1), { ...toast, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  const remove = useCallback((id: string) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  return (
    <ToastContext.Provider value={{ toasts, add, remove }}>
      {children}
      <div className="fixed top-[68px] sm:top-[72px] left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-1.5 pointer-events-none">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onRemove={() => remove(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
