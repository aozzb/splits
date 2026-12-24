/** A binary heap: adds an item, or removes the first one, in O(log n). */
export class Heap<T> {
  private items: T[] = [];

  /** `isBefore(a, b)` says whether a should come out before b. */
  constructor(private isBefore: (a: T, b: T) => boolean) {}

  get size() {
    return this.items.length;
  }

  push(item: T) {
    this.items.push(item);
    // Move it up past every parent it should come before.
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.isBefore(this.items[i]!, this.items[parent]!)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): T | undefined {
    const first = this.items[0];
    const last = this.items.pop();
    if (this.items.length === 0) return first;
    // Put the last item at the top, then move it down below every child that comes before it.
    this.items[0] = last!;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      const right = left + 1;
      let next = i;
      if (left < this.size && this.isBefore(this.items[left]!, this.items[next]!)) next = left;
      if (right < this.size && this.isBefore(this.items[right]!, this.items[next]!)) next = right;
      if (next === i) return first;
      this.swap(i, next);
      i = next;
    }
  }

  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b]!, this.items[a]!];
  }
}
