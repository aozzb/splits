type Option<T extends string> = { value: T; label: string };

type SegmentedControlProps<T extends string> = {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** Radio buttons underneath, so arrow keys and screen readers work as people expect. */
export function SegmentedControl<T extends string>(props: SegmentedControlProps<T>) {
  return (
    <div role="radiogroup" aria-label={props.label} className="flex h-10 border border-ink">
      {props.options.map((option) => (
        <label
          key={option.value}
          className="relative flex flex-1 cursor-pointer items-center justify-center border-l border-ink text-small font-medium first:border-l-0 has-checked:bg-ink has-checked:text-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
        >
          <input
            type="radio"
            className="absolute inset-0 cursor-pointer appearance-none focus-visible:outline-none"
            checked={props.value === option.value}
            onChange={() => props.onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
