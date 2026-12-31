import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Eye,
  EyeOff,
  Grid2x2,
  ImageDown,
  Link2,
  LoaderCircle,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { onSongPlatesReady } from '../../assets/song';
import {
  available,
  bestSize,
  DEFAULT_FOOTER_LINK,
  localOnly,
  move,
  preset,
  PRESET_THEMES,
  titles,
  type ArtOptions,
  type PresetTheme,
  type Section,
  type Size,
} from './catalog';
import { paint, saveOne, saveSet } from './art';
import './moments.css';

export function SaveSquare({
  id,
  options,
  label,
}: {
  id: Section;
  options: ArtOptions;
  label?: string;
}) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      if (timer.current !== undefined) window.clearTimeout(timer.current);
    },
    [],
  );

  if (!available(options).includes(id)) return null;
  const zh = options.lang === 'zh';
  const aria =
    state === 'error'
      ? zh
        ? '没存成，请再点一次'
        : 'Not saved. Click to try again'
      : zh
        ? `存成一张方图：「${titles[id][0]}」（1440×1440）`
        : `Save “${titles[id][1]}” as a 1440×1440 square`;

  return (
    <button
      type="button"
      className={label ? 'tg-square has-label' : 'tg-square'}
      data-state={state}
      title={aria}
      aria-label={aria}
      disabled={state === 'busy'}
      onClick={async (e) => {
        e.stopPropagation();
        setState('busy');
        try {
          await saveOne(id, options);
          setState('saved');
        } catch {
          setState('error');
        }
        if (timer.current !== undefined) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setState('idle'), 2200);
      }}
    >
      {state === 'busy' ? (
        <LoaderCircle className="tg-spin" />
      ) : state === 'saved' ? (
        <Check />
      ) : state === 'error' ? (
        <X />
      ) : (
        <ImageDown />
      )}
      {label && <span>{label}</span>}
    </button>
  );
}

function Preview({ id, options }: { id: Section; options: ArtOptions }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      if (ref.current) paint(ref.current, id, options, 720);
    };
    draw();
    const unsub = onSongPlatesReady(draw);
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) draw();
      });
    }
    return () => {
      cancelled = true;
      unsub();
    };
  }, [
    id,
    options.report,
    options.light,
    options.lang,
    options.privacy,
    options.hideCost,
    options.footerLink,
  ]);
  return <canvas aria-hidden="true" width={720} height={720} ref={ref} />;
}

export interface MomentsProps {
  options: ArtOptions;
  close: () => void;
  onToggleLight?: () => void;
  onToggleHideCost?: () => void;
  onTogglePrivacy?: () => void;
}

