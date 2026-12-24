import type { ComponentProps } from "react";
import { CheckIcon } from "./icons";

/** Put it inside a <label>, which gives it a name and a larger touch area. */
export function Checkbox(props: Omit<ComponentProps<"input">, "type" | "className">) {
  return (
    <span className="relative flex size-[18px] shrink-0 items-center justify-center text-bg">
      <input
        type="checkbox"
        className="absolute inset-0 cursor-pointer appearance-none border border-ink bg-bg checked:bg-ink focus-visible:outline-offset-2"
        {...props}
      />
      <span className="pointer-events-none relative">
        <CheckIcon />
      </span>
    </span>
  );
}
