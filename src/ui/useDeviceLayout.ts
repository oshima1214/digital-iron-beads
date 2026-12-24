import { Dimensions, useWindowDimensions } from 'react-native';

import { cellPt, chooseStageLayout, phoneMaxCells, phonePtPerInch, PLATE_CELLS, ptPerInchFor, type ScreenInfo } from '@/core/physical';
import { isPad, isPhone, isWeb, modelId, modelName, webPpi } from '@/platform/device';
import { useSettings } from '@/state/settings';

/** iPad 横向きで横に置くパネルの幅 */
export const SIDE_PANEL_W = 360;

/** iPhone のポイント密度。Web（?phone=1）は ?ppi= があればその値、なければ CSS の 96 */
// 今の画面の短い辺（pt）。「画面表示の拡大」がオンだと本来の幅より狭いので、その分を補正する
const screen = Dimensions.get('screen');
const phonePpi = isWeb ? (webPpi ?? 96) : phonePtPerInch(modelId, Math.min(screen.width, screen.height));

const density = webPpi ? { ptPerInch: webPpi, known: true } : ptPerInchFor(modelId, modelName, isWeb);

export interface DeviceLayout {
  isPad: boolean;
  landscape: boolean;
  /** iPad のときだけ：実寸の1マスの大きさ（pt） */
  physicalCell: number | null;
  /** iPhone のときだけ：実寸の1マスの大きさ（pt）。実寸で描くのは画面に入る 14 以下の作品だけ（core/physical の phonePhysical） */
  phoneCell: number | null;
  /** iPhone のときだけ：実寸で入るいちばん大きい作品サイズ */
  phoneMax: number | null;
  /** 端末の画面（作品サイズを選ぶときの案内に使う） */
  screen: ScreenInfo;
  /** iPad の画面配置：side = 左右、stacked = パネルが上、compact = 上に1行の薄いパネル */
  stage: 'side' | 'stacked' | 'compact';
  panelSide: 'left' | 'right';
  /** 実寸の微調整が必要か（機種が推測で、まだ調整していない） */
  needsCalibration: boolean;
}

/** plateCells：使うプレートの1辺のピンの数（S = 14、L = 29）。iPad のパネルの置き場所が変わる */
export function useDeviceLayout(plateCells = PLATE_CELLS): DeviceLayout {
  const { width, height } = useWindowDimensions();
  const settings = useSettings((s) => s.settings);
  const physicalCell = isPad ? cellPt(density.ptPerInch, settings.calibration) : null;
  const phoneCell = isPhone ? cellPt(phonePpi, settings.calibration) : null;
  const short = Math.min(width, height);
  return {
    isPad,
    landscape: width > height,
    physicalCell,
    phoneCell,
    phoneMax: phoneCell ? phoneMaxCells(phoneCell, short) : null,
    screen: { kind: physicalCell ? 'pad' : phoneCell ? 'phone' : 'other', cell: physicalCell ?? phoneCell ?? 0, short, long: Math.max(width, height) },
    stage: physicalCell ? chooseStageLayout({ winW: width, winH: height, cell: physicalCell, panelW: SIDE_PANEL_W, cells: plateCells }) : 'stacked',
    panelSide: settings.panelSide,
    needsCalibration: isPad && !settings.calibrated && !density.known,
  };
}

export { density };
