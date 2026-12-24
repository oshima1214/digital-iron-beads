import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { settingsStore, useSettings } from '@/state/settings';

import { Button } from './Button';
import { colors, fonts } from './theme';

/**
 * ナビで、プレートを画面に置く前の案内。画面の向きが変わるとプレートの下の絵が動くため。
 * アプリからは iPad の向きを確実に固定できないので、端末の設定でロックしてもらう。シートの下のほうに重ねて出す（閉じても大きさが変わらない）。
 */
export function LockTip() {
  const show = useSettings((s) => s.settings.lockTip);
  const loaded = useSettings((s) => s.loaded);
  const [closed, setClosed] = useState(false);
  if (!loaded || !show || closed) return null;
  return (
    <View style={styles.card} testID="lock-tip">
      <Text style={styles.title}>プレートを置く前に、画面の向きをロックしてください</Text>
      <Text style={styles.text}>コントロールセンターを開いて、鍵と矢印のマークを押します。画面が回ると、プレートと絵がずれてしまいます。</Text>
      <View style={styles.row}>
        <Button title="今後は出さない" variant="secondary" testID="lock-tip-never" onPress={() => void settingsStore().getState().hideLockTip()} style={styles.button} />
        <Button title="OK" testID="lock-tip-ok" onPress={() => setClosed(true)} style={styles.button} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    maxWidth: 480,
    marginHorizontal: 'auto',
    backgroundColor: colors.panel,
    borderRadius: 14,
    padding: 14,
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 23, color: colors.text },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
  row: { flexDirection: 'row', gap: 8 },
  button: { flex: 1 },
});
