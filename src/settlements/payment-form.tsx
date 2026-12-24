"use client";

import { useRef, useState, type FormEvent } from "react";
import { AmountInput } from "@/components/amount-input";
import { Button } from "@/components/button";
import { formatPaise, parseRupees } from "@/domain/money";
import { amountError } from "@/expenses/form";
import { useServerAction } from "@/lib/use-server-action";
import { recordPaymentAction } from "./actions";

type PaymentFormProps = {
  groupId: string;
  fromUser: string;
  toUser: string;
  sentence: string;
  suggestedPaise: number;
  largestPaise: number;
};

export function PaymentForm(props: PaymentFormProps) {
  const { groupId, fromUser, toUser, sentence, suggestedPaise, largestPaise } = props;
  const [amount, setAmount] = useState(formatPaise(suggestedPaise).slice(1));
  const { run, error, isPending } = useServerAction();
  // One key per opened form, so pressing Record again after a lost reply is safe.
  const idempotencyKey = useRef<string>(undefined);

  const parsed = parseRupees(amount);
  const tooMuch = parsed.ok && parsed.value > largestPaise;
  const canSave = parsed.ok && parsed.value > 0 && !tooMuch;

  function save(event: FormEvent) {
    event.preventDefault();
    if (!canSave || isPending) return;
    const input = { fromUser, toUser, amountPaise: parsed.value };
    run(() =>
      recordPaymentAction(groupId, (idempotencyKey.current ??= crypto.randomUUID()), input),
    );
  }

  return (
    <form onSubmit={save} className="flex flex-1 flex-col">
      <p className="border-b border-line px-5 py-4 text-row font-medium break-words">{sentence}</p>
      <AmountInput
        value={amount}
        onChange={setAmount}
        error={
          tooMuch
            ? `The most that can be paid here is ${formatPaise(largestPaise)}.`
            : amountError(parsed)
        }
      />
      <p className="px-5 pt-4 text-small text-ink-muted">
        This only records a payment made outside Splits, in cash or by UPI. No money moves.
      </p>
      <div className="mt-auto flex flex-col gap-3 px-5 pt-4 pb-7">
        {error && (
          <p role="alert" className="text-small text-negative">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={!canSave || isPending}>
          Record payment
        </Button>
      </div>
    </form>
  );
}
