import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  Download,
  EyeOff,
  FileCode2,
  Github,
  Grid2x2,
  Loader2,
  Lock,
  Moon,
  Receipt,
  Share2,
  Sparkles,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import {
  RATIO_PRESETS,
  type AspectRatioId,
  type ShareCardRenderProps,
  type ShareStudioProps,
  type ShareTemplateId,
} from './types';
import {
  buildGithubMarkdownSnippet,
  copyToClipboard,
  downloadTextFile,
  exportCardToPng,
  generateGithubSvgCard,
  generateSocialCaption,
  formatTokensCompact,
  formatPercent,
  normalizeHandle,
} from './utils';
import { getToolLabel } from '@shared/core/pricing';
import { mergeDetailForShowcase } from '../../utils/format';
import { durationLabel } from '../overview/activity';
import { ActivityCard } from './templates/ActivityCard';
import { ThermalReceiptCard } from './templates/ThermalReceiptCard';
import { ObsidianWrappedCard } from './templates/ObsidianWrappedCard';
import { SwissEditorialCard } from './templates/SwissEditorialCard';
import { GithubProfileCard } from './templates/GithubProfileCard';

interface TemplateMeta {
  id: ShareTemplateId;
  titleEn: string;
  titleZh: string;
  descEn: string;
  descZh: string;
  swatchBg: string;
  swatchAccent: string;
  swatchBorder: string;
}

const TEMPLATES: TemplateMeta[] = [
  {
    id: 'activity',
    titleEn: 'Activity profile',
    titleZh: '用量档案',
    descEn: 'Five key records and a calendar, on one page',
    descZh: '五项纪录配一张日历，一页看完',
    swatchBg: '#F4EFE6',
    swatchAccent: '#B83B2A',
    swatchBorder: '#C9BCA8',
  },
  {
    id: 'receipt',
    titleEn: 'Thermal Receipt',
    titleZh: '购物小票',
    descEn: 'Your AI usage, itemised like groceries',
    descZh: '像买菜一样，把用量逐项列清',
    swatchBg: '#FAF6EB',
    swatchAccent: '#B91C1C',
    swatchBorder: '#D6CEB8',
  },
  {
    id: 'wrapped',
    titleEn: 'Pine Soot Wrapped',
    titleZh: '松烟封面',
    descEn: 'A quiet dark cover with a touch of cinnabar',
    descZh: '松烟墨底，点一笔朱砂',
    swatchBg: '#131210',
    swatchAccent: '#C94A38',
    swatchBorder: '#413B33',
  },
  {
    id: 'swiss',
    titleEn: 'Swiss Editorial',
    titleZh: '瑞士网格海报',
    descEn: 'Ivory paper, large type, strict grid',
    descZh: '骨白纸、大字号，横平竖直',
    swatchBg: '#F4F0E6',
    swatchAccent: '#E11D48',
    swatchBorder: '#18181B',
  },
  {
    id: 'github',
    titleEn: 'GitHub Profile',
    titleZh: 'GitHub 卡片',
    descEn: 'An SVG card for your profile README',
    descZh: '放进个人主页 README 的 SVG 卡片',
    swatchBg: '#0D1117',
    swatchAccent: '#3FB950',
    swatchBorder: '#30363D',
  },
];

type FeedbackKey = 'png' | 'svg-copy' | 'svg-dl' | 'md-copy' | 'caption' | 'cli' | null;

type ControlledShareStudioProps = ShareStudioProps & {
  hideCost?: boolean;
  onToggleHideCost?: () => void;
  handle?: string;
  onChangeHandle?: (next: string) => void;
};

