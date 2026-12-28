import { InrCurrencyPipe } from './inr-currency.pipe';

describe('InrCurrencyPipe', () => {
  const pipe = new InrCurrencyPipe();

  it('formats Indian currency amounts with lakh/crore grouping', () => {
    expect(pipe.transform(125000.5)).toBe('₹1,25,000.50');
    expect(pipe.transform(4850000)).toBe('₹48,50,000.00');
    expect(pipe.transform('195300')).toBe('₹1,95,300.00');
    expect(pipe.transform(0)).toBe('₹0.00');
  });

  it('formats negative amounts cleanly with minus before rupee symbol', () => {
    expect(pipe.transform(-1250.5)).toBe('-₹1,250.50');
  });

  it('returns em-dash for masked null, undefined, empty, or non-numeric values', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform(undefined)).toBe('—');
    expect(pipe.transform('')).toBe('—');
    expect(pipe.transform('not-a-number')).toBe('—');
  });
});
