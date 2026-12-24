import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { loadStatus } from '@/core/machines/loadStatus';
import { navPhase } from '@/core/machines/phases';
import { type PhonePhysical, phoneNotice } from '@/core/physical';
import { beadByIndex, CLEAR } from '@/core/palette/perler';
import { mirrorPlateIndex } from '@/core/sheet/plates';
import { plateCellsOf, S_PLATE } from '@/core/sheet/size';
import { useKeepAwake } from '@/platform/keepAwake';
import { navStore, useNav } from '@/state/nav';
import { Button } from '@/ui/Button';
import { LockTip } from '@/ui/LockTip';
import { NavButton } from '@/ui/NavButton';
import { OpenError } from '@/ui/OpenError';
import { PlateMiniMap } from '@/ui/PlateMiniMap';
import { type PlateFit, PlateStage } from '@/ui/PlateStage';
import { Segmented } from '@/ui/Segmented';
import { colors, fonts } from '@/ui/theme';
import { SIDE_PANEL_W, useDeviceLayout } from '@/ui/useDeviceLayout';

const rgb = (i: number) => `rgb(${beadByIndex(i).rgb.join(',')})`;

/** 色の丸。とうめいは白や灰色と見分けられるように、二重丸にする */
function Dot({ index, size }: { index: number; size?: number }) {
  return <Text style={[{ color: index === CLEAR ? colors.subtext : rgb(index) }, size ? { fontSize: size } : null]}>{index === CLEAR ? '◎' : '●'}</Text>;
}

