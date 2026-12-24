import {
  formatPaise,
  formatPercent,
  FULL_PERCENT,
  MAX_AMOUNT_PAISE,
  parsePercent,
  parseRupees,
  parseShares,
  type ParseResult,
} from "@/domain/money";
import { splitExpense, type SplitInput } from "@/domain/splits";
import type { ExpenseInput } from "./schemas";

// Everything the expense form works out while someone types, kept apart from React so it can
// be tested directly.

export type SplitType = ExpenseInput["split"]["type"];
type TypedSplit = Exclude<SplitType, "equal">;

export type FormValues = {
  description: string;
  amount: string;
  paidBy: string;
  expenseDate: string;
  splitType: SplitType;
  included: string[];
  /** What was typed per member. Each method keeps its own, so switching loses nothing. */
  typed: Record<TypedSplit, Record<string, string>>;
};

export type Evaluation = {
  amountError?: string;
  /** Members whose own field can't be read. */
  invalidIds: string[];
  status?: { ok: boolean; text: string; detail?: string };
  /** Each member's part in paise, once the split adds up. */
  parts: Record<string, number>;
  /** What to send, or null while the form can't be saved. */
  input: ExpenseInput | null;
};

const parsers: Record<TypedSplit, (text: string) => ParseResult> = {
  exact: parseRupees,
  percent: parsePercent,
  shares: parseShares,
};

/** What to tell someone about an amount they typed, or undefined if there is nothing to say. */
export function amountError(result: ParseResult): string | undefined {
  if (result.ok) return result.value === 0 ? "Enter an amount above zero." : undefined;
  switch (result.reason) {
    case "empty":
      return undefined; // Not a mistake, just not filled in yet.
    case "too_many_decimals":
      return "Use at most two decimals.";
    case "too_large":
      return `The most you can enter is ${formatPaise(MAX_AMOUNT_PAISE)}.`;
    case "invalid":
      return "Enter an amount like 1,234.50.";
  }
}

export function evaluate(values: FormValues): Evaluation {
  const { splitType, included } = values;
  const amount = parseRupees(values.amount);
  const result: Evaluation = {
    amountError: amountError(amount),
    invalidIds: [],
    parts: {},
    input: null,
  };

  if (included.length === 0) {
    result.status = { ok: false, text: "Select at least one person" };
    return result;
  }

  let split: SplitInput;
  if (splitType === "equal") {
    split = { type: "equal", userIds: included };
  } else {
    const entries = included.map((userId) => {
      const parsed = parsers[splitType](values.typed[splitType][userId] ?? "");
      // An empty field counts as nothing assigned yet.
      if (!parsed.ok && parsed.reason !== "empty") result.invalidIds.push(userId);
      return { userId, value: parsed.ok ? parsed.value : 0 };
    });
    split = { type: splitType, entries };
  }
  if (result.invalidIds.length > 0) {
    result.status = { ok: false, text: "Check the marked fields" };
    return result;
  }
  if (!amount.ok || amount.value === 0) return result;

  const total = amount.value;
  const outcome = splitExpense(total, split);
  if (!outcome.ok) {
    if (outcome.reason === "does_not_add_up") {
      const isPercent = splitType === "percent";
      const show = isPercent ? formatPercent : (paise: number) => formatPaise(paise);
      const whole = isPercent ? FULL_PERCENT : total;
      const { left } = outcome;
      result.status = {
        ok: false,
        text: left > 0 ? `${show(left)} left to assign` : `${show(-left)} over`,
        detail: `Assigned ${show(whole - left)} of ${show(whole)}`,
      };
    } else {
      result.status = { ok: false, text: "Give at least one person a share" };
    }
    return result;
  }

  result.status = {
    ok: true,
    text: "Adds up ✓",
    detail: `Assigned ${formatPaise(total)} of ${formatPaise(total)}`,
  };
  result.parts = Object.fromEntries(outcome.splits.map((s) => [s.userId, s.amountPaise]));
  if (values.description.trim() !== "" && values.expenseDate !== "") {
    result.input = {
      description: values.description,
      amountPaise: total,
      paidBy: values.paidBy,
      expenseDate: values.expenseDate,
      split,
    };
  }
  return result;
}

/** "2400" → "2,400.00" when leaving a field. Text that can't be read stays as it is. */
export function tidyAmount(text: string): string {
  const parsed = parseRupees(text);
  return parsed.ok ? formatPaise(parsed.value).slice(1) : text;
}

export function emptyForm(memberIds: string[], youId: string, today: string): FormValues {
  return {
    description: "",
    amount: "",
    paidBy: youId,
    expenseDate: today,
    splitType: "equal",
    included: memberIds,
    typed: { exact: {}, percent: {}, shares: Object.fromEntries(memberIds.map((id) => [id, "1"])) },
  };
}

type SavedExpense = {
  description: string;
  amountPaise: number;
  paidBy: string;
  expenseDate: string;
  splitType: SplitType;
  splits: { userId: string; amountPaise: number; splitInput: number | null }[];
};

export function formFromExpense(expense: SavedExpense, memberIds: string[]): FormValues {
  const values = emptyForm(memberIds, expense.paidBy, expense.expenseDate);
  const { splitType, splits } = expense;
  if (splitType !== "equal") {
    const show = {
      exact: (s: SavedExpense["splits"][number]) => formatPaise(s.amountPaise).slice(1),
      percent: (s: SavedExpense["splits"][number]) => formatPercent(s.splitInput ?? 0).slice(0, -1),
      shares: (s: SavedExpense["splits"][number]) => String(s.splitInput ?? 0),
    }[splitType];
    for (const s of splits) values.typed[splitType][s.userId] = show(s);
  }
  return {
    ...values,
    description: expense.description,
    amount: formatPaise(expense.amountPaise).slice(1),
    splitType,
    included: splits.map((s) => s.userId),
  };
}
