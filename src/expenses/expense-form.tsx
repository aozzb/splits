"use client";

import { useRef, useState, type FormEvent } from "react";
import { AmountInput } from "@/components/amount-input";
import { Button } from "@/components/button";
import { ChevronDownIcon } from "@/components/icons";
import { TextField } from "@/components/text-field";
import { memberName, type Member } from "@/groups/member-name";
import { useServerAction } from "@/lib/use-server-action";
import { createExpenseAction, deleteExpenseAction, updateExpenseAction } from "./actions";
import { evaluate, type FormValues } from "./form";
import { DESCRIPTION_MAX } from "./schemas";
import { SplitPicker } from "./split-picker";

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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { run, error, isPending } = useServerAction();
  // One key per opened form. Pressing Save again after a lost connection sends the same key,
  // so the server can tell it is the same expense.
  const idempotencyKey = useRef<string>(undefined);

  const evaluation = evaluate(values);
  const change = (changes: Partial<FormValues>) => setValues((old) => ({ ...old, ...changes }));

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
      <AmountInput
        value={values.amount}
        onChange={(amount) => change({ amount })}
        error={evaluation.amountError}
        autoFocus={!expense}
      />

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
