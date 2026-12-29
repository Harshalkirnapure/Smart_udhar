import { useLang } from '../lib/i18n.js'

export default function Modal({ title, onClose, children }) {
  const { t } = useLang()
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            onClick={onClose}
            className="-mr-1 -mt-1 rounded-lg p-2 text-lg leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label={t('modal.close')}
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
