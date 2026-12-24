import { plateCellsOf, S_PLATE } from './sheet/size';

/** 実寸表示の計算（仕様書 §6.3）。1マス = 5mm。L プレート = 29マス = 145mm、S プレート = 14マス = 70mm。 */
export const CELL_MM = 5;
export const PLATE_CELLS = 29;
export const MIN_HALF_ROWS = 15;

const MINI_IDS = new Set(['iPad5,1', 'iPad5,2', 'iPad11,1', 'iPad11,2', 'iPad14,1', 'iPad14,2', 'iPad16,1', 'iPad16,2']);

/**
 * 機種ごとのポイント密度（pt/inch）。iPad mini は 163、そのほかの iPad は 132、Web（自動テスト用）は CSS の 96。
 * known=false は推測した値（初めての実寸表示で微調整画面へ誘導する）。
 */
export function ptPerInchFor(modelId: string | null, modelName: string | null, isWeb: boolean): { ptPerInch: number; known: boolean } {
  if (isWeb) return { ptPerInch: 96, known: true };
  const nameSaysMini = !!modelName && /mini/i.test(modelName);
  if (modelId && MINI_IDS.has(modelId)) return { ptPerInch: 163, known: true };
  if (modelId?.startsWith('iPad') && !nameSaysMini) return { ptPerInch: 132, known: true };
  return { ptPerInch: nameSaysMini ? 163 : 132, known: false };
}

/** 1マスのポイント数 = 5mm ÷ 25.4 × ptPerInch × 補正係数 */
export function cellPt(ptPerInch: number, factor: number): number {
  return (CELL_MM / 25.4) * ptPerInch * factor;
}

/** 1プレートが箱に収まるか。幅が収まり 15 行以上入るなら half（rows = 入る行数）。 */
export function fitPlate(cell: number, boxW: number, boxH: number, cells = PLATE_CELLS): { fits: 'full' | 'half' | 'none'; rows: number } {
  const size = cell * cells;
  if (size <= boxW && size <= boxH) return { fits: 'full', rows: cells };
  const rows = Math.min(cells, Math.floor(boxH / cell));
  if (size <= boxW && rows >= MIN_HALF_ROWS) return { fits: 'half', rows };
  return { fits: 'none', rows: 0 };
}

/** 半分表示の行の範囲 [開始, 終了)。上半分は 0..rows、下半分は 29-rows..29。 */
export function halfRows(part: 0 | 1, rows: number): [number, number] {
  return part === 0 ? [0, rows] : [PLATE_CELLS - rows, PLATE_CELLS];
}

/** 半分表示で、その半分が受け持つ行 [開始, 終了)。両方に見える行は上半分だけに含める（下半分では置き終わっている）。 */
export function ownRows(part: 0 | 1, rows: number): [number, number] {
  return part === 0 ? [0, rows] : [rows, PLATE_CELLS];
}

/**
 * iPad の画面配置。縦向きは 'stacked'（パネルが上）。横向きは、横にパネル（panelW）を置いてもプレートの幅が入るなら 'side'、
 * 入らなければ 'compact'（上に1行の薄いパネル。iPad mini の横向きなど）。
 */
export function chooseStageLayout(o: { winW: number; winH: number; cell: number; panelW: number; padding?: number; gap?: number; cells?: number }): 'side' | 'stacked' | 'compact' {
  if (o.winW <= o.winH) return 'stacked';
  const stageW = o.winW - (o.padding ?? 24) - (o.gap ?? 12) - o.panelW;
  return o.cell * (o.cells ?? PLATE_CELLS) <= stageW ? 'side' : 'compact';
}

const PHONE_163 = new Set(['iPhone12,8', 'iPhone14,6', 'iPhone11,8', 'iPhone12,1']); // SE 第2・3世代、XR、11（326ppi @2x）
const PHONE_MINI = new Set(['iPhone13,1', 'iPhone14,4']); // 12 mini / 13 mini
/** mini は 375pt の画面を、横 1080px・476ppi（約57.6mm）に縮めて映す */
const MINI_PT_PER_INCH = 375 / (1080 / 476);

/** 機種ごとの本来の画面の幅（縦向き・pt）。設定の「画面表示の拡大」がオンだと、これより狭くなる */
const PHONE_NATIVE_WIDTH: Record<string, number> = {
  'iPhone11,8': 414, 'iPhone12,1': 414, 'iPhone12,3': 375, 'iPhone12,5': 414, 'iPhone12,8': 375, 'iPhone14,6': 375,
  'iPhone13,1': 375, 'iPhone14,4': 375,
  'iPhone13,2': 390, 'iPhone13,3': 390, 'iPhone13,4': 428,
  'iPhone14,5': 390, 'iPhone14,2': 390, 'iPhone14,3': 428,
  'iPhone14,7': 390, 'iPhone14,8': 428, 'iPhone15,2': 393, 'iPhone15,3': 430,
  'iPhone15,4': 393, 'iPhone15,5': 430, 'iPhone16,1': 393, 'iPhone16,2': 430,
  'iPhone17,3': 393, 'iPhone17,4': 430, 'iPhone17,1': 402, 'iPhone17,2': 440, 'iPhone17,5': 390,
  'iPhone18,3': 402, 'iPhone18,1': 402, 'iPhone18,2': 440, 'iPhone18,4': 420,
};

