// Family data is never deleted: replaced boards are kept in board_history, and deleted photos are only marked deleted.
import { SELF, env } from 'cloudflare:test';
import { beforeAll, describe, expect, test } from 'vitest';
import { familyOwner, fakeGoogle } from './helpers.js';

beforeAll(async () => { await fakeGoogle(); });

const familyId = async owner => (await owner.get('/api/family')).data.family.id;
const history = fid => env.DB.prepare('SELECT version, data, reason FROM board_history WHERE family_id = ? ORDER BY version').bind(fid).all().then(r => r.results);

describe('nothing is ever deleted', () => {
  test('every replaced board version is kept, with why it was replaced', async () => {
    const owner = await familyOwner('Keeper');
    const fid = await familyId(owner);
    const v1 = { members: [{ id: 'm1', name: 'Ana' }], events: [{ id: 'e1', title: 'Dentist' }] };
    expect((await owner.put('/api/board', { data: v1, baseVersion: 0 })).data.version).toBe(1);
    const v2 = { members: [{ id: 'm1', name: 'Ana' }], events: [] }; // one event removed
    expect((await owner.put('/api/board', { data: v2, baseVersion: 1 })).data.version).toBe(2);
    expect((await owner.put('/api/board', { data: { members: [], events: [] }, baseVersion: 2, reason: 'start-fresh' })).data.version).toBe(3);

    const kept = await history(fid);
    expect(kept.map(h => [h.version, h.reason])).toEqual([[1, 'save'], [2, 'start-fresh']]);
    expect(JSON.parse(kept[0].data)).toEqual(v1); // the removed event is still there
    expect(JSON.parse(kept[1].data)).toEqual(v2); // what "Start fresh" cleared is still there
    expect((await owner.get('/api/board')).data.data).toEqual({ members: [], events: [] });
  });

  test('a save that loses to another device keeps nothing extra and changes nothing', async () => {
    const owner = await familyOwner('Racer');
    const fid = await familyId(owner);
    await owner.put('/api/board', { data: { n: 1 }, baseVersion: 0 });
    await owner.put('/api/board', { data: { n: 2 }, baseVersion: 1 });
    expect((await owner.put('/api/board', { data: { n: 'stale' }, baseVersion: 1 })).status).toBe(409);
    expect((await history(fid)).map(h => h.version)).toEqual([1]);
    expect((await owner.get('/api/board')).data.data).toEqual({ n: 2 });
  });

  test('an unknown reason is stored as a plain save', async () => {
    const owner = await familyOwner('Odd');
    const fid = await familyId(owner);
    await owner.put('/api/board', { data: { n: 1 }, baseVersion: 0 });
    await owner.put('/api/board', { data: { n: 2 }, baseVersion: 1, reason: 'DROP TABLE' });
    expect((await history(fid))[0].reason).toBe('save');
  });

  test('a deleted photo is gone from the app but kept in the database', async () => {
    const owner = await familyOwner('Photographer');
    const fid = await familyId(owner);
    const up = await SELF.fetch('https://calendora.test/api/images', {
      method: 'POST', headers: { Cookie: owner.cookie, 'Content-Type': 'image/png', 'CF-Connecting-IP': '203.0.113.7' }, body: new Uint8Array([137, 80, 78, 71, 1, 2, 3]),
    });
    const { id } = await up.json();
    expect((await owner.get(`/api/images/${id}`)).status).toBe(200);
    expect((await owner.del(`/api/images/${id}`)).status).toBe(200);
    expect((await owner.get(`/api/images/${id}`)).status).toBe(404);
    const row = await env.DB.prepare('SELECT deleted_at, length(data) AS size FROM images WHERE id = ? AND family_id = ?').bind(id, fid).first();
    expect(row.deleted_at).toBeGreaterThan(0);
    expect(row.size).toBe(7);
  });
});

