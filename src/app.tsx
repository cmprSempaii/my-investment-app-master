import React from 'react';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';

export function rootContainer(container: React.ReactNode) {
  return (
    <ThemeProvider>
      <AuthProvider>{container}</AuthProvider>
    </ThemeProvider>
  );
}