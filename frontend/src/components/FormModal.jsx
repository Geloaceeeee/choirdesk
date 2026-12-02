import { X } from "lucide-react";

export default function FormModal({ open, title, onClose, onSubmit, submitting, error, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ironside/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-[0_30px_80px_-15px_rgba(0,0,0,0.5)]">
        <div className="flex items-center justify-between bg-ironside px-6 py-4 text-cream">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/10">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">{children}</div>

        <div className="border-t border-sand bg-cream/50 px-6 py-4">
          {error && (
            <p className="mb-3 rounded-lg bg-[#F0DAD3] px-3 py-2 text-sm text-[#8B3A2B]">{error}</p>
          )}
          <div className="flex justify-end gap-3">
            <button onClick={onClose} className="rounded-xl border border-sand bg-white px-5 py-2 hover:bg-cream">
              Cancel
            </button>
            <button
              onClick={onSubmit}
              disabled={submitting}
              className="rounded-xl bg-slate px-6 py-2 font-semibold text-white shadow-md shadow-slate/30 hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Small helper so every form field looks the same
export function Field({ label, children }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-ironside">{label}</label>
      {children}
    </div>
  );
}

export const inputClass =
  "w-full rounded-xl border border-sand bg-cream/40 p-2.5 outline-none transition focus:border-slate focus:bg-white focus:ring-2 focus:ring-slate/20";