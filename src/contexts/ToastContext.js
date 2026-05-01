import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext({ push: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

let nextId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message, type = 'info', timeout = 4000) => {
      const id = ++nextId;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (timeout > 0) setTimeout(() => remove(id), timeout);
      return id;
    },
    [remove]
  );

  const api = { push, success: (m) => push(m, 'success'), error: (m) => push(m, 'error', 6000), info: (m) => push(m, 'info'), warn: (m) => push(m, 'warn') };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed top-4 right-4 z-[100] space-y-2 w-80 max-w-[calc(100vw-2rem)]">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onClose={() => remove(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onClose }) {
  const { type, message } = toast;
  let Icon = Info;
  let cls = 'border-blue-300 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:border-blue-800 dark:text-blue-300';
  if (type === 'success') {
    Icon = CheckCircle2;
    cls = 'border-green-300 bg-green-50 text-green-700 dark:bg-green-900/30 dark:border-green-800 dark:text-green-300';
  } else if (type === 'error') {
    Icon = XCircle;
    cls = 'border-red-300 bg-red-50 text-red-700 dark:bg-red-900/30 dark:border-red-800 dark:text-red-300';
  } else if (type === 'warn') {
    Icon = AlertTriangle;
    cls = 'border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:border-amber-800 dark:text-amber-300';
  }
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 shadow-lg backdrop-blur ${cls}`}>
      <Icon size={16} className="mt-0.5 flex-shrink-0" />
      <p className="text-xs flex-1 leading-relaxed break-words">{message}</p>
      <button onClick={onClose} className="opacity-60 hover:opacity-100 transition-opacity">
        <X size={14} />
      </button>
    </div>
  );
}
