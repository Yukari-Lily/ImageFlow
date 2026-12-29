'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { StatusIcon } from './ui/icons';

export type ToastType = 'success' | 'error' | 'info';

interface ToastProps {
  message: string;
  type?: ToastType;
  duration?: number;
  onClose: () => void;
}

export default function Toast({
  message,
  type = 'success',
  duration = 2000,
  onClose,
}: ToastProps) {
  const [isVisible, setIsVisible] = useState(true);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const hideTimer = setTimeout(() => {
      setIsVisible(false);
      closeTimerRef.current = setTimeout(() => {
        onCloseRef.current();
      }, 240);
    }, duration);

    return () => {
      clearTimeout(hideTimer);
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [duration]);

  const icon =
    type === 'success' ? (
      <StatusIcon.success className="h-4 w-4" />
    ) : type === 'error' ? (
      <StatusIcon.error className="h-4 w-4" />
    ) : (
      <StatusIcon.info className="h-4 w-4" />
    );

  return (
    <div className="fixed inset-x-0 bottom-6 flex justify-center px-4 pointer-events-none z-[80]">
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            className="if-panel max-w-md px-4 py-2 rounded-xl shadow-xl flex items-center gap-2 pointer-events-auto"
          >
            <span className="shrink-0">{icon}</span>
            <span className="text-xs font-medium text-[color:var(--fg)]">{message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
