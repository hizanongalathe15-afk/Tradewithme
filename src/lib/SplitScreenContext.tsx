import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

interface SplitScreenValue {
  split: boolean;
  setSplit: (value: boolean) => void;
  secondaryPath: string;
  setSecondaryPath: (path: string) => void;
  draggingRoute: string | null;
  setDraggingRoute: (path: string | null) => void;
}

const SplitScreenContext = createContext<SplitScreenValue>({
  split: false,
  setSplit: () => {},
  secondaryPath: '/analytics',
  setSecondaryPath: () => {},
  draggingRoute: null,
  setDraggingRoute: () => {},
});

export function SplitScreenProvider({ children }: { children: ReactNode }) {
  const [split, setSplitState] = useState(false);
  const [secondaryPath, setSecondaryPathState] = useState('/analytics');
  const [draggingRoute, setDraggingRoute] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem('tl-split-screen') === '1') setSplitState(true);
      const saved = localStorage.getItem('tl-split-secondary');
      if (saved?.startsWith('/')) setSecondaryPathState(saved);
    } catch {
      /* ignore */
    }
  }, []);

  const setSplit = (value: boolean) => {
    setSplitState(value);
    try {
      localStorage.setItem('tl-split-screen', value ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  const setSecondaryPath = (path: string) => {
    setSecondaryPathState(path);
    try {
      localStorage.setItem('tl-split-secondary', path);
    } catch {
      /* ignore */
    }
  };

  return (
    <SplitScreenContext.Provider
      value={{ split, setSplit, secondaryPath, setSecondaryPath, draggingRoute, setDraggingRoute }}
    >
      {children}
    </SplitScreenContext.Provider>
  );
}

export function useSplitScreen() {
  return useContext(SplitScreenContext);
}
