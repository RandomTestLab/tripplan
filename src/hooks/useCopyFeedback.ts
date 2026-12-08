"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { COPY_FEEDBACK_MS } from "@/lib/constants";

/**
 * Provides clipboard write helper with auto-clearing key feedback and unmount cleanup.
 */
export function useCopyFeedback<TKey extends string = string>(
  durationMs = COPY_FEEDBACK_MS
) {
  const [copiedKey, setCopiedKey] = useState<TKey | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copyText = useCallback(
    async (key: TKey, value: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedKey(key);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, durationMs);
        return true;
      } catch {
        return false;
      }
    },
    [durationMs]
  );

  return { copiedKey, copyText };
}
