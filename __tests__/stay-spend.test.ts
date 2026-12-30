import { describe, expect, it } from 'vitest';
import { staySpendError, staySpendFieldErrors, staySpendParts, staySpendSummary } from '@/lib/bookmarks';

describe('what a traveller spent on a stay', () => {
  it('works out the total from a cash price per night', () => {
    expect(staySpendSummary({ nights: 3, paidWith: 'cash', basis: 'per_night', amount: 219 }))
      .toBe('3 nights · $219 a night · $657 total');
  });

  it('works out the nightly rate from a points total, with the program', () => {
    expect(staySpendSummary({ nights: 2, paidWith: 'points', basis: 'total', amount: 60000, program: 'World of Hyatt' }))
      .toBe('2 nights · 30,000 points a night · 60,000 points total · World of Hyatt');
  });

  it('keeps cents when a cash split is not whole, and says night for one night', () => {
    expect(staySpendSummary({ nights: 3, paidWith: 'cash', basis: 'total', amount: 500 }))
      .toBe('3 nights · $166.67 a night · $500 total');
    expect(staySpendSummary({ nights: 1, paidWith: 'cash', basis: 'total', amount: 180 }))
      .toBe('1 night · $180 a night · $180 total');
  });

  it('explains a missing or bad figure', () => {
    expect(staySpendError({ nights: 0, amount: 100 })).toMatch(/nights/);
    expect(staySpendError({ nights: 2.5, amount: 100 })).toMatch(/nights/);
    expect(staySpendError({ nights: 2, amount: NaN })).toMatch(/number/);
    expect(staySpendError({ nights: 2, amount: 0 })).toMatch(/number/);
    expect(staySpendError({ nights: 2, paidWith: 'cash', basis: 'total', amount: 400 })).toBeNull();
  });

  it('marks the nights and the amount separately when either is missing', () => {
    expect(staySpendFieldErrors({ nights: 0, paidWith: 'cash', basis: 'total', amount: NaN })).toEqual({
      nights: 'Enter a whole number of nights', amount: 'Enter what you spent',
    });
    expect(staySpendFieldErrors({ nights: 2, paidWith: 'cash', basis: 'total', amount: 300 })).toEqual({});
  });

  it('splits the spend into the card figure and the line under it', () => {
    expect(staySpendParts({ nights: 3, paidWith: 'cash', basis: 'per_night', amount: 219 }))
      .toEqual({ amount: '$657', detail: '$219 a night · 3 nights' });
    expect(staySpendParts({ nights: 3, paidWith: 'points', basis: 'total', amount: 60000, program: 'World of Hyatt' }))
      .toEqual({ amount: '60,000 points', detail: '20,000 a night · 3 nights · World of Hyatt' });
  });
});
