import type { TokenReport } from '@shared/types/report';

export interface ShareStudioProps {
  report: TokenReport;
  lang: 'en' | 'zh';
  theme: 'dark' | 'light';
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  onClose?: () => void;
  onDownloadFloatingHtml?: () => void;
}

export type ShareTemplateId = 'activity' | 'receipt' | 'wrapped' | 'swiss' | 'github';

export type AspectRatioId = '16:9' | '1:1' | '4:5' | '9:16';

export interface AspectRatioPreset {
  id: AspectRatioId;
  width: number;
  height: number;
  labelEn: string;
  labelZh: string;
  platformEn: string;
  platformZh: string;
}

export const RATIO_PRESETS: AspectRatioPreset[] = [
  {
    id: '16:9',
    width: 960,
    height: 540,
    labelEn: '16:9',
    labelZh: '16:9',
    platformEn: 'X / LinkedIn',
    platformZh: 'X / 横版配图',
  },
  {
    id: '1:1',
    width: 720,
    height: 720,
    labelEn: '1:1',
    labelZh: '1:1',
    platformEn: 'Moments / IG',
    platformZh: '朋友圈 / 方图',
  },
  {
    id: '4:5',
    width: 720,
    height: 900,
    labelEn: '4:5',
    labelZh: '4:5',
    platformEn: 'Xiaohongshu',
    platformZh: '小红书 / 竖图',
  },
  {
    id: '9:16',
    width: 600,
    height: 1066,
    labelEn: '9:16',
    labelZh: '9:16',
    platformEn: 'Stories / Poster',
    platformZh: '快拍 / 手机海报',
  },
];

export interface ShareCardRenderProps {
  report: TokenReport;
  ratio: AspectRatioId;
  width: number;
  height: number;
  lang: 'en' | 'zh';
  handle: string;
  privacyMode: boolean;
  hideCost: boolean;
  cardTheme: 'dark' | 'light';
}