/** ⑤ 制作ナビ */
export default function Nav() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useNav((s) => s.project);
  const dev = useDeviceLayout(project ? plateCellsOf(project.sheet.width) : undefined);
  const error = useNav((s) => s.error);
  const plates = useNav((s) => s.plates);
  const plateIndex = useNav((s) => s.plateIndex);
  const order = useNav((s) => s.order);
  const colorIndex = useNav((s) => s.colorIndex);
  const done = useNav((s) => s.done);
  const mirror = useNav((s) => s.mirror);
  const half = useNav((s) => s.half);
  const hasNextHalf = useNav((s) => s.hasNextHalf);
  const [fit, setFit] = useState<PlateFit | null>(null);
  const [phonePhysical, setPhonePhysical] = useState<PhonePhysical>('off');
  const st = () => navStore().getState();
  // プレートを置いて作っている間は画面に触らないので、自動で消えないようにする
  useKeepAwake();
  const onFit = (f: PlateFit) => {
    setFit(f);
    // 入らない向き（iPad mini の縦）では、進み具合を変えずに待つ
    if (f.fits !== 'none') st().setRows(f.fits === 'half' ? f.rows : null);
  };

  useEffect(() => {
    void navStore().getState().open(id);
  }, [id]);

  const backToEditor = async () => {
    await navStore().getState().flush();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/project/[id]', params: { id } });
  };

  const status = loadStatus({ wanted: id, loaded: project?.id, error: !!error });
  // すべて置き終わったら：進み具合を保存してホームへ
  const goHome = async () => {
    await navStore().getState().flush();
    router.dismissTo('/');
  };

  const ready = project?.id === id;
  const phase = navPhase(order.length, done);
  // 反転中は見た目の位置で番号を数える（シート全体を反転）
  const visualIndex = mirror ? mirrorPlateIndex(plates, plateIndex) : plateIndex;
  const toData = (visual: number) => (mirror ? mirrorPlateIndex(plates, visual) : visual);
  const current = order[colorIndex];
  const plate = plates[plateIndex];
  // iPhone：14 以下の作品は実寸で描く（入らなければ注意書き）。14 以下の作品ではシートの箱を画面の端まで広げる
  const phoneOn = !dev.isPad && !!dev.phoneCell && !!project && project.sheet.width <= S_PLATE;
  const last = (mirror ? mirrorPlateIndex(plates, plateIndex) : plateIndex) >= plates.length - 1;
  const isHalf = fit?.fits === 'half';
  const partName = isHalf ? (half === 0 ? '上半分' : '下半分') : 'このプレート';
  // 今のところが終わったら次に進む先：下半分 → 次のプレート → なし（作品の完成）
  const nextPart = hasNextHalf
    ? { title: '下半分へ', testID: 'nav-next-half', go: () => st().nextHalf() }
    : !last
      ? { title: '次のプレートへ', testID: 'nav-next-plate', go: () => st().setPlate(toData(visualIndex + 1)) }
      : null;
  // 画面にプレートを置ける状態か（向きのロックを案内する）
  const placeable = (dev.isPad && !!fit && fit.fits !== 'none') || phonePhysical === 'exact';

  const panel = ready && (
    <View style={[styles.panel, dev.isPad && dev.stage === 'side' && styles.sidePanel]}>
      <View style={styles.top}>
        <NavButton title="‹ 編集" testID="nav-back" onPress={() => void backToEditor()} />
        <View style={{ flex: 1 }}>
          <Text style={styles.screen} accessibilityRole="header" testID="nav-screen-name">
            ナビ
          </Text>
          <Text style={styles.title} numberOfLines={1} testID="nav-title">
            {project.name}
            {plates.length > 1 ? ` ・ プレート ${visualIndex + 1}/${plates.length}` : ''}
          </Text>
        </View>
        <NavButton title={mirror ? '⇋ 反転中' : '⇋ 反転'} testID="nav-mirror" onPress={() => st().toggleMirror()} />
      </View>
      {dev.phoneMax !== null && phonePhysical === 'too-small' && (
        <Text style={styles.phoneNotice} testID="phone-physical-notice">
          {phoneNotice(project.sheet.width, dev.phoneMax)}
        </Text>
      )}
      {dev.needsCalibration && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} style={styles.banner}>
          <Text style={styles.bannerText}>実物のプレートに合わせて大きさを調整してください ›</Text>
        </Pressable>
      )}
      {phase === 'empty' ? (
        <View style={styles.center}>
          <Text style={styles.big} testID="nav-current">
            {partName}にはビーズがありません
          </Text>
          {nextPart && <Button title={nextPart.title} testID={nextPart.testID} onPress={nextPart.go} />}
        </View>
      ) : phase === 'done' ? (
        <View style={styles.center}>
          <Text style={styles.big} testID="nav-current">
            {!nextPart ? 'すべて完成！アイロンをかけましょう' : hasNextHalf ? '上半分は完成！プレートを上にずらして、下半分に合わせましょう' : 'このプレートは完成！'}
          </Text>
          <View style={styles.row}>
            <Button title="◀ 前へ" variant="secondary" onPress={() => st().prev()} testID="nav-prev" style={{ flex: 1 }} />
            {nextPart ? (
              <Button title={nextPart.title} onPress={nextPart.go} testID={nextPart.testID} style={{ flex: 1 }} />
            ) : (
              <Button title="ホームへ" onPress={() => void goHome()} testID="nav-home" style={{ flex: 1 }} />
            )}
          </View>
        </View>
      ) : (
        <>
          <View style={styles.row}>
            <Button title="◀ 前へ" variant="secondary" onPress={() => st().prev()} disabled={colorIndex === 0 && half === 0} testID="nav-prev" style={styles.step} />
            <View style={styles.now}>
              <Text style={styles.small}>
                {colorIndex + 1} / {order.length} 色め
              </Text>
              {current && (
                // 色の名前を大きく1行で、品番と数はその下に小さく（長い名前でも切れないように）
                <View testID="nav-current">
                  <Text style={styles.big} numberOfLines={1}>
                    <Dot index={current.index} /> {beadByIndex(current.index).name}
                  </Text>
                  <Text style={styles.small} numberOfLines={1}>
                    （{beadByIndex(current.index).code}） ・ {current.count}ビーズ
                  </Text>
                </View>
              )}
            </View>
            <Button title="次へ ▶" onPress={() => st().next()} testID="nav-next" style={styles.step} />
          </View>
          <Text style={styles.small} testID="nav-order-note">
            {isHalf ? `${partName}で` : plates.length > 1 ? 'このプレートで' : ''}数の多い色から順に案内します
          </Text>
          <FlatList
            horizontal
            style={styles.chips}
            data={order}
            keyExtractor={(c) => String(c.index)}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, alignItems: 'center' }}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                testID={`nav-chip-${beadByIndex(item.index).code}`}
                onPress={() => st().jump(index)}
                style={[styles.chip, index === colorIndex && styles.chipOn]}>
                <Dot index={item.index} size={14} />
                <Text style={styles.chipText}>
                  {beadByIndex(item.index).name}
                  <Text style={styles.chipCode}>（{beadByIndex(item.index).code}）</Text> {item.count}
                </Text>
              </Pressable>
            )}
          />
        </>
      )}
      <View style={styles.row}>
        {plates.length > 1 && <PlateMiniMap sheet={project.sheet} plates={plates} current={plateIndex} size={dev.isPad ? 160 : 96} mirror={mirror} onSelect={(i) => st().setPlate(i)} />}
        {fit?.fits === 'half' && (
          <Segmented<0 | 1>
            testID="nav-half"
            options={[
              { value: 0, label: '上半分' },
              { value: 1, label: '下半分' },
            ]}
            value={half}
            onChange={(v) => st().setHalf(v)}
          />
        )}
      </View>
    </View>
  );

  // iPad mini の横向きなど、横にパネルを置くとプレートが入らないとき：上に1行だけの薄いパネル
  const compactPanel = ready && (
    <View style={[styles.panel, styles.compact]}>
      <NavButton title="‹ 編集" testID="nav-back" onPress={() => void backToEditor()} />
      <Text style={styles.screen} accessibilityRole="header" testID="nav-screen-name">
        ナビ
      </Text>
      <Button title="◀" variant="secondary" onPress={() => st().prev()} testID="nav-prev" style={styles.mini} />
      <Text style={[styles.big, { flex: 1 }]} testID="nav-current" numberOfLines={1}>
        {phase === 'empty'
          ? `${partName}にはビーズがありません`
          : phase === 'done'
            ? !nextPart
              ? 'すべて完成！'
              : hasNextHalf
                ? '上半分は完成！プレートを上にずらして、▶ を押してください'
                : `${plates.length > 1 ? 'プレート' : partName}は完成！`
            : current && (
                <>
                  {colorIndex + 1}/{order.length} {beadByIndex(current.index).name}
                  <Text style={styles.code}>（{beadByIndex(current.index).code}）</Text> {current.count}ビーズ
                </>
              )}
      </Text>
      {phase === 'placing' ? (
        <Button title="▶" onPress={() => st().next()} testID="nav-next" style={styles.mini} />
      ) : nextPart ? (
        <Button title="▶" onPress={nextPart.go} testID={nextPart.testID} style={styles.mini} />
      ) : (
        <Button title="ホームへ" onPress={() => void goHome()} testID="nav-home" />
      )}
      {fit?.fits === 'half' && (
        <Segmented<0 | 1>
          testID="nav-half"
          options={[
            { value: 0, label: '上' },
            { value: 1, label: '下' },
          ]}
          value={half}
          onChange={(v) => st().setHalf(v)}
        />
      )}
      {plates.length > 1 && (
        <Button title={`プレート ${visualIndex + 1}/${plates.length} ▸`} variant="plain" onPress={() => st().setPlate(toData((visualIndex + 1) % plates.length))} testID="nav-title" />
      )}
      <NavButton title={mirror ? '⇋反転中' : '⇋'} accessibilityLabel="左右反転" testID="nav-mirror" onPress={() => st().toggleMirror()} />
    </View>
  );

  const stage = ready && plate && (
    // iPad ではプレートを重ねるので、シート領域はタッチを受けない
    <View style={[styles.stage, phoneOn && styles.stageEdge]} pointerEvents={dev.isPad ? 'none' : 'auto'} testID="nav-stage">
      <PlateStage
        sheet={project.sheet}
        plate={plate}
        focus={phase === 'placing' ? current?.index : undefined}
        mirror={mirror}
        half={half}
        onFit={onFit}
        onPhonePhysical={setPhonePhysical}
      />
    </View>
  );

  const side = dev.isPad && dev.stage === 'side';
  const compact = dev.isPad && dev.stage === 'compact';
  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {status === 'error' ? (
        <OpenError />
      ) : !ready ? (
        <ActivityIndicator style={{ flex: 1 }} />
      ) : compact ? (
        <>
          {compactPanel}
          {stage}
        </>
      ) : side ? (
        <View style={styles.sideBySide}>
          {dev.panelSide === 'left' && panel}
          {stage}
          {dev.panelSide === 'right' && panel}
        </View>
      ) : (
        <>
          {panel}
          {stage}
        </>
      )}
      {ready && placeable && <LockTip />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 12 },
  sideBySide: { flex: 1, flexDirection: 'row', gap: 12 },
  panel: { backgroundColor: colors.panel, borderRadius: 12, padding: 8, gap: 6, marginBottom: 8 },
  sidePanel: { width: SIDE_PANEL_W, marginBottom: 0, marginVertical: 8 },
  compact: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  mini: { width: 48 },
  top: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 6 },
  hit: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  link: { fontFamily: fonts.regular, fontSize: 16, color: colors.accent },
  screen: { textAlign: 'center', fontFamily: fonts.bold, fontSize: 17, color: colors.text },
  title: { textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, color: colors.text },
  // 画面の左右の余白（root の paddingHorizontal）を打ち消す。iPhone 15 などは余白があると 13マスが実寸で入らない
  stageEdge: { marginHorizontal: -12 },
  phoneNotice: { fontFamily: fonts.bold, fontSize: 12, color: colors.text, textAlign: 'center' },
  banner: { backgroundColor: '#FFF4E5', borderRadius: 8, padding: 8 },
  bannerText: { fontFamily: fonts.regular, fontSize: 13, color: '#8A5300' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { width: 84 },
  now: { flex: 1, alignItems: 'center' },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.subtext },
  big: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.text, textAlign: 'center' },
  center: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  chips: { maxHeight: 44, flexGrow: 0 },
  chip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, borderRadius: 8, backgroundColor: colors.bg },
  chipOn: { backgroundColor: '#E5F0FF' },
  chipText: { fontFamily: fonts.regular, fontSize: 12, color: colors.text },
  // 品番は色の名前のうしろに小さく（色の名前のほうをよく見るので）
  code: { fontFamily: fonts.regular, fontSize: 12, color: colors.subtext },
  chipCode: { fontFamily: fonts.regular, fontSize: 10, color: colors.subtext },
  stage: { flex: 1, marginBottom: 8 },
});
