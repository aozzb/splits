"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "./single-field-form";

type ActionFormProps = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  /** Sent with the form as hidden inputs. */
  fields: Record<string, string>;
  className: string;
  children: ReactNode;
};

/** A form that is only a button, and shows the reason when the server refuses. */
export function ActionForm({ action, fields, className, children }: ActionFormProps) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className={className}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state.error && (
        <p role="alert" className="mb-4 text-small text-negative">
          {state.error}
        </p>
      )}
      {children}
    </form>
  );
}
