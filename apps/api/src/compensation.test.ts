import { describe, expect, it } from 'vitest';
import { annualizedCompensation, convertAnnualized, parseCompensation } from './compensation.js';

describe('compensation normalization', () => {
  it('parses and annualizes monthly ranges while preserving currency', () => {
    const value = parseCompensation('INR 30,000-40,000/month');
    expect(annualizedCompensation(value)).toEqual({ currency: 'INR', low: 360000, high: 480000, period: 'year' });
  });

  it('normalizes hourly rates using a documented 2,080-hour work year', () => {
    const value = parseCompensation('USD 25/hour');
    expect(annualizedCompensation(value)).toEqual({ currency: 'USD', low: 52000, high: 52000, period: 'year' });
  });

  it('does not convert currencies or accept inverted ranges', () => {
    expect(annualizedCompensation(parseCompensation('EUR 50,000-40,000/year'))).toBeUndefined();
    expect(annualizedCompensation(parseCompensation('GBP 20,000/year'))?.currency).toBe('GBP');
  });

  it('normalizes common Indian lakh-per-annum and rupee notation without inventing FX', () => {
    expect(annualizedCompensation(parseCompensation('6-8 LPA'))).toEqual({ currency: 'INR', low: 600000, high: 800000, period: 'year' });
    expect(annualizedCompensation(parseCompensation('₹45,000 per month'))).toEqual({ currency: 'INR', low: 540000, high: 540000, period: 'year' });
  });

  it('converts currencies only from an explicit operator-supplied table', () => {
    const usd = annualizedCompensation(parseCompensation('USD 1,000/month'))!;
    expect(convertAnnualized(usd)).toBeUndefined();
    expect(convertAnnualized(usd, 'INR', JSON.stringify({ USD_INR: 80 }))).toMatchObject({ currency: 'INR', low: 960000, high: 960000 });
  });
});
