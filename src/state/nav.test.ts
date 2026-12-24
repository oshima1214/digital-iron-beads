import { createProject } from '@/core/file/project';
import { createSheet, idx } from '@/core/sheet/sheet';
import { createMemoryRepo } from '@/platform/memoryRepo';

import { createNavStore } from './nav';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

/** 58×58：プレート0 に 3色（3×5, 8×3, 2×1）、プレート1 は空、プレート2 に 1色。 */
async function setup(nav?: { plateIndex: number; colorIndex: number }) {
  const repo = createMemoryRepo();
  const sheet = createSheet(58, 58);
  for (let x = 0; x < 5; x++) sheet.cells[idx(sheet, x, 0)] = 3;
  for (let x = 0; x < 3; x++) sheet.cells[idx(sheet, x, 1)] = 8;
  sheet.cells[idx(sheet, 0, 2)] = 2;
  sheet.cells[idx(sheet, 0, 30)] = 5; // プレート2（左下）
  const p = createProject('作品', sheet, new Date('2026-11-10T00:00:00Z'));
  if (nav) p.nav = nav;
  await repo.save(p);
  const store = createNavStore(repo, () => new Date('2026-11-11T00:00:00Z'));
  await store.getState().open(p.id);
  return { repo, store, id: p.id };
}

test('order is by count desc and next/prev/jump/done work', async () => {
  const { store } = await setup();
  const st = () => store.getState();
  expect(st().plates).toHaveLength(4);
  expect(st().order.map((o) => o.index)).toEqual([3, 8, 2]);
  st().next();
  expect(st().colorIndex).toBe(1);
  st().jump(2);
  expect(st().colorIndex).toBe(2);
  st().next();
  expect(st().done).toBe(true);
  st().prev();
  expect([st().done, st().colorIndex]).toEqual([false, 2]);
  st().prev();
  st().prev();
  st().prev();
  expect(st().colorIndex).toBe(0);
});

test('setPlate resets color and done', async () => {
  const { store } = await setup();
  store.getState().next();
  store.getState().setPlate(2);
  expect([store.getState().plateIndex, store.getState().colorIndex, store.getState().done]).toEqual([2, 0, false]);
  expect(store.getState().order.map((o) => o.index)).toEqual([5]);
});

test('empty plate has no colours and does not crash on next/prev', async () => {
  const { store } = await setup();
  store.getState().setPlate(1);
  expect(store.getState().order).toEqual([]);
  store.getState().next();
  store.getState().prev();
  expect(store.getState().done).toBe(false);
});

test('saves nav position (autosave)', async () => {
  const { repo, store, id } = await setup();
  store.getState().setPlate(2);
  await jest.advanceTimersByTimeAsync(500);
  expect((await repo.load(id)).nav).toEqual({ plateIndex: 2, colorIndex: 0 });
});

test('open restores saved position', async () => {
  const { store } = await setup({ plateIndex: 0, colorIndex: 1 });
  expect([store.getState().plateIndex, store.getState().colorIndex]).toEqual([0, 1]);
});

test('clamps saved position', async () => {
  const { store } = await setup({ plateIndex: 9, colorIndex: 99 });
  expect([store.getState().plateIndex, store.getState().colorIndex]).toEqual([3, 0]);
  const two = await setup({ plateIndex: 0, colorIndex: 99 });
  expect(two.store.getState().colorIndex).toBe(2);
});

test('close flushes and clears', async () => {
  const { repo, store, id } = await setup();
  store.getState().next();
  await store.getState().close();
  expect((await repo.load(id)).nav).toEqual({ plateIndex: 0, colorIndex: 1 });
  expect(store.getState().project).toBeNull();
});

test('nav saves only the progress and keep sheet edits made elsewhere', async () => {
  const { repo, store, id } = await setup();
  const disk = await repo.load(id);
  disk.sheet.cells[idx(disk.sheet, 10, 10)] = 9; // 編集画面で塗った
  await repo.save(disk);
  store.getState().next();
  await store.getState().flush();
  const saved = await repo.load(id);
  expect(saved.sheet.cells[idx(saved.sheet, 10, 10)]).toBe(9);
  expect(saved.nav).toEqual({ plateIndex: 0, colorIndex: 1 });
});

/**
 * 半分ずつの表示（iPad mini）。29×29 で、見えるのは 20 行。
 * 上半分 = 0〜19 行、下半分 = 20〜28 行（9〜19 行は下半分でも見えるが、上半分で置き終わっている）。
 * 色3：上 2・下 5、色8：上 4、色2：下 1
 */
