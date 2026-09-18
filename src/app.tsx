import React from 'react';
import { ConfigProvider } from 'antd';
import ruRU from 'antd/locale/ru_RU';

export function rootContainer(container: React.ReactNode) {
  return <ConfigProvider locale={ruRU}>{container}</ConfigProvider>;
}