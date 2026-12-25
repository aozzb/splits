"use client";

import { Button } from "@/components/button";
import { useServerAction } from "@/lib/use-server-action";
import { restoreExpenseAction } from "./actions";

type UndoDeleteProps = { groupId: string; expenseId: string; version: number; label: string };

export function UndoDelete({ groupId, expenseId, version, label }: UndoDeleteProps) {
  const { run, error, isPending } = useServerAction();
  return (
    <div className="mt-3 flex items-center gap-4">
      <Button
        variant="outline"
        aria-label={label}
        disabled={isPending}
        onClick={() => run(() => restoreExpenseAction(groupId, expenseId, version))}
      >
        Undo
      </Button>
      {error && (
        <p role="alert" className="text-small text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
