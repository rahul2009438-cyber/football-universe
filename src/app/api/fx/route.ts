import { NextResponse } from 'next/server';
import { FALLBACK_EXCHANGE_RATES, type ExchangeRatesSnapshot } from '@/lib/currency';

let cachedSnapshot: { fetchedAtMs: number; data: ExchangeRatesSnapshot } | null = null;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export async function GET() {
  const now = Date.now();
  if (cachedSnapshot && now - cachedSnapshot.fetchedAtMs < CACHE_TTL_MS) {
    return NextResponse.json(cachedSnapshot.data);
  }

  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=EUR&to=USD,INR', {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 21600 },
    });
    if (res.ok) {
      const json = await res.json();
      const usd = Number(json?.rates?.USD);
      const inr = Number(json?.rates?.INR);
      if (Number.isFinite(usd) && usd > 0 && Number.isFinite(inr) && inr > 0) {
        const snapshot: ExchangeRatesSnapshot = {
          base: 'EUR',
          rates: { EUR: 1, USD: usd, INR: inr },
          updatedAt: json.date ? `${json.date}T16:00:00.000Z` : new Date().toISOString(),
          source: 'Frankfurter (European Central Bank reference rates)',
          isFallback: false,
        };
        cachedSnapshot = { fetchedAtMs: now, data: snapshot };
        return NextResponse.json(snapshot);
      }
    }
  } catch {
  }

  return NextResponse.json({
    ...FALLBACK_EXCHANGE_RATES,
    updatedAt: cachedSnapshot?.data.updatedAt ?? FALLBACK_EXCHANGE_RATES.updatedAt,
  });
}