import { formatPaise } from "@/domain/money";

const colour = (paise: number) =>
  paise > 0 ? "text-positive" : paise < 0 ? "text-negative" : "text-ink-muted";

/** A balance in the colour of its direction. Always show words beside it too. */
export function BalanceAmount({ paise, signed = true }: { paise: number; signed?: boolean }) {
  return (
    <span className={`font-mono tabular-nums ${colour(paise)} ${paise === 0 ? "" : "font-medium"}`}>
      {formatPaise(signed ? paise : Math.abs(paise), { signed })}
    </span>
  );
}
