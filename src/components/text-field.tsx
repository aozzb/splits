import { useId, type ComponentProps } from "react";

type TextFieldProps = Omit<ComponentProps<"input">, "id" | "className"> & {
  label: string;
  error?: string;
};

export function TextField({ label, error, ...props }: TextFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-[6px] block text-small text-ink-muted">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="h-11 w-full border border-line-strong bg-bg px-3 text-body"
        {...props}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 text-small text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
