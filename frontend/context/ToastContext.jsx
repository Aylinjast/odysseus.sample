"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { createId } from "@/utils/id";
import Icon from "@/components/Icon";

const ToastContext = createContext(null);

// Global toast notification region with manual close (X) button and auto-dismiss timer.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message, { type = "success", duration = 3500 } = {}) => {
      const id = createId("toast");
      setToasts((list) => [...list, { id, message, type }]);
      timers.current.set(id, setTimeout(() => dismiss(id), duration));
      return id;
    },
    [dismiss]
  );

  const value = useMemo(() => ({ showToast, dismiss }), [showToast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={toast.type === "error" ? "toast toast--error" : "toast"}>
            <span>{toast.message}</span>
            <button
              type="button"
              className="toast__close"
              aria-label="Close"
              onClick={() => dismiss(toast.id)}
            >
              <Icon name="close" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}
