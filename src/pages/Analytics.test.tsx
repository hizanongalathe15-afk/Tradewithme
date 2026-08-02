import { describe, expect, it } from 'vitest';
import { buildDistributionBins } from './Analytics';

describe('buildDistributionBins', () => {
  it('groups profits into balanced bins for distribution analysis', () => {
    const bins = buildDistributionBins([-120, -40, 0, 25, 60, 95, 150]);

    expect(bins[0]).toMatchObject({ label: '< -100', count: 1 });
    expect(bins[1]).toMatchObject({ label: '-100 to -1', count: 1 });
    expect(bins[2]).toMatchObject({ label: '0 to 49', count: 2 });
    expect(bins[3]).toMatchObject({ label: '50 to 99', count: 2 }); // 60 and 95
    expect(bins[4]).toMatchObject({ label: '100+', count: 1 });
  });
});
