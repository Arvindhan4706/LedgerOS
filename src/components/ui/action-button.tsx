"use client";

import React from "react";
import { Loader2, Check, AlertCircle } from "lucide-react";
import { useButtonAction } from "@/hooks/use-button-action";
import { useToast } from "@/components/ui/toast-provider";

interface ActionButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onClick: () => Promise<void> | void;
  idleText: string;
  loadingText?: string;
  successText?: string;
  errorText?: string;
  toastOnSuccess?: string;
  toastOnError?: string;
  icon?: React.ReactNode;
}

export function ActionButton({
  onClick,
  idleText,
  loadingText = "Processing...",
  successText = "Done",
  errorText = "Failed",
  toastOnSuccess,
  toastOnError,
  icon,
  disabled,
  className = "",
  type = "button",
  ...rest
}: ActionButtonProps) {
  const { status, isLoading, isSuccess, isError, run } = useButtonAction();
  const { toast } = useToast();

  const handleClick = async () => {
    const ok = await run(async () => {
      await onClick();
      return true;
    });
    if (ok) {
      if (toastOnSuccess) toast({ variant: "success", title: toastOnSuccess });
    } else if (toastOnError) {
      toast({ variant: "error", title: toastOnError });
    }
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      onClick={handleClick}
      aria-busy={isLoading}
      data-action-state={status}
      className={`inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
      {...rest}
    >
      {isLoading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
      ) : isSuccess ? (
        <Check className="w-3.5 h-3.5 shrink-0" />
      ) : isError ? (
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      ) : (
        icon
      )}
      <span>
        {isLoading ? loadingText : isSuccess ? successText : isError ? errorText : idleText}
      </span>
    </button>
  );
}
