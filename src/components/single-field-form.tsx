"use client";

import { useActionState } from "react";
import { SubmitButton } from "./submit-button";
import { TextField } from "./text-field";

export type FormState = { error?: string; value?: string };

type SingleFieldFormProps = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  name: string;
  label: string;
  submitLabel: string;
  defaultValue?: string;
  placeholder?: string;
  maxLength?: number;
  groupId?: string;
};

/** A form with one text input that keeps what was typed when the server rejects it. */
export function SingleFieldForm(props: SingleFieldFormProps) {
  const [state, formAction] = useActionState(props.action, {});
  return (
    <form action={formAction}>
      {props.groupId && <input type="hidden" name="groupId" value={props.groupId} />}
      <div className="px-5 pt-5">
        <TextField
          label={props.label}
          name={props.name}
          defaultValue={state.value ?? props.defaultValue}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          error={state.error}
          autoComplete="off"
          required
        />
      </div>
      <div className="px-5 pt-4 pb-7">
        <SubmitButton variant="primary">{props.submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
