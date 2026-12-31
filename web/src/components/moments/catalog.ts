import type { TokenReport } from '@shared/types/report';

export const DEFAULT_FOOTER_LINK = 'github.com/lida408/tokenglass';

export const titles = {
  total: ['年度总量', 'Annual volume'],
  value: ['美元折算与缓存省金', 'API value & cache savings'],
  literature: ['文献与产出换算', 'Literary & output scale'],
  models: ['模型排行', 'Model ranking'],
  days: ['活跃与连续天数', 'Active & streak days'],
  finale: ['岁末纪念', 'Year-end finale'],
  overview: ['用量总览', 'Overview'],
  trend: ['起起伏伏', 'Ups and downs'],
  peak: ['最忙的一天', 'The busiest day'],
  task: ['最长单次运转', 'The longest run'],
  longest: ['最长连续活跃', 'Best streak'],
  current: ['年末连续活跃', 'Current streak'],
  day: ['墨点岁时图', 'Ink-dot calendar'],
  week: ['每周用量', 'Weekly activity'],
  cumulative: ['累计走势', 'Cumulative usage'],
  tools: ['工具排行', 'Tools'],
  providers: ['服务商排行', 'Providers'],
  projects: ['项目排行', 'Projects'],
  mix: ['Token 去向', 'Token mix'],
  cache: ['提示词缓存', 'Prompt cache'],
  cost: ['费用估算', 'Cost estimate'],
  sessions: ['往返交互', 'Back and forth'],
  hours: ['昼夜节律', 'Daily rhythm'],
  source: ['数字从哪来', 'Data sources'],
} as const;

export const CARDS = titles;

export type Section = keyof typeof titles;
export type CardId = Section;
export type Size = 4 | 6 | 9;
export type PresetTheme = 'balanced' | 'peaks' | 'stack';

export const PRESET_THEMES: readonly {
  id: PresetTheme;
  zh: string;
  en: string;
  hintZh: string;
  hintEn: string;
}[] = [
  { id: 'balanced', zh: '年终六景', en: 'The year', hintZh: '总量、省金、文献、模型、岁时、岁末，一次讲全', hintEn: 'Volume, savings, books, models, calendar and finale' },
  { id: 'peaks', zh: '高光时刻', en: 'High points', hintZh: '最忙的一天、最长运转、连续活跃', hintEn: 'Busiest day, longest run, best streak' },
  { id: 'stack', zh: '幕后账本', en: 'Backstage', hintZh: '模型、工具与 Token 去向', hintEn: 'Models, tools and where tokens went' },
];

export const localOnly: Section[] = [
  'value',
  'models',
  'providers',
  'projects',
  'mix',
  'cache',
  'cost',
  'sessions',
  'hours',
];

export type ArtOptions = {
  report: TokenReport;
  lang: 'zh' | 'en';
  light: boolean;
  hideCost: boolean;
  privacy: boolean;
  /** Optional colophon link rendered bottom-right. Defaults to DEFAULT_FOOTER_LINK; empty string hides it. */
  footerLink?: string;
};

export function available({ report, hideCost }: ArtOptions): Section[] {
  const local = report.localDetail ?? report;
  const visibleToolsCount = report.byTool.filter((t) => t.tool !== 'openclaw').length;
  const hasPrompt =
    local.summary.inputTokens + local.summary.cacheReadTokens + local.summary.cacheWriteTokens > 0;
  return (Object.keys(titles) as Section[]).filter((k) => {
    if (k === 'value') {
      return local.summary.totalCostUsd > 0 || local.summary.cacheSavedUsd > 0 || hasPrompt;
    }
    if (k === 'literature' || k === 'finale') return report.summary.totalTokens > 0;
    if (k === 'days') return report.summary.activeDays > 0 || report.dailySeries.length > 0;
    if (k === 'cost') return !hideCost && local.summary.totalCostUsd > 0;
    if (k === 'task') return (report.summary.longestTask?.durationMs ?? 0) > 0;
    if (k === 'peak') return !!report.summary.peakDay && report.summary.peakDay.totalTokens > 0;
    if (k === 'projects') return local.byProject.length > 0;
    if (k === 'tools') return visibleToolsCount > 0;
    if (k === 'models') return local.byModel.length > 0;
    if (k === 'providers') return local.byProvider.length > 0;
    if (k === 'sessions') return local.summary.totalRequests > 0 || local.summary.totalSessions > 0;
    if (k === 'hours') return local.hourlyMatrix.some((row) => row.some((v) => v.totalTokens > 0));
    if (k === 'cache') return hasPrompt;
    if (localOnly.includes(k)) return local.summary.totalTokens > 0;
    return true;
  });
}

export const availableCards = available;

export function bestSize(count: number, preferred: Size = 6): Size {
  if (preferred === 9 && count >= 9) return 9;
  if (preferred >= 6 && count >= 6) return 6;
  return 4;
}

export function preset(opts: ArtOptions, n: Size, theme: PresetTheme = 'balanced'): Section[] {
  const choices = available(opts);
  const templates: Record<PresetTheme, Record<Size, Section[]>> = {
    balanced: {
      4: ['total', 'value', 'literature', 'days'],
      6: ['total', 'value', 'literature', 'models', 'days', 'finale'],
      9: ['total', 'value', 'literature', 'models', 'days', 'peak', 'task', 'hours', 'finale'],
    },
    peaks: {
      4: ['total', 'peak', 'task', 'days'],
      6: ['total', 'peak', 'task', 'days', 'week', 'finale'],
      9: ['total', 'overview', 'trend', 'peak', 'task', 'longest', 'current', 'week', 'finale'],
    },
    stack: {
      4: ['total', 'value', 'models', 'tools'],
      6: ['total', 'value', 'models', 'tools', 'mix', 'hours'],
      9: ['total', 'value', 'models', 'tools', 'providers', 'projects', 'mix', 'sessions', 'source'],
    },
  };
  const main = templates[theme][n];
  return [...new Set([...main, ...choices])].filter((k) => choices.includes(k)).slice(0, n);
}

export function move(list: Section[], i: number, j: number): Section[] {
  const next = [...list];
  const a = next[i];
  const b = next[j];
  if (a === undefined || b === undefined) return next;
  next[i] = b;
  next[j] = a;
  return next;
}
