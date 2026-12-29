'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { setApiKey } from '../utils/auth';
import { useApiKeyAuth } from '../hooks/useApiKeyAuth';
import Header from './Header';
import ToastContainer, { showToast } from './ToastContainer';
import StatusBanner from './StatusBanner';
import ApiKeyModal from './ApiKeyModal';
import BackToTop from './BackToTop';
import type { StatusMessage } from '../types';

interface AppContextValue {
  isKeyVerified: boolean;
  isCheckingKey: boolean;
  status: StatusMessage | null;
  setStatus: (status: StatusMessage | null) => void;
  openApiKeyModal: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used within AppShell');
  }
  return ctx;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const pathname = usePathname();
  const {
    showApiKeyModal,
    setShowApiKeyModal,
    isKeyVerified,
    setIsKeyVerified,
    isCheckingKey,
  } = useApiKeyAuth({ onStatus: setStatus });

  // 切换页面时清掉上一页临时状态条并立即回到顶部，避免保留旧滚动位置造成切换抖动
  useEffect(() => {
    setStatus(null);
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname]);

  const openApiKeyModal = useCallback(() => {
    setShowApiKeyModal(true);
  }, [setShowApiKeyModal]);

  return (
    <AppContext.Provider
      value={{
        isKeyVerified,
        isCheckingKey,
        status,
        setStatus,
        openApiKeyModal,
      }}
    >
      <div className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-7 sm:pt-9 pb-6 flex flex-col">
        <Header
          onApiKeyClick={openApiKeyModal}
          isKeyVerified={isKeyVerified}
        />

        <ToastContainer />

        <StatusBanner status={status} onDismiss={() => setStatus(null)} />

        <main className="flex-1 w-full">{children}</main>
      </div>

      <footer className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 flex items-center justify-center">
        <span className="text-xs text-[color:var(--fg-subtle)]">
          Modified by{' '}
          <a
            href="https://www.yukari-lily.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[color:var(--accent-text)] hover:underline underline-offset-4"
          >
            Yukari
          </a>
        </span>
      </footer>

      <ApiKeyModal
        isOpen={showApiKeyModal}
        onClose={() => setShowApiKeyModal(false)}
        onSuccess={(apiKey) => {
          setApiKey(apiKey);
          setShowApiKeyModal(false);
          setIsKeyVerified(true);
          setStatus({ type: 'success', message: 'API Key 已验证' });
          showToast('已验证', 'success');
        }}
      />

      {/* 与 footer 平级且 z-30，避免被 footer stacking context 遮挡 */}
      {pathname?.startsWith('/manage') && <BackToTop />}
    </AppContext.Provider>
  );
}
