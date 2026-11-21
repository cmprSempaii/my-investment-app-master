import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ConfigProvider, theme as antdTheme } from 'antd';
import ruRU from 'antd/locale/ru_RU';

export type AppTheme = 'current' | 'dark' | 'pink';

interface ThemeContextValue {
  appTheme: AppTheme;
  setAppTheme: (theme: AppTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const themeStorageKey = 'investment-app-theme';

function getInitialTheme(): AppTheme {
  if (typeof window === 'undefined') return 'current';

  const savedTheme = window.localStorage.getItem(themeStorageKey);
  return savedTheme === 'dark' || savedTheme === 'pink' ? savedTheme : 'current';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [appTheme, setAppTheme] = useState<AppTheme>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.appTheme = appTheme;
  }, [appTheme]);

  const updateAppTheme = useCallback((nextTheme: AppTheme) => {
    window.localStorage.setItem(themeStorageKey, nextTheme);
    setAppTheme(nextTheme);
  }, []);

  const configTheme = useMemo(() => ({
    algorithm: appTheme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: appTheme === 'pink' ? '#d94f90' : appTheme === 'dark' ? '#a78bfa' : '#2563eb',
      ...(appTheme === 'dark'
        ? {
            colorBgBase: '#17171c',
            colorBgLayout: '#17171c',
            colorBgContainer: '#24242b',
            colorText: '#ececf1',
            colorTextSecondary: '#aaaab4',
            colorBorder: '#3d3d47',
            colorBorderSecondary: '#34343c',
          }
        : appTheme === 'pink'
          ? {
              colorBgBase: '#fff7fb',
              colorBgLayout: '#fff4f8',
              colorBgContainer: '#fffafd',
              colorText: '#492f40',
              colorTextSecondary: '#8a6478',
              colorBorder: '#f2c8da',
              colorBorderSecondary: '#f6d8e5',
            }
          : {
              colorBgBase: '#f5f7fb',
              colorBgLayout: '#f5f7fb',
              colorBgContainer: '#ffffff',
              colorText: '#1f2937',
              colorTextSecondary: '#8792a2',
              colorBorder: '#e8edf3',
              colorBorderSecondary: '#e8edf3',
            }),
    },
  }), [appTheme]);

  const contextValue = useMemo(() => ({
    appTheme,
    setAppTheme: updateAppTheme,
  }), [appTheme, updateAppTheme]);

  return (
    <ThemeContext.Provider value={contextValue}>
      <ConfigProvider locale={ruRU} theme={configTheme}>
        {children}
      </ConfigProvider>
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useAppTheme must be used within ThemeProvider');
  return context;
}
