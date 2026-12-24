import { PLATE, type SheetSize } from './sheet';

/** 作品サイズ（正方形の1辺のマス数）の範囲。上限は L プレート 4×4 枚 */
export const MIN_SIZE = 2;
export const MAX_SIZE = 116;
/** S プレートの1辺のピンの数（約7cm。連結しない） */
export const S_PLATE = 14;
/** すぐ選べる作品サイズ：S プレート1枚、L プレート 1・4・16枚。ほかは「自由」で決める */
export const SIZE_PRESETS: readonly SheetSize[] = [14, 29, 58, 116];

export function isSheetSize(v: unknown): v is SheetSize {
  return typeof v === 'number' && Number.isInteger(v) && v >= MIN_SIZE && v <= MAX_SIZE;
}

/** 入力した文字を作品サイズにする（全角の数字も読む）。範囲の外・整数でないときは null。 */
export function parseSize(text: string): SheetSize | null {
  const t = text.trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return isSheetSize(n) ? n : null;
}

/** 使うプレートの1辺のピンの数。14 以下は S、15 以上は L（ピンの間隔はどちらも 5mm なので、保存しないで作品サイズから決める）。 */
export function plateCellsOf(size: number): number {
  return size <= S_PLATE ? S_PLATE : PLATE;
}

/** 必要なプレート */
export function plateNeed(size: number): { plate: 'S' | 'L'; count: number } {
  if (size <= S_PLATE) return { plate: 'S', count: 1 };
  const n = Math.ceil(size / PLATE);
  return { plate: 'L', count: n * n };
}
