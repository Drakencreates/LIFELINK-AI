import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((type, title, message = '', duration = 4000) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    if (duration > 0) {
      setTimeout(() => dismiss(id), duration);
    }
    return id;
  }, [dismiss]);

  const toast = {
    success: (title, message) => push('success', title, message),
    error: (title, message) => push('error', title, message, 5500),
    info: (title, message) => push('info', title, message),
    warning: (title, message) => push('warning', title, message, 5000),
  };

  const iconFor = (type) => {
    if (type === 'success') return <CheckCircle2 size={18} color="#34d399" />;
    if (type === 'error') return <AlertCircle size={18} color="#fb7185" />;
    if (type === 'warning') return <AlertTriangle size={18} color="#fbbf24" />;
    return <Info size={18} color="#60a5fa" />;
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast-item">
            <div style={{ marginTop: 1 }}>{iconFor(t.type)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5, color: '#fff' }}>{t.title}</div>
              {t.message && (
                <div style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 2 }}>{t.message}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              style={{ background: 'none', border: 'none', color: '#64748b', padding: 2 }}
              aria-label="Close notification"
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
