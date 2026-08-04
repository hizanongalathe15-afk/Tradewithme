import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  blendColors: string[];
  setBlendColors: (colors: string[]) => void;
  highContrast: boolean;
  setHighContrast: (value: boolean) => void;
  reduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  toggleTheme: () => {},
  setTheme: () => {},
  accentColor: '#22d3ee',
  setAccentColor: () => {},
  blendColors: [],
  setBlendColors: () => {},
  highContrast: false,
  setHighContrast: () => {},
  reduceMotion: false,
  setReduceMotion: () => {},
});

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const root = document.documentElement;
    if (root.classList.contains('light') || root.classList.contains('tl-light')) return 'light';
    if (root.classList.contains('dark') || root.classList.contains('tl-dark')) return 'dark';
    const stored = window.localStorage.getItem('tl-theme');
    if (stored === 'light' || stored === 'dark') return stored;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch {
    /* ignore */
  }
  return 'dark';
}

function getInitialAccentColor() {
  if (typeof window === 'undefined') return '#22d3ee';
  try {
    return window.localStorage.getItem('tl-accent-color') || '#22d3ee';
  } catch {
    return '#22d3ee';
  }
}

function getInitialBlend(): string[] {
  try {
    const raw = window.localStorage.getItem('tl-accent-blend');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function mixHex(colors: string[]): string {
  if (!colors.length) return '#22d3ee';
  const parsed = colors
    .map((c) => c.replace('#', ''))
    .filter((c) => /^[0-9a-fA-F]{6}$/.test(c))
    .map((c) => [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]);
  if (!parsed.length) return colors[0] || '#22d3ee';
  const avg = [0, 1, 2].map((i) => Math.round(parsed.reduce((s, p) => s + p[i], 0) / parsed.length));
  return `#${avg.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

function applyAccent(color: string, blend: string[]) {
  const root = document.documentElement;
  const effective = blend.length > 1 ? mixHex([color, ...blend]) : color;
  root.style.setProperty('--accent-color', effective);
  root.style.setProperty('--primary', effective);
  root.style.setProperty('--accent', effective);
  root.style.setProperty('--ring', effective);
  // Readable foreground for vivid accents
  root.style.setProperty('--primary-foreground', '#ffffff');
  root.style.setProperty('--accent-foreground', '#ffffff');
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);
  const [accentColor, setAccentColorState] = useState(getInitialAccentColor);
  const [blendColors, setBlendColorsState] = useState<string[]>(getInitialBlend);
  const [highContrast, setHighContrastState] = useState(() => {
    try {
      return window.localStorage.getItem('tl-high-contrast') === '1';
    } catch {
      return false;
    }
  });
  const [reduceMotion, setReduceMotionState] = useState(() => {
    try {
      return window.localStorage.getItem('tl-reduce-motion') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('tl-dark', theme === 'dark');
    root.classList.toggle('tl-light', theme === 'light');
    // Avoid animating the first paint (prevents light↔dark flash on refresh)
    const booted = root.dataset.themeBooted === '1';
    if (booted) {
      root.classList.add('theme-anim');
      window.setTimeout(() => root.classList.remove('theme-anim'), 400);
    } else {
      root.dataset.themeBooted = '1';
      root.classList.remove('theme-anim');
    }
    try {
      window.localStorage.setItem('tl-theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    applyAccent(accentColor, blendColors);
    try {
      window.localStorage.setItem('tl-accent-color', accentColor);
      window.localStorage.setItem('tl-accent-blend', JSON.stringify(blendColors));
    } catch {
      /* ignore */
    }
  }, [accentColor, blendColors]);

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
    try {
      window.localStorage.setItem('tl-high-contrast', highContrast ? '1' : '0');
      window.localStorage.setItem('tl-reduce-motion', reduceMotion ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [highContrast, reduceMotion]);

  useEffect(() => {
    const onA11y = (event: Event) => {
      const detail = (event as CustomEvent<{ highContrast?: boolean | null; reduceMotion?: boolean | null }>).detail;
      if (!detail) return;
      if (typeof detail.highContrast === 'boolean') setHighContrastState(detail.highContrast);
      if (typeof detail.reduceMotion === 'boolean') setReduceMotionState(detail.reduceMotion);
    };
    window.addEventListener('tl-a11y', onA11y);
    return () => window.removeEventListener('tl-a11y', onA11y);
  }, []);

  const value: ThemeContextValue = {
    theme,
    toggleTheme: () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')),
    setTheme: (t) => setThemeState(t),
    accentColor,
    setAccentColor: (color) => setAccentColorState(color),
    blendColors,
    setBlendColors: (colors) => setBlendColorsState(colors.slice(0, 8)),
    highContrast,
    setHighContrast: setHighContrastState,
    reduceMotion,
    setReduceMotion: setReduceMotionState,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
