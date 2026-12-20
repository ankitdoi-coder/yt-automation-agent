import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { designTokens, ThemeColors } from '@/constants/designTokens';
import { secureStorage } from '@/services/storage';

type ColorSchemeType = 'light' | 'dark';

const THEME_PREF_KEY = 'APP_COLOR_SCHEME';

interface ThemeContextType {
  colorScheme: ColorSchemeType;
  setColorScheme: (scheme: ColorSchemeType) => void;
  toggleColorScheme: () => void;
  colors: ThemeColors;
  tokens: typeof designTokens;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [colorScheme, setColorSchemeState] = useState<ColorSchemeType>('light');

  useEffect(() => {
    secureStorage
      .getCredential(THEME_PREF_KEY)
      .then((saved) => {
        if (saved === 'dark' || saved === 'light') {
          setColorSchemeState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setColorScheme = (scheme: ColorSchemeType) => {
    setColorSchemeState(scheme);
    secureStorage.setCredential(THEME_PREF_KEY, scheme).catch(() => {});
  };

  const toggleColorScheme = () => {
    setColorScheme(colorScheme === 'light' ? 'dark' : 'light');
  };

  const colors = colorScheme === 'light' ? designTokens.colors.light : designTokens.colors.dark;

  return (
    <ThemeContext.Provider
      value={{ colorScheme, setColorScheme, toggleColorScheme, colors, tokens: designTokens }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
