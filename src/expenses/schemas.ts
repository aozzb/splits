import { z } from "zod";
import { FULL_PERCENT, MAX_AMOUNT_PAISE, MAX_SHARES } from "@/domain/money";
import { todayInIndia } from "@/lib/dates";

export const DESCRIPTION_MAX = 100;

const entries = (max: number) =>
  z
    .array(z.object({ userId: z.uuid(), value: z.int().min(0).max(max) }))
    .min(1)
    .max(200)
    .refine((list) => new Set(list.map((entry) => entry.userId)).size === list.length);

const splitSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("equal"),
    userIds: z
      .array(z.uuid())
      .min(1)
      .max(200)
      .refine((list) => new Set(list).size === list.length),
  }),
  z.object({ type: z.literal("exact"), entries: entries(MAX_AMOUNT_PAISE) }),
  z.object({ type: z.literal("percent"), entries: entries(FULL_PERCENT) }),
  z.object({ type: z.literal("shares"), entries: entries(MAX_SHARES) }),
]);

export const expenseInputSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Enter a description.")
    .max(DESCRIPTION_MAX, `Use ${DESCRIPTION_MAX} characters or fewer in the description.`),
  amountPaise: z.int().min(1, "Enter an amount above zero.").max(MAX_AMOUNT_PAISE),
  paidBy: z.uuid(),
  expenseDate: z.iso
    .date("Choose a date.")
    .refine((day) => day >= "2000-01-01" && day <= todayInIndia(), "Choose a date up to today."),
  split: splitSchema,
});

export type ExpenseInput = z.infer<typeof expenseInputSchema>;

export const expenseIdSchema = z.uuid();
export const idempotencyKeySchema = z.uuid();
export const versionSchema = z.int().min(1);
