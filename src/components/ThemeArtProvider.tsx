'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  FALLBACK_EXCHANGE_RATES,
  formatExactCurrency,
  formatMoney,
  type CurrencyCode,
  type ExchangeRatesSnapshot,
} from '@/lib/currency';
import { formatLocalDateTime, SUPPORTED_LANGUAGES, translate } from '@/lib/i18n';
import { createClient } from '@/lib/supabase/client';
import type { ArtStyle, GlobalRegion, SupportedLanguage, ThemeMode } from '@/types/football';

const DEFAULT_PANELS = ['my_club', 'featured_auctions', 'discover_players', 'global_events', 'community', 'ai_scout', 'recent_activity'];

interface ThemeArtContextValue {
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  toggleTheme: () => void;
  artStyle: ArtStyle;
  setArtStyle: (s: ArtStyle) => void;
  toggleArtStyle: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (v: boolean) => void;
  soundVolume: number;
  setSoundVolume: (v: number) => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  language: SupportedLanguage;
  setLanguage: (l: SupportedLanguage) => void;
  t: (key: string) => string;
  timeZone: string;
  setTimeZone: (tz: string) => void;
  formatLocalTime: (iso: string | null | undefined) => string;
  region: GlobalRegion;
  setRegion: (r: GlobalRegion) => void;
  dashboardPanels: string[];
  setDashboardPanels: (panels: string[]) => void;
  fxSnapshot: ExchangeRatesSnapshot;
  formatPrice: (eurMillions: number | null | undefined, opts?: { includeBaseWhenConverted?: boolean }) => string;
  formatExact: (eurMillions: number | null | undefined) => string;
}

const ThemeArtContext = createContext<ThemeArtContextValue>({
  theme: 'dark',
  setTheme: () => {},
  toggleTheme: () => {},
  artStyle: 'anime',
  setArtStyle: () => {},
  toggleArtStyle: () => {},
  soundEnabled: true,
  setSoundEnabled: () => {},
  soundVolume: 0.5,
  setSoundVolume: () => {},
  currency: 'EUR',
  setCurrency: () => {},
  language: 'en',
  setLanguage: () => {},
  t: (k) => translate('en', k),
  timeZone: 'UTC',
  setTimeZone: () => {},
  formatLocalTime: (iso) => formatLocalDateTime(iso, 'UTC', 'en'),
  region: 'Global',
  setRegion: () => {},
  dashboardPanels: DEFAULT_PANELS,
  setDashboardPanels: () => {},
  fxSnapshot: FALLBACK_EXCHANGE_RATES,
  formatPrice: (v) => formatMoney(v, 'EUR', FALLBACK_EXCHANGE_RATES.rates),
  formatExact: (v) => formatExactCurrency(v, 'EUR', FALLBACK_EXCHANGE_RATES.rates),
});

