"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/button";
import { ChevronDownIcon } from "@/components/icons";
import { TextField } from "@/components/text-field";
import { createExpenseAction, deleteExpenseAction, updateExpenseAction } from "./actions";
import { evaluate, tidyAmount, type FormValues } from "./form";
import { DESCRIPTION_MAX } from "./schemas";
import { memberName, SplitPicker, type Member } from "./split-picker";

type ExpenseFormProps = {
  groupId: string;
  members: Member[];
  youId: string;
  today: string;
  initial: FormValues;
  /** Set when editing. `version` is the one this person is looking at. */
  expense?: { id: string; version: number };
};

export function ExpenseForm(props: ExpenseFormProps) {
  const { groupId, members, youId, today, initial, expense } = props;
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isPending, startTransition] = useTransition();
  // One key per opened form. Pressing Save again after a lost connection sends the same key,
  // so the server can tell it is the same expense.
  const idempotencyKey = useRef<string>(undefined);

  const evaluation = evaluate(values);
  const change = (changes: Partial<FormValues>) => setValues((old) => ({ ...old, ...changes }));

  function run(action: () => Promise<{ error: string }>) {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        setError(result.error);
      } catch (thrown) {
        unstable_rethrow(thrown); // Next signals redirects and 404s by throwing.
        setError("Could not reach Splits. Check your connection and try again.");
      }
    });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const { input } = evaluation;
    if (!input || isPending) return;
    run(() =>
      expense
        ? updateExpenseAction(groupId, expense.id, expense.version, input)
        : createExpenseAction(groupId, (idempotencyKey.current ??= crypto.randomUUID()), input),
    );
  }

  return (
    <form onSubmit={save} className="flex flex-1 flex-col">
      <div className="border-b border-line px-5 pt-6 pb-4">
        <label htmlFor="amount" className="block text-small text-ink-muted">
          Amount
        </label>
        <div className="flex items-baseline gap-2 font-serif text-amount-input">
          <span aria-hidden>₹</span>
          <input
            id="amount"
            value={values.amount}
            onChange={(event) => change({ amount: event.target.value })}
            onBlur={() => change({ amount: tidyAmount(values.amount) })}
            placeholder="0.00"
            inputMode="decimal"
            autoComplete="off"
            autoFocus={!expense}
            aria-invalid={evaluation.amountError ? true : undefined}
            aria-describedby="amount-error"
            className="w-full min-w-0 bg-bg placeholder:text-ink-faint"
          />
        </div>
        <p id="amount-error" role="alert" className="text-small text-negative empty:hidden">
          {evaluation.amountError}
        </p>
      </div>

      <div className="flex flex-col gap-5 px-5 pt-5">
        <TextField
          label="Description"
          value={values.description}
          onChange={(event) => change({ description: event.target.value })}
          maxLength={DESCRIPTION_MAX}
          autoComplete="off"
        />
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor="paid-by" className="mb-[6px] block text-small text-ink-muted">
              Paid by
            </label>
            <span className="relative block">
              <select
                id="paid-by"
                value={values.paidBy}
                onChange={(event) => change({ paidBy: event.target.value })}
                className="h-11 w-full appearance-none truncate border border-line-strong bg-bg pr-8 pl-3 text-body"
              >
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {memberName(member, youId)}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                <ChevronDownIcon />
              </span>
            </span>
          </div>
          <TextField
            label="Date"
            type="date"
            value={values.expenseDate}
            onChange={(event) => change({ expenseDate: event.target.value })}
            min="2000-01-01"
            max={today}
          />
        </div>
        <SplitPicker
          members={members}
          youId={youId}
          values={values}
          evaluation={evaluation}
          onChange={change}
        />
      </div>

      <div className="mt-auto flex flex-col gap-3 px-5 pt-4 pb-7">
        {error && (
          <p role="alert" className="text-small text-negative">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={!evaluation.input || isPending}>
          Save expense
        </Button>
        {expense &&
          (confirmingDelete ? (
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <p className="text-small text-ink-muted">
                Delete this expense for everyone in the group?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isPending}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Keep it
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isPending}
                  onClick={() =>
                    run(() => deleteExpenseAction(groupId, expense.id, expense.version))
                  }
                >
                  Yes, delete
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="secondary" onClick={() => setConfirmingDelete(true)}>
              Delete expense
            </Button>
          ))}
      </div>
    </form>
  );
}