export function Moments({
  options,
  close,
  onToggleLight,
  onToggleHideCost,
  onTogglePrivacy,
}: MomentsProps) {
  const zh = options.lang === 'zh';

  // Flagship Xuan-paper light defaults to light = true
  const [localLight, setLocalLight] = useState(true);
  const [localHideCost, setLocalHideCost] = useState(options.hideCost);
  const [localPrivacy, setLocalPrivacy] = useState(options.privacy);
  const [footerLink, setFooterLink] = useState(
    options.footerLink ?? DEFAULT_FOOTER_LINK,
  );

  useEffect(() => setLocalHideCost(options.hideCost), [options.hideCost]);
  useEffect(() => setLocalPrivacy(options.privacy), [options.privacy]);

  const effectiveOptions: ArtOptions = useMemo(
    () => ({
      ...options,
      light: onToggleLight ? options.light : localLight,
      hideCost: onToggleHideCost ? options.hideCost : localHideCost,
      privacy: onTogglePrivacy ? options.privacy : localPrivacy,
      footerLink,
    }),
    [
      options,
      onToggleLight,
      onToggleHideCost,
      onTogglePrivacy,
      localLight,
      localHideCost,
      localPrivacy,
      footerLink,
    ],
  );

  const choices = useMemo(() => available(effectiveOptions), [effectiveOptions]);
  const [size, setSize] = useState<Size>(() => bestSize(choices.length, 6));
  const [themePack, setThemePack] = useState<PresetTheme>('balanced');
  const [chosen, setChosen] = useState<Section[]>(() =>
    preset(effectiveOptions, bestSize(choices.length, 6), 'balanced'),
  );
  const [selected, setSelected] = useState(0);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [tileSaved, setTileSaved] = useState<number | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const drag = useRef<number | undefined>(undefined);

  const activeSize: Size = choices.length >= size ? size : bestSize(choices.length, size);
  const n = Math.min(activeSize, choices.length);
  const list = useMemo(
    () =>
      [
        ...new Set([
          ...chosen.filter((k) => choices.includes(k)),
          ...preset(effectiveOptions, activeSize, themePack),
        ]),
      ].slice(0, n),
    [chosen, choices, effectiveOptions, activeSize, themePack, n],
  );

  const index = Math.max(0, Math.min(selected, list.length - 1));
  const current = list[index];
  const busy = progress !== null;
  const title = (key: Section) => titles[key][zh ? 0 : 1];

  const changeSize = (next: Size) => {
    setSize(next);
    setChosen(preset(effectiveOptions, next, themePack));
    setSelected(0);
    setMsg('');
  };

  const applyThemePack = (pack: PresetTheme) => {
    setThemePack(pack);
    setChosen(preset(effectiveOptions, activeSize, pack));
    setSelected(0);
    setMsg('');
  };

  const swap = (from: number, to: number) => {
    if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return;
    setChosen(move(list, from, to));
    setSelected(to);
    setMsg('');
  };

  const replace = (key: Section) => {
    const i = list.indexOf(key);
    if (i >= 0) swap(i, index);
    else {
      const next = [...list];
      next[index] = key;
      setChosen(next);
      setMsg('');
    }
  };

  const save = async (kind: 'one' | 'zip' | 'combined', tileIdx?: number) => {
    const targetKey = tileIdx !== undefined ? list[tileIdx] : current;
    if (!targetKey) return;
    setMsg('');
    setProgress(0);
    try {
      if (kind === 'one') {
        await saveOne(targetKey, effectiveOptions);
        if (tileIdx !== undefined) {
          setTileSaved(tileIdx);
          window.setTimeout(() => setTileSaved((v) => (v === tileIdx ? null : v)), 1800);
        }
        setMsg(
          zh
            ? `「${title(targetKey)}」已存好，1440×1440 宣纸高清方图。`
            : `“${title(targetKey)}” saved at 1440×1440.`,
        );
      } else {
        await saveSet(list, effectiveOptions, kind === 'combined', setProgress);
        setMsg(
          kind === 'combined'
            ? zh
              ? `${list.length} 宫格已装裱拼成一张图存好。`
              : `The ${list.length}-photo grid is saved as one image.`
            : zh
              ? `${list.length} 张方图已打包。解压后按编号发，顺序就对了。`
              : `${list.length} squares packed. Post them in numbered order.`,
        );
      }
    } catch {
      setMsg(zh ? '这次没存成，请再试一次。' : 'That did not save. Please try again.');
    } finally {
      setProgress(null);
    }
  };

  const toggleLight = () => {
    if (onToggleLight) onToggleLight();
    else setLocalLight((v) => !v);
  };
  const toggleHideCost = () => {
    if (onToggleHideCost) onToggleHideCost();
    else setLocalHideCost((v) => !v);
  };
  const togglePrivacy = () => {
    if (onTogglePrivacy) onTogglePrivacy();
    else setLocalPrivacy((v) => !v);
  };

  if (!current) return null;

  const hasAccount = !!effectiveOptions.report.meta.account;

  return (
    <section className="tg-moments">
      <div className="tg-block-head tg-moments-top">
        <div className="tg-head-title">
          <h1>{zh ? '朋友圈六景 · 赛博修仙' : 'Moments · Cyber Cultivation'}</h1>
          <span>
            {zh
              ? `任选 ${activeSize} 张，装裱一组年终方图`
              : `Compose ${activeSize} Song-edition squares for your year-end post`}
          </span>
        </div>
        <div className="tg-moments-controls">
          <button
            type="button"
            className="tg-field tg-toggle-pill"
            aria-pressed={effectiveOptions.light}
            onClick={toggleLight}
            title={zh ? '切换宣纸浅色 / 松烟深色' : 'Switch Xuan-paper light / Pine-soot dark'}
          >
            {effectiveOptions.light ? <Sun size={14} /> : <Moon size={14} />}
            <span>
              {effectiveOptions.light
                ? zh
                  ? '宣纸浅色'
                  : 'Xuan paper'
                : zh
                  ? '松烟深色'
                  : 'Pine soot'}
            </span>
          </button>
          <button
            type="button"
            className="tg-field tg-toggle-pill"
            aria-pressed={effectiveOptions.hideCost}
            onClick={toggleHideCost}
            title={zh ? '不想晒钱？点这里隐去所有金额' : 'Hide every dollar amount'}
          >
            {effectiveOptions.hideCost ? <EyeOff size={14} /> : <Eye size={14} />}
            <span>
              {effectiveOptions.hideCost
                ? zh
                  ? '金额已隐'
                  : 'Amounts hidden'
                : zh
                  ? '金额可见'
                  : 'Amounts shown'}
            </span>
          </button>
          <button
            type="button"
            className="tg-field tg-toggle-pill"
            aria-pressed={effectiveOptions.privacy}
            onClick={togglePrivacy}
            title={zh ? '把项目名换成代号' : 'Replace project names with aliases'}
          >
            <ShieldCheck size={14} />
            <span>
              {effectiveOptions.privacy
                ? zh
                  ? '项目名已隐'
                  : 'Names hidden'
                : zh
                  ? '项目名可见'
                  : 'Names shown'}
            </span>
          </button>
          <button type="button" className="tg-field" onClick={close}>
            <X size={14} />
            <span>{zh ? '返回总览' : 'Overview'}</span>
          </button>
        </div>
      </div>

      <div className="tg-maker">
        <div className="tg-panel tg-proof">
          <div className="tg-block-head">
            <div className="tg-inline">
              <h2>{zh ? '卷面预览' : 'Grid preview'}</h2>
              <span className="tg-mini-label">
                {zh ? '拖曳换位，单张亦可独立保存' : 'Drag to rearrange, or save any single card'}
              </span>
            </div>
            <div className="tg-segments" role="group" aria-label={zh ? '宫格数量' : 'Grid size'}>
              {([4, 6, 9] as const).map((v) => (
                <button
                  type="button"
                  key={v}
                  disabled={busy || choices.length < v}
                  aria-pressed={v === activeSize}
                  onClick={() => changeSize(v)}
                >
                  {v}
                  {zh ? ' 宫格' : ' photos'}
                </button>
              ))}
            </div>
          </div>

          <div
            className="tg-squares-stage"
            data-card-theme={effectiveOptions.light ? 'light' : 'dark'}
          >
            <div
              className="tg-squares"
              style={{
                gridTemplateColumns: `repeat(${activeSize === 4 ? 2 : 3}, minmax(0, 1fr))`,
              }}
            >
              {list.map((k, i) => (
                <div
                  key={i}
                  className={
                    'tg-tile' +
                    (index === i ? ' is-selected' : '') +
                    (dragOver === i ? ' is-drop-target' : '')
                  }
                  draggable={!busy}
                  onDragStart={(e) => {
                    drag.current = i;
                    e.dataTransfer.setData('text/plain', String(i));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOver !== i) setDragOver(i);
                  }}
                  onDragLeave={() => {
                    if (dragOver === i) setDragOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag.current !== undefined) swap(drag.current, i);
                    drag.current = undefined;
                    setDragOver(null);
                  }}
                  onDragEnd={() => {
                    drag.current = undefined;
                    setDragOver(null);
                  }}
                >
                  <div className="tg-tile-bar">
                    <button
                      type="button"
                      className="tg-tile-head"
                      onClick={() => setSelected(i)}
                      aria-label={`${i + 1} · ${title(k)}`}
                    >
                      <span className="tg-tile-index">{String(i + 1).padStart(2, '0')}</span>
                      <span className="tg-tile-name">{title(k)}</span>
                    </button>
                    <button
                      type="button"
                      className="tg-tile-save"
                      disabled={busy}
                      title={
                        zh
                          ? `单独保存「${title(k)}」1440×1440 方图`
                          : `Save ${title(k)} (1440×1440 PNG)`
                      }
                      aria-label={zh ? `保存单图：${title(k)}` : `Save single photo: ${title(k)}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void save('one', i);
                      }}
                    >
                      {tileSaved === i ? <Check size={13} /> : <ImageDown size={13} />}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="tg-tile-select"
                    aria-label={`${i + 1} · ${title(k)}`}
                    title={title(k)}
                    aria-pressed={index === i}
                    onClick={() => setSelected(i)}
                  >
                    <Preview id={k} options={effectiveOptions} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="tg-block-head tg-proof-bar">
            <span className="tg-selected-caption">
              <b>{String(index + 1).padStart(2, '0')}</b>
              {' · '}
              {title(current)}
            </span>
            <div className="tg-position">
              <button
                type="button"
                aria-label={zh ? '前移' : 'Move earlier'}
                title={zh ? '前移一格' : 'Move earlier'}
                className="tg-icon"
                disabled={!index || busy}
                onClick={() => swap(index, index - 1)}
              >
                <ArrowLeft />
              </button>
              <button
                type="button"
                aria-label={zh ? '后移' : 'Move later'}
                title={zh ? '后移一格' : 'Move later'}
                className="tg-icon"
                disabled={index === list.length - 1 || busy}
                onClick={() => swap(index, index + 1)}
              >
                <ArrowRight />
              </button>
              <button
                type="button"
                className="tg-field"
                disabled={busy}
                onClick={() => save('one')}
              >
                <ImageDown size={14} />
                <span>{zh ? '只存这一张' : 'Save this one'}</span>
              </button>
            </div>
          </div>
        </div>

        <aside className="tg-panel tg-choices">
          <div className="tg-block-head">
            <h2>{zh ? '选景编排' : 'Choose your cards'}</h2>
            <span className="tg-mini-label">
              {zh ? `${choices.length} 张可选` : `${choices.length} available`}
            </span>
          </div>
          <p>
            {zh
              ? '先点左侧预览中的一格，再点下方卡片即可替换。带红标编号的已入选，再点即与当前格对调。'
              : 'Select a slot on the left, then pick a card below. Numbered cards swap positions.'}
          </p>

          <div className="tg-presets" role="group" aria-label={zh ? '快捷搭配' : 'Quick presets'}>
            <span className="tg-preset-label">
              <Grid2x2 size={13} />
              {zh ? '雅集搭配' : 'Ready sets'}
            </span>
            <div className="tg-preset-pills">
              {PRESET_THEMES.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  disabled={busy}
                  title={zh ? p.hintZh : p.hintEn}
                  aria-pressed={themePack === p.id}
                  onClick={() => applyThemePack(p.id)}
                >
                  {zh ? p.zh : p.en}
                </button>
              ))}
            </div>
          </div>

          <label className="tg-footer-link-field">
            <span className="tg-link-label">
              <Link2 size={13} />
              {zh ? '右下角落款' : 'Bottom-right colophon'}
            </span>
            <div className="tg-link-input-wrap">
              <input
                type="text"
                value={footerLink}
                onChange={(e) => setFooterLink(e.target.value)}
                placeholder={zh ? '留空就不落款' : 'Leave blank to omit'}
                aria-label={zh ? '右下角落款链接' : 'Bottom-right colophon link'}
                maxLength={64}
              />
              {footerLink && (
                <button
                  type="button"
                  className="tg-link-clear"
                  aria-label={zh ? '清空链接' : 'Clear link'}
                  onClick={() => setFooterLink('')}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </label>

          {([false, true] as const).map((local) => {
            const group = choices.filter((k) => localOnly.includes(k) === local);
            if (!group.length) return null;
            return (
              <div key={String(local)}>
                <h3>
                  {local
                    ? zh
                      ? '细账卷目'
                      : 'Detailed views'
                    : hasAccount
                      ? zh
                        ? '总账与岁时'
                        : 'Headline & timeline'
                      : zh
                        ? '总量与纪录'
                        : 'Totals & records'}
                </h3>
                <div className="tg-picks">
                  {group.map((k) => {
                    const pos = list.indexOf(k);
                    return (
                      <button
                        type="button"
                        key={k}
                        disabled={busy}
                        aria-pressed={k === current}
                        data-active={pos >= 0 ? 'true' : undefined}
                        onClick={() => replace(k)}
                      >
                        <span>{title(k)}</span>
                        {pos >= 0 && <b>{pos + 1}</b>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="tg-pack-actions">
            <button
              type="button"
              className="tg-primary"
              disabled={busy}
              onClick={() => save('zip')}
            >
              {busy ? <LoaderCircle size={15} className="tg-spin" /> : <Download size={15} />}
              {busy
                ? `${zh ? '正在装裱 ' : 'Framing '}${progress}/${list.length}`
                : zh
                  ? `打包带走 ${list.length} 张方图 · ZIP`
                  : `Download ${list.length} squares · ZIP`}
            </button>
            <button
              type="button"
              className="tg-field"
              disabled={busy}
              onClick={() => save('combined')}
            >
              <Grid2x2 size={15} />
              <span>
                {zh
                  ? `装裱成一张 ${list.length} 宫格 · PNG`
                  : `Export matted ${list.length}-photo grid · PNG`}
              </span>
            </button>
          </div>
          <p role="status" className="tg-export-note">
            {msg ||
              (zh
                ? `压缩包内按 01 至 0${list.length} 编号，依序发布即可。每张均为 1440×1440 宣纸高清方图。`
                : `Numbered 01 to 0${list.length} in posting order. Each square is 1440×1440 PNG.`)}
          </p>
        </aside>
      </div>
    </section>
  );
}

export default Moments;
