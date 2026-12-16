// Family data is never deleted. Guard against a hard delete creeping back into the Worker: family data may only be
// marked deleted (photos) or kept as an older version (board_history). See test/worker/keep.test.js for the behaviour.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the Worker never deletes from the family-data tables', () => {
  const src = readFileSync(new URL('../../src/worker.js', import.meta.url), 'utf8');
  expect(src).toMatch(/board_history/); // the check below is looking at the right file
  expect(src).not.toMatch(/DELETE\s+FROM\s+(board|board_history|images|families|accounts)\b/i);
  expect(src).not.toMatch(/DROP\s+TABLE/i);
});
