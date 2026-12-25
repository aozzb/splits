import { initials } from "@/lib/initials";
import { Link } from "./link";
import { ThemeButton } from "./theme-button";

type TopBarProps = { user?: { name: string | null; email: string } };

export function TopBar({ user }: TopBarProps) {
  return (
    <header className="flex items-center justify-between border-b border-line px-5 py-[18px]">
      <Link href="/" className="font-serif text-wordmark">
        Splits
      </Link>
      <div className="flex items-center gap-2">
        <ThemeButton />
        {user && (
          // The link is a 44px touch target around the 36px circle; -m-1 keeps the bar's height.
          <Link
            href="/account"
            aria-label="Your account"
            className="-m-1 flex size-11 items-center justify-center rounded-full"
          >
            <span className="flex size-9 items-center justify-center rounded-full border border-line-strong text-initials font-semibold">
              {initials(user.name, user.email)}
            </span>
          </Link>
        )}
      </div>
    </header>
  );
}
