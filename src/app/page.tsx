import Link from "next/link";

export default function HomePage() {
  return (
    <main>
      <p className="border-b border-line px-5 py-7 text-ink-muted">
        Shared expenses, exact to the paisa.
      </p>
      <Link
        href="/health"
        className="flex items-center justify-between border-b border-line px-5 py-4 hover:bg-surface-hover"
      >
        <span className="text-row font-medium">System health</span>
        <span className="text-small text-ink-muted">View</span>
      </Link>
    </main>
  );
}
