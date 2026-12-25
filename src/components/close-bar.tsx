import { CloseIcon } from "./icons";
import { Link } from "./link";

type CloseBarProps = { href: string; title: string; context: string };

/** The top bar of a screen that covers another: close, title, and where you are. */
export function CloseBar({ href, title, context }: CloseBarProps) {
  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-line px-5 py-[18px]">
      <Link
        href={href}
        aria-label="Close"
        className="-my-2 -ml-[14px] flex size-11 items-center justify-center"
      >
        <CloseIcon />
      </Link>
      <h1 className="text-body font-semibold">{title}</h1>
      <span className="truncate text-right text-small text-ink-muted">{context}</span>
    </header>
  );
}
