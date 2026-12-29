'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Spinner, ExclamationTriangleIcon } from './ui/icons';

interface DeleteConfirmProps {
  isOpen: boolean;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DeleteConfirm = ({
  isOpen,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteConfirmProps) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="delete-confirm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overscroll-contain"
          onClick={() => !isDeleting && onCancel()}
        >
          <motion.div
            key="delete-confirm-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="if-panel rounded-2xl p-6 max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-center mb-3.5">
              <div className="h-11 w-11 rounded-xl bg-rose-500/12 text-rose-500 flex items-center justify-center">
                <ExclamationTriangleIcon className="h-5 w-5" />
              </div>
            </div>

            <h3 className="text-sm font-semibold text-center text-[color:var(--fg)] mb-1.5">
              确认删除
            </h3>
            <p className="text-xs text-center text-[color:var(--fg-muted)] mb-5 leading-relaxed">
              原图及 WebP / AVIF 格式将一并删除，无法恢复。
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCancel}
                disabled={isDeleting}
                className="if-btn-ghost flex-1 py-2 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={isDeleting}
                className="flex-1 py-2 px-4 rounded-xl bg-rose-500 hover:bg-rose-600 text-white transition-colors text-xs font-medium flex items-center justify-center disabled:opacity-55"
              >
                {isDeleting ? (
                  <>
                    <Spinner className="mr-1.5 h-3.5 w-3.5" />
                    删除中
                  </>
                ) : (
                  '确认删除'
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
