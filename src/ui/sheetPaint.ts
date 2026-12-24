import { type SkCanvas, Skia } from '@shopify/react-native-skia';

import { beadByIndex, CLEAR } from '@/core/palette/perler';
import type { RgbaImage } from '@/core/convert/types';
import { PLATE, type Sheet } from '@/core/sheet/sheet';

export const SHEET_COLORS = {
  background: '#FFFFFF',
  dot: '#C7C7CC',
  whiteRing: '#C7C7CC',
  grid: '#E5E5EA',
  plate: '#AEAEB2',
  /** とうめいのビーズの内側の丸 */
  clearRing: '#6B6B70',
} as const;

const hex = (rgb: readonly number[]) => `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;

export interface PaintOptions {
  /** 左右反転（表示だけ） */
  mirror?: boolean;
  /** bead = 通常、melted = 完成イメージ（アイロン後） */
  style?: 'bead' | 'melted';
  /** 制作ナビ：この色だけを実際の色で大きく、ほかのビーズは薄いグレーの小さな丸で描く */
  focus?: number;
  /** 制作ナビ（半分表示の下半分）：上から この行数は置き終わっているので、focus の色でも薄いグレーにする */
  doneRows?: number;
}

/** ビーズの丸の直径（マスに対する割合）。実物は直径 4.77mm、マスは 5mm */
const BEAD_RATIO = 0.95;

export const NAV_OTHER = '#BDBDC2';

/** 仕様書 §6.4 のシート描画。cell はマスの大きさ（px）。 */
export function paintSheet(canvas: SkCanvas, sheet: Sheet, cell: number, opts: PaintOptions = {}): void {
  if (opts.style === 'melted') {
    paintMelted(canvas, sheet, cell, !!opts.mirror);
    return;
  }
  const mx = (x: number) => (opts.mirror ? sheet.width - 1 - x : x);
  const W = sheet.width * cell;
  const H = sheet.height * cell;
  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  fill.setColor(Skia.Color(SHEET_COLORS.background));
  canvas.drawRect(Skia.XYWHRect(0, 0, W, H), fill);

  const ring = Skia.Paint();
  ring.setAntiAlias(true);
  ring.setStyle(1); // Stroke
  ring.setStrokeWidth(1);
  ring.setColor(Skia.Color(SHEET_COLORS.whiteRing));

  const colorCache = new Map<number, ReturnType<typeof Skia.Color>>();
  const colorOf = (v: number) => {
    let c = colorCache.get(v);
    if (!c) {
      c = Skia.Color(v === 0 ? SHEET_COLORS.dot : hex(beadByIndex(v).rgb));
      colorCache.set(v, c);
    }
    return c;
  };

  // とうめい：内側に白い丸を描いて、白や灰色のビーズと見分ける
  const drawClear = (cx: number, cy: number) => {
    fill.setColor(Skia.Color('#FFFFFF'));
    canvas.drawCircle(cx, cy, r * 0.5, fill);
    canvas.drawCircle(cx, cy, r * 0.5, clearRing);
  };
  const clearRing = Skia.Paint();
  clearRing.setAntiAlias(true);
  clearRing.setStyle(1);
  clearRing.setStrokeWidth(Math.max(0.5, cell * 0.06));
  clearRing.setColor(Skia.Color(SHEET_COLORS.clearRing));

  const r = (cell * BEAD_RATIO) / 2;
  const dot = (cell * 0.14) / 2;
  for (let y = 0; y < sheet.height; y++) {
    for (let x = 0; x < sheet.width; x++) {
      const v = sheet.cells[y * sheet.width + x];
      const cx = (mx(x) + 0.5) * cell;
      const cy = (y + 0.5) * cell;
      if (opts.focus !== undefined && v !== 0 && (v !== opts.focus || y < (opts.doneRows ?? 0))) {
        fill.setColor(Skia.Color(NAV_OTHER));
        canvas.drawCircle(cx, cy, r * 0.5, fill);
        continue;
      }
      fill.setColor(colorOf(v));
      if (v === 0) {
        canvas.drawCircle(cx, cy, Math.max(0.5, dot), fill);
      } else {
        canvas.drawCircle(cx, cy, r, fill);
        if (v === 1) canvas.drawCircle(cx, cy, r - 0.5, ring);
        if (v === CLEAR) drawClear(cx, cy);
      }
    }
  }

  if (cell >= 4) {
    const grid = Skia.Paint();
    grid.setStyle(1);
    grid.setStrokeWidth(0.5);
    grid.setColor(Skia.Color(SHEET_COLORS.grid));
    for (let i = 0; i <= sheet.width; i++) canvas.drawLine(i * cell, 0, i * cell, H, grid);
    for (let i = 0; i <= sheet.height; i++) canvas.drawLine(0, i * cell, W, i * cell, grid);
  }
  const plate = Skia.Paint();
  plate.setStyle(1);
  plate.setStrokeWidth(1.5);
  plate.setColor(Skia.Color(SHEET_COLORS.plate));
  // 29 で割り切れない大きさでは、左右反転したときに区切りの位置も反転する
  for (let i = PLATE; i < sheet.width; i += PLATE) {
    const x = (opts.mirror ? sheet.width - i : i) * cell;
    canvas.drawLine(x, 0, x, H, plate);
  }
  for (let i = PLATE; i < sheet.height; i += PLATE) canvas.drawLine(0, i * cell, W, i * cell, plate);
}

/** 完成イメージ：ビーズが溶けてつながった見た目。角の丸い四角形と中央の穴。グリッドなし。 */
function paintMelted(canvas: SkCanvas, sheet: Sheet, cell: number, mirror: boolean): void {
  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  fill.setColor(Skia.Color(SHEET_COLORS.background));
  canvas.drawRect(Skia.XYWHRect(0, 0, sheet.width * cell, sheet.height * cell), fill);
  const hole = Skia.Paint();
  hole.setAntiAlias(true);
  hole.setColor(Skia.Color('rgba(0,0,0,0.18)'));
  const radius = cell * 0.25;
  for (let y = 0; y < sheet.height; y++) {
    for (let x = 0; x < sheet.width; x++) {
      const v = sheet.cells[y * sheet.width + x];
      if (v === 0) continue;
      const dx = mirror ? sheet.width - 1 - x : x;
      fill.setColor(Skia.Color(hex(beadByIndex(v).rgb)));
      canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(dx * cell, y * cell, cell, cell), radius, radius), fill);
      canvas.drawCircle((dx + 0.5) * cell, (y + 0.5) * cell, cell * 0.09, hole);
    }
  }
}

/** 1マス1ピクセルの RGBA（サムネイル用）。背景は白。 */
export function sheetPixels(sheet: Sheet): Uint8Array {
  const out = new Uint8Array(sheet.width * sheet.height * 4);
  for (let i = 0; i < sheet.cells.length; i++) {
    const v = sheet.cells[i];
    const rgb = v === 0 ? [255, 255, 255] : beadByIndex(v).rgb;
    out.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
  }
  return out;
}

/**
 * 「元の色」のプレビュー：ビーズの色に変える前の色で、ビーズと同じ丸を描く。
 * image は 1ピクセル = 1マス。透明のマスは背景（小さな点）。
 */
export function paintOriginal(canvas: SkCanvas, image: RgbaImage, cell: number): void {
  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  fill.setColor(Skia.Color(SHEET_COLORS.background));
  canvas.drawRect(Skia.XYWHRect(0, 0, image.width * cell, image.height * cell), fill);
  const ring = Skia.Paint();
  ring.setAntiAlias(true);
  ring.setStyle(1);
  ring.setStrokeWidth(1);
  ring.setColor(Skia.Color(SHEET_COLORS.whiteRing));
  const r = (cell * BEAD_RATIO) / 2;
  const dot = Math.max(0.5, (cell * 0.14) / 2);
  const d = image.data;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const o = (y * image.width + x) * 4;
      const cx = (x + 0.5) * cell;
      const cy = (y + 0.5) * cell;
      if (d[o + 3] === 0) {
        fill.setColor(Skia.Color(SHEET_COLORS.dot));
        canvas.drawCircle(cx, cy, dot, fill);
        continue;
      }
      fill.setColor(Skia.Color(`rgb(${d[o]},${d[o + 1]},${d[o + 2]})`));
      canvas.drawCircle(cx, cy, r, fill);
      // 白に近い色は、白いビーズと同じように縁を描く
      if (d[o] > 235 && d[o + 1] > 235 && d[o + 2] > 235) canvas.drawCircle(cx, cy, r - 0.5, ring);
    }
  }
}
