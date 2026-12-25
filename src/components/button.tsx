import type { ComponentProps } from "react";
import { Link } from "./link";

const variants = {
  primary:
    "w-full h-12 bg-ink text-body font-medium text-bg disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-disabled",
  secondary:
    "w-full h-11 border border-line-strong bg-bg text-status text-ink disabled:cursor-not-allowed disabled:text-ink-faint",
  outline: "h-11 shrink-0 border border-ink px-4 text-small font-medium text-ink",
};

type Variant = { variant: keyof typeof variants };

const classes = (variant: Variant["variant"]) =>
  `flex cursor-pointer items-center justify-center gap-2 ${variants[variant]}`;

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
