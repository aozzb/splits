export type Member = { id: string; name: string | null; email: string };

export const memberName = (member: Member, youId: string) =>
  member.id === youId ? "You" : (member.name ?? member.email);

/** Looks up names by id, for lists of payments. */
export function nameLookup(members: Member[], youId: string) {
  const names = new Map(members.map((member) => [member.id, memberName(member, youId)]));
  return (id: string) => names.get(id) ?? "Unknown";
}

/** "You" is only a capital at the start of a sentence. */
export const midSentence = (name: string) => (name === "You" ? "you" : name);
