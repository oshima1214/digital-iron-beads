import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { createProject } from '@/core/file/project';
import { defaultSize } from '@/core/physical';
import { createSheet } from '@/core/sheet/sheet';
import { SIZE_PRESETS } from '@/core/sheet/size';
import { pickImageFile } from '@/platform/incoming';
import { loadRgba } from '@/platform/pixels';
import { projectRepo } from '@/platform/projectRepo';
import { draftStore } from '@/state/draft';
import { projectsStore } from '@/state/projects';
import { Button } from '@/ui/Button';
import { notify, showMenu } from '@/ui/dialogs';
import { NavBar } from '@/ui/NavBar';
import { askSize, sizeMenuLabel } from '@/ui/SizePicker';
import { colors, fonts } from '@/ui/theme';
import { useDeviceLayout } from '@/ui/useDeviceLayout';

const PHOTO_SOURCES = ['写真ライブラリから選ぶ', 'ファイルから選ぶ'];

async function pickLibraryPhoto(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
  return res.canceled || !res.assets?.[0] ? null : res.assets[0].uri;
}

function defaultName(): string {
  return `作品 ${projectsStore().getState().items.length + 1}`;
}

export default function NewSource() {
  const dev = useDeviceLayout();
  const [busy, setBusy] = useState(false);

  const fromPhoto = async () => {
    const from = await showMenu('写真から作る', PHOTO_SOURCES);
    if (from === null) return;
    const fromFiles = from === 1;
    setBusy(true);
    try {
      const uri = fromFiles ? await pickImageFile() : await pickLibraryPhoto();
      if (!uri) return;
      const img = await loadRgba(uri);
      // 写真から作るときは、作品名を「画像切り出し」で自分で決める（最初は空）
      const id = await draftStore().getState().startFromImage(img, '', defaultSize('photo', dev.screen));
      router.replace({ pathname: '/new/prepare', params: { id } });
    } catch (e) {
      console.warn(e);
      if (fromFiles) notify('画像を読み込めませんでした', '写真（JPEG・PNG・HEIC など）か PDF のファイルを選んでください。PDF は1ページ目を使います。');
      else notify('写真を読み込めませんでした', '設定アプリで写真へのアクセスを許可してください。');
    } finally {
      setBusy(false);
    }
  };

  const blank = async () => {
    // iPhone は、画面に置ける最大（機種によって 11〜14）を先頭に出す
    const sizes = dev.phoneMax && !SIZE_PRESETS.includes(dev.phoneMax) ? [dev.phoneMax, ...SIZE_PRESETS] : SIZE_PRESETS;
    const i = await showMenu('作品サイズ', [...sizes.map((s) => sizeMenuLabel(s, dev.screen)), '自由に決める']);
    if (i === null) return;
    const size = i < sizes.length ? sizes[i] : await askSize(sizes[0]);
    if (size === null) return;
    const p = createProject(defaultName(), createSheet(size, size), new Date());
    await projectRepo.save(p);
    router.replace({ pathname: '/project/[id]', params: { id: p.id } });
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <NavBar title="新しく作る" left={{ title: '‹ 戻る', onPress: () => router.back() }} />
      <View style={styles.body}>
        <Text style={styles.lead}>何から作りますか？</Text>
        <Button title="写真から作る" onPress={() => void fromPhoto()} disabled={busy} testID="source-photo" style={styles.big} />
        <Button title="文字から作る" onPress={() => router.push('/new/text')} disabled={busy} variant="secondary" testID="source-text" style={styles.big} />
        <Button title="白紙から作る" onPress={() => void blank()} disabled={busy} variant="secondary" testID="source-blank" style={styles.big} />
        {busy && <ActivityIndicator style={{ marginTop: 16 }} />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  body: { flex: 1, justifyContent: 'center', gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  lead: { fontFamily: fonts.bold, fontSize: 20, color: colors.text, textAlign: 'center', marginBottom: 8 },
  big: { minHeight: 64 },
});
