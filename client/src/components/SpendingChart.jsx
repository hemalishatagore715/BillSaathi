import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatInr } from '../utils/format.js';

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-elevated">
      <p className="font-bold text-navy-900">{item.label}</p>
      <p className="mt-0.5 font-extrabold text-teal-700 tabular-nums">{formatInr(item.total)}</p>
      {item.detail && <p className="mt-0.5 text-[11px] text-slate-500">{item.detail}</p>}
    </div>
  );
}

export function SpendingChart({ optimization, selectedScenarioId }) {
  const { scenarioA, candidateScenarios, recommendation } = optimization;
  const activeScenarioB =
    candidateScenarios.find((s) => s.id === selectedScenarioId) || optimization.scenarioB;

  if (!activeScenarioB) {
    return null;
  }

  const data = [
    {
      label: 'Checkout now',
      total: scenarioA.currentPayable,
      color: recommendation.action === 'checkout_now' ? '#0D9488' : '#0F172A',
      detail: 'Current cart total',
    },
    {
      label: 'Add items',
      total: activeScenarioB.newPayable,
      color: recommendation.action === 'add_items' ? '#059669' : '#94A3B8',
      detail: `+${formatInr(activeScenarioB.additionalItemsRequired)} items, −${formatInr(activeScenarioB.feesWaived)} fees`,
    },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card animate-fade-up">
      <h3 className="text-sm font-bold text-navy-900">Total Spending Comparison</h3>
      <div className="mt-4 h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }} barSize={64}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
            <XAxis
              dataKey="label"
              tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }}
              axisLine={{ stroke: '#E2E8F0' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#64748B', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `₹${v}`}
              width={56}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} />
            <Bar dataKey="total" radius={[8, 8, 0, 0]}>
              {data.map((entry) => (
                <Cell key={entry.label} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
