import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatInr } from '../utils/format.js';

export function CalculationBreakdown({ optimization }) {
  const [open, setOpen] = useState(false);
  const { breakdown } = optimization;

  if (!breakdown?.length) return null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-card">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-semibold text-navy-900 transition hover:bg-slate-50/60"
      >
        <span>View calculation</span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {open && (
        <div className="border-t border-slate-100 px-5 py-3">
          <dl className="divide-y divide-slate-100 text-xs">
            {breakdown.map((row) => {
              const isBold =
                row.kind === 'total' ||
                row.kind === 'savings' ||
                row.kind === 'cost' ||
                row.kind === 'neutral';
              const valueClass =
                row.kind === 'waiver' || row.kind === 'savings'
                  ? 'text-emerald-700'
                  : row.kind === 'cost'
                    ? 'text-rose-700'
                    : 'text-navy-900';

              return (
                <div key={row.id} className="flex items-center justify-between gap-4 py-2">
                  <dt className={isBold ? 'font-bold text-navy-900' : 'text-slate-600'}>
                    {row.label}
                  </dt>
                  <dd className={`tabular-nums ${isBold ? 'font-bold' : 'font-semibold'} ${valueClass}`}>
                    {row.kind === 'waiver' ||
                    row.kind === 'savings' ||
                    row.kind === 'cost' ||
                    row.kind === 'neutral'
                      ? formatInr(row.value, { signed: true })
                      : formatInr(row.value)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}
    </section>
  );
}
