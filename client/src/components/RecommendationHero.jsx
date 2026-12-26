import { AlertTriangle, CheckCircle2, FlaskConical, ShieldCheck } from 'lucide-react';
import { formatInr } from '../utils/format.js';

function Metric({ label, value, tone = 'neutral' }) {
  const toneClass =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'negative'
        ? 'text-rose-700'
        : tone === 'accent'
          ? 'text-teal-700'
          : 'text-navy-900';

  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 text-base font-extrabold tracking-tight tabular-nums ${toneClass}`}>
        {value}
      </p>
    </div>
  );
}

export function RecommendationHero({
  optimization,
  isDemo,
  selectedScenarioId,
  onSelectScenario,
}) {
  const { recommendation, explanation, scenarioA, candidateScenarios, warnings } = optimization;
  const activeScenarioB =
    candidateScenarios.find((s) => s.id === selectedScenarioId) || optimization.scenarioB;

  const isAddItems = recommendation.action === 'add_items';
  const netDiff = activeScenarioB ? activeScenarioB.netDifference : 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated animate-fade-up">
      <div className={`h-1.5 w-full ${isAddItems ? 'bg-emerald-500' : 'bg-navy-900'}`} />
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isAddItems ? 'bg-emerald-600 text-white' : 'bg-navy-900 text-teal-400'
              }`}
            >
              {isAddItems ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold tracking-tight text-navy-900 sm:text-2xl">
                  {recommendation.label}
                </h2>
                {isDemo ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700 ring-1 ring-teal-200">
                    <FlaskConical className="h-2.5 w-2.5" />
                    Demo Cart
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    From Screenshot
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600">{explanation.summary}</p>
            </div>
          </div>
        </div>

        {/* Multi-threshold switcher only when > 1 actionable offer exists */}
        {candidateScenarios.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {candidateScenarios.map((tier) => {
              const selected = activeScenarioB?.id === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onSelectScenario(tier.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition tabular-nums ${
                    selected
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300'
                  }`}
                >
                  +{formatInr(tier.additionalItemsRequired)} ({tier.unlockedOfferLabels.join(' + ')})
                </button>
              );
            })}
          </div>
        )}

        {/* Single compact metric row — no duplicates */}
        {activeScenarioB ? (
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <Metric label="Current total" value={formatInr(scenarioA.currentPayable)} />
            <Metric label="Alternative total" value={formatInr(activeScenarioB.newPayable)} />
            <Metric
              label="Additional items"
              value={formatInr(activeScenarioB.additionalItemsRequired)}
            />
            <Metric
              label="Fees waived"
              value={formatInr(activeScenarioB.feesWaived)}
              tone="accent"
            />
            <Metric
              label={netDiff < 0 ? 'Net savings' : netDiff > 0 ? 'Net extra spend' : 'Net difference'}
              value={formatInr(Math.abs(netDiff), { signed: false })}
              tone={netDiff < 0 ? 'positive' : netDiff > 0 ? 'negative' : 'neutral'}
            />
          </div>
        ) : (
          <div className="mt-5 max-w-xs">
            <Metric label="Current total" value={formatInr(scenarioA.currentPayable)} />
          </div>
        )}

        {/* Show warnings ONLY when relevant */}
        {warnings?.length > 0 && (
          <div className="mt-4 space-y-1.5">
            {warnings.map((w, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
