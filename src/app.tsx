import React from 'react';
import { ConfigProvider } from 'antd';
import ruRU from 'antd/locale/ru_RU';
import { AuthProvider } from './contexts/AuthContext';

export function rootContainer(container: React.ReactNode) {
  return (
    <ConfigProvider locale={ruRU}>
      <AuthProvider>{container}</AuthProvider>
    </ConfigProvider>
  );
}