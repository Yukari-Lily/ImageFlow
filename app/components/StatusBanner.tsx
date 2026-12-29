'use client';

import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckIcon,
  Cross1Icon,
  ExclamationTriangleIcon,
  InfoCircledIcon,
} from './ui/icons';
import type { StatusMessage } from '../types';

interface StatusBannerProps {
  status: StatusMessage | null;
  onDismiss?: () => void;
}

const STYLE_MAP: Record<
  StatusMessage['type'],
  { wrapper: string; icon: React.ReactNode }
> = {
  success: {
    wrapper: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    icon: <CheckIcon className="h-3.5 w-3.5 text-emerald-500" />,
  },
  error: {
    wrapper: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',
    icon: <Cross1Icon className="h-3.5 w-3.5 text-rose-500" />,
  },
  warning: {
    wrapper: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
    icon: <ExclamationTriangleIcon className="h-3.5 w-3.5 text-amber-500" />,
  },
  info: {
    wrapper: 'bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] border-[color:var(--line)]',
    icon: <InfoCircledIcon className="h-3.5 w-3.5 text-[color:var(--accent)]" />,
  },
};

export default function StatusBanner({ status, onDismiss }: StatusBannerProps) {
  return (
    <AnimatePresence initial={false}>
      {status && (
        <motion.div
          key={`${status.type}-${status.message}`}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16 }}
          role="status"
          className={`mb-5 px-3.5 py-2 rounded-xl border flex items-center gap-2 text-xs ${STYLE_MAP[status.type].wrapper}`}
        >
          <span className="shrink-0">{STYLE_MAP[status.type].icon}</span>
          <span className="flex-1 min-w-0 break-words">{status.message}</span>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="关闭提示"
              className="shrink-0 p-0.5 rounded opacity-65 hover:opacity-100 transition-opacity"
            >
              <Cross1Icon className="h-3 w-3" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
