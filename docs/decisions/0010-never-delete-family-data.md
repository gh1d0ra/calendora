# 0010 — Never delete a family's data

**Status:** accepted

## Context
The family board is one versioned JSON document (see 0002), and every save replaced it. So removing an event, and
"Start fresh" most of all, threw the old data away for good. Families change their minds, and they ask for things back.
Deleted recipe photos were removed from D1 too.

## Decision
- Family data is only ever **marked** deleted or **kept as an older version**, never removed.
- Every board write goes through `replaceBoard()`, which copies the version being replaced into `board_history` in the
  same D1 transaction as the update. Each row records why it was replaced: `save`, `start-fresh`, `demo` or `anylist`.
  The app tags "Start fresh" and "Load the demo family" saves with their reason.
- Deleting a photo sets `images.deleted_at`. The photo stops loading in the app and no longer counts toward the
  family's photo limit, but its bytes stay in D1.
- Families and accounts were already never deleted: leaving or removing someone only unlinks their account.
- In browser-only mode (no server), "Start fresh" and "Load the demo family" first copy the data to the
  `calendora.trash` key in localStorage. If the browser has no room for the copy, nothing is replaced.
- `test/unit/keep.test.js` fails if `DELETE FROM` or `DROP TABLE` on a family-data table appears in the Worker.

## Recovery
List the kept versions, then restore one. The restore first keeps the current board too, so nothing is lost by it.
Run each with `npx wrangler d1 execute calendora --remote --command "…"`, putting in the family ID and version.

```sql
SELECT version, reason, replaced_at, length(data) FROM board_history WHERE family_id = 'FAMILY' ORDER BY version DESC;

INSERT OR IGNORE INTO board_history (family_id, version, data, updated_at, replaced_at, reason)
  SELECT id, version, data, updated_at, unixepoch() * 1000, 'restore' FROM board WHERE id = 'FAMILY';
UPDATE board SET data = (SELECT data FROM board_history WHERE family_id = 'FAMILY' AND version = VERSION),
  version = version + 1, updated_at = unixepoch() * 1000 WHERE id = 'FAMILY';

UPDATE images SET deleted_at = NULL WHERE id = 'PHOTO' AND family_id = 'FAMILY';  -- bring back a photo
```

Open devices pick up the restored board on their next sync.

## Consequences
- D1 grows with every save: one full copy of the board per save, and deleted photos keep their space. A board is
  usually tens of kilobytes; D1 allows 10 GB per database. Watch the database size in the dashboard.
- Not covered: invite links and subscribe-feed links are still revoked by deleting them (they are keys, not family
  data), and cached copies of outside calendars and login rate-limit counters are still replaced or cleared.
