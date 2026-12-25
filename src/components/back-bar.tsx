import { BackIcon } from "./icons";
import { Link } from "./link";

type LinkTo = { href: string; label: string };

/** The top bar of any screen below the home screen. */
export function BackBar({ back, action }: { back: LinkTo; action?: LinkTo }) {
  // Links are 44px tall for touch; -my-2 keeps the bar itself at its designed height.
  const link = "-my-2 flex h-11 items-center text-status";
  return (
    <header className="flex items-center justify-between border-b border-line px-5 py-[18px]">
      <Link href={back.href} className={`${link} gap-2`}>
        <BackIcon />
        {back.label}
      </Link>
      {action && (
        <Link href={action.href} className={link}>
          {action.label}
        </Link>
      )}
    </header>
  );
}
