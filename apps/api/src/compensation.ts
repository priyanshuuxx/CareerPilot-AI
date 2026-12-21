const pattern = /(?:(?:\b(INR|USD|EUR|GBP)\b|₹)\s*)?([\d,]+(?:\.\d+)?)\s*(?:[-–]\s*(?:(INR|USD|EUR|GBP)\s*|₹\s*)?([\d,]+(?:\.\d+)?)\s*)?(?:(?:\/|per\s+)(month|year|hour)|(?:LPA|lakhs?\s*(?:per\s+)?annum))/i;

export function parseCompensation(text: string) {
  const match = text.match(pattern);
  if (!match) return undefined;
  const currency = (match[1] ?? 'INR').toUpperCase();
  if (match[3] && match[1] && match[3].toUpperCase() !== currency) return undefined;
  const factor = match[5] ? 1 : 100000;
  const low = Number(match[2].replaceAll(',', '')) * factor;
  const high = match[4] === undefined ? low : Number(match[4].replaceAll(',', '')) * factor;
  if (!Number.isSafeInteger(Math.round(high)) || low <= 0 || high < low) return undefined;
  return { currency, low, high, period: (match[5] ?? 'year').toLowerCase(), evidence: match[0] };
}

/** Convert a parsed range to a comparable annual amount without inventing an FX rate. */
export function annualizedCompensation(value: ReturnType<typeof parseCompensation>) {
  if (!value) return undefined;
  const multiplier = value.period === 'month' ? 12 : value.period === 'hour' ? 2080 : 1;
  return { currency: value.currency, low: value.low * multiplier, high: value.high * multiplier, period: 'year' as const };
}

/** Convert annualized values only when an operator supplied an explicit FX
 * table. No market rate is guessed or fetched during eligibility decisions. */
export function convertAnnualized(value: ReturnType<typeof annualizedCompensation>, target = 'INR', rates = process.env.CAREERPILOT_FX_RATES_JSON) {
  if (!value) return undefined;
  if (value.currency === target) return value;
  if (!rates) return undefined;
  try {
    const table = JSON.parse(rates) as Record<string, unknown>;
    const rate = table[`${value.currency}_${target}`];
    return typeof rate === 'number' && Number.isFinite(rate) && rate > 0
      ? { ...value, currency: target, low: value.low * rate, high: value.high * rate }
      : undefined;
  } catch { return undefined; }
}
