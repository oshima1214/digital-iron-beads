import { createStore, useStore } from 'zustand';

import type { Project } from '@/core/file/project';
import { ownRows } from '@/core/physical';
import { type BeadCount, countBeads } from '@/core/sheet/counts';
import { type Plate, platesOf } from '@/core/sheet/plates';
import { createAutosaver } from '@/core/util/autosave';
import type { ProjectRepo } from '@/platform/projectRepo.types';

export interface NavState {
  project: Project | null;
  error: 'open-failed' | null;
  plates: Plate[];
  plateIndex: number;
  /** 今のプレート（半分表示なら、その半分）の色（多い順） */
  order: BeadCount[];
  colorIndex: number;
  /** 今のプレート（半分）の最後の色まで終わった */
  done: boolean;
  mirror: boolean;
  /** iPad mini の半分表示：0 = 上半分、1 = 下半分 */
  half: 0 | 1;
  /** 半分表示で見える行の数。null = プレート全体が見える */
  rows: number | null;
  /** 半分表示の上半分を見ていて、下半分にもビーズがある */
  hasNextHalf: boolean;
  open(id: string): Promise<void>;
  next(): void;
  prev(): void;
  jump(i: number): void;
  setPlate(i: number): void;
  toggleMirror(): void;
  /** 画面に見える行の数が決まった・変わった（null = プレート全体） */
  setRows(rows: number | null): void;
  /** 上半分・下半分を切り替える（同じ色があれば、その色のまま） */
  setHalf(h: 0 | 1): void;
  /** 下半分の最初の色へ進む */
  nextHalf(): void;
  flush(): Promise<void>;
  close(): Promise<void>;
}

const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));

export function createNavStore(repo: ProjectRepo, now: () => Date = () => new Date(), autosaveMs = 500) {
  // ナビの保存は進み具合（nav）だけを書き込む。シートは保存済みのものを使う（編集画面の変更を上書きしないように）
  const saver = createAutosaver<Project>(async (p) => {
    const disk = await repo.load(p.id);
    await repo.save({ ...disk, nav: p.nav, updatedAt: p.updatedAt });
  }, autosaveMs);

  return createStore<NavState>()((set, get) => {
    /** そのプレート（半分表示なら、その半分）の色の順番 */
    const orderOf = (p: Project, plate: Plate, half: 0 | 1, rows: number | null) => countBeads(p.sheet, plate, rows === null ? undefined : ownRows(half, rows));

    /** 上半分を見ていて、下半分にもビーズがあるか */
    const hasNextHalf = (p: Project, plate: Plate, half: 0 | 1, rows: number | null) => rows !== null && half === 0 && orderOf(p, plate, 1, rows).length > 0;

    /** 位置を変えて、進み具合を自動保存に予約する。colorIndex は、色の順番から決める関数でもよい。 */
    const go = (plateIndex: number, half: 0 | 1, colorIndex: number | ((order: BeadCount[]) => number), done = false) => {
      const { project: p, plates, rows } = get();
      if (!p) return;
      const order = orderOf(p, plates[plateIndex], half, rows);
      const ci = clamp(typeof colorIndex === 'number' ? colorIndex : colorIndex(order), Math.max(0, order.length - 1));
      const nav = { plateIndex, colorIndex: ci, ...(rows === null ? {} : { half, color: order[ci]?.index }) };
      const next = { ...p, nav, updatedAt: now().toISOString() };
      set({ project: next, plateIndex, half, order, colorIndex: ci, done, hasNextHalf: hasNextHalf(p, plates[plateIndex], half, rows) });
      saver.schedule(next);
    };

    /** 保存してある進み具合から、今の見え方（プレート全体か半分か）での位置を求める。見え方が変わっても同じ色から続ける。 */
    const place = (p: Project, plates: Plate[], rows: number | null) => {
      const plateIndex = clamp(p.nav?.plateIndex ?? 0, plates.length - 1);
      const plate = plates[plateIndex];
      const saved = p.nav?.colorIndex ?? 0;
      const half = rows === null ? 0 : (p.nav?.half ?? 0);
      const order = orderOf(p, plate, half, rows);
      const color = p.nav?.half === undefined ? orderOf(p, plate, 0, null)[saved]?.index : p.nav.color;
      const same = order.findIndex((o) => o.index === color);
      const colorIndex = same >= 0 ? same : clamp(saved, Math.max(0, order.length - 1));
      return { plateIndex, half, order, colorIndex, hasNextHalf: hasNextHalf(p, plate, half, rows) };
    };

    return {
      project: null,
      error: null,
      plates: [],
      plateIndex: 0,
      order: [],
      colorIndex: 0,
      done: false,
      mirror: false,
      half: 0,
      rows: null,
      hasNextHalf: false,

      async open(id) {
        await saver.flush();
        try {
          const p = await repo.load(id);
          const plates = platesOf(p.sheet);
          // 見える行の数は、画面が大きさを測ってから setRows で知らせる。読み直しのときは、もう知らせてある値を使う
          set({ project: p, error: null, plates, done: false, ...place(p, plates, get().rows) });
        } catch (e) {
          console.warn('could not open project for nav', e);
          set({ project: null, error: 'open-failed' });
        }
      },
      next() {
        const { order, colorIndex, plateIndex, half, done } = get();
        if (order.length === 0 || done) return;
        if (colorIndex >= order.length - 1) set({ done: true });
        else go(plateIndex, half, colorIndex + 1);
      },
      prev() {
        const { colorIndex, plateIndex, half, done } = get();
        if (done) set({ done: false });
        else if (colorIndex > 0) go(plateIndex, half, colorIndex - 1);
        // 下半分の最初から戻ると、上半分の完成
        else if (half === 1) go(plateIndex, 0, (o) => o.length - 1, true);
      },
      jump(i) {
        go(get().plateIndex, get().half, i);
      },
      setPlate(i) {
        go(clamp(i, get().plates.length - 1), 0, 0);
      },
      toggleMirror() {
        set({ mirror: !get().mirror });
      },
      setHalf(h) {
        const { order, colorIndex, plateIndex, half } = get();
        if (h === half) return;
        const color = order[colorIndex]?.index;
        go(plateIndex, h, (o) => o.findIndex((x) => x.index === color));
      },
      setRows(rows) {
        const { project, plates } = get();
        if (!project || rows === get().rows) return;
        set({ rows, done: false, ...place(project, plates, rows) });
      },
      nextHalf() {
        if (get().hasNextHalf) go(get().plateIndex, 1, 0);
      },
      flush: () => saver.flush(),
      async close() {
        await saver.flush();
        set({ project: null, error: null, plates: [], order: [], done: false, rows: null, hasNextHalf: false });
      },
    };
  });
}

let shared: ReturnType<typeof createNavStore> | null = null;

export function navStore() {
  if (!shared) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { projectRepo } = require('@/platform/projectRepo') as typeof import('@/platform/projectRepo');
    shared = createNavStore(projectRepo);
  }
  return shared;
}

export function useNav<T>(selector: (s: NavState) => T): T {
  return useStore(navStore(), selector);
}
