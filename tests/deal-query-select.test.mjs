import { describe, it, expect } from 'vitest';
import api from '../api/index.js';

describe('deal query selection', () => {
  it('includes the read field so unread tracking persists across reloads', () => {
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
      read: true,
    });
  });
});
