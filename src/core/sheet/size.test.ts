import { isSheetSize, parseSize, plateCellsOf, plateNeed } from './size';

test('parseSize accepts whole numbers from 2 to 116, full-width digits too', () => {
  expect(parseSize('2')).toBe(2);
  expect(parseSize(' 116 ')).toBe(116);
  expect(parseSize('２０')).toBe(20);
  for (const bad of ['', '1', '117', '0', '-5', '14.5', '1e2', 'abc']) expect(parseSize(bad)).toBeNull();
});

test('isSheetSize', () => {
  for (const ok of [2, 13, 14, 21, 116]) expect(isSheetSize(ok)).toBe(true);
  for (const bad of [1, 117, 14.5, NaN, '14', null]) expect(isSheetSize(bad)).toBe(false);
});

test('plate: up to 14 uses one S plate, 15 and up uses L plates', () => {
  expect([2, 14, 15, 29].map(plateCellsOf)).toEqual([14, 14, 29, 29]);
  expect(plateNeed(14)).toEqual({ plate: 'S', count: 1 });
  expect(plateNeed(15)).toEqual({ plate: 'L', count: 1 });
  expect(plateNeed(29)).toEqual({ plate: 'L', count: 1 });
  expect(plateNeed(30)).toEqual({ plate: 'L', count: 4 });
  expect(plateNeed(58)).toEqual({ plate: 'L', count: 4 });
  expect(plateNeed(116)).toEqual({ plate: 'L', count: 16 });
});