async function setupHalf(nav?: Parameters<typeof setup>[0] & { half?: 0 | 1; color?: number }, rows: number | null = 20) {
  const repo = createMemoryRepo();
  const sheet = createSheet(29, 29);
  for (let x = 0; x < 2; x++) sheet.cells[idx(sheet, x, 15)] = 3;
  for (let x = 0; x < 4; x++) sheet.cells[idx(sheet, x, 19)] = 8;
  for (let x = 0; x < 5; x++) sheet.cells[idx(sheet, x, 20)] = 3;
  sheet.cells[idx(sheet, 0, 28)] = 2;
  const p = createProject('作品', sheet, new Date('2026-11-10T00:00:00Z'));
  if (nav) p.nav = nav;
  await repo.save(p);
  const store = createNavStore(repo, () => new Date('2026-11-11T00:00:00Z'));
  await store.getState().open(p.id);
  store.getState().setRows(rows);
  return { repo, store, id: p.id };
}

test('half: colors are ordered and counted within the visible half, overlap belongs to the top', async () => {
  const { store } = await setupHalf();
  const st = () => store.getState();
  expect([st().half, st().order]).toEqual([0, [{ index: 8, count: 4 }, { index: 3, count: 2 }]]);
  st().next();
  st().next();
  expect([st().done, st().hasNextHalf]).toEqual([true, true]);
  st().nextHalf();
  expect([st().half, st().colorIndex, st().done, st().hasNextHalf]).toEqual([1, 0, false, false]);
  expect(st().order).toEqual([{ index: 3, count: 5 }, { index: 2, count: 1 }]);
  st().prev(); // 下半分の最初から戻ると、上半分の完成
  expect([st().half, st().done, st().colorIndex]).toEqual([0, true, 1]);
});

test('half: peeking at the other half keeps the color when it is there', async () => {
  const { store } = await setupHalf();
  const st = () => store.getState();
  st().next(); // 色3
  st().setHalf(1);
  expect([st().half, st().order[st().colorIndex].index]).toEqual([1, 3]);
  st().next(); // 色2（上半分にはない）
  st().setHalf(0);
  expect([st().half, st().colorIndex]).toEqual([0, 0]);
});

test('half: the position is saved with the half, and restored', async () => {
  const { repo, store, id } = await setupHalf();
  store.getState().setHalf(1);
  store.getState().jump(1);
  await store.getState().flush();
  const nav = (await repo.load(id)).nav;
  expect(nav).toEqual({ plateIndex: 0, colorIndex: 1, half: 1, color: 2 });
  const again = await setupHalf(nav);
  expect([again.store.getState().half, again.store.getState().colorIndex]).toEqual([1, 1]);
  // 見える行の数が少し変わっても、同じ場所のまま
  again.store.getState().setRows(19);
  expect([again.store.getState().half, again.store.getState().order[again.store.getState().colorIndex].index]).toEqual([1, 2]);
  // プレート全体が見える端末で開くと、同じ色から続ける
  const full = await setupHalf(nav, null);
  expect([full.store.getState().half, full.store.getState().order.map((o) => o.index), full.store.getState().colorIndex]).toEqual([0, [3, 8, 2], 2]);
});

test('half: a position saved on a full-plate device continues with the same color', async () => {
  const { store } = await setupHalf({ plateIndex: 0, colorIndex: 1 }); // 全体の2番目 = 色8
  expect(store.getState().order[store.getState().colorIndex].index).toBe(8);
});

test('half: an empty bottom half is skipped; switching plates starts from the top', async () => {
  const { store } = await setup();
  const st = () => store.getState();
  st().setRows(20);
  expect(st().hasNextHalf).toBe(false); // プレート0 は上のほうだけ
  st().setHalf(1);
  expect(st().order).toEqual([]);
  st().setPlate(2);
  expect([st().half, st().order.map((o) => o.index)]).toEqual([0, [5]]);
});

// 編集からナビに戻ると、画面が大きさを知らせたあとに読み直しが終わることがある
test('half: reopening the same work keeps the half view', async () => {
  const { store, id } = await setupHalf();
  store.getState().setHalf(1);
  await store.getState().flush();
  await store.getState().open(id);
  expect([store.getState().rows, store.getState().half, store.getState().order.map((o) => o.index)]).toEqual([20, 1, [3, 2]]);
  await store.getState().close();
  expect(store.getState().rows).toBeNull();
});
