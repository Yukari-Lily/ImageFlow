import { useState, useEffect, useCallback } from 'react';
import { getApiKey, validateApiKey } from '../utils/auth';
import type { StatusMessage } from '../types';

interface UseApiKeyAuthOptions {
  onStatus?: (status: StatusMessage) => void;
}

export function useApiKeyAuth({ onStatus }: UseApiKeyAuthOptions = {}) {
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [isKeyVerified, setIsKeyVerified] = useState(false);
  const [isCheckingKey, setIsCheckingKey] = useState(true);

  const checkApiKey = useCallback(async () => {
    setIsCheckingKey(true);
    const apiKey = getApiKey();
    if (!apiKey) {
      setShowApiKeyModal(true);
      setIsKeyVerified(false);
      setIsCheckingKey(false);
      return;
    }

    try {
      const isValid = await validateApiKey(apiKey);
      if (isValid) {
        setIsKeyVerified(true);
      } else {
        setShowApiKeyModal(true);
        setIsKeyVerified(false);
        onStatus?.({
          type: 'error',
          message: 'API Key 无效或已失效，请重新验证',
        });
      }
    } catch (error) {
      console.error('API Key 验证异常:', error);
      // 网络或服务端异常时不强制清空/覆盖 Key，提示用户稍后重试
      setIsKeyVerified(false);
      onStatus?.({
        type: 'warning',
        message:
          error instanceof Error
            ? `${error.message}，请检查后端服务或稍后重试`
            : '暂时无法验证 API Key，请检查网络连接后重试',
      });
    } finally {
      setIsCheckingKey(false);
    }
  }, [onStatus]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!active) return;
      await checkApiKey();
    };
    run();
    return () => {
      active = false;
    };
  }, [checkApiKey]);

  return {
    showApiKeyModal,
    setShowApiKeyModal,
    isKeyVerified,
    setIsKeyVerified,
    isCheckingKey,
    recheckApiKey: checkApiKey,
  };
}
