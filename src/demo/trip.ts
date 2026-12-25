import { randomUUID } from "node:crypto";
import { splitExpense, type Split, type SplitInput } from "@/domain/splits";
import { todayInIndia } from "@/lib/dates";

// The sample trip each demo visitor gets. Days count back from today, so it always looks recent.

export const FRIENDS = ["Priya Shah", "Rohan Mehta", "Kabir Rao"];

type Who = "you" | "priya" | "rohan" | "kabir";
type Parts = Partial<Record<Who, number>>;
type SplitType = SplitInput["type"];
/** Days ago, time, description, rupees, who paid, how it is split, and each person's part. */
type Line = [number, string, string, number, Who, SplitType, Parts];

const ALL: Parts = { you: 1, priya: 1, rohan: 1, kabir: 1 };
/** Kabir had a room alone, so counts twice. */
const ROOMS: Parts = { you: 1, priya: 1, rohan: 1, kabir: 2 };

// Rupees here are whole numbers or end in .50, which multiply by 100 exactly.
const LINES: Line[] = [
  [18, "20:10", "Flights to Goa", 24680, "you", "equal", ALL],
  [17, "11:30", "Villa in Anjuna, 4 nights", 32000, "priya", "shares", ROOMS],

  [8, "10:40", "Airport cab", 1450, "rohan", "equal", ALL],
  [8, "13:50", "Lunch at Vinayak", 2360.5, "you", "equal", ALL],
  [8, "17:15", "Groceries for the villa", 1875, "kabir", "equal", ALL],
  [8, "17:40", "Sunscreen", 940, "priya", "equal", { you: 1, priya: 1 }],
  [
    ...([8, "22:20", "Dinner at Fisherman's Wharf", 4820, "priya", "exact"] as const),
    { you: 1310, priya: 1150, rohan: 1420, kabir: 940 },
  ],

  [7, "09:30", "Breakfast at Infantaria", 1120, "kabir", "equal", ALL],
  [7, "10:15", "Scooter rental", 3200, "rohan", "equal", ALL],
  [7, "10:30", "Petrol", 600, "you", "shares", { you: 1, rohan: 2, kabir: 1 }],
  [7, "15:00", "Parasailing", 5400, "you", "equal", { you: 1, rohan: 1, kabir: 1 }],
  [
    ...([7, "19:30", "Beach shack", 2750, "kabir", "percent"] as const),
    { you: 30, priya: 10, rohan: 35, kabir: 25 },
  ],

  [6, "08:00", "Jeep to Dudhsagar", 3600, "priya", "equal", ALL],
  [6, "09:45", "Entry tickets", 400, "priya", "equal", ALL],
  [6, "13:30", "Lunch at the spice farm", 2000, "rohan", "equal", ALL],
  [6, "20:45", "Fish thali", 1640, "you", "equal", ALL],
  [6, "21:40", "Ice cream", 345, "kabir", "equal", { you: 1, priya: 1, kabir: 1 }],

  [5, "11:00", "Taxi to Old Goa", 1800, "you", "equal", ALL],
  [5, "12:10", "Parking", 100, "rohan", "equal", { you: 1, rohan: 1, kabir: 1 }],
  [
    ...([5, "18:30", "Casino cruise", 6000, "rohan", "exact"] as const),
    { you: 2000, rohan: 2500, kabir: 1500 },
  ],
  [
    ...([5, "22:50", "Seafood dinner", 5275, "you", "percent"] as const),
    { you: 25, priya: 15, rohan: 35, kabir: 25 },
  ],

  [4, "09:15", "Breakfast", 980, "priya", "equal", ALL],
  [
    ...([4, "11:20", "Cashews and feni", 2460, "priya", "exact"] as const),
    { you: 640, priya: 820, rohan: 1000 },
  ],
  [4, "12:00", "Villa cleaning", 800, "kabir", "shares", ROOMS],
  [4, "14:30", "Cab to the airport", 1500, "kabir", "equal", ALL],
];

const DAY = 24 * 60 * 60 * 1000;

export type TripExpense = {
  id: string;
  description: string;
  amountPaise: number;
  paidBy: string;
  expenseDate: string;
  splitType: SplitType;
  splits: Split[];
  createdAt: Date;
};

/** `people` are user ids: the visitor, then one for each of FRIENDS. */
export function sampleTrip(people: [string, string, string, string], now: Date) {
  const [you, priya, rohan, kabir] = people;
  const ids: Record<Who, string> = { you, priya, rohan, kabir };
  const at = (daysAgo: number, time: string) => {
    const day = todayInIndia(new Date(now.getTime() - daysAgo * DAY));
    return { day, moment: new Date(`${day}T${time}:00+05:30`) };
  };

  const expense = ([daysAgo, time, description, rupees, payer, type, parts]: Line): TripExpense => {
    const amountPaise = rupees * 100;
    // Rupees become paise and percents become hundredths, both by × 100. Shares are counts.
    const scale = type === "shares" ? 1 : 100;
    const entries = Object.entries(parts).map(([who, part]) => ({
      userId: ids[who as Who],
      value: part * scale,
    }));
    const result = splitExpense(
      amountPaise,
      type === "equal"
        ? { type, userIds: entries.map((entry) => entry.userId) }
        : { type, entries },
    );
    if (!result.ok) throw new Error(`The sample "${description}" does not add up`);
    const { day, moment } = at(daysAgo, time);
    return {
      id: randomUUID(),
      description,
      amountPaise,
      paidBy: ids[payer],
      expenseDate: day,
      splitType: type,
      splits: result.splits,
      createdAt: moment,
    };
  };

  const expenses = LINES.map(expense);
  // Something for the Activity tab: a price corrected after a typing mistake, and a duplicate.
  const typo = expense([
    ...([5, "22:50", "Seafood dinner", 5725, "you", "percent"] as const),
    { you: 25, priya: 15, rohan: 35, kabir: 25 },
  ]);
  const duplicate = expense([8, "10:55", "Airport cab", 1450, "kabir", "equal", ALL]);

  return {
    startedAt: at(18, "20:00").moment,
    expenses,
    edited: {
      before: typo,
      after: expenses.find((e) => e.description === "Seafood dinner")!,
      by: priya,
      at: at(4, "10:05").moment,
    },
    deleted: { expense: duplicate, by: rohan, at: at(8, "11:20").moment },
    payments: [
      { fromUser: rohan, toUser: you, amountPaise: 500_000, createdAt: at(3, "18:00").moment },
      { fromUser: kabir, toUser: priya, amountPaise: 400_000, createdAt: at(2, "12:30").moment },
    ].map((payment) => ({ ...payment, id: randomUUID() })),
  };
}
