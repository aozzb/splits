"use client";

import { Avatar } from "@/components/avatar";
import { Checkbox } from "@/components/checkbox";
import { SegmentedControl } from "@/components/segmented-control";
import { formatPaise } from "@/domain/money";
import { tidyAmount, type Evaluation, type FormValues, type SplitType } from "./form";

export type Member = { id: string; name: string | null; email: string };

export const memberName = (member: Member, youId: string) =>
  member.id === youId ? "You" : (member.name ?? member.email);

const METHODS: { value: SplitType; label: string; hint: string }[] = [
  { value: "equal", label: "Equal", hint: "Split evenly" },
  { value: "exact", label: "Exact", hint: "Enter each amount" },
  { value: "percent", label: "Percent", hint: "Enter each percentage" },
  { value: "shares", label: "Shares", hint: "Enter each number of shares" },
];

type SplitPickerProps = {
  members: Member[];
  youId: string;
  values: FormValues;
  evaluation: Evaluation;
  onChange: (changes: Partial<FormValues>) => void;
};

export function SplitPicker({ members, youId, values, evaluation, onChange }: SplitPickerProps) {
  const { splitType, included, typed } = values;
  const { status, parts, invalidIds } = evaluation;

  const toggle = (id: string) =>
    onChange({
      included: included.includes(id) ? included.filter((x) => x !== id) : [...included, id],
    });
  const setTyped = (id: string, text: string) => {
    if (splitType === "equal") return;
    onChange({ typed: { ...typed, [splitType]: { ...typed[splitType], [id]: text } } });
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-small text-ink-muted">
        <span>Split</span>
        <span>{METHODS.find((method) => method.value === splitType)?.hint}</span>
      </div>
      <SegmentedControl
        label="How to split"
        options={METHODS}
        value={splitType}
        onChange={(type) => onChange({ splitType: type })}
      />

      <ul className="mt-2">
        {members.map((member) => {
          const isIn = included.includes(member.id);
          const name = memberName(member, youId);
          const part = parts[member.id];
          const field = splitType === "equal" ? undefined : (typed[splitType][member.id] ?? "");
          return (
            <li
              key={member.id}
              className="flex items-center gap-3 border-b border-line-subtle py-2 last:border-b-0"
            >
              <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                <Checkbox checked={isIn} onChange={() => toggle(member.id)} />
                <Avatar person={member} isYou={member.id === youId} size="row" />
                <span className={`min-w-0 break-words ${isIn ? "" : "text-ink-faint"}`}>
                  {name}
                </span>
              </label>
              {isIn && splitType !== "exact" && part !== undefined && (
                <span
                  className={`font-mono tabular-nums ${splitType === "equal" ? "font-medium" : "text-caption text-ink-muted"}`}
                >
                  {formatPaise(part)}
                </span>
              )}
              {isIn && field !== undefined && (
                <PartInput
                  type={splitType}
                  name={name}
                  value={field}
                  invalid={invalidIds.includes(member.id)}
                  onChange={(text) => setTyped(member.id, text)}
                />
              )}
            </li>
          );
        })}
      </ul>

      <div
        aria-live="polite"
        className="min-h-16 border-t border-dashed border-line-dashed pt-3 font-mono"
      >
        {status && (
          <>
            <p
              className={`text-status font-medium tabular-nums ${status.ok ? "text-positive" : "text-negative"}`}
            >
              {status.text}
            </p>
            {status.detail && (
              <p className="text-caption text-ink-muted tabular-nums">{status.detail}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

type PartInputProps = {
  type: SplitType;
  name: string;
  value: string;
  invalid: boolean;
  onChange: (text: string) => void;
};

const UNITS = { equal: "", exact: "Amount", percent: "Percentage", shares: "Shares" };

function PartInput({ type, name, value, invalid, onChange }: PartInputProps) {
  const isExact = type === "exact";
  return (
    <span className={`relative shrink-0 font-mono ${isExact ? "w-32" : "w-20"}`}>
      {isExact && (
        <span aria-hidden className="absolute inset-y-0 left-2 flex items-center text-ink-muted">
          ₹
        </span>
      )}
      <input
        aria-label={`${UNITS[type]} for ${name}`}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => isExact && onChange(tidyAmount(value))}
        placeholder={isExact ? "0.00" : "0"}
        inputMode={type === "shares" ? "numeric" : "decimal"}
        autoComplete="off"
        className={`h-11 w-full border bg-bg text-right tabular-nums placeholder:text-ink-faint ${
          isExact ? "pr-2 pl-6" : type === "percent" ? "pr-6 pl-2" : "px-2"
        } ${invalid ? "border-negative" : "border-line-strong"}`}
      />
      {type === "percent" && (
        <span aria-hidden className="absolute inset-y-0 right-2 flex items-center text-ink-muted">
          %
        </span>
      )}
    </span>
  );
}
