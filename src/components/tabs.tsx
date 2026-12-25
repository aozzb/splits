import { Link } from "./link";

type Tab = { href: string; label: string; active: boolean };

export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="flex gap-6 border-b border-line px-5">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`-mb-px flex h-11 items-center border-b-2 text-body ${
            tab.active ? "border-ink font-medium text-ink" : "border-transparent text-ink-muted"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
