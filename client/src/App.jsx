import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, FlaskConical, TrendingDown } from 'lucide-react';
import { CalculationBreakdown } from './components/CalculationBreakdown.jsx';
import { ExtractionReview } from './components/ExtractionReview.jsx';
import { Header } from './components/Header.jsx';
import { RecommendationHero } from './components/RecommendationHero.jsx';
import { SpendingChart } from './components/SpendingChart.jsx';
import { StatusBanner } from './components/StatusBanner.jsx';
import { UploadCard } from './components/UploadCard.jsx';
import {
  extractCartScreenshot,
  fetchDemoCart,
  fetchHealth,
  optimizeCartRequest,
} from './services/api.js';
import {
  DEFAULT_MAX_UPLOAD_MB,
  EMPTY_CONFIRMATIONS,
  EMPTY_FORM_FIELDS,
  fieldsFromApiToForm,
  formToOptimizationCart,
} from './utils/validation.js';

function EmptyDashboardState({ onLoadDemo }) {
  return (
    <section className="flex min-h-[320px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-200">
          <TrendingDown className="h-3.5 w-3.5" />
          Checkout comparison
        </span>
        <h2 className="mt-4 text-xl font-extrabold tracking-tight text-navy-900 sm:text-2xl">
          Checkout now, or add items to waive a fee?
        </h2>
        <p className="mt-2 max-w-lg text-sm leading-6 text-slate-600">
          Upload a cart screenshot to compare your actual total bill — we never confuse unlocking a
          fee waiver with saving money.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200/80 bg-teal-50/50 p-4">
        <p className="text-xs font-medium text-slate-700">
          Try the sample: ₹189 items, ₹14 handling, ₹30 surge (₹233 total) vs ₹499 waiver
        </p>
        <button
          type="button"
          onClick={onLoadDemo}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          Load Demo Cart
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}

export default function App() {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(false);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionError, setExtractionError] = useState(null);

  const [showReview, setShowReview] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [sourceLabel, setSourceLabel] = useState(null);
  const [fieldWarnings, setFieldWarnings] = useState([]);
  // Tracks which fields were originally null from extraction (so null vs explicit 0 stays distinguishable).
  const [extractedNullFields, setExtractedNullFields] = useState(() => new Set());

  const [formFields, setFormFields] = useState(EMPTY_FORM_FIELDS);
  const [confirmations, setConfirmations] = useState(EMPTY_CONFIRMATIONS);

  const [isCalculating, setIsCalculating] = useState(false);
  const [optimization, setOptimization] = useState(null);
  const [optimizeError, setOptimizeError] = useState(null);
  const [selectedScenarioId, setSelectedScenarioId] = useState(null);

  const previewUrlRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) {
          setHealth(data);
          setHealthError(false);
        }
      })
      .catch(() => {
        if (active) {
          setHealthError(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const { fieldErrors } = useMemo(() => formToOptimizationCart(formFields), [formFields]);

  const computeNullSet = (apiFields = {}) => {
    const nulls = new Set();
    for (const [k, v] of Object.entries(apiFields)) {
      if (v === null || v === undefined) {
        nulls.add(k);
      }
    }
    return nulls;
  };

  const handleFileSelect = (file) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const nextUrl = URL.createObjectURL(file);
    previewUrlRef.current = nextUrl;
    setSelectedFile(file);
    setPreviewUrl(nextUrl);
    setExtractionError(null);
  };

  const handleClearFile = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setExtractionError(null);
  };

  const runOptimization = async (fieldsToRun, confirmationsToRun) => {
    const { cart, fieldErrors: localErrors } = formToOptimizationCart(fieldsToRun);
    if (Object.keys(localErrors).length > 0) {
      setOptimization(null);
      return;
    }

    setIsCalculating(true);
    setOptimizeError(null);
    try {
      const result = await optimizeCartRequest({
        cart,
        confirmations: confirmationsToRun,
      });
      setOptimization(result);
      setSelectedScenarioId(result?.scenarioB?.id || null);
    } catch (err) {
      setOptimizeError(err.message || 'Could not calculate recommendation.');
    } finally {
      setIsCalculating(false);
    }
  };

  const handleExtract = async () => {
    if (!selectedFile) return;

    setIsExtracting(true);
    setExtractionError(null);
    setOptimizeError(null);

    try {
      const data = await extractCartScreenshot(selectedFile);
      const nextFields = fieldsFromApiToForm(data.fields);

      setIsDemo(false);
      setSourceLabel('Extracted');
      setFieldWarnings(data.fieldWarnings || []);
      setExtractedNullFields(computeNullSet(data.fields));
      setFormFields(nextFields);
      // Do not guess offer rules after live extraction.
      setConfirmations({ ...EMPTY_CONFIRMATIONS });
      setOptimization(null);
      setSelectedScenarioId(null);
      setShowReview(true);

      // If no applicable offer threshold was detected and totals are present, calculate immediately.
      const surgeT = Number(data.fields?.surgeWaiverThreshold || 0);
      const deliveryT = Number(data.fields?.freeDeliveryThreshold || 0);
      const hasAnyOffer = surgeT > 0 || deliveryT > 0;
      const hasTotals =
        data.fields?.grandTotal !== null &&
        data.fields?.grandTotal !== undefined &&
        (data.fields?.discountedItemsTotal !== null || data.fields?.originalItemsTotal !== null);

      if (!hasAnyOffer && hasTotals) {
        await runOptimization(nextFields, { ...EMPTY_CONFIRMATIONS });
      }
    } catch (err) {
      // Never fall back to demo/fake results on extraction failure.
      setExtractionError(
        err.message || 'Extraction failed. Please try again or use Demo Cart.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleLoadDemo = async () => {
    setExtractionError(null);
    setOptimizeError(null);
    try {
      const sample = await fetchDemoCart();
      const nextFields = fieldsFromApiToForm(sample.fields);
      const nextConfirmations = { ...EMPTY_CONFIRMATIONS, ...(sample.confirmations || {}) };

      setIsDemo(true);
      setSourceLabel(null);
      setFieldWarnings([]);
      setExtractedNullFields(computeNullSet(sample.fields));
      setFormFields(nextFields);
      setConfirmations(nextConfirmations);
      setShowReview(true);

      await runOptimization(nextFields, nextConfirmations);
    } catch (err) {
      setOptimizeError(err.message || 'Could not load demo cart.');
    }
  };

  const handleStartManual = () => {
    setIsDemo(false);
    setSourceLabel('Manual');
    setFieldWarnings([]);
    setExtractedNullFields(
      new Set(['deliveryCharge', 'handlingCharge', 'surgeCharge', 'otherFees'])
    );
    setFormFields({ ...EMPTY_FORM_FIELDS });
    setConfirmations({ ...EMPTY_CONFIRMATIONS });
    setOptimization(null);
    setOptimizeError(null);
    setSelectedScenarioId(null);
    setShowReview(true);
  };

  const handleReset = () => {
    setIsDemo(false);
    setSourceLabel(null);
    setFieldWarnings([]);
    setExtractedNullFields(new Set());
    setFormFields({ ...EMPTY_FORM_FIELDS });
    setConfirmations({ ...EMPTY_CONFIRMATIONS });
    setOptimization(null);
    setOptimizeError(null);
    setSelectedScenarioId(null);
    setShowReview(false);
  };

  const handleFieldChange = (key, value) => {
    setFormFields((prev) => ({ ...prev, [key]: value }));
    // Clear stale waived fee confirmation if its threshold is cleared or reduced to 0.
    if (key === 'surgeWaiverThreshold' && (value === '' || Number(value) <= 0)) {
      setConfirmations((prev) => ({
        ...prev,
        surgeThresholdBasis: null,
        surgeWaivedFees: null,
      }));
    }
    if (key === 'freeDeliveryThreshold' && (value === '' || Number(value) <= 0)) {
      setConfirmations((prev) => ({
        ...prev,
        deliveryThresholdBasis: null,
        deliveryWaivedFees: null,
      }));
    }
    if (optimization?.status === 'complete' || optimization?.status === 'invalid_input') {
      setOptimization(null);
    }
  };

  const handleConfirmationChange = (key, value) => {
    const nextConfirmations = { ...confirmations, [key]: value };
    // Keep global fallback thresholdBasis aligned if user changes per-offer basis explicitly?
    // No — keep per-offer keys separate so Surge and Free Delivery stay independent.
    setConfirmations(nextConfirmations);
    // Recompute immediately when a recommendation or confirmation prompt is already on screen
    // so changing Discounted/Original or checking the waiver checkbox never leaves stale output.
    if (optimization) {
      runOptimization(formFields, nextConfirmations);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-navy-900 flex flex-col">
      <Header
        health={health}
        healthError={healthError}
        onLoadDemo={handleLoadDemo}
        isDemoActive={isDemo}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {healthError && (
          <div className="mb-4">
            <StatusBanner
              variant="error"
              title="Server offline"
              message="Start the backend server to extract screenshots or run calculations."
            />
          </div>
        )}

        {optimizeError && (
          <div className="mb-4">
            <StatusBanner
              variant="error"
              message={optimizeError}
              onDismiss={() => setOptimizeError(null)}
            />
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left column: Upload + Compact Review */}
          <div className="space-y-5 lg:col-span-5">
            <UploadCard
              selectedFile={selectedFile}
              previewUrl={previewUrl}
              onFileSelect={handleFileSelect}
              onClearFile={handleClearFile}
              onExtract={handleExtract}
              isExtracting={isExtracting}
              extractionError={extractionError}
              onDismissError={() => setExtractionError(null)}
              onLoadDemo={handleLoadDemo}
              onStartManual={handleStartManual}
              maxUploadMb={health?.sarvam?.maxUploadMb || DEFAULT_MAX_UPLOAD_MB}
              sarvamConfigured={health ? Boolean(health?.sarvam?.configured) : null}
            />

            {showReview && (
              <ExtractionReview
                formFields={formFields}
                extractedNullFields={extractedNullFields}
                confirmations={confirmations}
                fieldErrors={fieldErrors}
                fieldWarnings={fieldWarnings}
                isDemo={isDemo}
                sourceLabel={sourceLabel}
                onFieldChange={handleFieldChange}
                onConfirmationChange={handleConfirmationChange}
                onCalculate={() => runOptimization(formFields, confirmations)}
                onReset={handleReset}
                missingHighlightKeys={optimization?.missingFields || []}
                isCalculating={isCalculating}
              />
            )}
          </div>

          {/* Right column: Simplified Recommendation Dashboard */}
          <div className="space-y-4 lg:col-span-7">
            {!optimization && <EmptyDashboardState onLoadDemo={handleLoadDemo} />}

            {optimization?.status === 'invalid_input' && (
              <section className="rounded-2xl border border-rose-200 bg-white p-5 shadow-card animate-fade-up">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div>
                    <h2 className="text-sm font-bold text-navy-900">
                      {optimization.explanation.headline}
                    </h2>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-rose-700">
                      {optimization.errors.map((err, idx) => (
                        <li key={idx}>{err.message}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            )}

            {optimization?.status === 'needs_confirmation' && (
              <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-card animate-fade-up">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-bold text-navy-900">
                      {optimization.explanation.headline}
                    </h2>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-amber-950">
                      {optimization.confirmationPrompts.map((prompt, idx) => (
                        <li
                          key={idx}
                          className="rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2"
                        >
                          {prompt.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            )}

            {optimization?.status === 'complete' && (
              <>
                <RecommendationHero
                  optimization={optimization}
                  isDemo={isDemo}
                  selectedScenarioId={selectedScenarioId}
                  onSelectScenario={setSelectedScenarioId}
                />
                <SpendingChart
                  optimization={optimization}
                  selectedScenarioId={selectedScenarioId}
                />
                <CalculationBreakdown optimization={optimization} />
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200/70 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-3 text-center text-[11px] text-slate-500 sm:px-6">
          Cart Optimizer · Spend smarter at checkout.
        </div>
      </footer>
    </div>
  );
}
