import { z } from "zod";
import { MAX_AMOUNT_PAISE } from "@/domain/money";

export const paymentInputSchema = z
  .object({
    fromUser: z.uuid(),
    toUser: z.uuid(),
    amountPaise: z.int().min(1).max(MAX_AMOUNT_PAISE),
  })
  .refine((payment) => payment.fromUser !== payment.toUser);

export type PaymentInput = z.infer<typeof paymentInputSchema>;

export const paymentIdSchema = z.uuid();
