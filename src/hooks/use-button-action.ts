"use client";

import { useCallback, useRef, useState } from "react";
import type { ActionStatus } from "@/lib/feedback/action-state";

interface UseButtonActionOptions {
  successDurationMs?: number;
  errorDurationMs?: number;
}

export function useButtonAction(opts: UseButtonActionOptions = {}) {
  const [status, setStatus] = useState<ActionStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const run = useCallback(
    async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
      if (inFlightRef.current) return undefined;
      inFlightRef.current = true;
      setStatus("loading");
      setErrorMessage(null);
      try {
        const result = await fn();
        setStatus("success");
        setTimeout(() => {
          setStatus((cur) => (cur === "success" ? "idle" : cur));
        }, opts.successDurationMs ?? 2000);
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Operation failed";
        setErrorMessage(msg);
        setStatus("error");
        setTimeout(() => {
          setStatus((cur) => (cur === "error" ? "idle" : cur));
        }, opts.errorDurationMs ?? 3000);
        return undefined;
      } finally {
        inFlightRef.current = false;
      }
    },
    [opts.successDurationMs, opts.errorDurationMs]
  );

  const reset = useCallback(() => {
    inFlightRef.current = false;
    setStatus("idle");
    setErrorMessage(null);
  }, []);

  return {
    status,
    isLoading: status === "loading",
    isSuccess: status === "success",
    isError: status === "error",
    errorMessage,
    run,
    reset,
  };
}
