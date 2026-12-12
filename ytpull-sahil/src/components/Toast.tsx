import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertCircle } from 'lucide-react'

export type ToastState = { id: number; msg: string; kind: 'ok' | 'error' } | null

export function Toast({ toast }: { toast: ToastState }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className={`flex max-w-[92vw] items-start gap-2 rounded-xl border px-4 py-2.5 text-[0.82rem] shadow-2xl backdrop-blur-xl ${
              toast.kind === 'ok'
                ? 'border-[#4ade80]/25 bg-[#0d1a12]/95 text-[#a7f3c8]'
                : 'border-primary-main/30 bg-[#1a0b0f]/95 text-primary-mist'
            }`}
          >
            {toast.kind === 'ok' ? (
              <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
            ) : (
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
            )}
            <span className="leading-snug">{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
