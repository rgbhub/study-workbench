import React, { createContext, useContext, useMemo } from 'react';
import { FONT_CN, FONT_MONO } from '../theme';

export type StageThemeMode = 'dark' | 'editorial' | 'bauhaus';

export interface StageThemeTokens {
  mode: StageThemeMode;
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  hairline: string;
  surface: string;
  fontHeading: string;
  fontBody: string;
  fontMono: string;
}

export const STAGE_THEMES: Record<StageThemeMode, StageThemeTokens> = {
  dark: {
    mode: 'dark',
    bg: '#0B0E14',
    ink: '#F1F5F9',
    muted: '#94A3B8',
    accent: '#38BDF8',
    accent2: '#FBBF24',
    hairline: 'rgba(148, 163, 184, 0.16)',
    surface: 'rgba(18, 26, 42, 0.72)',
    fontHeading: FONT_CN,
    fontBody: FONT_CN,
    fontMono: FONT_MONO,
  },
  editorial: {
    mode: 'editorial',
    bg: '#FAF9F6',
    ink: '#1C2430',
    muted: '#5A6577',
    accent: '#1E3A5F',
    accent2: '#C85A3A',
    hairline: 'rgba(28, 36, 48, 0.12)',
    surface: 'rgba(242, 238, 229, 0.78)',
    fontHeading: `Georgia, "Songti SC", "Noto Serif SC", ${FONT_CN}`,
    fontBody: FONT_CN,
    fontMono: FONT_MONO,
  },
  bauhaus: {
    mode: 'bauhaus',
    bg: '#F1E9DA',
    ink: '#111111',
    muted: '#4A463E',
    accent: '#1E4FA3',
    accent2: '#E03C31',
    hairline: 'rgba(17, 17, 17, 0.16)',
    surface: 'rgba(230, 220, 201, 0.72)',
    fontHeading: FONT_CN,
    fontBody: FONT_CN,
    fontMono: FONT_MONO,
  },
};

const ThemeTokenContext = createContext<StageThemeTokens>(STAGE_THEMES.bauhaus);

export const StageThemeProvider: React.FC<{
  mode: StageThemeMode;
  overrides?: Partial<StageThemeTokens>;
  children: React.ReactNode;
}> = ({ mode, overrides, children }) => {
  const value = useMemo<StageThemeTokens>(
    () => ({
      ...STAGE_THEMES[mode],
      ...overrides,
      mode,
    }),
    [mode, overrides],
  );

  return <ThemeTokenContext.Provider value={value}>{children}</ThemeTokenContext.Provider>;
};

export function useStageTheme(): StageThemeTokens {
  return useContext(ThemeTokenContext);
}
