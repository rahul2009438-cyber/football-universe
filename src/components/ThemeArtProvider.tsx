'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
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
});

export function ThemeArtProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('dark');
  const [artStyle, setArtStyleState] = useState<ArtStyle>('anime');
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(true);
  const [soundVolume, setSoundVolumeState] = useState<number>(0.5);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('fu_theme') as ThemeMode | null;
      const savedArt = localStorage.getItem('fu_art_style') as ArtStyle | null;
      const savedSound = localStorage.getItem('fu_sound_enabled');
      const savedVol = localStorage.getItem('fu_sound_volume');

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
    } catch {
      // Ignore storage errors in restricted environments
    }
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
      }}
    >
      {children}
    </ThemeArtContext.Provider>
  );
}

export function useThemeArt() {
  return useContext(ThemeArtContext);
}
