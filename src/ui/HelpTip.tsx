import { type ComponentRef, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, fonts } from './theme';

export interface HelpItem {
  /** 選択肢の名前（なければ文だけ） */
  term?: string;
  text: string;
}

const WIDTH = 320;
const MARGIN = 12;
const TAIL = 14;

/** 「？」のボタン。押すと吹き出しで説明を出し、どこかを押すと閉じる。 */
export function HelpTip({ title, items, testID }: { title: string; items: readonly HelpItem[]; testID?: string }) {
  const win = useWindowDimensions();
  const button = useRef<ComponentRef<typeof View>>(null);
  /** 「？」の画面上の位置（null = 閉じている） */
  const [at, setAt] = useState<{ x: number; y: number; h: number } | null>(null);
  const open = () => button.current?.measureInWindow((x, y, w, h) => setAt({ x: x + w / 2, y, h }));

  const width = Math.min(WIDTH, win.width - MARGIN * 2);
  const left = at ? Math.max(MARGIN, Math.min(at.x - width / 2, win.width - width - MARGIN)) : 0;
  // 広いほう（上か下）に出す
  const above = !!at && at.y > win.height / 2;
  return (
    <>
      <Pressable ref={button} accessibilityRole="button" accessibilityLabel={`${title}の説明`} testID={testID} hitSlop={11} onPress={open} style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}>
        <Text style={styles.mark}>？</Text>
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']} onRequestClose={() => setAt(null)}>
        <Pressable accessibilityRole="button" accessibilityLabel="説明を閉じる" testID="help-close" style={styles.backdrop} onPress={() => setAt(null)}>
          {at && (
            <View testID="help-balloon" style={[styles.balloon, { width, left }, above ? { bottom: win.height - at.y + TAIL } : { top: at.y + at.h + TAIL }]}>
              <View style={[styles.tail, { left: at.x - left - TAIL / 2 }, above ? { bottom: -TAIL / 2 } : { top: -TAIL / 2 }]} />
              <Text style={styles.title}>{title}</Text>
              {items.map((i) => (
                <Text key={i.term ?? i.text} style={styles.text}>
                  {i.term && <Text style={styles.term}>{i.term}：</Text>}
                  {i.text}
                </Text>
              ))}
            </View>
          )}
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,122,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  mark: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.accent },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  balloon: { position: 'absolute', backgroundColor: colors.panel, borderRadius: 14, padding: 14, gap: 8 },
  tail: { position: 'absolute', width: TAIL, height: TAIL, backgroundColor: colors.panel, transform: [{ rotate: '45deg' }] },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  term: { fontFamily: fonts.bold },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
});
