"use client";

import { Button } from "@/components/button";
import { useServerAction } from "@/lib/use-server-action";
import { deletePaymentAction } from "./actions";

export function DeletePayment({ groupId, paymentId }: { groupId: string; paymentId: string }) {
  const { run, error, isPending } = useServerAction();
  return (
    <div className="mt-auto flex flex-col gap-3 px-5 pt-4 pb-7">
      {error && (
        <p role="alert" className="text-small text-negative">
          {error}
        </p>
      )}
      <p className="text-small text-ink-muted">
        Deleting this payment adds the amount back to what is owed, for everyone in the group.
      </p>
      <Button
        variant="secondary"
        disabled={isPending}
        onClick={() => run(() => deletePaymentAction(groupId, paymentId))}
      >
        Delete payment
      </Button>
    </div>
  );
}
