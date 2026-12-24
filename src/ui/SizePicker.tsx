import { StyleSheet, Text, View } from 'react-native';

import { screenFit, type ScreenInfo } from '@/core/physical';
import type { SheetSize } from '@/core/sheet/sheet';
import { MAX_SIZE, MIN_SIZE, parseSize, plateNeed, SIZE_PRESETS } from '@/core/sheet/size';

import { notify, promptText } from './dialogs';
import { Segmented } from './Segmented';
import { colors, fonts } from './theme';

const FIT_TEXT = { whole: '画面に置けます', plates: '1枚ずつ画面に置けます', half: '半分ずつ画面に置けます', none: '画面には置けません' } as const;

/** その作品サイズに要るプレートと、この端末の画面に置いて作れるか。例：「Lプレート4枚 ・ 1枚ずつ画面に置けます」 */
export function sizeNote(size: SheetSize, screen: ScreenInfo): string {
  const need = plateNeed(size);
  const fit = screenFit(size, screen);
  return `${need.plate}プレート${need.count}枚${fit ? ` ・ ${FIT_TEXT[fit]}` : ''}`;
}

/** メニューに出す作品サイズ（iPhone でも切れないように短く）。例：「14 × 14 ・ 画面に置けます」「58 × 58 ・ Lプレート4枚」 */
export function sizeMenuLabel(size: SheetSize, screen: ScreenInfo): string {
  const need = plateNeed(size);
  return `${size} × ${size} ・ ${screenFit(size, screen) === 'whole' ? FIT_TEXT.whole : `${need.plate}プレート${need.count}枚`}`;
}

/** 作品サイズを数字で聞く。範囲の外なら案内を出して null（キャンセルも null）。 */
export async function askSize(initial: SheetSize): Promise<SheetSize | null> {
  const text = await promptText(`作品サイズ（${MIN_SIZE}〜${MAX_SIZE}）`, String(initial), 'number');
  if (text === null) return null;
  const n = parseSize(text);
  if (n === null) notify('作品サイズを決められませんでした', `${MIN_SIZE}〜${MAX_SIZE} の数字を入れてください。`);
  return n;
}

/** 作品サイズの選択：S・L プレートに合う大きさと「自由」。下に、要るプレートと画面に置けるかを出す。 */
export function SizePicker({ value, onChange, screen, testID }: { value: SheetSize; onChange(v: SheetSize): void; screen: ScreenInfo; testID: string }) {
  const custom = !SIZE_PRESETS.includes(value);
  const options = [...SIZE_PRESETS.map((v) => ({ value: String(v), label: String(v) })), { value: 'custom', label: custom ? `${value} …` : '自由' }];
  const pick = async (v: string) => {
    if (v !== 'custom') return onChange(Number(v));
    const n = await askSize(value);
    if (n !== null) onChange(n);
  };
  return (
    <View style={styles.wrap}>
      <Segmented testID={testID} options={options} value={custom ? 'custom' : String(value)} onChange={(v) => void pick(v)} />
      <Text style={styles.note} testID={`${testID}-note`}>
        {sizeNote(value, screen)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'flex-end', gap: 3, paddingVertical: 5 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.subtext },
});
