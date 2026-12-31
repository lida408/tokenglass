import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  FileCode2,
  Sparkles,
} from 'lucide-react';
import type { Lang } from '../../i18n/translations';
import type { RealmAtmosphere } from './SongAtmosphereGL';

interface FloatingStageDockProps {
  lang: Lang;
  atmosphere: RealmAtmosphere;
  onToggleAtmosphere: () => void;
  flipped: boolean;
  onToggleFlip: () => void;
  hideCost: boolean;
  onToggleHideCost: () => void;
  supplementCount: number;
  onOpenSupplement: () => void;
  onDownloadFloatingHtml: () => void;
  onExportStudioPng: () => void;
  exportingPng: boolean;
  onToggleCleanMode: () => void;
  onOpenShareStudio: () => void;
}

/**
 * Hand-drawn Song ink crescent moon & drifting mist wisp (Daylight -> enter Moonlit Night).
 */
function InkMoonCloudGlyph() {
  return (
    <svg
      viewBox="0 0 36 26"
      className="h-[22px] w-[32px] sm:h-[24px] sm:w-[36px]"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M21.8 4.4 C16.6 5.4, 14.0 10.2, 16.0 14.6 C17.7 18.2, 22.3 19.2, 25.4 17.0 C21.8 17.4, 18.4 14.8, 18.1 11.0 C17.9 7.8, 19.6 5.6, 21.8 4.4 Z"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.06"
      />
      <path
        d="M6.8 20.6 C11.2 19.5, 14.6 19.7, 18.5 20.6 C22.2 21.4, 25.8 20.4, 29.4 19.3"
        stroke="currentColor"
        strokeWidth="0.92"
        strokeLinecap="round"
        strokeOpacity="0.6"
      />
      <circle cx="26.8" cy="7.4" r="0.85" fill="currentColor" fillOpacity="0.65" />
    </svg>
  );
}

/**
 * Hand-drawn twin Song peaks & rising dawn halo (Moonlit Night -> return to Daylight Mist).
 */
function InkDawnPeaksGlyph() {
  return (
    <svg
      viewBox="0 0 36 26"
      className="h-[22px] w-[32px] sm:h-[24px] sm:w-[36px]"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M17.2 10.0 A3.6 3.6 0 0 1 23.6 10.2"
        stroke="currentColor"
        strokeWidth="1.0"
        strokeLinecap="round"
        fill="currentColor"
        fillOpacity="0.1"
      />
      <path
        d="M4.8 20.8 Q10.8 16.4, 14.5 11.2 Q15.2 10.3, 15.9 11.2 Q19.0 15.4, 22.6 18.0"
        stroke="currentColor"
        strokeWidth="1.08"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18.6 15.2 Q21.8 12.2, 24.2 13.6 Q27.0 15.8, 31.4 20.4"
        stroke="currentColor"
        strokeWidth="1.02"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.82"
      />
      <path
        d="M14.7 12.1 Q15.1 15.1, 16.5 17.6"
        stroke="currentColor"
        strokeWidth="0.85"
        strokeLinecap="round"
        strokeOpacity="0.4"
      />
    </svg>
  );
}

/**
 * Hand-drawn unfurling Xuan-paper silk wave (Flip 180 deg in the mountain wind).
 */
