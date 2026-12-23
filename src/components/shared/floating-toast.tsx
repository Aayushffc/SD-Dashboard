"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

export interface ToastMessage {
  type: "success" | "error";
  message: string;
}

interface ToastContextValue {
  showToast: (toast: ToastMessage) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function FloatingToast({
  toast,
  onDismiss,
  durationMs = 2600,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
  durationMs?: number;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [toast, durationMs, onDismiss]);

  if (!toast) return null;

  const isError = toast.type === "error";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed right-5 top-5 z-50 flex w-full max-w-sm items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md transition-all animate-in fade-in slide-in-from-top-2 ${
        isError
          ? "border-destructive/40 bg-card/95 text-destructive"
          : "border-emerald-500/35 bg-card/95 text-emerald-700 dark:text-emerald-300"
      }`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <span className="flex-1 leading-relaxed">{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 cursor-pointer rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const dismiss = useCallback(() => setToast(null), []);
  const showToast = useCallback((next: ToastMessage) => setToast(next), []);
  const success = useCallback(
    (message: string) => setToast({ type: "success", message }),
    [],
  );
  const error = useCallback(
    (message: string) => setToast({ type: "error", message }),
    [],
  );

  const value = useMemo(
    () => ({ showToast, success, error, dismiss }),
    [showToast, success, error, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <FloatingToast toast={toast} onDismiss={dismiss} durationMs={2600} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
