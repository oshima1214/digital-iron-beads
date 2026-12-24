import type { ConvertSettings } from '../convert/types';
import { PALETTE, setOfBeads } from '../palette/perler';
import type { CropRect } from '../image/adjust';
import { createSheet, type Sheet } from '../sheet/sheet';
import { isSheetSize } from '../sheet/size';
import { base64ToBytes, bytesToBase64 } from './base64';

export const FORMAT_VERSION = 1;

export interface ProjectSource {
  /** 作品フォルダ内のファイル名（例 "source.png"） */
  image: string;
  crop?: CropRect;
  brightness: number;
  contrast: number;
  convert: ConvertSettings;
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** setup = ③ ビーズ化設定の途中、edit = シート作成済み */
  stage: 'setup' | 'edit';
  sheet: Sheet;
  source?: ProjectSource;
  /** ナビの進み具合。half と color（ビーズの番号）は、iPad mini でプレートを半分ずつ使っているときだけ。colorIndex はその半分の中の順番 */
  nav?: { plateIndex: number; colorIndex: number; half?: 0 | 1; color?: number };
  formatVersion: 1;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  stage: Project['stage'];
  sheet: Sheet;
  /** 何色で作ったか（例：16色、手持ち12色、2色、64色） */
  beads: string;
  /** シートの大きさ（マス）。作成中の作品は、ビーズシート作成で選んでいる大きさ */
  size: number;
}

export class ProjectParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectParseError';
  }
}

export function newProjectId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
}

export function createProject(name: string, sheet: Sheet, now: Date): Project {
  const t = now.toISOString();
  return { id: newProjectId(), name, createdAt: t, updatedAt: t, stage: 'edit', sheet, formatVersion: 1 };
}

export function serializeProject(p: Project): string {
  return JSON.stringify({ ...p, sheet: { ...p.sheet, cells: bytesToBase64(p.sheet.cells) } });
}

function fail(msg: string): never {
  throw new ProjectParseError(msg);
}

export function parseProject(json: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    fail('project.json is not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null) fail('project.json is not an object');
  const o = raw as Record<string, unknown>;
  if (o.formatVersion !== FORMAT_VERSION) fail(`unsupported formatVersion: ${String(o.formatVersion)}`);
  for (const k of ['id', 'name', 'createdAt', 'updatedAt'] as const) if (typeof o[k] !== 'string') fail(`${k} must be a string`);
  if (o.stage !== 'setup' && o.stage !== 'edit') fail('stage must be setup or edit');
  const s = o.sheet as Record<string, unknown> | undefined;
  if (!s || typeof s !== 'object') fail('sheet is missing');
  const { width, height } = s;
  if (!isSheetSize(width) || width !== height) fail('unsupported sheet size');
  // perler-32（64色にする前）の作品も、番号 1〜32 が同じ色なのでそのまま読む
  if (s.paletteId !== 'perler-64' && s.paletteId !== 'perler-32') fail('unsupported palette');
  const cells = typeof s.cells === 'string' ? base64ToBytes(s.cells) : null;
  if (!cells || cells.length !== width * width) fail('cells length mismatch');
  if (cells.some((v) => v > PALETTE.length)) fail('cell value out of range');
  const sheet = createSheet(width, width);
  sheet.cells.set(cells);
  const project: Project = { ...(o as unknown as Project), sheet };
  if (project.source) project.source = { ...project.source, convert: upgradeConvert(project.source.convert) };
  return project;
}

/** 古い作品の変換設定を今の形にする（使うビーズの組み合わせを足し、なくした設定を消す）。 */
function upgradeConvert(c: ConvertSettings & { maxColors?: unknown; dither?: unknown }): ConvertSettings {
  // なくした設定（色数の上限・ディザリング）は捨てる
  const { maxColors: _max, dither: _dither, ...rest } = c;
  void _max;
  void _dither;
  return rest.beadSet ? rest : { ...rest, beadSet: setOfBeads(rest.allowedBeads ?? []) };
}