export function ThemeArtProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const [artStyle, setArtStyleState] = useState<ArtStyle>('anime');
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(true);
  const [soundVolume, setSoundVolumeState] = useState<number>(0.5);
  const [currency, setCurrencyState] = useState<CurrencyCode>('EUR');
  const [language, setLanguageState] = useState<SupportedLanguage>('en');
  const [timeZone, setTimeZoneState] = useState<string>('UTC');
  const [region, setRegionState] = useState<GlobalRegion>('Global');
  const [dashboardPanels, setDashboardPanelsState] = useState<string[]>(DEFAULT_PANELS);
  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRatesSnapshot>(FALLBACK_EXCHANGE_RATES);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('fu_theme') as ThemeMode | null;
      const savedArt = localStorage.getItem('fu_art_style') as ArtStyle | null;
      const savedSound = localStorage.getItem('fu_sound_enabled');
      const savedVol = localStorage.getItem('fu_sound_volume');
      const savedCurrency = localStorage.getItem('fu_currency') as CurrencyCode | null;
      const savedLang = localStorage.getItem('fu_language') as SupportedLanguage | null;
      const savedTz = localStorage.getItem('fu_timezone');
      const savedReg = localStorage.getItem('fu_region') as GlobalRegion | null;
      const savedPanels = localStorage.getItem('fu_dashboard_panels');

      const nextTheme = savedTheme === 'light' ? 'light' : 'dark';
      setThemeState(nextTheme);
      document.documentElement.classList.toggle('dark', nextTheme === 'dark');
      document.documentElement.classList.toggle('light', nextTheme === 'light');

      if (savedArt === 'realistic' || savedArt === 'anime') setArtStyleState(savedArt);
      if (savedSound !== null) setSoundEnabledState(savedSound === 'true');
      if (savedVol !== null) {
        const v = Number(savedVol);
        if (!Number.isNaN(v)) setSoundVolumeState(Math.max(0, Math.min(1, v)));
      }
      if (savedCurrency === 'EUR' || savedCurrency === 'USD' || savedCurrency === 'INR') {
        setCurrencyState(savedCurrency);
      }
      if (savedLang && SUPPORTED_LANGUAGES.some((l) => l.code === savedLang)) {
        setLanguageState(savedLang);
        document.documentElement.lang = savedLang;
      }
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      setTimeZoneState(savedTz || detectedTz);
      if (savedReg) setRegionState(savedReg);
      if (savedPanels) {
        const parsed = JSON.parse(savedPanels);
        if (Array.isArray(parsed) && parsed.length > 0) setDashboardPanelsState(parsed);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }

    // Load live FX rates (caches on server 6h, falls back safely if offline)
    fetch('/api/fx')
      .then((r) => (r.ok ? r.json() : null))
      .then((snap: ExchangeRatesSnapshot | null) => {
        if (snap?.rates?.USD && snap?.rates?.INR) setFxSnapshot(snap);
      })
      .catch(() => {});

    // Hydrate profile preferences when signed in
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        fetch('/api/profile')
          .then((r) => r.json())
          .then((p) => {
            const prefs = p?.profile?.preferences;
            const prefCur = prefs?.currency;
            const localCur = localStorage.getItem('fu_currency');
            if (!localCur && (prefCur === 'EUR' || prefCur === 'USD' || prefCur === 'INR')) {
              setCurrencyState(prefCur);
              try {
                localStorage.setItem('fu_currency', prefCur);
              } catch {}
            }
            const localLang = localStorage.getItem('fu_language');
            if (!localLang && prefs?.language && SUPPORTED_LANGUAGES.some((l) => l.code === prefs.language)) {
              setLanguageState(prefs.language);
              document.documentElement.lang = prefs.language;
            }
            const localReg = localStorage.getItem('fu_region');
            if (!localReg && prefs?.region) setRegionState(prefs.region);
            const localPanels = localStorage.getItem('fu_dashboard_panels');
            if (!localPanels && Array.isArray(prefs?.dashboard_panels) && prefs.dashboard_panels.length > 0) {
              setDashboardPanelsState(prefs.dashboard_panels);
            }
          })
          .catch(() => {});
      }
    });
  }, []);

  function setTheme(t: ThemeMode) {
    setThemeState(t);
    document.documentElement.classList.toggle('dark', t === 'dark');
    document.documentElement.classList.toggle('light', t === 'light');
    try {
      localStorage.setItem('fu_theme', t);
    } catch {}
  }

  function setArtStyle(s: ArtStyle) {
    setArtStyleState(s);
    try {
      localStorage.setItem('fu_art_style', s);
    } catch {}
  }

  function setSoundEnabled(v: boolean) {
    setSoundEnabledState(v);
    try {
      localStorage.setItem('fu_sound_enabled', String(v));
    } catch {}
  }

  function setSoundVolume(v: number) {
    const clamped = Math.max(0, Math.min(1, v));
    setSoundVolumeState(clamped);
    try {
      localStorage.setItem('fu_sound_volume', String(clamped));
    } catch {}
  }

  const setCurrency = useCallback((c: CurrencyCode) => {
    setCurrencyState(c);
    try {
      localStorage.setItem('fu_currency', c);
    } catch {}
    // Best-effort sync to manager profile in background
    fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { currency: c } }),
    }).catch(() => {});
  }, []);

  const setLanguage = useCallback((l: SupportedLanguage) => {
    setLanguageState(l);
    document.documentElement.lang = l;
    try {
      localStorage.setItem('fu_language', l);
    } catch {}
    fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { language: l } }),
    }).catch(() => {});
  }, []);

  const setTimeZone = useCallback((tz: string) => {
    setTimeZoneState(tz);
    try {
      localStorage.setItem('fu_timezone', tz);
    } catch {}
    fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { timezone: tz } }),
    }).catch(() => {});
  }, []);

  const setRegion = useCallback((r: GlobalRegion) => {
    setRegionState(r);
    try {
      localStorage.setItem('fu_region', r);
    } catch {}
    fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { region: r } }),
    }).catch(() => {});
  }, []);

  const setDashboardPanels = useCallback((panels: string[]) => {
    setDashboardPanelsState(panels);
    try {
      localStorage.setItem('fu_dashboard_panels', JSON.stringify(panels));
    } catch {}
    fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { dashboard_panels: panels } }),
    }).catch(() => {});
  }, []);

  const t = useCallback((key: string) => translate(language, key), [language]);
  const formatLocalTime = useCallback(
    (iso: string | null | undefined) => formatLocalDateTime(iso, timeZone, language),
    [timeZone, language],
  );

  const formatPrice = useCallback(
    (eurMillions: number | null | undefined, opts?: { includeBaseWhenConverted?: boolean }) =>
      formatMoney(eurMillions, currency, fxSnapshot.rates, opts),
    [currency, fxSnapshot.rates],
  );

  const formatExact = useCallback(
    (eurMillions: number | null | undefined) => formatExactCurrency(eurMillions, currency, fxSnapshot.rates),
    [currency, fxSnapshot.rates],
  );

  return (
    <ThemeArtContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
        artStyle,
        setArtStyle,
        toggleArtStyle: () => setArtStyle(artStyle === 'anime' ? 'realistic' : 'anime'),
        soundEnabled,
        setSoundEnabled,
        soundVolume,
        setSoundVolume,
        currency,
        setCurrency,
        language,
        setLanguage,
        t,
        timeZone,
        setTimeZone,
        formatLocalTime,
        region,
        setRegion,
        dashboardPanels,
        setDashboardPanels,
        fxSnapshot,
        formatPrice,
        formatExact,
      }}
    >
      {children}
    </ThemeArtContext.Provider>
  );
}

export function useThemeArt() {
  return useContext(ThemeArtContext);
}
