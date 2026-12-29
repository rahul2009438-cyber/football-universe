'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  FALLBACK_EXCHANGE_RATES,
  formatExactCurrency,
  formatMoney,
  type CurrencyCode,
  type ExchangeRatesSnapshot,
} from '@/lib/currency';
import { createClient } from '@/lib/supabase/client';
import type { ArtStyle, ThemeMode } from '@/types/football';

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
  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRatesSnapshot>(FALLBACK_EXCHANGE_RATES);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('fu_theme') as ThemeMode | null;
      const savedArt = localStorage.getItem('fu_art_style') as ArtStyle | null;
      const savedSound = localStorage.getItem('fu_sound_enabled');
      const savedVol = localStorage.getItem('fu_sound_volume');
      const savedCurrency = localStorage.getItem('fu_currency') as CurrencyCode | null;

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
    } catch {
    }

    fetch('/api/fx')
      .then((r) => (r.ok ? r.json() : null))
      .then((snap: ExchangeRatesSnapshot | null) => {
        if (snap?.rates?.USD && snap?.rates?.INR) setFxSnapshot(snap);
      })
      .catch(() => {});

    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        fetch('/api/profile')
          .then((r) => r.json())
          .then((p) => {
            const prefCur = p?.profile?.preferences?.currency;
            const localCur = localStorage.getItem('fu_currency');
            if (!localCur && (prefCur === 'EUR' || prefCur === 'USD' || prefCur === 'INR')) {
              setCurrencyState(prefCur);
              try {
                localStorage.setItem('fu_currency', prefCur);
              } catch {}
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
    fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferences: { currency: c } }),
    }).catch(() => {});
  }, []);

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