function InkScrollTurnGlyph({ flipped }: { flipped: boolean }) {
  return (
    <svg
      viewBox="0 0 36 26"
      className={`h-[22px] w-[32px] transition-transform duration-700 ease-out sm:h-[24px] sm:w-[36px] ${
        flipped ? '-scale-x-100' : ''
      }`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6.8 8.6 C12.8 5.2, 22.0 11.2, 29.2 6.8 C27.6 11.6, 27.5 14.4, 28.6 18.2 C21.8 21.0, 13.0 15.4, 7.4 18.8 C8.5 15.0, 8.4 12.0, 6.8 8.6 Z"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.06"
      />
      <path
        d="M11.6 13.6 C15.6 11.5, 20.2 14.4, 24.4 12.1"
        stroke="currentColor"
        strokeWidth="0.85"
        strokeLinecap="round"
        strokeOpacity="0.5"
      />
      <path
        d="M13.2 22.0 Q18.0 23.8, 23.4 21.6"
        stroke="currentColor"
        strokeWidth="0.85"
        strokeLinecap="round"
        strokeOpacity="0.44"
      />
    </svg>
  );
}

/**
 * Hand-drawn slender ink bamboo sprig + whisper brush plus mark (Year-End Supplement).
 */
function InkBambooSealGlyph() {
  return (
    <svg
      viewBox="0 0 36 26"
      className="h-[22px] w-[32px] sm:h-[24px] sm:w-[36px]"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M11.2 21.8 Q15.4 14.8, 22.0 6.2"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <path
        d="M15.8 14.6 Q10.8 12.0, 7.8 13.9 Q11.4 15.2, 15.8 14.6 Z"
        stroke="currentColor"
        strokeWidth="0.88"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M18.6 10.8 Q23.8 8.0, 27.0 9.6 Q23.2 11.4, 18.6 10.8 Z"
        stroke="currentColor"
        strokeWidth="0.88"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M23.8 17.6 H28.8 M26.3 15.1 V20.1"
        stroke="currentColor"
        strokeWidth="1.0"
        strokeLinecap="round"
        strokeOpacity="0.76"
      />
    </svg>
  );
}

/**
 * Hand-drawn auspicious drifting ink cloud + delicate downward seal mark (Collect & Export).
 */
function InkCloudCollectGlyph() {
  return (
    <svg
      viewBox="0 0 36 26"
      className="h-[22px] w-[32px] sm:h-[24px] sm:w-[36px]"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M7.2 16.4 C10.4 16.4, 12.2 14.4, 14.5 13.4 C15.2 9.6, 18.8 7.8, 22.2 9.1 C25.0 10.2, 26.0 13.4, 24.1 15.4 C22.8 16.8, 20.6 16.4, 20.2 14.9 C19.9 13.8, 21.0 12.9, 22.0 13.4"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.4 18.4 C16.0 18.4, 22.4 18.2, 28.4 16.5"
        stroke="currentColor"
        strokeWidth="0.92"
        strokeLinecap="round"
        strokeOpacity="0.62"
      />
      <path
        d="M18.0 20.0 V23.4 M16.3 21.8 L18.0 23.5 L19.7 21.8"
        stroke="currentColor"
        strokeWidth="0.95"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.7"
      />
    </svg>
  );
}

/**
 * Whisper-Quiet Hand-Drawn Ink-Line Minimalist Controls.
 * Zero pill boxes, zero harsh borders, zero bulky chrome —
 * custom Oriental ink-line micro-icons floating serenely directly over the cloud sea,
 * lifting gently with an antique ink-gold accent on hover.
 */
export function FloatingStageDock({
  lang,
  atmosphere,
  onToggleAtmosphere,
  flipped,
  onToggleFlip,
  hideCost,
  onToggleHideCost,
  supplementCount,
  onOpenSupplement,
  onDownloadFloatingHtml,
  onExportStudioPng,
  exportingPng,
  onToggleCleanMode,
  onOpenShareStudio,
}: FloatingStageDockProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isDay = atmosphere === 'day';

  useEffect(() => {
    if (!exportOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    window.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportOpen]);

  const itemTone = isDay
    ? 'text-[#36342F]/70 hover:text-[#161512] focus-visible:text-[#161512] hover:[filter:drop-shadow(0_2px_8px_rgba(156,120,56,0.22))]'
    : 'text-[#E6DEC9]/70 [filter:drop-shadow(0_1px_6px_rgba(0,0,0,0.45))] hover:text-[#FCF6E6] focus-visible:text-[#FCF6E6] hover:[filter:drop-shadow(0_0_14px_rgba(226,195,130,0.46))]';

  const goldAccent = isDay ? '#9C7838' : '#E2C382';
  const jadeAccent = isDay ? '#3D6A5A' : '#9DC2B0';
  const markColor = isDay ? 'rgba(156, 120, 56, 0.72)' : 'rgba(226, 195, 130, 0.85)';
  const menuDivider = isDay ? 'rgba(34, 33, 30, 0.075)' : 'rgba(244, 240, 228, 0.085)';

  return (
    <nav
      aria-label={lang === 'zh' ? '浮笺微控' : 'Scroll Stage Controls'}
      className="pointer-events-auto relative z-30 flex items-end justify-center gap-6 px-4 opacity-[0.84] transition-opacity duration-500 hover:opacity-100 focus-within:opacity-100 sm:gap-12 md:gap-14"
    >
      {/* 1. Day / Night Realm Toggle (青岚昼 <-> 太虚夜) */}
      <button
        type="button"
        onClick={onToggleAtmosphere}
        title={lang === 'zh' ? '切换昼夜双境 (D)' : 'Toggle Day / Night Realm (D)'}
        className={`tg-ink-dock-item focus:outline-none ${itemTone}`}
      >
        {isDay ? <InkMoonCloudGlyph /> : <InkDawnPeaksGlyph />}
        <span className="text-[10.5px] tracking-[0.22em]">
          {isDay
            ? lang === 'zh'
              ? '太虚夜'
              : 'Moonlit'
            : lang === 'zh'
              ? '青岚昼'
              : 'Daylight'}
        </span>
        <span
          className="tg-ink-dock-mark"
          style={{ backgroundColor: markColor }}
          aria-hidden="true"
        />
      </button>

      {/* 2. Flip Paper 180 deg in the Wind */}
      <button
        type="button"
        onClick={onToggleFlip}
        title={lang === 'zh' ? '翻看背面细目 (F)' : 'Flip scroll in the wind (F)'}
        data-active={flipped ? 'true' : undefined}
        className={`tg-ink-dock-item focus:outline-none ${itemTone}`}
      >
        <InkScrollTurnGlyph flipped={flipped} />
        <span className="text-[10.5px] tracking-[0.22em]">
          {flipped
            ? lang === 'zh'
              ? '回正面'
              : 'Front'
            : lang === 'zh'
              ? '翻背面'
              : 'Reverse'}
        </span>
        <span
          className="tg-ink-dock-mark"
          style={{ backgroundColor: markColor }}
          aria-hidden="true"
        />
      </button>

      {/* 3. Year-End Supplement */}
      <button
        type="button"
        onClick={onOpenSupplement}
        title={lang === 'zh' ? '补录云端或网页端用量' : 'Supplement cloud or web AI usage'}
        data-active={supplementCount > 0 ? 'true' : undefined}
        className={`tg-ink-dock-item focus:outline-none ${itemTone}`}
      >
        <span className="relative inline-flex">
          <InkBambooSealGlyph />
          {supplementCount > 0 && (
            <span
              className="absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: goldAccent,
                boxShadow: !isDay ? '0 0 8px rgba(226, 195, 130, 0.8)' : 'none',
              }}
              aria-hidden="true"
            />
          )}
        </span>
        <span className="flex items-center gap-1 text-[10.5px] tracking-[0.22em]">
          <span>{lang === 'zh' ? '补录' : 'Supplement'}</span>
          {supplementCount > 0 && (
            <span
              className="tg-num text-[9.5px] font-medium tracking-normal"
              style={{ color: goldAccent }}
            >
              ·{supplementCount}
            </span>
          )}
        </span>
        <span
          className="tg-ink-dock-mark"
          style={{ backgroundColor: markColor }}
          aria-hidden="true"
        />
      </button>

      {/* 4. Collect & Export Serene Popover */}
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setExportOpen((v) => !v)}
          aria-expanded={exportOpen}
          aria-haspopup="menu"
          title={lang === 'zh' ? '收藏浮笺或离线导出' : 'Collect artwork or export offline'}
          data-active={exportOpen ? 'true' : undefined}
          className={`tg-ink-dock-item focus:outline-none ${itemTone}`}
        >
          <InkCloudCollectGlyph />
          <span className="text-[10.5px] tracking-[0.22em]">
            {lang === 'zh' ? '收藏' : 'Collect'}
          </span>
          <span
            className="tg-ink-dock-mark"
            style={{ backgroundColor: exportOpen ? goldAccent : markColor }}
            aria-hidden="true"
          />
        </button>

        {exportOpen && (
          <div
            className="tg-popover-rise absolute right-0 bottom-full mb-4 w-[256px] max-w-[calc(100vw-24px)] rounded-2xl p-1.5 text-left sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
            style={{
              background: isDay
                ? 'rgba(251, 249, 243, 0.92)'
                : 'rgba(11, 12, 16, 0.90)',
              border: isDay
                ? '1px solid rgba(38, 36, 31, 0.085)'
                : '1px solid rgba(226, 195, 130, 0.16)',
              boxShadow: isDay
                ? '0 24px 60px -16px rgba(34, 32, 26, 0.16), 0 2px 10px rgba(34, 32, 26, 0.04)'
                : '0 28px 70px -16px rgba(0, 0, 0, 0.88), inset 0 1px 0 rgba(244, 240, 228, 0.05)',
              backdropFilter: 'blur(22px) saturate(125%)',
              WebkitBackdropFilter: 'blur(22px) saturate(125%)',
              color: isDay ? '#22211E' : '#F4F0E4',
            }}
            role="menu"
          >
            {/* 1. Hide Cost Toggle */}
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={hideCost}
              onClick={onToggleHideCost}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[12px] transition-colors cursor-pointer ${
                isDay ? 'hover:bg-black/[0.035]' : 'hover:bg-white/[0.055]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {hideCost ? (
                  <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#B02A26]" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-3.5 w-3.5 shrink-0 opacity-60" strokeWidth={1.5} />
                )}
                <span className="font-medium tracking-[0.02em]">
                  {lang === 'zh' ? '隐藏美元金额' : 'Hide Dollar Cost'}
                </span>
              </div>
              <span
                className="tg-num rounded-full px-2 py-0.5 text-[9.5px] font-medium tracking-[0.08em]"
                style={{
                  background: hideCost
                    ? isDay
                      ? 'rgba(176, 42, 38, 0.11)'
                      : 'rgba(204, 59, 52, 0.22)'
                    : isDay
                      ? 'rgba(34, 33, 30, 0.06)'
                      : 'rgba(255, 255, 255, 0.07)',
                  color: hideCost ? (isDay ? '#A82622' : '#F28B86') : undefined,
                }}
              >
                {hideCost ? 'ON' : 'OFF'}
              </span>
            </button>

            <div className="my-1 border-t" style={{ borderColor: menuDivider }} />

            {/* 2. Save 2x Studio PNG */}
            <button
              type="button"
              role="menuitem"
              disabled={exportingPng}
              onClick={() => {
                setExportOpen(false);
                onExportStudioPng();
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] transition-colors cursor-pointer disabled:opacity-45 ${
                isDay ? 'hover:bg-black/[0.035]' : 'hover:bg-white/[0.055]'
              }`}
            >
              <Camera
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={1.5}
                style={{ color: jadeAccent }}
              />
              <span className="font-medium tracking-[0.02em]">
                {exportingPng
                  ? lang === 'zh'
                    ? '正在拓印画作…'
                    : 'Capturing PNG…'
                  : lang === 'zh'
                    ? '保存 2× 浮笺画作 (.png)'
                    : 'Save 2x Floating Art (.png)'}
              </span>
            </button>

            {/* 3. Standalone Fluid Floating HTML */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportOpen(false);
                onDownloadFloatingHtml();
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] transition-colors cursor-pointer ${
                isDay ? 'hover:bg-black/[0.035]' : 'hover:bg-white/[0.055]'
              }`}
            >
              <FileCode2
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={1.5}
                style={{ color: goldAccent }}
              />
              <span className="font-medium tracking-[0.02em]">
                {lang === 'zh' ? '独立流体飘纸页 (.html)' : 'Standalone Fluid Scroll (.html)'}
              </span>
            </button>

            {/* 4. Clean Recording Mode */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportOpen(false);
                onToggleCleanMode();
              }}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[12px] transition-colors cursor-pointer ${
                isDay ? 'hover:bg-black/[0.035]' : 'hover:bg-white/[0.055]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <EyeOff className="h-3.5 w-3.5 shrink-0 opacity-60" strokeWidth={1.5} />
                <span className="font-medium tracking-[0.02em]">
                  {lang === 'zh' ? '纯净录屏态' : 'Clean Recording'}
                </span>
              </div>
              <span className="tg-num text-[9.5px] tracking-[0.08em] opacity-45">H</span>
            </button>

            <div className="my-1 border-t" style={{ borderColor: menuDivider }} />

            {/* 5. Multi-Template Share Studio */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExportOpen(false);
                onOpenShareStudio();
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[11.5px] transition-colors cursor-pointer ${
                isDay ? 'hover:bg-black/[0.035]' : 'hover:bg-white/[0.055]'
              }`}
            >
              <Sparkles
                className="h-3.5 w-3.5 shrink-0"
                strokeWidth={1.5}
                style={{ color: goldAccent }}
              />
              <span className="font-medium tracking-[0.02em]">
                {lang === 'zh' ? '多模板海报工坊 ↗' : 'Multi-Template Studio ↗'}
              </span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
