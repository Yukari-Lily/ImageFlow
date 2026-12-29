'use client';

import { useState, useEffect, useRef } from 'react';
import {
  validateApiKey,
  getApiKey,
  removeApiKey,
  setApiKey as saveApiKeyToStorage,
} from '../utils/auth';
import { lockBodyScroll } from '../utils/scrollLock';
import type { ApiKeyModalProps } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckIcon,
  LockClosedIcon,
  InfoCircledIcon,
  Spinner,
} from '../components/ui/icons';

export default function ApiKeyModal({
  isOpen,
  onClose,
  onSuccess,
}: ApiKeyModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [mode, setMode] = useState<'new' | 'manage'>('new');
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isOpen) {
      const existingKey = getApiKey();
      setMode(existingKey ? 'manage' : 'new');
      setApiKey('');
      setError('');
      setShowSuccess(false);
    }

    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
        successTimerRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    return lockBodyScroll();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isValidating) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isValidating, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setError('请输入 API Key');
      return;
    }

    setIsValidating(true);
    setError('');

    try {
      const isValid = await validateApiKey(trimmed);
      if (isValid) {
        setShowSuccess(true);
        saveApiKeyToStorage(trimmed);
        successTimerRef.current = setTimeout(() => {
          setShowSuccess(false);
          onSuccess(trimmed);
        }, 700);
      } else {
        setError('API Key 无效，请核对后重试');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : '验证服务暂时不可用，请稍后重试'
      );
    } finally {
      setIsValidating(false);
    }
  };

  const handleConfirmClear = () => {
    removeApiKey();
    setApiKey('');
    setError('');
    setMode('new');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="apikey-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => !isValidating && onClose()}
          className="fixed inset-0 bg-black/55 backdrop-blur-sm flex items-center justify-center z-50 p-4 overscroll-contain"
        >
          <motion.div
            key="apikey-panel"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="if-panel rounded-2xl p-6 max-w-sm w-full shadow-2xl overflow-hidden"
          >
            {mode === 'manage' ? (
              <>
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-10 w-10 rounded-xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center">
                    <CheckIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[color:var(--fg)]">
                      API 密钥
                    </h2>
                    <p className="text-xs text-[color:var(--fg-muted)]">
                      当前浏览器已保存
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[color:var(--fg-muted)] mb-5 leading-relaxed">
                  如需更换密钥，可清除当前记录后重新验证。
                </p>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="if-btn-ghost px-4 py-2 text-xs"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmClear}
                    className="if-btn-primary px-4 py-2 text-xs"
                  >
                    更换密钥
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 mb-5">
                  <div className="h-10 w-10 rounded-xl bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] flex items-center justify-center">
                    {showSuccess ? (
                      <CheckIcon className="h-5 w-5 text-emerald-500" />
                    ) : (
                      <LockClosedIcon className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[color:var(--fg)]">
                      验证 API 密钥
                    </h2>
                    <p className="text-xs text-[color:var(--fg-muted)]">
                      仅保存在本地浏览器
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmit}>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="if-input w-full px-3.5 py-2.5 text-sm mb-3"
                    placeholder="输入 API Key"
                    autoFocus
                    disabled={isValidating || showSuccess}
                  />

                  <AnimatePresence>
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="p-2.5 mb-3 bg-rose-500/12 border border-rose-500/30 text-rose-600 dark:text-rose-300 rounded-xl text-xs flex items-start gap-2"
                      >
                        <InfoCircledIcon className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{error}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex justify-end gap-2 mt-4">
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={isValidating}
                      className="if-btn-ghost px-4 py-2 text-xs"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      disabled={isValidating || showSuccess}
                      className="if-btn-primary px-5 py-2 text-xs"
                    >
                      {isValidating ? (
                        <span className="flex items-center gap-1.5">
                          <Spinner className="h-3.5 w-3.5" />
                          验证中
                        </span>
                      ) : showSuccess ? (
                        <span className="flex items-center gap-1.5">
                          <CheckIcon className="h-3.5 w-3.5" />
                          已通过
                        </span>
                      ) : (
                        '验证'
                      )}
                    </button>
                  </div>
                </form>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
