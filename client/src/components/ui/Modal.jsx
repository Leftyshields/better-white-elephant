/**
 * Modal Component — shell matches the guest invite card (dark glass, soft border, 2xl radius).
 */
import { useEffect } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';

export function Modal({ isOpen, onClose, title, titleId, children, className = '', bodyClassName = 'px-6 py-5' }) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 backdrop-blur-sm pt-16 sm:pt-24 px-4 pb-8"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`bg-slate-900/90 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl max-w-md w-full max-h-[min(90vh,calc(100vh-6rem))] overflow-hidden flex flex-col ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || onClose) && (
          <div className="sticky top-0 backdrop-blur-xl bg-slate-900/80 z-10 px-6 py-4 border-b border-white/10 flex items-center justify-between">
            {title && (
              <h3 id={titleId} className="text-lg sm:text-xl font-bold text-white">{title}</h3>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="ml-auto min-h-11 min-w-11 inline-flex items-center justify-center text-slate-400 hover:text-white transition-colors rounded-md hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                aria-label="Close"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
        <div className={`${bodyClassName} overflow-y-auto overscroll-contain flex-1 min-h-0`}>{children}</div>
      </div>
    </div>
  );
}
