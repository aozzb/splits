import type { Metadata } from "next";
import { requireMember } from "@/auth/member";
import { ButtonLink } from "@/components/button";
import { db } from "@/db/client";
import { countExpenses } from "@/expenses/data";
import { UndoDelete } from "@/expenses/undo-delete";
import { listActivity } from "@/groups/activity";
import { describeActivity, type Change } from "@/groups/activity-text";
import { listMembers } from "@/groups/data";
import { GroupHeader } from "@/groups/group-header";
import { nameLookup } from "@/groups/member-name";
import { formatMoment } from "@/lib/dates";

export const metadata: Metadata = { title: "Activity · Splits" };

const PAGE_SIZE = 50;

export default async function ActivityPage({
  params,
  searchParams,
}: PageProps<"/groups/[groupId]/activity">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  const { show } = await searchParams;
  const limit = Math.max(PAGE_SIZE, /^\d{1,5}$/.test(String(show)) ? Number(show) : 0);

  const [members, expenseCount, found] = await Promise.all([
    listMembers(db, group.id),
    countExpenses(db, group.id),
    listActivity(db, { groupId: group.id, limit: limit + 1 }),
  ]);
  const nameOf = nameLookup(members, user.id);

  return (
    <>
      <GroupHeader
        group={group}
        members={members}
        expenseCount={expenseCount}
        youId={user.id}
        tab="activity"
      />
      <main className="px-5 pb-7">
        {found.length === 0 && <p className="py-7 text-ink-muted">Nothing has happened yet.</p>}
        <ul>
          {found.slice(0, limit).map((entry) => {
            const { text, detail, changes, shareChanges } = describeActivity(entry, nameOf);
            return (
              <li key={entry.id} className="border-b border-line-subtle py-4 last:border-b-0">
                <p className="break-words">{text}</p>
                {detail && <p className="text-small break-words text-ink-muted">{detail}</p>}
                <p className="text-small text-ink-muted">
                  <time dateTime={entry.createdAt.toISOString()}>
                    {formatMoment(entry.createdAt)}
                  </time>
                </p>
                {changes.length > 0 && <Changes changes={changes} />}
                {shareChanges.length > 0 && (
                  <details className="group">
                    <summary className="flex min-h-11 cursor-pointer items-center text-small underline">
                      <span className="group-open:hidden">Show share changes</span>
                      <span className="hidden group-open:inline">Hide share changes</span>
                    </summary>
                    <Changes changes={shareChanges} />
                  </details>
                )}
                {entry.undoVersion !== null && !group.archivedAt && (
                  <UndoDelete
                    groupId={group.id}
                    expenseId={entry.entityId}
                    version={entry.undoVersion}
                    label={`Undo: ${text}`}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {found.length > limit && (
          <ButtonLink
            variant="secondary"
            href={`/groups/${group.id}/activity?show=${limit + PAGE_SIZE}`}
            scroll={false}
          >
            Show older activity
          </ButtonLink>
        )}
      </main>
    </>
  );
}

function Changes({ changes }: { changes: Change[] }) {
  return (
    <dl className="mt-2 text-small tabular-nums">
      {changes.map(({ label, from, to }) => (
        <div key={label} className="flex justify-between gap-4 py-1">
          <dt className="min-w-0 break-words text-ink-muted">{label}</dt>
          <dd className="min-w-0 text-right break-words">
            <span className="text-ink-muted">{from}</span> <span aria-hidden="true">→</span>
            <span className="sr-only">changed to</span> {to}
          </dd>
        </div>
      ))}
    </dl>
  );
}