/**
 * iPhone のポイント密度（pt/inch）。表にない機種は、いまの多くの iPhone と同じ 460ppi @3x とする。
 * screenWidthPt（今の画面の短い辺）が本来の幅より狭いとき（画面表示の拡大）は、その比だけ pt を細かくする。
 */
export function phonePtPerInch(modelId: string | null, screenWidthPt?: number): number {
  const base = modelId && PHONE_163.has(modelId) ? 163 : modelId && PHONE_MINI.has(modelId) ? MINI_PT_PER_INCH : 460 / 3;
  const native = modelId ? PHONE_NATIVE_WIDTH[modelId] : undefined;
  return native && screenWidthPt && screenWidthPt > 0 ? base * (native / screenWidthPt) : base;
}

/** 端のマスは、丸のまわり（両側合わせてマスの 5%）が画面からはみ出しても、丸は切れない。その分までは入るとみなす */
const EDGE_SLACK = 0.05;

/**
 * iPhone の実寸表示（ほかの値から決まる。保存しない）。
 * off = 対象外（iPhone でない・まだ大きさが測れていない）、exact = 実寸で描く、
 * too-small = 画面に入らない（注意書きを出す。S プレートより大きい作品も同じ）
 */
export type PhonePhysical = 'off' | 'exact' | 'too-small';

export function phonePhysical(o: { phoneCell: number | null; sheetW: number; sheetH: number; boxW: number; boxH: number }): PhonePhysical {
  if (!o.phoneCell || o.boxW <= 0 || o.boxH <= 0) return 'off';
  if (o.sheetW > S_PLATE || o.sheetH > S_PLATE) return 'too-small';
  const slack = o.phoneCell * EDGE_SLACK;
  return o.phoneCell * o.sheetW - slack <= o.boxW && o.phoneCell * o.sheetH - slack <= o.boxH ? 'exact' : 'too-small';
}

/** この iPhone の画面に実寸で入る、いちばん大きい作品サイズ（S プレートの 14 まで）。 */
export function phoneMaxCells(phoneCell: number, shortSide: number): number {
  return Math.min(S_PLATE, Math.floor(shortSide / phoneCell + EDGE_SLACK));
}

/** iPhone で実寸表示できないときの注意書き。幅は入るのに高さが足りないとき（横向き）は、縦向きをすすめる。 */
export function phoneNotice(size: number, maxCells: number): string {
  return size <= maxCells ? '縦向きにすると、実寸で表示できます' : `実寸では表示できません（この iPhone は作品サイズ ${maxCells} まで）`;
}

/** 端末の画面。cell は実寸の1マス（pt）。other = 実寸表示をしない端末（Web） */
export interface ScreenInfo {
  kind: 'pad' | 'phone' | 'other';
  cell: number;
  /** 画面の短い辺・長い辺（pt） */
  short: number;
  long: number;
}

/** iPad の画面の左右の余白（12pt ずつ） */
const PAD_PADDING = 24;

/**
 * その作品サイズを、プレートを画面に置いて作れるか。
 * whole = そのまま、plates = プレート1枚ずつ、half = 上半分と下半分に分けて（iPad mini の L プレート）、none = 置けない。
 * 実寸表示をしない端末は null。
 */
export type ScreenFit = 'whole' | 'plates' | 'half' | 'none';

export function screenFit(size: number, s: ScreenInfo): ScreenFit | null {
  if (s.kind === 'other') return null;
  if (s.kind === 'phone') return size <= phoneMaxCells(s.cell, s.short) ? 'whole' : 'none';
  const plate = plateCellsOf(size) * s.cell;
  if (plate <= s.short - PAD_PADDING) return size > PLATE_CELLS ? 'plates' : 'whole';
  return plate <= s.long - PAD_PADDING ? 'half' : 'none';
}

/** 最初に選んでおく作品サイズ。iPad は 29、iPad mini は 14。iPhone は写真が 29、文字は画面に置ける最大。 */
export function defaultSize(from: 'photo' | 'text', s: ScreenInfo): number {
  if (s.kind === 'pad') return PLATE_CELLS * s.cell <= s.short ? PLATE_CELLS : S_PLATE;
  if (s.kind === 'phone' && from === 'text') return phoneMaxCells(s.cell, s.short);
  return PLATE_CELLS;
}

/** 設定画面の左右の余白（画面 16pt ＋ 枠 12pt、両側） */
const SETTINGS_PADDING = 56;

/** 実寸の調整で、プレートの端の1列に合わせる点の数。iPad は L プレートの 29、入らない iPad mini などは S プレートの 14、iPhone は画面に入る数。 */
export function calibrationDots(s: ScreenInfo): number {
  if (s.kind === 'other') return 0;
  if (s.kind === 'phone') return phoneMaxCells(s.cell, s.short);
  return PLATE_CELLS * s.cell <= s.short - SETTINGS_PADDING ? PLATE_CELLS : S_PLATE;
}
