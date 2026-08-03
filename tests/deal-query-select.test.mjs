import { describe, it, expect } from 'vitest';
import api from '../api/index.js';

describe('deal query selection', () => {
  it('omits the read field so older databases do not fail on deal queries', () => {
    const select = api.buildDealQuerySelect();

    expect(select).toMatchObject({
      id: true,
      ticket: true,
      time: true,
      symbol: true,
      type: true,
      entry: true,
      volume: true,
      price: true,
      profit: true,
      commission: true,
      swap: true,
      fee: true,
      comment: true,
      reason: true,
    });
    expect(select).not.toHaveProperty('read');
  });
});
