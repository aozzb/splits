"use client";

import { tidyAmount } from "@/expenses/form";

type AmountInputProps = {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
};

/** The large amount at the top of a form. */
export function AmountInput({ value, onChange, error, autoFocus }: AmountInputProps) {
  return (
    <div className="border-b border-line px-5 pt-6 pb-4">
      <label htmlFor="amount" className="block text-small text-ink-muted">
        Amount
      </label>
      <div className="flex items-baseline gap-2 font-serif text-amount-input">
        <span aria-hidden>₹</span>
        <input
          id="amount"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => onChange(tidyAmount(value))}
          placeholder="0.00"
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby="amount-error"
          className="w-full min-w-0 bg-bg placeholder:text-ink-faint"
        />
      </div>
      <p id="amount-error" role="alert" className="text-small text-negative empty:hidden">
        {error}
      </p>
    </div>
  );
}
