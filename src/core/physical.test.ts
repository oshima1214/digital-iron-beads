import { calibrationDots, cellPt, chooseStageLayout, defaultSize, fitPlate, halfRows, phoneMaxCells, phoneNotice, phonePhysical, phonePtPerInch, ptPerInchFor, screenFit } from './physical';

test('132pt/inch iPad → cell 25.98pt', () => {
  expect(cellPt(132, 1)).toBeCloseTo(25.984, 2);
  expect(cellPt(132, 1.01)).toBeCloseTo(26.244, 2);
});

test('mini ids → 163 and known', () => {
  for (const id of ['iPad5,1', 'iPad11,2', 'iPad14,1', 'iPad16,2']) expect(ptPerInchFor(id, 'iPad mini', false)).toEqual({ ptPerInch: 163, known: true });
  expect(ptPerInchFor('iPad13,4', 'iPad Pro', false)).toEqual({ ptPerInch: 132, known: true });
});

test('unknown model falls back by name', () => {
  expect(ptPerInchFor('iPad99,1', 'iPad mini (A99)', false)).toEqual({ ptPerInch: 163, known: false });
  expect(ptPerInchFor(null, 'iPad mini (A99)', false)).toEqual({ ptPerInch: 163, known: false });
  expect(ptPerInchFor(null, 'iPad Pro (M9)', false)).toEqual({ ptPerInch: 132, known: false });
  expect(ptPerInchFor(null, null, false)).toEqual({ ptPerInch: 132, known: false });
});

test('web → 96', () => {
  expect(ptPerInchFor(null, null, true)).toEqual({ ptPerInch: 96, known: true });
});

test('fitPlate on 11-inch portrait → full', () => {
  expect(fitPlate(cellPt(132, 1), 834, 800)).toEqual({ fits: 'full', rows: 29 }); // 753.5pt 角
});

test('fitPlate on mini landscape → half', () => {
  const r = fitPlate(cellPt(163, 1), 950, 700); // 930.6pt 幅・高さ不足
  expect(r.fits).toBe('half');
  expect(r.rows).toBeGreaterThanOrEqual(15);
  expect(r.rows).toBeLessThan(29);
});

test('fitPlate on mini portrait → none', () => {
  expect(fitPlate(cellPt(163, 1), 744, 900).fits).toBe('none');
});

test('halfRows', () => {
  expect(halfRows(0, 21)).toEqual([0, 21]);
  expect(halfRows(1, 21)).toEqual([8, 29]);
  expect(halfRows(1, 29)).toEqual([0, 29]);
});

test('chooseStageLayout: side panel only when the plate still fits beside it', () => {
  // 11インチ横向き 1194×834（132pt/inch、プレート 753.5pt）
  expect(chooseStageLayout({ winW: 1194, winH: 834, cell: cellPt(132, 1), panelW: 360 })).toBe('side');
  // iPad mini 横向き 1133×744（163pt/inch、プレート 930.6pt）：横に置くと入らない → 上に薄いパネル
  expect(chooseStageLayout({ winW: 1133, winH: 744, cell: cellPt(163, 1), panelW: 360 })).toBe('compact');
  // 縦向きは常にパネルが上
  expect(chooseStageLayout({ winW: 834, winH: 1194, cell: cellPt(132, 1), panelW: 360 })).toBe('stacked');
});

test('fitPlate with the real iPad mini landscape stage (compact panel) → half', () => {
  // 1133 − 余白 24 = 1109 幅、744 − 安全領域 44 − 薄いパネル 64 − 余白 16 = 620 高さ
  const r = fitPlate(cellPt(163, 1), 1109, 620);
  expect(r.fits).toBe('half');
  expect(r.rows).toBeGreaterThanOrEqual(15);
});

test('phonePtPerInch by model id', () => {
  expect(phonePtPerInch('iPhone12,8')).toBe(163); // SE 2
  expect(phonePtPerInch('iPhone14,6')).toBe(163); // SE 3
  expect(phonePtPerInch('iPhone12,1')).toBe(163); // 11
  expect(phonePtPerInch('iPhone14,4')).toBeCloseTo(165.3, 1); // 13 mini：375pt が 57.6mm
  expect(phonePtPerInch('iPhone15,4')).toBeCloseTo(153.33, 2); // 15
  expect(phonePtPerInch(null)).toBeCloseTo(153.33, 2);
});

test('phonePhysical: 13 beads fit on iPhone 15 width (393pt) but not iPhone 14 (390pt)', () => {
  const phoneCell = cellPt(phonePtPerInch('iPhone15,4'), 1); // ≈ 30.19pt、13マス ≈ 392.4pt
  const base = { phoneCell, sheetW: 13, sheetH: 13, boxH: 500 };
  expect(phonePhysical({ ...base, boxW: 393 })).toBe('exact');
  expect(phonePhysical({ ...base, boxW: 390 })).toBe('too-small');
  expect(phonePhysical({ ...base, boxW: 393, boxH: 380 })).toBe('too-small');
});

test('phonePhysical: off when not an iPhone or before layout; larger than the S plate is too-small', () => {
  const box = { boxW: 500, boxH: 500 };
  expect(phonePhysical({ phoneCell: null, sheetW: 13, sheetH: 13, ...box })).toBe('off');
  expect(phonePhysical({ phoneCell: 30, sheetW: 13, sheetH: 13, boxW: 0, boxH: 0 })).toBe('off');
  expect(phonePhysical({ phoneCell: 30, sheetW: 14, sheetH: 14, ...box })).toBe('exact');
  expect(phonePhysical({ phoneCell: 30, sheetW: 2, sheetH: 2, ...box })).toBe('exact');
  // S プレートは 14 まで。画面に入る大きさでも、L プレートの作品は実寸にしない
  expect(phonePhysical({ phoneCell: 30, sheetW: 15, sheetH: 15, ...box })).toBe('too-small');
});

