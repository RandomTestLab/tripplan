"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ToastMessage } from "@/components/ui/Toast";
import { TOAST_DURATION_MS } from "@/lib/constants";

/**
 * Manages auto-dismissing toast notifications with full timer cleanup on unmount.
 */
export function useToastQueue() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastMessage["tone"], text: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, tone, text }]);
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(timerId);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, TOAST_DURATION_MS);
      timersRef.current.add(timerId);
    },
    []
  );

  return { toasts, pushToast, dismissToast };
}
