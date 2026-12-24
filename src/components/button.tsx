import type { ComponentProps } from "react";

const variants = {
  primary:
    "h-12 bg-ink text-body font-medium text-bg disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-disabled",
  secondary: "h-11 border border-line-strong bg-bg text-status text-ink",
};

type ButtonProps = ComponentProps<"button"> & { variant: keyof typeof variants };

export function Button({ variant, className = "", ...props }: ButtonProps) {
  return (
    <button
      className={`flex w-full cursor-pointer items-center justify-center gap-2 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
