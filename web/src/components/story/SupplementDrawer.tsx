import { useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { ManualSupplementItem } from '@shared/core/storytelling';
import type { ToolId } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { formatTokensCompact } from '../../utils/format';
import type { RealmAtmosphere } from './SongMountainBackdrop';

interface SupplementDrawerProps {
  open: boolean;
  items: ManualSupplementItem[];
  lang: Lang;
  atmosphere?: RealmAtmosphere;
  hasOfficialCodex?: boolean;
  onClose: () => void;
  onChange: (next: ManualSupplementItem[]) => void;
}

interface PresetTemplate {
  labelZh: string;
  labelEn: string;
  tool: ToolId;
  model: string;
  descZh: string;
  descEn: string;
}

const PRESETS: PresetTemplate[] = [
  {
    labelZh: 'Codex 云端 / 移动硬盘历史差额',
    labelEn: 'Codex Cloud & External Archive Delta',
    tool: 'codex',
    model: 'gpt-5.6-sol',
    descZh: '仅加入已确认未被本机扫描覆盖的用量',
    descEn: 'Only add confirmed usage missing from the current scan',
  },
  {
    labelZh: 'Antigravity 3 时代历史用量',
    labelEn: 'Antigravity Gen-3 Historical Usage',
    tool: 'antigravity',
    model: 'gemini-3-pro',
    descZh: '补录大版本迁移前的历史会话',
    descEn: 'Add historical pre-migration sessions',
  },
  {
    labelZh: 'DeepSeek / 豆包 / Kimi 国产网页版',
    labelEn: 'DeepSeek / Doubao / Kimi Web Chat',
    tool: 'other',
    model: 'deepseek-v3.2',
    descZh: '补录国产网页端与 App 端年度对话估算',
    descEn: 'Add domestic web / mobile AI usage',
  },
  {
    labelZh: 'ChatGPT / Claude / Gemini 网页版',
    labelEn: 'ChatGPT / Claude / Gemini Web',
    tool: 'other',
    model: 'other',
    descZh: '补录浏览器网页端年度对话消耗',
    descEn: 'Add browser web-chat annual usage',
  },
];

const TOOL_OPTIONS: { id: ToolId; labelZh: string; labelEn: string }[] = [
  { id: 'codex', labelZh: 'Codex CLI / Cloud', labelEn: 'Codex CLI / Cloud' },
  { id: 'claude-code', labelZh: 'Claude Code', labelEn: 'Claude Code' },
  { id: 'antigravity', labelZh: 'Antigravity', labelEn: 'Antigravity' },
  { id: 'cursor', labelZh: 'Cursor', labelEn: 'Cursor' },
  { id: 'qwen-code', labelZh: '通义 Qwen Code', labelEn: 'Qwen Code' },
  { id: 'kimi-cli', labelZh: '月之暗面 Kimi', labelEn: 'Kimi CLI' },
  { id: 'trae', labelZh: '字节 Trae / 豆包', labelEn: 'Trae / Doubao' },
  { id: 'other', labelZh: '网页版 / 其他国产与海外平台', labelEn: 'Web Chat / Other' },
];

export function SupplementDrawer({
  open,
  items,
  lang,
  atmosphere = 'day',
  hasOfficialCodex = false,
  onClose,
  onChange,
}: SupplementDrawerProps) {
  const [label, setLabel] = useState('');
  const [tool, setTool] = useState<ToolId>(hasOfficialCodex ? 'other' : 'codex');
  const [model, setModel] = useState(hasOfficialCodex ? 'deepseek-v3.2' : 'gpt-5.6-sol');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<'yi' | 'wan' | 'raw'>('raw');
  const [prefilledHint, setPrefilledHint] = useState<string | null>(null);
  const addBtnRef = useRef<HTMLButtonElement | null>(null);

  if (!open) return null;

  const isDay = atmosphere === 'day';
  const codexBlocked = hasOfficialCodex && tool === 'codex';
  const totalAdded = items
    .filter((i) => i.enabled && !(hasOfficialCodex && i.tool === 'codex'))
    .reduce((acc, cur) => acc + cur.tokens, 0);

  const handleAdd = () => {
    if (codexBlocked) return;
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) return;
    const multiplier = unit === 'yi' ? 100_000_000 : unit === 'wan' ? 10_000 : 1;
    const tokens = Math.round(num * multiplier);
    if (!Number.isSafeInteger(tokens) || tokens <= 0) return;
    const cleanLabel =
      label.trim() ||
      (lang === 'zh' ? `${model} 年终补录` : `${model} Year-End Supplement`);
    const nextItem: ManualSupplementItem = {
      id: `supp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel,
      tool,
      model: model.trim() || 'other',
      tokens,
      enabled: true,
    };
    onChange([...items, nextItem]);
    setLabel('');
    setAmount('');
    setPrefilledHint(null);
  };

  const handlePrefillPreset = (preset: PresetTemplate) => {
    const text = lang === 'zh' ? preset.labelZh : preset.labelEn;
    setLabel(text);
    setTool(preset.tool);
    setModel(preset.model);
    setAmount('');
    setUnit('raw');
    setPrefilledHint(text);
    window.requestAnimationFrame(() => {
      addBtnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      addBtnRef.current?.focus();
    });
  };

  const toggleItem = (id: string) => {
    onChange(items.map((it) => (it.id === id ? { ...it, enabled: !it.enabled } : it)));
  };

  const removeItem = (id: string) => {
    onChange(items.filter((it) => it.id !== id));
  };

  const panelBg = isDay ? '#FAF7F0' : '#1B1917';
  const subtleBg = isDay ? '#F4EFE6' : '#23201C';
  const inputBg = isDay ? '#FDFBF6' : '#282420';
  const borderCol = isDay ? '#DDD4C5' : '#413B33';
  const textPri = isDay ? '#1C1A18' : '#EFE9DE';
  const textSec = isDay ? '#575148' : '#AEA699';
  const accent = isDay ? '#B83B2A' : '#DB7262';
  const solid = isDay ? { background: '#B83B2A', color: '#FDFBF6' } : { background: '#B83B2A', color: '#F4EFE6' };

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'zh' ? '补上漏记的用量' : 'Add missed usage'}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l shadow-2xl"
        style={{ backgroundColor: panelBg, borderColor: borderCol, color: textPri }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: borderCol }}
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 shrink-0" style={{ background: accent }} aria-hidden="true" />
              <h2 className="tg-serif text-base font-bold tracking-[0.04em]">
                {lang === 'zh' ? '补上漏记的用量' : 'Add what was missed'}
              </h2>
            </div>
            <p className="mt-0.5 text-[11px]" style={{ color: textSec }}>
              {lang === 'zh'
                ? '网页版聊天这类用量，本机查不到，可以手动补。只存在这个浏览器里，只计入本机的年度与全部视图，也不会算进缓存省下的钱。'
                : 'Web chats and the like leave no local record, so add them by hand. Kept in this browser, counted only in the local year and all-time views, and never as cache savings.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer"
            style={{ borderColor: borderCol, color: textSec }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {hasOfficialCodex && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-[11.5px] leading-relaxed"
              style={{
                backgroundColor: isDay ? 'rgba(184, 59, 42, 0.085)' : 'rgba(201, 74, 56, 0.14)',
                borderColor: `${accent}66`,
                color: textPri,
              }}
            >
              {lang === 'zh'
                ? 'Codex 的总量已从官方账号读到，再补就重复了，所以 Codex 的补录会自动跳过。这里只需补网页版或其他平台。'
                : 'Your Codex total already comes from the official account, so Codex entries are skipped to avoid counting twice. Add only web chats or other platforms here.'}
            </div>
          )}
          <div>
            <p className="tg-num text-[10px] font-semibold tracking-[0.18em] uppercase" style={{ color: textSec }}>
              {lang === 'zh' ? '常见的几种，点一下替你填好' : 'COMMON CASES, CLICK TO FILL IN'}
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2">
              {PRESETS.map((p) => {
                const blocked = hasOfficialCodex && p.tool === 'codex';
                return (
                  <button
                    key={p.labelEn}
                    type="button"
                    disabled={blocked}
                    onClick={() => handlePrefillPreset(p)}
                    className="flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    style={{ backgroundColor: subtleBg, borderColor: borderCol }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{lang === 'zh' ? p.labelZh : p.labelEn}</p>
                      <p className="mt-0.5 text-[11px]" style={{ color: textSec }}>
                        {blocked
                          ? (lang === 'zh' ? '官方账号里已经有了，不必再补' : 'Already in the official account total')
                          : (lang === 'zh' ? p.descZh : p.descEn)}
                      </p>
                    </div>
                    <span
                      className="tg-num shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold"
                      style={{ borderColor: blocked ? borderCol : `${accent}55`, color: blocked ? textSec : accent }}
                    >
                      {blocked ? (lang === 'zh' ? '官方已同步' : 'Synced') : (lang === 'zh' ? '选择' : 'Use')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border p-4" style={{ backgroundColor: subtleBg, borderColor: borderCol }}>
            <div className="flex items-center justify-between">
              <p className="tg-num text-[10px] font-semibold tracking-[0.18em] uppercase" style={{ color: accent }}>
                {lang === 'zh' ? '自己填一笔' : 'YOUR OWN ENTRY'}
              </p>
              {prefilledHint && (
                <span className="text-[10.5px]" style={{ color: accent }}>
                  {lang === 'zh' ? '已填好，补上数量就行' : 'Filled in. Just add the amount'}
                </span>
              )}
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-[11px] font-medium" style={{ color: textSec }}>
                  {lang === 'zh' ? '备注名称' : 'Label'}
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={lang === 'zh' ? '如：豆包网页版 / 移动硬盘旧线程' : 'e.g. Codex Cloud or DeepSeek Web'}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{ backgroundColor: inputBg, borderColor: borderCol, color: textPri }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium" style={{ color: textSec }}>
                    {lang === 'zh' ? '所属工具 / 平台' : 'Tool / Source'}
                  </label>
                  <select
                    value={tool}
                    onChange={(e) => setTool(e.target.value as ToolId)}
                    className="mt-1 w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
                    style={{ backgroundColor: inputBg, borderColor: borderCol, color: textPri }}
                  >
                    {TOOL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {lang === 'zh' ? opt.labelZh : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium" style={{ color: textSec }}>
                    {lang === 'zh' ? '模型名称' : 'Model ID'}
                  </label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="deepseek-v3.2 / kimi-k2 / other"
                    className="mt-1 w-full rounded-lg border px-2.5 py-2 font-mono text-xs outline-none"
                    style={{ backgroundColor: inputBg, borderColor: borderCol, color: textPri }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium" style={{ color: textSec }}>
                  {lang === 'zh' ? '补录 Token 数量' : 'Token Volume'}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    aria-label={lang === 'zh' ? '补录 Token 数量' : 'Token volume'}
                    className="tg-num min-w-0 flex-1 rounded-lg border px-3 py-2 text-xs font-bold outline-none"
                    style={{ backgroundColor: inputBg, borderColor: borderCol, color: textPri }}
                  />
                  <div className="flex rounded-lg border p-0.5" style={{ backgroundColor: inputBg, borderColor: borderCol }}>
                    <button type="button" onClick={() => setUnit('raw')}
                      className="rounded-md px-2 py-1 text-xs font-semibold cursor-pointer"
                      style={unit === 'raw' ? solid : {color:textSec}}>Token</button>
                    <button
                      type="button"
                      onClick={() => setUnit('yi')}
                      className="rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer"
                      style={
                        unit === 'yi'
                          ? solid
                          : { color: textSec }
                      }
                    >
                      {lang === 'zh' ? '亿' : '×100M'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnit('wan')}
                      className="rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer"
                      style={
                        unit === 'wan'
                          ? solid
                          : { color: textSec }
                      }
                    >
                      {lang === 'zh' ? '万' : '×10K'}
                    </button>
                  </div>
                </div>
              </div>

              {codexBlocked && (
                <p className="text-[11px]" style={{ color: accent }}>
                  {lang === 'zh'
                    ? 'Codex 已有官方总量，请换一个工具或平台，免得算两遍。'
                    : 'Codex official account is active; choose another tool/platform to avoid double counting.'}
                </p>
              )}

              <button
                ref={addBtnRef}
                type="button"
                disabled={codexBlocked || !Number.isFinite(Number(amount)) || Number(amount) <= 0}
                onClick={handleAdd}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                style={solid}
              >
                <Plus className="h-4 w-4" />
                <span>{lang === 'zh' ? '记上这一笔' : 'Add this entry'}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <p className="tg-num text-[10px] font-semibold tracking-[0.18em] uppercase" style={{ color: textSec }}>
                {lang === 'zh' ? `已补录条目 (${items.length})` : `ADDED ITEMS (${items.length})`}
              </p>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-[11px] font-medium cursor-pointer"
                  style={{ color: accent }}
                >
                  {lang === 'zh' ? '全部清空' : 'Clear all'}
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <p
                className="mt-3 rounded-xl border border-dashed p-4 text-center text-xs"
                style={{ borderColor: borderCol, color: textSec }}
              >
                {lang === 'zh'
                  ? '还没有补录。没有漏记的，就不用管它。'
                  : 'Nothing added yet. If nothing was missed, leave it be.'}
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                    style={{
                      backgroundColor: subtleBg,
                      borderColor: item.enabled ? `${accent}55` : borderCol,
                      opacity: item.enabled ? 1 : 0.5,
                    }}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={() => toggleItem(item.id)}
                        className="h-4 w-4"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{item.label}</p>
                        <p className="tg-num text-[10.5px]" style={{ color: textSec }}>
                          {item.model} · +{formatTokensCompact(item.tokens, lang)}
                          {hasOfficialCodex && item.tool === 'codex' && item.enabled && (
                            <span style={{ color: accent }}>
                              {' · '}{lang === 'zh' ? '官方已同步，自动跳过' : 'Skipped (official synced)'}
                            </span>
                          )}
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label="Remove"
                      className="rounded-lg p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
                      style={{ color: accent }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          className="flex items-center justify-between border-t px-5 py-3.5"
          style={{ borderColor: borderCol }}
        >
          <div className="text-xs">
            <span style={{ color: textSec }}>
              {lang === 'zh' ? '一共补了 ' : 'Added in total '}
            </span>
            <strong className="tg-num font-bold" style={{ color: accent }}>
              +{formatTokensCompact(totalAdded, lang)}
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-5 py-1.5 text-xs font-bold cursor-pointer"
            style={solid}
          >
            {lang === 'zh' ? '完成' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