// 端末ごとの、画面に置ける最大（設計の表のとおり）
test.each([
  ['iPhone12,8', 375, 11], // SE 2
  ['iPhone14,4', 375, 11], // 13 mini
  ['iPhone14,7', 390, 12], // 14
  ['iPhone15,4', 393, 13], // 15
  ['iPhone18,3', 402, 13], // 17
  ['iPhone18,4', 420, 13], // Air
  ['iPhone14,8', 428, 14], // 14 Plus
  ['iPhone17,2', 440, 14], // 16 Pro Max
])('phoneMaxCells %s (%ipt) → %i', (id, w, n) => {
  expect(phoneMaxCells(cellPt(phonePtPerInch(id, w), 1), w)).toBe(n);
});

test('screenFit / defaultSize per device', () => {
  const pad = { kind: 'pad', cell: cellPt(132, 1), short: 834, long: 1194 } as const;
  expect([14, 29, 58, 30].map((n) => screenFit(n, pad))).toEqual(['whole', 'whole', 'plates', 'plates']);
  const mini = { kind: 'pad', cell: cellPt(163, 1), short: 744, long: 1133 } as const;
  expect([14, 15, 29, 58].map((n) => screenFit(n, mini))).toEqual(['whole', 'half', 'half', 'half']);
  const phone = { kind: 'phone', cell: cellPt(phonePtPerInch('iPhone15,4'), 1), short: 393, long: 852 } as const;
  expect([13, 14, 29].map((n) => screenFit(n, phone))).toEqual(['whole', 'none', 'none']);
  const other = { kind: 'other', cell: 0, short: 390, long: 844 } as const;
  expect(screenFit(14, other)).toBeNull();

  expect([defaultSize('photo', pad), defaultSize('text', pad)]).toEqual([29, 29]);
  expect([defaultSize('photo', mini), defaultSize('text', mini)]).toEqual([14, 14]);
  expect([defaultSize('photo', phone), defaultSize('text', phone)]).toEqual([29, 13]);
  expect([defaultSize('photo', other), defaultSize('text', other)]).toEqual([29, 29]);
});

test('phoneNotice tells the largest size, or to use portrait when only the height is short', () => {
  expect(phoneNotice(29, 13)).toBe('実寸では表示できません（この iPhone は作品サイズ 13 まで）');
  expect(phoneNotice(14, 13)).toBe('実寸では表示できません（この iPhone は作品サイズ 13 まで）');
  expect(phoneNotice(13, 13)).toBe('縦向きにすると、実寸で表示できます');
});

test('the S plate (14 pins) fits an iPad mini in portrait, and beside the panel in landscape', () => {
  const c = cellPt(163, 1);
  expect(fitPlate(c, 720, 700, 14)).toEqual({ fits: 'full', rows: 14 });
  expect(chooseStageLayout({ winW: 1133, winH: 744, cell: c, panelW: 360, cells: 14 })).toBe('side');
});

// 設定の「画面表示の拡大」がオンだと、同じ画面に少ない pt を並べる（pt が大きくなる）。本来の幅との比で補正する
test('phonePtPerInch corrects for Display Zoom using the native point width', () => {
  // 16 Pro Max：本来 440pt。拡大すると 402pt
  expect(phonePtPerInch('iPhone17,2', 440)).toBeCloseTo(153.33, 2);
  expect(phonePtPerInch('iPhone17,2', 402)).toBeCloseTo((460 / 3) * (440 / 402), 2);
  // 拡大した 16 Pro Max は、402pt の幅に 13マスが入らない
  const cell = cellPt(phonePtPerInch('iPhone17,2', 402), 1);
  expect(phonePhysical({ phoneCell: cell, sheetW: 13, sheetH: 13, boxW: 402, boxH: 600 })).toBe('too-small');
  // 表にない機種・幅が分からないときは補正しない
  expect(phonePtPerInch('iPhone99,1', 375)).toBeCloseTo(153.33, 2);
  expect(phonePtPerInch('iPhone15,4')).toBeCloseTo(153.33, 2);
});

// iPhone 15 は 13マス（392.4pt）が 393pt の画面にぎりぎり入る。実寸の調整で少し大きくしても、端の丸が切れない間は入るとみなす
test('a small calibration does not push 13 beads off an iPhone 15', () => {
  const at = (cal: number) => cellPt(phonePtPerInch('iPhone15,4'), cal);
  const fits = (cal: number) => phonePhysical({ phoneCell: at(cal), sheetW: 13, sheetH: 13, boxW: 393, boxH: 600 });
  expect([phoneMaxCells(at(1.004), 393), fits(1.004)]).toEqual([13, 'exact']);
  expect([phoneMaxCells(at(1.01), 393), fits(1.01)]).toEqual([12, 'too-small']);
});

test('calibrationDots: how many pins of the plate edge fit on the settings screen', () => {
  const pad = (ppi: number, short: number) => calibrationDots({ kind: 'pad', cell: cellPt(ppi, 1), short, long: 1200 });
  expect([pad(132, 834), pad(132, 810), pad(163, 744), pad(132, 768)]).toEqual([29, 29, 14, 14]);
  const phone = (id: string, short: number) => calibrationDots({ kind: 'phone', cell: cellPt(phonePtPerInch(id, short), 1), short, long: 900 });
  expect([phone('iPhone12,8', 375), phone('iPhone15,4', 393), phone('iPhone17,2', 440)]).toEqual([11, 13, 14]);
  expect(calibrationDots({ kind: 'other', cell: 0, short: 390, long: 844 })).toBe(0);
});
