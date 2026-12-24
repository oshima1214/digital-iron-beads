import Slider from '@react-native-community/slider';
import { Canvas, Circle, Line, Rect, vec } from '@shopify/react-native-skia';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { calibrationDots, PLATE_CELLS } from '@/core/physical';
import { CALIBRATION_MAX, CALIBRATION_MIN, settingsStore, useSettings } from '@/state/settings';
import { Button } from '@/ui/Button';
import { NavBar } from '@/ui/NavBar';
import { Segmented } from '@/ui/Segmented';
import { colors, fonts } from '@/ui/theme';
import { useDeviceLayout } from '@/ui/useDeviceLayout';

const STEP = 0.002;

/** 実寸の定規（1mm ごとの目盛り、10mm ごとに長く）。 */
function Ruler({ mmPt, mm }: { mmPt: number; mm: number }) {
  const w = mmPt * mm;
  return (
    <Canvas style={{ width: w + 2, height: 36 }}>
      <Line p1={vec(1, 30)} p2={vec(w + 1, 30)} color={colors.text} strokeWidth={1.5} />
      {Array.from({ length: mm + 1 }, (_, i) => (
        <Line key={i} p1={vec(1 + i * mmPt, 30)} p2={vec(1 + i * mmPt, i % 10 === 0 ? 8 : i % 5 === 0 ? 16 : 22)} color={colors.text} strokeWidth={i % 10 === 0 ? 1.5 : 0.75} />
      ))}
    </Canvas>
  );
}

export default function Settings() {
  const dev = useDeviceLayout();
  const s = useSettings((x) => x.settings);
  const st = () => settingsStore().getState();
  const { kind, cell } = dev.screen;
  const phone = kind === 'phone';
  const mm = phone ? 50 : 100;
  const dots = calibrationDots(dev.screen);

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <NavBar title="設定" left={{ title: '‹ 戻る', onPress: () => (router.canGoBack() ? router.back() : router.replace('/')) }} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
        <View style={[styles.section, phone && styles.edge]}>
          <View style={[styles.group, phone && styles.edgeText]}>
            <Text style={styles.heading}>実寸の調整（ピンの間隔）</Text>
            {kind === 'other' ? (
              <Text style={styles.note}>iPad と iPhone で使います。</Text>
            ) : (
              <Text style={styles.note}>定規を当てるか、プレートを下の点に重ねて、ぴったり合うように調整してください。</Text>
            )}
          </View>
          {kind !== 'other' && (
            <>
              <View style={phone && styles.center}>
                <View style={[styles.fit, phone && styles.centerSelf]} testID="cal-ruler">
                <Ruler mmPt={cell / 5} mm={mm} />
              </View>
                <Text style={styles.small}>↑ {mm}mm</Text>
              </View>
              <View style={[styles.group, phone && styles.edgeText]}>
                <View style={styles.row}>
                  <Button title="−" variant="secondary" onPress={() => void st().setCalibration(s.calibration - STEP)} testID="cal-minus" style={styles.pm} />
                  <Slider
                    style={{ flex: 1 }}
                    minimumValue={CALIBRATION_MIN}
                    maximumValue={CALIBRATION_MAX}
                    step={STEP}
                    value={s.calibration}
                    minimumTrackTintColor={colors.accent}
                    onSlidingComplete={(v) => void st().setCalibration(v)}
                  />
                  <Button title="＋" variant="secondary" onPress={() => void st().setCalibration(s.calibration + STEP)} testID="cal-plus" style={styles.pm} />
                </View>
                <Text style={styles.small} testID="cal-value">
                  補正 {s.calibration.toFixed(3)} ・ ピンの間隔 5mm ＝ {cell.toFixed(2)}pt
                </Text>
                <Button title="元に戻す" variant="plain" onPress={() => void st().reset()} />
                <Text style={styles.note} testID="cal-dots-note">
                  {dots === PLATE_CELLS ? 'L' : 'S'}プレートの端の1列を、下の点に重ねてください（{dots}個・5mm 間隔）
                </Text>
              </View>
              <View style={[styles.fit, phone && styles.centerSelf]} testID="cal-plate-row">
                {/* iPhone は画面の幅いっぱいを使うので、枠の線を外に足さない */}
                <Canvas style={{ width: cell * dots, height: cell }}>
                  <Rect x={0.5} y={0.5} width={cell * dots - 1} height={cell - 1} color={colors.separator} style="stroke" strokeWidth={1} />
                  {Array.from({ length: dots }, (_, i) => (
                    <Circle key={i} cx={(i + 0.5) * cell} cy={cell / 2} r={cell * 0.18} color={colors.accent} />
                  ))}
                </Canvas>
              </View>
            </>
          )}
        </View>
        {!phone && (
          <View style={styles.section}>
            <Text style={styles.heading}>パネルの位置（iPad 横向き）</Text>
            <Segmented<'left' | 'right'>
              testID="panel-side"
              options={[
                { value: 'left', label: '左' },
                { value: 'right', label: '右' },
              ]}
              value={s.panelSide}
              onChange={(v) => void st().setPanelSide(v)}
            />
          </View>
        )}
        <View style={styles.section}>
          <Text style={styles.heading}>クレジット</Text>
          <Text style={styles.small}>原案：日本海情報ビジネス専門学校（NiB）</Text>
          <Text style={styles.small}>フォント：BIZ UDPゴシック（SIL Open Font License 1.1）</Text>
          <Text style={styles.small}>色番号はパーラー対応色番号です。各商標は各社に帰属します。</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  scroll: { marginHorizontal: -16 },
  content: { paddingHorizontal: 16 },
  section: { backgroundColor: colors.panel, borderRadius: 12, padding: 12, gap: 8, marginBottom: 12, overflow: 'hidden' },
  // iPhone：点の列（最大 14個）に画面の幅いっぱいが要るので、枠を画面の端まで広げる
  edge: { marginHorizontal: -16, paddingHorizontal: 0, borderRadius: 0 },
  edgeText: { paddingHorizontal: 16 },
  group: { gap: 8 },
  center: { alignItems: 'center' },
  // 中の図と同じ大きさにする
  fit: { alignSelf: 'flex-start' },
  centerSelf: { alignSelf: 'center' },
  heading: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.subtext },
  small: { fontFamily: fonts.regular, fontSize: 12, color: colors.subtext },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pm: { width: 56 },
});
