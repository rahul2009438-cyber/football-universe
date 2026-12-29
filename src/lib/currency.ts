export type CurrencyCode = 'EUR' | 'USD' | 'INR';

export interface ExchangeRatesSnapshot {
  base: 'EUR';
  rates: Record<CurrencyCode, number>;
  updatedAt: string;
  source: string;
  isFallback: boolean;
}

export const FALLBACK_EXCHANGE_RATES: ExchangeRatesSnapshot = {
  base: 'EUR',
  rates: {
    EUR: 1,
    USD: 1.09,
    INR: 91.5,
  },
  updatedAt: '2026-12-29T00:00:00.000Z',
  source: 'Deterministic Baseline (Offline Fallback)',
  isFallback: true,
};

export const CURRENCY_META: Record<CurrencyCode, { code: CurrencyCode; symbol: string; label: string }> = {
  EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  USD: { code: 'USD', symbol: '$', label: 'USD ($)' },
  INR: { code: 'INR', symbol: '₹', label: 'INR (₹)' },
};

export function formatMoney(
  eurMillions: number | null | undefined,
  currency: CurrencyCode = 'EUR',
  rates: Record<CurrencyCode, number> = FALLBACK_EXCHANGE_RATES.rates,
  options?: { compactDecimals?: number; includeBaseWhenConverted?: boolean },
): string {
  const val = Number(eurMillions ?? 0);
  if (!Number.isFinite(val)) return currency === 'INR' ? '₹0' : currency === 'USD' ? '$0M' : '€0M';

  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  const dec = options?.compactDecimals;

  let formatted: string;

  if (currency === 'INR') {
    const inrPerEur = rates.INR || FALLBACK_EXCHANGE_RATES.rates.INR;
    const totalRupees = abs * 1_000_000 * inrPerEur;
    if (totalRupees >= 1_00_00_000) {
      const crores = totalRupees / 1_00_00_000;
      const crStr = crores >= 100 ? crores.toFixed(1) : crores.toFixed(2);
      formatted = `${sign}₹${crStr.replace(/\.00$/, '')} Cr`;
    } else if (totalRupees >= 1_00_000) {
      const lakhs = totalRupees / 1_00_000;
      formatted = `${sign}₹${lakhs.toFixed(2).replace(/\.00$/, '')} L`;
    } else {
      formatted = `${sign}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(totalRupees))}`;
    }
  } else {
    const mult = currency === 'USD' ? rates.USD || FALLBACK_EXCHANGE_RATES.rates.USD : 1;
    const sym = currency === 'USD' ? '$' : '€';
    const convertedM = abs * mult;

    if (convertedM >= 1000) {
      const b = convertedM / 1000;
      formatted = `${sign}${sym}${b.toFixed(dec ?? 2).replace(/\.?0+$/, '')}B`;
    } else {
      const fixed =
        dec !== undefined
          ? convertedM.toFixed(dec)
          : currency === 'EUR' && Math.abs(convertedM - Math.round(convertedM)) < 0.01
            ? String(Math.round(convertedM))
            : convertedM.toFixed(2).replace(/\.?0+$/, '');
      formatted = `${sign}${sym}${fixed}M`;
    }
  }

  if (options?.includeBaseWhenConverted && currency !== 'EUR') {
    return `${formatted} (€${Math.round(val)}M)`;
  }
  return formatted;
}

export function formatExactCurrency(
  eurMillions: number | null | undefined,
  currency: CurrencyCode = 'EUR',
  rates: Record<CurrencyCode, number> = FALLBACK_EXCHANGE_RATES.rates,
): string {
  const val = Number(eurMillions ?? 0);
  if (!Number.isFinite(val)) return '0';
  if (currency === 'INR') {
    const rupees = Math.round(val * 1_000_000 * (rates.INR || FALLBACK_EXCHANGE_RATES.rates.INR));
    return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(rupees)}`;
  }
  const rate = currency === 'USD' ? rates.USD || FALLBACK_EXCHANGE_RATES.rates.USD : 1;
  const sym = currency === 'USD' ? '$' : '€';
  const exactUnits = Math.round(val * 1_000_000 * rate);
  return `${sym}${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(exactUnits)}`;
}

export function formatMoneyDual(
  eurMillions: number | null | undefined,
  currency: CurrencyCode,
  rates: Record<CurrencyCode, number>,
): { primary: string; exact: string; baseEur: string } {
  const val = Number(eurMillions ?? 0);
  return {
    primary: formatMoney(val, currency, rates),
    exact: formatExactCurrency(val, currency, rates),
    baseEur: `€${Math.round(val)}M`,
  };
}