import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import LandingPage from './LandingPage';

describe('LandingPage', () => {
  it('renders a public landing experience for visitors', () => {
    const html = renderToStaticMarkup(<LandingPage />);

    expect(html).toContain('Turn MT5 activity into clear insight');
    expect(html).toContain('Get started');
  });
});