export function ShareStudio({
  report,
  lang,
  theme,
  privacyMode,
  onTogglePrivacy,
  hideCost: controlledHideCost,
  onToggleHideCost,
  handle: controlledHandle,
  onChangeHandle,
  onClose,
  onDownloadFloatingHtml,
}: ControlledShareStudioProps) {
  const isDark = theme === 'dark';
  const [template, setTemplate] = useState<ShareTemplateId>('activity');
  const [ratio, setRatio] = useState<AspectRatioId>('16:9');
  const [localHandle, setLocalHandle] = useState<string>('');
  const [localHideCost, setLocalHideCost] = useState<boolean>(false);
  const handle = controlledHandle ?? localHandle;
  const setHandle = onChangeHandle ?? setLocalHandle;
  const hideCost = controlledHideCost ?? localHideCost;
  const handleToggleHideCost = onToggleHideCost ?? (() => setLocalHideCost((v) => !v));
  const [cardTheme, setCardTheme] = useState<'dark' | 'light'>(theme);
  const [captionLang, setCaptionLang] = useState<'en' | 'zh'>(lang);
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackKey>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(760);

  // Sync default caption language and GitHub card theme when app toggles change
  useEffect(() => {
    setCaptionLang(lang);
  }, [lang]);

  useEffect(() => {
    setCardTheme(theme);
  }, [theme]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setStageWidth(rect.width);
      }
    };

    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateSize());
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const flashFeedback = useCallback((key: FeedbackKey) => {
    setFeedback(key);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === key ? null : prev));
    }, 2200);
  }, []);

  const preset = useMemo(
    () => RATIO_PRESETS.find((r) => r.id === ratio) ?? RATIO_PRESETS[0],
    [ratio],
  );

  // Compute crisp proportional scale so card fits cleanly inside stage on desktop & 390px mobile
  const maxStageHeight = ratio === '9:16' ? 620 : ratio === '4:5' ? 600 : ratio === '1:1' ? 560 : 520;
  const availWidth = Math.max(240, stageWidth - 32);
  const scale = Math.min(availWidth / preset.width, maxStageHeight / preset.height, 1);
  const scaledW = Math.round(preset.width * scale);
  const scaledH = Math.round(preset.height * scale);

  const showcaseReport = useMemo(() => mergeDetailForShowcase(report), [report]);

  const cardProps: ShareCardRenderProps = useMemo(
    () => ({
      report: template === 'activity' ? report : showcaseReport,
      ratio,
      width: preset.width,
      height: preset.height,
      lang,
      handle,
      privacyMode,
      hideCost,
      cardTheme,
    }),
    [template, report, showcaseReport, ratio, preset.width, preset.height, lang, handle, privacyMode, hideCost, cardTheme],
  );

  const githubSvg = useMemo(
    () =>
      generateGithubSvgCard(showcaseReport, {
        theme: cardTheme,
        lang,
        handle,
        privacy: privacyMode,
        hideCost,
      }),
    [showcaseReport, cardTheme, lang, handle, privacyMode, hideCost],
  );

  const captionText = useMemo(() => {
    if (template !== 'activity') return generateSocialCaption(showcaseReport, {lang:captionLang,handle,hideCost});
    const {meta,summary:s} = report;
    const detail = report.localDetail?.summary ?? s;
    const zh = captionLang === 'zh';
    const tool = meta.selectedTool ? getToolLabel(meta.selectedTool) : zh ? '全部工具' : 'All tools';
    const scope = meta.mode === 'demo' ? zh ? '演示数据' : 'Demo'
      : meta.account ? (
        meta.account.cached ? zh ? '账号快照' : 'Saved account'
        : meta.selectedTool === 'codex' ? zh ? 'Codex 官方' : 'Codex account'
        : zh ? '官方 + 本机' : 'Account + local'
      )
      : s.manualTokens ? zh ? '本机与补录' : 'Local + manual' : zh ? '本机记录' : 'Local records';
    const count = (n:number) => formatTokensCompact(n,captionLang);
    const peak = s.peakDay ? count(s.peakDay.totalTokens) + (s.peakDay.date ? ' (' + s.peakDay.date + ')' : '') : '—';
    const time = durationLabel(s.longestTask?.durationMs,captionLang);
    const hit = detail.inputTokens + detail.cacheReadTokens + detail.cacheWriteTokens > 0 ? formatPercent(detail.cacheHitRate) : '—';
    const hitLabelZh = meta.account ? '本机缓存命中率' : '缓存命中率';
    const hitLabelEn = meta.account ? 'Local cache hit' : 'Cache hit rate';
    return [
      [normalizeHandle(handle),tool,scope].filter(Boolean).join(' · '),
      meta.startDate + ' – ' + meta.endDate,
      zh ? `累计 ${count(s.totalTokens)} Tokens，最忙的一天 ${peak}` : `${count(s.totalTokens)} tokens · Busiest day ${peak}`,
      zh ? `最长一口气 ${time}，活跃 ${s.activeDays} 天` : `Longest run ${time} · ${s.activeDays} active days`,
      zh ? `最长连续 ${s.longestStreak} 天，当前连续 ${s.currentStreak} 天，${hitLabelZh} ${hit}`
        : `Best streak ${s.longestStreak} days · Current ${s.currentStreak} days · ${hitLabelEn} ${hit}`,
      '#TokenGlass',
    ].join('\n');
  },[report, showcaseReport, captionLang, handle, hideCost, template]);

  const readmeMarkdown = useMemo(() => buildGithubMarkdownSnippet(handle), [handle]);

  const cliCommand = useMemo(() => {
    const parts = ['npx -y github:lida408/tokenglass export --format svg -o tokenglass.svg'];
    if (cardTheme === 'light') parts.push('--theme light');
    if (lang === 'zh') parts.push('--lang zh');
    if (privacyMode) parts.push('--privacy');
    if (handle.trim()) parts.push(`--handle "${handle.trim()}"`);
    return parts.join(' ');
  }, [cardTheme, lang, privacyMode, handle]);

  const handleDownloadPng = useCallback(async () => {
    if (!cardRef.current || isExportingPng) return;
    setIsExportingPng(true);
    setExportError(null);
    try {
      const ratioSlug = ratio.replace(':', 'x');
      const filename = `tokenglass-${template}-${ratioSlug}-${report.meta.endDate}.png`;
      await exportCardToPng(cardRef.current, preset.width, preset.height, filename);
      flashFeedback('png');
    } catch (err) {
      setExportError(
        lang === 'zh'
          ? '图片没能存下来。请再试一次，或改用 GitHub 卡片的 SVG。'
          : 'The image could not be saved. Try again, or use the GitHub card as SVG.',
      );
      console.error('TokenGlass PNG export error:', err);
    } finally {
      setIsExportingPng(false);
    }
  }, [isExportingPng, ratio, template, report.meta.endDate, preset.width, preset.height, flashFeedback, lang]);

  const handleDownloadSvg = useCallback(() => {
    downloadTextFile(
      githubSvg,
      `tokenglass-github-${cardTheme}-${report.meta.endDate}.svg`,
      'image/svg+xml;charset=utf-8',
    );
    flashFeedback('svg-dl');
  }, [githubSvg, cardTheme, report.meta.endDate, flashFeedback]);

  const handleCopySvg = useCallback(async () => {
    const ok = await copyToClipboard(githubSvg);
    if (ok) flashFeedback('svg-copy');
  }, [githubSvg, flashFeedback]);

  const handleCopyMarkdown = useCallback(async () => {
    const ok = await copyToClipboard(readmeMarkdown);
    if (ok) flashFeedback('md-copy');
  }, [readmeMarkdown, flashFeedback]);

  const handleCopyCaption = useCallback(async () => {
    const ok = await copyToClipboard(captionText);
    if (ok) flashFeedback('caption');
  }, [captionText, flashFeedback]);

  const handleCopyCli = useCallback(async () => {
    const ok = await copyToClipboard(cliCommand);
    if (ok) flashFeedback('cli');
  }, [cliCommand, flashFeedback]);

  // Colours come from the paper / pine-soot variables on .tg-app, so both themes share one set of classes
  const surfaceCls = 'bg-[var(--panel)] border-[color:var(--line)]';
  const subSurfaceCls = 'bg-[var(--layer)] border-[color:var(--line)]';
  const mutedTextCls = 'text-[color:var(--secondary)]';
  const selectedCls = 'bg-[var(--soft)] border-[color:var(--accent)]';
  const doneCls = 'bg-[var(--soft)] border-[color:var(--accent)] text-[color:var(--accent-text)]';
  const quietBtnCls = 'bg-[var(--raised)] border-[color:var(--rule)] hover:border-[color:var(--accent)]';
  const stageBgCls = 'bg-[var(--layer)]';

  const renderTemplateIcon = (id: ShareTemplateId) => {
    switch (id) {
      case 'activity': return <Activity className="w-4 h-4"/>;
      case 'receipt':
        return <Receipt className="w-4 h-4" />;
      case 'wrapped':
        return <Sparkles className="w-4 h-4" />;
      case 'swiss':
        return <Grid2x2 className="w-4 h-4" />;
      case 'github':
        return <Github className="w-4 h-4" />;
    }
  };

  const renderActiveCard = () => {
    switch (template) {
      case 'activity': return <ActivityCard {...cardProps}/>;
      case 'receipt':
        return <ThermalReceiptCard {...cardProps} />;
      case 'wrapped':
        return <ObsidianWrappedCard {...cardProps} />;
      case 'swiss':
        return <SwissEditorialCard {...cardProps} />;
      case 'github':
        return <GithubProfileCard {...cardProps} />;
    }
  };

  return (
    <section
      aria-label={lang === 'zh' ? '分享海报工坊' : 'Share Studio'}
      className="w-full max-w-[1400px] mx-auto pb-8"
    >
      {/* Top Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-md flex items-center justify-center border bg-[var(--soft)] border-[color:var(--line)] text-[color:var(--accent-text)]"
          >
            <Share2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              {lang === 'zh' ? '海报工坊' : 'Share Studio'}
            </h2>
            <p className={`text-xs sm:text-sm ${mutedTextCls}`}>
              {lang === 'zh'
                ? '挑一款样式，定一个尺寸，就能存成高清图。'
                : 'Pick a style, choose a size, save a crisp image.'}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${subSurfaceCls} hover:opacity-85`}
          >
            <X className="w-3.5 h-3.5" />
            {lang === 'zh' ? '返回总览' : 'Back to overview'}
          </button>
        )}
      </div>

      {/* Main Responsive Two-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7/12): Live Interactive Preview Stage + Ready-to-Post Social Caption */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-5 min-w-0">
          {/* Preview Frame */}
          <div className={`rounded-2xl border overflow-hidden ${surfaceCls}`}>
            {/* Stage Status Strip */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b text-xs border-[color:var(--line)]"
            >
              <div className="flex items-center gap-2 font-mono">
                <span className="inline-block w-1.5 h-1.5 bg-[var(--accent)]" />
                <span className="font-semibold">
                  {TEMPLATES.find((t) => t.id === template)?.[lang === 'zh' ? 'titleZh' : 'titleEn']}
                </span>
                <span className={mutedTextCls}>·</span>
                <span className={mutedTextCls}>
                  {preset.width * 2} × {preset.height * 2} px
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px]">
                {privacyMode && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${subSurfaceCls}`}
                  >
                    <Lock className="w-3 h-3" />
                    {lang === 'zh' ? '项目名已隐去' : 'Names masked'}
                  </span>
                )}
                {hideCost && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${subSurfaceCls}`}
                  >
                    <EyeOff className="w-3 h-3" />
                    {lang === 'zh' ? '金额已隐去' : 'Costs hidden'}
                  </span>
                )}
              </div>
            </div>

            {/* Live Scaled Atelier Stage */}
            <div
              ref={stageRef}
              className={`w-full min-h-[340px] sm:min-h-[420px] p-4 flex items-center justify-center overflow-hidden ${stageBgCls}`}
            >
              {/* Outer box matches exact visual scaled size so layout has zero clipping or dead space */}
              <div
                style={{
                  width: `${scaledW}px`,
                  height: `${scaledH}px`,
                  position: 'relative',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  boxShadow: isDark
                    ? '0 18px 40px rgba(0, 0, 0, 0.45), 0 0 0 1px #2E2A25'
                    : '0 16px 36px rgba(60, 46, 28, 0.14), 0 0 0 1px #DDD4C5',
                }}
              >
                {/* Scale wrapper — NEVER passed directly to html-to-image */}
                <div
                  style={{
                    width: `${preset.width}px`,
                    height: `${preset.height}px`,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                  }}
                >
                  {/* Canonical untransformed export node */}
                  <div
                    ref={cardRef}
                    data-testid="share-card-canvas"
                    style={{
                      width: `${preset.width}px`,
                      height: `${preset.height}px`,
                      overflow: 'hidden',
                    }}
                  >
                    {renderActiveCard()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Ready-to-Post Social Caption Card */}
          <div className={`rounded-2xl border p-4 sm:p-5 ${surfaceCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-semibold">
                  {lang === 'zh' ? '配一段文字' : 'A caption to go with it'}
                </h3>
                <p className={`text-xs ${mutedTextCls}`}>
                  {lang === 'zh'
                    ? '按你眼下选的工具和时间写好了，复制就能用'
                    : 'Written from your current tool and dates, ready to copy'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {/* Caption Language Toggle */}
                <div
                  className={`inline-flex rounded-lg border p-0.5 text-xs font-mono ${subSurfaceCls}`}
                >
                  <button
                    type="button"
                    onClick={() => setCaptionLang('en')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      captionLang === 'en'
                        ? 'bg-[var(--btn)] text-[color:var(--btn-ink)] font-bold'
                        : mutedTextCls
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setCaptionLang('zh')}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                      captionLang === 'zh'
                        ? 'bg-[var(--btn)] text-[color:var(--btn-ink)] font-bold'
                        : mutedTextCls
                    }`}
                  >
                    中文
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    feedback === 'caption'
                      ? doneCls
                      : quietBtnCls
                  }`}
                >
                  {feedback === 'caption' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {lang === 'zh' ? '已复制' : 'Copied'}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {lang === 'zh' ? '复制配文' : 'Copy Caption'}
                    </>
                  )}
                </button>
              </div>
            </div>

            <pre
              className={`whitespace-pre-wrap break-words rounded-[3px] border p-3.5 text-xs sm:text-[13px] leading-relaxed font-serif ${subSurfaceCls}`}
            >
              {captionText}
            </pre>
          </div>
        </div>

        {/* RIGHT COLUMN (5/12): Controls & One-Click Export Panel */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-4 min-w-0">
          {/* 1. Template Picker */}
          <div className={`rounded-2xl border p-4 ${surfaceCls}`}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono font-bold uppercase tracking-wider opacity-80">
                {lang === 'zh' ? '1. 挑一款样式' : '1. Pick a style'}
              </span>
              <span className={`text-[11px] font-mono ${mutedTextCls}`}>{lang === 'zh' ? `共 ${TEMPLATES.length} 款` : `${TEMPLATES.length} styles`}</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {TEMPLATES.map((t) => {
                const active = template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`template-btn-${t.id}`}
                    onClick={() => setTemplate(t.id)}
                    className={`text-left rounded-xl border p-3 transition cursor-pointer flex flex-col gap-2 ${t.id === 'activity' ? 'col-span-2' : ''} ${
                      active ? selectedCls : `${subSurfaceCls} hover:border-[color:var(--rule)]`
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      {/* Visual Palette Swatch */}
                      <div
                        className="w-8 h-5 rounded-md flex items-center justify-end pr-1"
                        style={{
                          backgroundColor: t.swatchBg,
                          border: `1px solid ${t.swatchBorder}`,
                        }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: t.swatchAccent }}
                        />
                      </div>
                      <span className={active ? 'text-[color:var(--accent-text)]' : mutedTextCls}>
                        {renderTemplateIcon(t.id)}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-snug">
                        {lang === 'zh' ? t.titleZh : t.titleEn}
                      </div>
                      <div className={`text-[11px] leading-tight mt-0.5 ${mutedTextCls}`}>
                        {lang === 'zh' ? t.descZh : t.descEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Aspect Ratio Presets */}
          <div className={`rounded-2xl border p-4 ${surfaceCls}`}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono font-bold uppercase tracking-wider opacity-80">
                {lang === 'zh' ? '2. 定一个尺寸' : '2. Choose a size'}
              </span>
              <span className={`text-[11px] font-mono ${mutedTextCls}`}>
                {preset.width}×{preset.height}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              {RATIO_PRESETS.map((r) => {
                const active = ratio === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`ratio-btn-${r.id}`}
                    onClick={() => setRatio(r.id)}
                    className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                      active ? selectedCls : `${subSurfaceCls} hover:border-[color:var(--rule)]`
                    }`}
                  >
                    <div className="font-mono text-xs font-bold">
                      {lang === 'zh' ? r.labelZh : r.labelEn}
                    </div>
                    <div className={`text-[11px] mt-0.5 ${active ? 'opacity-90' : mutedTextCls}`}>
                      {lang === 'zh' ? r.platformZh : r.platformEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Personalize & Privacy Controls */}
          <div className={`rounded-2xl border p-4 flex flex-col gap-3.5 ${surfaceCls}`}>
            <span className="text-xs font-mono font-bold uppercase tracking-wider opacity-80">
              {lang === 'zh' ? '3. 署名与隐私' : '3. Name and privacy'}
            </span>

            {/* Custom Handle */}
            <div>
              <label
                htmlFor="tokenglass-handle-input"
                className={`block text-xs font-medium mb-1.5 ${mutedTextCls}`}
              >
                {lang === 'zh' ? '想署的名字，留空也行' : 'Name to show (optional)'}
              </label>
              <input
                id="tokenglass-handle-input"
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                maxLength={28}
                placeholder={lang === 'zh' ? '例如 @yourhandle' : 'e.g. @yourhandle'}
                className="w-full rounded-lg border px-3 py-2 text-sm font-mono outline-none transition bg-[var(--raised)] border-[color:var(--rule)] placeholder:text-[color:var(--muted)] focus:border-[color:var(--accent)]"
              />
            </div>

            {/* Privacy Mask Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={privacyMode}
              onClick={onTogglePrivacy}
              className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${subSurfaceCls}`}
            >
              <div className="flex items-center gap-2.5 text-left">
                <Lock className={`w-4 h-4 ${privacyMode ? 'text-[color:var(--accent-text)]' : mutedTextCls}`} />
                <div>
                  <div className="text-xs font-semibold">
                    {lang === 'zh' ? '隐去项目名' : 'Mask project names'}
                  </div>
                  <div className={`text-[11px] ${mutedTextCls}`}>
                    {lang === 'zh' ? '用代号换下真实项目名' : 'Real names are swapped for placeholders'}
                  </div>
                </div>
              </div>
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition flex items-center ${
                  privacyMode ? 'bg-[var(--accent)] justify-end' : 'bg-[var(--rule)] justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
              </span>
            </button>

            {/* Hide Dollar Cost Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={hideCost}
              onClick={handleToggleHideCost}
              className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${subSurfaceCls}`}
            >
              <div className="flex items-center gap-2.5 text-left">
                <EyeOff className={`w-4 h-4 ${hideCost ? 'text-[color:var(--accent-text)]' : mutedTextCls}`} />
                <div>
                  <div className="text-xs font-semibold">
                    {lang === 'zh' ? '隐去金额' : 'Hide costs'}
                  </div>
                  <div className={`text-[11px] ${mutedTextCls}`}>
                    {lang === 'zh'
                      ? '只留 Token 用量，不提钱'
                      : 'Show token volume, leave money out'}
                  </div>
                </div>
              </div>
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition flex items-center ${
                  hideCost ? 'bg-[var(--accent)] justify-end' : 'bg-[var(--rule)] justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
              </span>
            </button>

            {/* GitHub Card Theme Switcher (visible when GitHub template is active) */}
            {(template === 'github' || template === 'activity') && (
              <div className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${subSurfaceCls}`}>
                <span className="text-xs font-semibold">
                  {lang === 'zh' ? '卡片底色' : 'Card background'}
                </span>
                <div className="inline-flex rounded-lg border border-[color:var(--line)] overflow-hidden text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setCardTheme('dark')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 transition cursor-pointer ${
                      cardTheme === 'dark'
                        ? 'bg-[#1B1917] text-[#EFE9DE] font-bold'
                        : mutedTextCls
                    }`}
                  >
                    <Moon className="w-3 h-3" />
                    {lang === 'zh' ? '松烟' : 'Dark'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardTheme('light')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 transition cursor-pointer ${
                      cardTheme === 'light'
                        ? 'bg-[#FDFBF6] text-[#1C1A18] font-bold'
                        : mutedTextCls
                    }`}
                  >
                    <Sun className="w-3 h-3" />
                    {lang === 'zh' ? '宣纸' : 'Light'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 4. One-Click Export Actions */}
          <div className={`rounded-2xl border p-4 flex flex-col gap-3 ${surfaceCls}`}>
            <span className="text-xs font-mono font-bold uppercase tracking-wider opacity-80">
              {lang === 'zh' ? '4. 带走它' : '4. Take it with you'}
            </span>

            {/* Primary CTA: Download High-Res 2x PNG */}
            <button
              type="button"
              data-testid="download-png-btn"
              disabled={isExportingPng}
              onClick={handleDownloadPng}
              className="w-full py-3 px-4 rounded-xl bg-[var(--btn)] hover:bg-[var(--btn-hover)] disabled:opacity-60 text-[color:var(--btn-ink)] font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {isExportingPng ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {lang === 'zh' ? '正在出图…' : 'Preparing the image…'}
                </>
              ) : feedback === 'png' ? (
                <>
                  <Check className="w-4 h-4" />
                  {lang === 'zh' ? '图片已存好' : 'Image saved'}
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  {lang === 'zh' ? '存为高清图片（PNG）' : 'Save as high-res PNG'}
                </>
              )}
            </button>

            {exportError && (
              <p className="text-xs text-[color:var(--accent-text)] font-medium">{exportError}</p>
            )}

            {/* Standalone Interactive 3D Floating HTML Card */}
            {onDownloadFloatingHtml && (
              <button
                type="button"
                onClick={onDownloadFloatingHtml}
                className={`w-full py-2.5 px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${quietBtnCls}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {lang === 'zh'
                    ? '存一张会动的立体卡片（网页文件）'
                    : 'Save a moving 3D card (.html)'}
                </span>
              </button>
            )}

            {/* GitHub README SVG Export Row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="copy-svg-btn"
                onClick={handleCopySvg}
                className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  feedback === 'svg-copy'
                    ? doneCls
                    : quietBtnCls
                }`}
              >
                {feedback === 'svg-copy' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {lang === 'zh' ? '已复制 SVG' : 'SVG Copied'}
                  </>
                ) : (
                  <>
                    <FileCode2 className="w-3.5 h-3.5" />
                    {lang === 'zh' ? '复制 SVG 代码' : 'Copy SVG'}
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="download-svg-btn"
                onClick={handleDownloadSvg}
                className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  feedback === 'svg-dl'
                    ? doneCls
                    : quietBtnCls
                }`}
              >
                {feedback === 'svg-dl' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {lang === 'zh' ? '已保存 .svg' : 'Saved .svg'}
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    {lang === 'zh' ? '下载 .svg' : 'Download .svg'}
                  </>
                )}
              </button>
            </div>

            {/* Copy GitHub README Markdown Snippet */}
            <button
              type="button"
              data-testid="copy-md-btn"
              onClick={handleCopyMarkdown}
              className={`w-full py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
                feedback === 'md-copy'
                  ? doneCls
                  : subSurfaceCls
              }`}
            >
              {feedback === 'md-copy' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  {lang === 'zh' ? '已复制，粘进 README 即可' : 'Copied. Paste it into your README'}
                </>
              ) : (
                <>
                  <Code2 className="w-3.5 h-3.5" />
                  {lang === 'zh' ? '复制 GitHub README 嵌入代码' : 'Copy GitHub README Markdown'}
                </>
              )}
            </button>

            {/* Quick CLI Command Copy Pill */}
            <button
              type="button"
              onClick={handleCopyCli}
              title={cliCommand}
              className={`w-full rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 transition cursor-pointer ${subSurfaceCls} hover:border-[color:var(--accent)]`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Terminal className="w-3.5 h-3.5 text-[color:var(--accent-text)] shrink-0" />
                <code className="text-[11px] font-mono truncate opacity-85">{cliCommand}</code>
              </div>
              <span className="text-[10px] font-mono font-bold text-[color:var(--accent-text)] shrink-0">
                {feedback === 'cli' ? (lang === 'zh' ? '已复制' : 'COPIED') : lang === 'zh' ? '复制' : 'COPY'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default ShareStudio;
