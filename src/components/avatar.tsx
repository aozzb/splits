import { initials } from "@/lib/initials";

type Person = { id: string; name: string | null; email: string };
type AvatarProps = { person: Person; isYou: boolean; size: "stack" | "row" };

/** Decorative: always shown beside the person's name or a member count. */
export function Avatar({ person, isYou, size }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full text-initials font-semibold ${
        size === "stack" ? "size-7" : "size-8"
      } ${isYou ? "bg-ink text-bg" : "bg-surface-muted text-ink"}`}
    >
      {initials(person.name, person.email)}
    </span>
  );
}

const STACK_LIMIT = 5;

export function AvatarStack({ people, youId }: { people: Person[]; youId: string }) {
  return (
    <span className="flex">
      {people.slice(0, STACK_LIMIT).map((person) => (
        <span key={person.id} className="-ml-2 rounded-full border-2 border-bg first:-ml-[2px]">
          <Avatar person={person} isYou={person.id === youId} size="stack" />
        </span>
      ))}
    </span>
  );
}
