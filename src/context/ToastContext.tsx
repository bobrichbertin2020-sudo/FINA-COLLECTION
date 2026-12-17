/* -------------------------------------------------------------
 * KA COLLECTION - TOAST NOTIFICATIONS CONTEXT
 * ------------------------------------------------------------- */

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type ToastKind = "success" | "error";

interface ToastItem {
    id: number;
    message: string;
    kind: ToastKind;
}

interface ToastContextValue {
    showToast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => undefined });

export function useToast(): ToastContextValue {
    return useContext(ToastContext);
}

let counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const timers = useRef<number[]>([]);

    const showToast = useCallback((message: string, kind: ToastKind = "success") => {
        const id = ++counter;
        setToasts(prev => [...prev, { id, message, kind }]);
        const timer = window.setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 3500);
        timers.current.push(timer);
    }, []);

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <div className="toast-stack" role="status" aria-live="polite" aria-atomic="false">
                {toasts.map(t => (
                    <div key={t.id} className={`toast toast-${t.kind}`}>
                        {t.message}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
