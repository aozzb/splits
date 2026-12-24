/** "Aanya Nair" → "AN", "Kabir" → "KA". Falls back to the email when there is no name. */
export function initials(name: string | null, email: string): string {
  const words = (name?.trim() || email).split(/\s+/);
  const first = Array.from(words[0] ?? "");
  const last = words.length > 1 ? Array.from(words.at(-1) ?? "") : [];
  const letters = last.length > 0 ? [first[0], last[0]] : first.slice(0, 2);
  return letters.join("").toUpperCase();
}
