import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from './LandingPage';

describe('LandingPage', () => {
  it('renders the modern immersive landing experience for visitors', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    // Hero headline
    expect(html).toContain('Turn MT5 activity');
    expect(html).toContain('clear edge');

    // Primary CTAs
    expect(html).toContain('Create your account');
    expect(html).toContain('Start free');

    // Feature + pricing + help sections
    expect(html).toContain('Everything a modern trader needs');
    expect(html).toContain('Live in three steps');
    expect(html).toContain('Simple, honest pricing');
    expect(html).toContain('Questions, answered');

    // Footer
    expect(html).toContain('All systems operational');
  });
});

