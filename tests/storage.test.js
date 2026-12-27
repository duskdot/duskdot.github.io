import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installMemoryStorage, freshStorageModule } from './helpers.js';

const KEY = 'nano-habits:v1';
let ls;
let store;

beforeEach(async () => {
  ls = installMemoryStorage();
  store = await freshStorageModule();
});

test('starts empty', async () => {
  assert.deepEqual(await store.getAll(), {});
});

test('saved days come back, and survive a reload', async () => {
  await store.saveEntry('2026-12-26', { mood: 4, water: true, note: 'good day' });
  assert.deepEqual(await store.getAll(), { '2026-12-26': { mood: 4, water: true, note: 'good day' } });

  const reloaded = await freshStorageModule();
  assert.deepEqual(await reloaded.getAll(), { '2026-12-26': { mood: 4, water: true, note: 'good day' } });
});

test('saving drops values that are not plain numbers, booleans or text', async () => {
  await store.saveEntry('2026-12-26', {
    mood: 3,
    bad: NaN,
    obj: { x: 1 },
    blank: '   ',
    long: 'x'.repeat(600),
  });
  const day = (await store.getAll())['2026-12-26'];
  assert.deepEqual(Object.keys(day).sort(), ['long', 'mood']);
  assert.equal(day.long.length, 500);
});

test('deleting a day hides it but keeps a marker for future sync', async () => {
  await store.saveEntry('2026-12-26', { mood: 4 });
  await store.deleteEntry('2026-12-26');
  assert.deepEqual(await store.getAll(), {});
  const raw = JSON.parse(ls.getItem(KEY));
  assert.equal(raw.entries['2026-12-26'].deleted, true);
});

test('corrupted saved data starts fresh instead of crashing', async () => {
  ls.setItem(KEY, '{not json');
  const s = await freshStorageModule();
  assert.deepEqual(await s.getAll(), {});
});

test('a failed save throws a readable error and keeps the previous data', async () => {
  await store.saveEntry('2026-12-25', { mood: 5 });
  ls.failWrites = true;
  await assert.rejects(store.saveEntry('2026-12-26', { mood: 1 }), /Could not save/);
  assert.deepEqual(await store.getAll(), { '2026-12-25': { mood: 5 } });
});

test('export wraps entries with an app tag', async () => {
  await store.saveEntry('2026-12-26', { mood: 4 });
  const backup = await store.exportData();
  assert.equal(backup.app, 'nano-habits');
  assert.equal(backup.version, 1);
  assert.ok(backup.entries['2026-12-26'].updatedAt > 0);
});

test('export then import restores everything into an empty browser', async () => {
  await store.saveEntry('2026-12-25', { mood: 5 });
  await store.saveEntry('2026-12-26', { water: false });
  const backup = JSON.parse(JSON.stringify(await store.exportData()));

  installMemoryStorage();
  const other = await freshStorageModule();
  assert.equal(await other.importData(backup), 2);
  assert.deepEqual(await other.getAll(), await store.getAll());
  assert.equal(await other.importData(backup), 0, 're-importing the same backup changes nothing');
});

test('import keeps whichever edit of a day is newer', async () => {
  await store.saveEntry('2026-12-26', { mood: 2 });
  const localTime = JSON.parse(ls.getItem(KEY)).entries['2026-12-26'].updatedAt;

  const older = { app: 'nano-habits', entries: { '2026-12-26': { answers: { mood: 5 }, updatedAt: localTime - 1000 } } };
  assert.equal(await store.importData(older), 0);
  assert.equal((await store.getAll())['2026-12-26'].mood, 2);

  const newer = { app: 'nano-habits', entries: { '2026-12-26': { answers: { mood: 5 }, updatedAt: localTime + 1000 } } };
  assert.equal(await store.importData(newer), 1);
  assert.equal((await store.getAll())['2026-12-26'].mood, 5);
});

test('a newer delete in a backup removes the day', async () => {
  await store.saveEntry('2026-12-26', { mood: 2 });
  const backup = { app: 'nano-habits', entries: { '2026-12-26': { deleted: true, updatedAt: Date.now() + 1000 } } };
  await store.importData(backup);
  assert.deepEqual(await store.getAll(), {});
});

test('import rejects files that are not Nano Habits backups', async () => {
  await assert.rejects(store.importData({ hello: 'world' }), /isn't a Nano Habits backup/);
  await assert.rejects(store.importData(null), /isn't a Nano Habits backup/);
});

test('import skips malformed dates and entries', async () => {
  const backup = {
    app: 'nano-habits',
    entries: {
      'not-a-date': { answers: { mood: 3 }, updatedAt: 1 },
      '2026-12-20': 'garbage',
      '2026-12-21': { answers: { mood: 3 }, updatedAt: 1 },
    },
  };
  assert.equal(await store.importData(backup), 1);
  assert.deepEqual(Object.keys(await store.getAll()), ['2026-12-21']);
});

test('preferences are stored separately and merge', () => {
  store.setPrefs({ lens: 'sleep' });
  store.setPrefs({ other: 1 });
  assert.deepEqual(store.getPrefs(), { lens: 'sleep', other: 1 });
});
