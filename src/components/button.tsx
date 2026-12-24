import Link from "next/link";
import type { ComponentProps } from "react";

const variants = {
  primary:
    "h-12 bg-ink text-body font-medium text-bg disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-disabled",
  secondary:
    "h-11 border border-line-strong bg-bg text-status text-ink disabled:cursor-not-allowed disabled:text-ink-faint",
};

type Variant = { variant: keyof typeof variants };

const classes = (variant: Variant["variant"]) =>
  `flex w-full cursor-pointer items-center justify-center gap-2 ${variants[variant]}`;

export function Button({
  variant,
  ...props
}: Omit<ComponentProps<"button">, "className"> & Variant) {
  return <button className={classes(variant)} {...props} />;
}

export function ButtonLink({
  variant,
  ...props
}: Omit<ComponentProps<typeof Link>, "className"> & Variant) {
  return <Link className={classes(variant)} {...props} />;
}
