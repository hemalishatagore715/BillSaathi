import { ShieldCheck, ShoppingBag, Sparkles, WifiOff, AlertCircle } from 'lucide-react';

export function Header({ health, healthError, onLoadDemo, isDemoActive }) {
  const sarvamConfigured = Boolean(health?.sarvam?.configured);

  let statusBadge;
  if (healthError) {
    statusBadge = (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700">
        <WifiOff className="h-3.5 w-3.5" />
        Offline
      </span>
    );
  } else if (!health) {
    statusBadge = null;
  } else if (sarvamConfigured) {
    statusBadge = (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
        <ShieldCheck className="h-3.5 w-3.5" />
        Ready
      </span>
    );
  } else {
    statusBadge = (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
        <AlertCircle className="h-3.5 w-3.5" />
        Demo only
      </span>
    );
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-teal-400 shadow-sm">
            <ShoppingBag className="h-4.5 w-4.5" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-navy-900 sm:text-lg">
              Cart Optimizer
            </h1>
            <p className="truncate text-xs text-slate-500">Spend smarter at checkout.</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:block">{statusBadge}</div>
          <button
            type="button"
            onClick={onLoadDemo}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
              isDemoActive
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-navy-900 hover:border-teal-300 hover:bg-teal-50/50'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            <span>{isDemoActive ? 'Demo Active' : 'Demo Cart'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
