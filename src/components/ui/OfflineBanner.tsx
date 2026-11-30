import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WifiOff } from 'lucide-react';

/**
 * Escuta eventos `offline` e `online` do navegador e exibe um banner tátil discreto
 * sem desmontar nem perder o estado atual da partida.
 */
export const OfflineBanner: React.FC = () => {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return (
    <AnimatePresence>
      {isOffline && (
        <motion.div
          initial={{ y: -44, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -44, opacity: 0 }}
          transition={{ duration: 0.2 }}
          role="status"
          aria-live="polite"
          className="fixed top-0 inset-x-0 z-[95] bg-rebel-coral text-white border-b-2 border-ink shadow-hard-xs px-4 py-2 flex items-center justify-center gap-2 text-xs sm:text-sm font-display font-bold"
        >
          <WifiOff size={15} className="shrink-0" />
          <span>Sem internet — tentando reconectar ao bando...</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
