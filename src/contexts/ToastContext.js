import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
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

  // Memoized: the api object's identity must stay stable across renders.
  // It used to be a fresh object on every provider render, so every toast
  // push/removal changed `toast` for every consumer — and AdminPanel's
  // load-once effect (deps [admin, refreshUsers, refreshSettings], both
  // callbacks depending on `toast`) re-ran, re-fetching settings and
  // silently discarding unsaved draft edits mid-edit.
  const api = useMemo(() => ({ push, success: (m) => push(m, 'success'), error: (m) => push(m, 'error', 6000), info: (m) => push(m, 'info'), warn: (m) => push(m, 'warn') }), [push]);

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
  // Demo toast: one dark-green pill (#052E22, white text, rounded-full)
  // in both modes; only the icon tint varies by type.
  let Icon = Info;
  let iconCls = 'text-[#93C5FD]';
  if (type === 'success') {
    Icon = CheckCircle2;
    iconCls = 'text-[#86EFAC]';
  } else if (type === 'error') {
    Icon = XCircle;
    iconCls = 'text-[#FCA5A5]';
  } else if (type === 'warn') {
    Icon = AlertTriangle;
    iconCls = 'text-[#FDE68A]';
  }
  return (
    <div className="flex items-start gap-2 rounded-full border border-[#052E22] bg-[#052E22] px-4 py-2.5 text-white shadow-lg">
      <Icon size={16} className={`mt-0.5 flex-shrink-0 ${iconCls}`} />
      <p className="text-xs flex-1 leading-relaxed break-words">{message}</p>
      <button onClick={onClose} className="opacity-60 hover:opacity-100 transition-opacity">
        <X size={14} />
      </button>
    </div>
  );
}
