'use client';

import { type ReactNode } from 'react';
import ThemeProviderWrapper from './ThemeProviderWrapper';
import Sidebar from './Sidebar';
import { AiCopilotFab } from './ai/AiCopilotFab';

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <ThemeProviderWrapper>
      <Sidebar>
        {children}
        <AiCopilotFab />
      </Sidebar>
    </ThemeProviderWrapper>
  );
}
