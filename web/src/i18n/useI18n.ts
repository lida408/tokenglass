import { useCallback, useEffect, useState } from 'react';
import { TRANSLATIONS, type Lang, type Translations } from './translations';

const STORAGE_KEY = 'tokenglass-lang';

function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  try {
    const params = new URLSearchParams(window.location.search);
    const paramLang = params.get('lang');
    if (paramLang === 'zh' || paramLang === 'en') return paramLang;
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'zh' || stored === 'en') return stored;
  } catch {
    // ignore storage errors
  }
  return 'zh';
}

export function useI18n(): {
  lang: Lang;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
  t: Translations;
} {
  const [lang, setLangState] = useState<Lang>(detectInitialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('lang', next);
      window.history.replaceState(null, '', url);
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'zh' : 'en');
  }, [lang, setLang]);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  return {
    lang,
    setLang,
    toggleLang,
    t: TRANSLATIONS[lang],
  };
}
