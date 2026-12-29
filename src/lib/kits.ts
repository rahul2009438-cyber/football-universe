import type { Club, KitSlotConfig } from '@/types/football';

export function defaultKitForClub(
  slot: 'home' | 'away' | 'third',
  club: Club | null,
  fallbackColors: { p: string; s: string; a: string },
): KitSlotConfig {
  const p = club?.primary_color ?? fallbackColors.p;
  const s = club?.secondary_color ?? fallbackColors.s;
  const a = club?.accent_color ?? fallbackColors.a;
  if (slot === 'away') {
    return {
      slot: 'away',
      primaryColor: s,
      secondaryColor: p,
      accentColor: a,
      collarColor: p,
      cuffColor: p,
      pattern: 'sash',
      collarStyle: 'v_neck',
      sleeveStyle: 'cuffed',
      shortsColor: s,
      socksColor: p,
      squadNumber: 7,
      numberColor: p === s ? a : p,
      backName: 'AWAY',
      sponsorText: club?.short_name ?? 'UNIVERSE',
      showCrest: true,
    };
  }
  if (slot === 'third') {
    return {
      slot: 'third',
      primaryColor: '#111827',
      secondaryColor: a,
      accentColor: p,
      collarColor: a,
      cuffColor: a,
      pattern: 'gradient',
      collarStyle: 'mandarin',
      sleeveStyle: 'raglan',
      shortsColor: '#111827',
      socksColor: a,
      squadNumber: 11,
      numberColor: '#FFFFFF',
      backName: 'THIRD',
      sponsorText: club?.short_name ?? 'UNIVERSE',
      showCrest: true,
    };
  }
  return {
    slot: 'home',
    primaryColor: p,
    secondaryColor: s,
    accentColor: a,
    collarColor: a,
    cuffColor: s,
    pattern: 'vertical_stripes',
    collarStyle: 'crew',
    sleeveStyle: 'cuffed',
    shortsColor: s,
    socksColor: p,
    squadNumber: 10,
    numberColor: a,
    backName: 'CAPTAIN',
    sponsorText: club?.short_name ?? 'UNIVERSE',
    showCrest: true,
  };
}