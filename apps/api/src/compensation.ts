const pattern = /\b(INR|USD|EUR|GBP)\s*([\d,]+(?:\.\d+)?)\s*(?:[-–]\s*(?:(INR|USD|EUR|GBP)\s*)?([\d,]+(?:\.\d+)?)\s*)?(?:\/|per\s+)(month|year|hour)\b/i;

export function parseCompensation(text: string) {
  const match = text.match(pattern);
  if (!match || (match[3] && match[3].toUpperCase() !== match[1].toUpperCase())) return undefined;
  const low = Number(match[2].replaceAll(',', ''));
  const high = match[4] === undefined ? low : Number(match[4].replaceAll(',', ''));
  if (!Number.isSafeInteger(Math.round(high)) || low <= 0 || high < low) return undefined;
  return { currency: match[1].toUpperCase(), low, high, period: match[5].toLowerCase(), evidence: match[0] };
}

/** Convert a parsed range to a comparable annual amount without inventing an FX rate. */
export function annualizedCompensation(value: ReturnType<typeof parseCompensation>) {
  if (!value) return undefined;
  const multiplier = value.period === 'month' ? 12 : value.period === 'hour' ? 2080 : 1;
  return { currency: value.currency, low: value.low * multiplier, high: value.high * multiplier, period: 'year' as const };
}
