import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const deletedAt = () => timestamp("deleted_at", { withTimezone: true });
// Indexes sort with .desc().nullsFirst() because that is what a plain ORDER BY ... DESC means in
// Postgres. Drizzle's default is NULLS LAST, which such a query could not use for sorting.
const paise = (name: string) => bigint(name, { mode: "number" });

// --- Auth.js. The adapter needs these exact property names, including the snake_case ones.

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name"),
    email: text("email").notNull().unique(),
    emailVerified: timestamp("email_verified", { withTimezone: true, mode: "date" }),
    image: text("image"),
    createdAt: createdAt(),
    /** Set only for demo visitors and their made-up friends, who are deleted after this. */
    demoExpiresAt: timestamp("demo_expires_at", { withTimezone: true }),
  },
  // Finds demos by age without reading every real user.
  (t) => [
    index("users_demo_expires_at_idx")
      .on(t.demoExpiresAt)
      .where(sql`${t.demoExpiresAt} is not null`),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<"oauth" | "oidc" | "email" | "webauthn">().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    // Required by the adapter but always null: src/auth.ts discards Google's tokens.
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.providerAccountId] }),
    index("accounts_user_id_idx").on(t.userId),
  ],
);

// --- Groups

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.userId] }),
    // The primary key serves "members of a group"; this serves "groups of a user".
    index("group_members_user_id_idx").on(t.userId),
  ],
);

export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id),
    token: text("token").notNull().unique(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("invites_group_id_idx").on(t.groupId)],
);

// --- Money. Every amount is a whole number of paise.

export const splitType = pgEnum("split_type", ["equal", "exact", "percent", "shares"]);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id),
    description: text("description").notNull(),
    amountPaise: paise("amount_paise").notNull(),
    paidBy: uuid("paid_by").notNull(),
    expenseDate: date("expense_date", { mode: "string" }).notNull(),
    splitType: splitType("split_type").notNull(),
    version: integer("version").notNull().default(1),
    idempotencyKey: uuid("idempotency_key").notNull().unique(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    check("expenses_amount_positive", sql`${t.amountPaise} > 0`),
    foreignKey({
      name: "expenses_paid_by_member_fk",
      columns: [t.groupId, t.paidBy],
      foreignColumns: [groupMembers.groupId, groupMembers.userId],
    }),
    // id is already unique; this pair exists so expense_splits can reference both columns.
    unique("expenses_id_group_id_unique").on(t.id, t.groupId),
    index("expenses_group_date_idx")
      .on(t.groupId, t.expenseDate.desc().nullsFirst(), t.createdAt.desc().nullsFirst())
      .where(sql`${t.deletedAt} is null`),
  ],
);

export const expenseSplits = pgTable(
  "expense_splits",
  {
    expenseId: uuid("expense_id").notNull(),
    // Repeated from the expense so the database can check that userId belongs to the group.
    groupId: uuid("group_id").notNull(),
    userId: uuid("user_id").notNull(),
    // Zero is valid: one paisa split between two people leaves one of them with nothing.
    amountPaise: paise("amount_paise").notNull(),
    // What the person typed, so the edit form can show it again: hundredths of a percent for
    // "percent", a share count for "shares". Null for "equal" and "exact".
    splitInput: bigint("split_input", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.expenseId, t.userId] }),
    // Balances add up every split of one group. Without this, Postgres reads every group's.
    index("expense_splits_group_id_idx").on(t.groupId),
    check("expense_splits_amount_not_negative", sql`${t.amountPaise} >= 0`),
    check("expense_splits_input_not_negative", sql`${t.splitInput} >= 0`),
    foreignKey({
      name: "expense_splits_expense_fk",
      columns: [t.expenseId, t.groupId],
      foreignColumns: [expenses.id, expenses.groupId],
    }),
    foreignKey({
      name: "expense_splits_member_fk",
      columns: [t.groupId, t.userId],
      foreignColumns: [groupMembers.groupId, groupMembers.userId],
    }),
  ],
);

export const settlements = pgTable(
  "settlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id),
    fromUser: uuid("from_user").notNull(),
    toUser: uuid("to_user").notNull(),
    amountPaise: paise("amount_paise").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull().unique(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    check("settlements_amount_positive", sql`${t.amountPaise} > 0`),
    check("settlements_different_users", sql`${t.fromUser} <> ${t.toUser}`),
    foreignKey({
      name: "settlements_from_member_fk",
      columns: [t.groupId, t.fromUser],
      foreignColumns: [groupMembers.groupId, groupMembers.userId],
    }),
    foreignKey({
      name: "settlements_to_member_fk",
      columns: [t.groupId, t.toUser],
      foreignColumns: [groupMembers.groupId, groupMembers.userId],
    }),
    index("settlements_group_idx")
      .on(t.groupId, t.createdAt.desc().nullsFirst())
      .where(sql`${t.deletedAt} is null`),
  ],
);

// --- Audit trail

export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    // No foreign key: it can point at a row in any of several tables.
    entityId: uuid("entity_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    createdAt: createdAt(),
  },
  (t) => [index("activity_log_group_idx").on(t.groupId, t.createdAt.desc().nullsFirst())],
);

// --- Rate limit

/** One row per person: how many changes they have sent since `windowStartedAt`. */
export const writeLimits = pgTable("write_limits", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull().defaultNow(),
  count: integer("count").notNull().default(1),
});
