import { StyleSheet, View } from 'react-native';

import { CLEAR } from '@/core/palette/perler';

/** とうめいのビーズの色見本に付ける印（内側の丸）。白や灰色と見分けるため。ほかの色では何も描かない。色見本の丸の中に置く。 */
export function ClearMark({ index }: { index: number }) {
  if (index !== CLEAR) return null;
  return (
    <View style={styles.fill} pointerEvents="none">
      <View style={styles.ring} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ring: { width: '50%', height: '50%', borderRadius: 999, borderWidth: 1.5, borderColor: '#6B6B70', backgroundColor: '#FFFFFF' },
});
