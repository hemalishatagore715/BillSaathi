import { useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  IndianRupee,
  RotateCcw,
} from 'lucide-react';
import { formatInr } from '../utils/format.js';
import { FIELD_META } from '../utils/validation.js';
import { StatusBanner } from './StatusBanner.jsx';

const FEE_FIELDS = [
  { key: 'delivery', field: 'deliveryCharge', label: 'Delivery charge' },
  { key: 'handling', field: 'handlingCharge', label: 'Handling charge' },
  { key: 'surge', field: 'surgeCharge', label: 'Surge charge' },
  { key: 'other', field: 'otherFees', label: 'Other fees' },
];

function MoneyInput({
  fieldKey,
  label,
  value,
  onChange,
  error,
  placeholder,
  badge,
  highlightMissing,
}) {
  const isEmpty = value === '' || value === null || value === undefined;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={`field-${fieldKey}`} className="text-xs font-medium text-slate-700">
          {label}
        </label>
        {badge && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
            {badge}
          </span>
        )}
      </div>
      <div className="relative">
        <IndianRupee className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          id={`field-${fieldKey}`}
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(fieldKey, e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-lg border py-2 pl-7 pr-3 text-sm font-medium text-navy-900 tabular-nums outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:ring-2 ${
            error
              ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/20'
              : highlightMissing && isEmpty
                ? 'border-amber-300 bg-amber-50/40 focus:border-amber-500 focus:ring-amber-500/20'
                : 'border-slate-200 bg-white focus:border-teal-500 focus:ring-teal-500/20'
          }`}
        />
      </div>
      {error && <p className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}

function OfferConfirmationCard({
  title,
  thresholdField,
  thresholdValue,
  onThresholdChange,
  thresholdError,
  feeKey,
  feeLabel,
  feeEffectiveValue,
  basisValue,
  onBasisChange,
  waivedFees,
  onToggleFee,
  formFields,
}) {
  const hasOriginal = formFields.originalItemsTotal !== '';
  const hasDiscounted = formFields.discountedItemsTotal !== '';
  const isFeeChecked = Array.isArray(waivedFees) && waivedFees.includes(feeKey);
  const isExplicitlyExcluded = Array.isArray(waivedFees) && waivedFees.length === 0;
  const isFullyConfirmed = Boolean(basisValue) && isFeeChecked;
  const needsConfirmation = !isFullyConfirmed && !isExplicitlyExcluded;

  const basisAmountDisplay =
    basisValue === 'original' && hasOriginal
      ? formatInr(Number(formFields.originalItemsTotal))
      : basisValue === 'discounted' && hasDiscounted
        ? formatInr(Number(formFields.discountedItemsTotal))
        : null;

  return (
    <div
      className={`rounded-xl border p-3.5 transition ${
        isFullyConfirmed
          ? 'border-emerald-200 bg-emerald-50/40'
          : isExplicitlyExcluded
            ? 'border-amber-300 bg-amber-50/60'
            : 'border-amber-200 bg-amber-50/50'
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-navy-900">{title}</span>
        {isFullyConfirmed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
            <CheckCircle2 className="h-3 w-3" />
            Confirmed
          </span>
        ) : isExplicitlyExcluded ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            Excluded
          </span>
        ) : (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            Needs confirmation
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
        <MoneyInput
          fieldKey={thresholdField}
          label="Threshold amount"
          value={thresholdValue}
          onChange={onThresholdChange}
          error={thresholdError}
          placeholder="e.g. 499"
        />

        <div>
          <p className="mb-1 text-[11px] font-medium text-slate-600">Applies to</p>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              {
                value: 'discounted',
                label: 'Discounted',
                sub: hasDiscounted ? formatInr(Number(formFields.discountedItemsTotal)) : null,
              },
              {
                value: 'original',
                label: 'Original',
                sub: hasOriginal ? formatInr(Number(formFields.originalItemsTotal)) : null,
              },
            ].map((opt) => {
              const active = basisValue === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onBasisChange(opt.value)}
                  className={`rounded-lg border px-2 py-1.5 text-center text-xs font-semibold transition ${
                    active
                      ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300'
                  }`}
                >
                  {opt.label}
                  {opt.sub && (
                    <span
                      className={`ml-1 text-[10px] font-normal tabular-nums ${
                        active ? 'text-teal-100' : 'text-slate-400'
                      }`}
                    >
                      {opt.sub}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Explicit, unmistakable confirmation checkbox for this offer rule */}
      <label
        className={`mt-3 flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
          isFeeChecked
            ? 'border-emerald-200 bg-white text-navy-900'
            : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
        }`}
      >
        <input
          type="checkbox"
          checked={isFeeChecked}
          onChange={() => onToggleFee(feeKey)}
          className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
        />
        <span>
          Waives <strong>{feeLabel.toLowerCase()} ({formatInr(feeEffectiveValue)})</strong> only
        </span>
      </label>

      {isFullyConfirmed && (
        <p className="mt-2 text-[11px] text-emerald-800 tabular-nums">
          Confirmed rule: {formatInr(Number(thresholdValue))} on {basisValue} total
          {basisAmountDisplay ? ` (${basisAmountDisplay})` : ''} waives{' '}
          {feeLabel.toLowerCase()} ({formatInr(feeEffectiveValue)}).
        </p>
      )}
      {isExplicitlyExcluded && (
        <p className="mt-2 text-[11px] text-amber-800">
          This offer is unchecked and excluded from the calculation. Check the box above to include
          it.
        </p>
      )}
      {needsConfirmation && (
        <p className="mt-2 text-[11px] text-amber-800">
          {!basisValue && !isFeeChecked
            ? 'Select Discounted or Original and check the waiver box to apply this offer.'
            : !basisValue
              ? 'Select Discounted or Original to apply this offer.'
              : 'Check the box above to confirm this fee waiver.'}
        </p>
      )}
    </div>
  );
}

export function ExtractionReview({
  formFields,
  extractedNullFields,
  confirmations,
  fieldErrors,
  fieldWarnings,
  isDemo,
  sourceLabel,
  onFieldChange,
  onConfirmationChange,
  onCalculate,
  onReset,
  missingHighlightKeys,
  isCalculating,
}) {
  const [showOtherFees, setShowOtherFees] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const missingSet = new Set(missingHighlightKeys || []);

  const toNumberOrZero = (raw) => {
    if (raw === '' || raw === null || raw === undefined) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  // Detect active thresholds strictly > 0. Missing or ₹0 thresholds never create an offer.
  const surgeThresholdNum = toNumberOrZero(formFields.surgeWaiverThreshold);
  const deliveryThresholdNum = toNumberOrZero(formFields.freeDeliveryThreshold);
  const effectiveSurgeFee = toNumberOrZero(formFields.surgeCharge);
  const effectiveDeliveryFee = toNumberOrZero(formFields.deliveryCharge);

  const showSurgeOffer = surgeThresholdNum > 0 && effectiveSurgeFee > 0;
  const showDeliveryOffer = deliveryThresholdNum > 0 && effectiveDeliveryFee > 0;
  const hasDetectedOffer = showSurgeOffer || showDeliveryOffer;

  // Determine which fee fields are "applicable" (originally extracted as non-null OR currently > 0 OR linked to an active offer).
  const isFeeApplicable = (fee) => {
    if (formFields[fee.field] !== '') return true;
    if (!extractedNullFields?.has(fee.field)) return true;
    if (fee.key === 'surge' && surgeThresholdNum > 0) return true;
    if (fee.key === 'delivery' && deliveryThresholdNum > 0) return true;
    return false;
  };

  const primaryFees = FEE_FIELDS.filter(isFeeApplicable);
  const hiddenFees = FEE_FIELDS.filter((f) => !isFeeApplicable(f));

  // Instant reconciliation preview warning if user entered both subtotal and grand total.
  const subtotalRaw =
    formFields.discountedItemsTotal !== ''
      ? formFields.discountedItemsTotal
      : formFields.originalItemsTotal;
  const subtotalNum = subtotalRaw !== '' ? Number(subtotalRaw) : null;
  const grandTotalNum = formFields.grandTotal !== '' ? Number(formFields.grandTotal) : null;
  const totalEffectiveFees = FEE_FIELDS.reduce(
    (sum, fee) => sum + toNumberOrZero(formFields[fee.field]),
    0
  );
  const liveCalculatedTotal =
    subtotalNum !== null && Number.isFinite(subtotalNum) && subtotalNum >= 0
      ? Math.round((subtotalNum + totalEffectiveFees + Number.EPSILON) * 100) / 100
      : null;
  const liveDiff =
    liveCalculatedTotal !== null && grandTotalNum !== null && Number.isFinite(grandTotalNum)
      ? Math.round((grandTotalNum - liveCalculatedTotal + Number.EPSILON) * 100) / 100
      : 0;
  const hasLiveMismatch =
    liveCalculatedTotal !== null && grandTotalNum !== null && Math.abs(liveDiff) > 0.01;

  const hasAnyError = Object.keys(fieldErrors).length > 0;

  const toggleSingleOfferFee = (confirmKey, feeKey) => {
    const current = Array.isArray(confirmations[confirmKey])
      ? confirmations[confirmKey]
      : [];
    const next = current.includes(feeKey) ? [] : [feeKey];
    onConfirmationChange(confirmKey, next);
  };

  const hasMoreContent =
    formFields.originalItemsTotal !== '' || formFields.advertisedSavings !== '';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-navy-900">Review Cart Details</h2>
            {isDemo ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 ring-1 ring-teal-200">
                <FlaskConical className="h-3 w-3" />
                Demo Cart
              </span>
            ) : (
              sourceLabel && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  {sourceLabel}
                </span>
              )
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Unlisted fees are assumed to be ₹0.</p>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-navy-900"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {fieldWarnings?.length > 0 && (
        <div className="mt-3 space-y-2">
          {fieldWarnings.map((warning, idx) => (
            <StatusBanner key={idx} variant="warning" message={warning} />
          ))}
        </div>
      )}

      {/* Essential cart totals */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MoneyInput
          fieldKey="discountedItemsTotal"
          label={FIELD_META.discountedItemsTotal.label}
          value={formFields.discountedItemsTotal}
          onChange={onFieldChange}
          error={fieldErrors.discountedItemsTotal}
          placeholder="e.g. 189"
          highlightMissing={missingSet.has('discountedItemsTotal')}
        />
        <MoneyInput
          fieldKey="grandTotal"
          label="Grand total"
          value={formFields.grandTotal}
          onChange={onFieldChange}
          error={fieldErrors.grandTotal}
          placeholder="e.g. 233"
          highlightMissing={missingSet.has('grandTotal')}
        />
      </div>

      {/* Applicable fees */}
      {primaryFees.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {primaryFees.map((fee) => (
            <MoneyInput
              key={fee.field}
              fieldKey={fee.field}
              label={fee.label}
              value={formFields[fee.field]}
              onChange={onFieldChange}
              error={fieldErrors[fee.field]}
              placeholder="0"
              badge={formFields[fee.field] === '' ? 'Assumed ₹0' : null}
            />
          ))}
        </div>
      )}

      {/* Compact toggle to edit defaulted/unlisted fees */}
      {hiddenFees.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowOtherFees((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-800"
          >
            {showOtherFees ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>
              {showOtherFees
                ? 'Hide other fees'
                : `Edit other fees (${hiddenFees.map((f) => f.label.replace(' charge', '')).join(', ')})`}
            </span>
          </button>

          {showOtherFees && (
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {hiddenFees.map((fee) => (
                <MoneyInput
                  key={fee.field}
                  fieldKey={fee.field}
                  label={fee.label}
                  value={formFields[fee.field]}
                  onChange={onFieldChange}
                  error={fieldErrors[fee.field]}
                  placeholder="0"
                  badge={formFields[fee.field] === '' ? 'Assumed ₹0' : null}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Short warning when calculated total differs from extracted grand total */}
      {hasLiveMismatch && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            Items + fees ({formatInr(liveCalculatedTotal)}) differs from grand total (
            {formatInr(grandTotalNum)}) by {formatInr(Math.abs(liveDiff))}. Correct any field above
            if needed.
          </span>
        </div>
      )}

      {/* Show ONLY detected, applicable offers and their confirmation controls */}
      {hasDetectedOffer && (
        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
          <h3 className="text-xs font-bold text-navy-900">Detected Offers</h3>
          {showSurgeOffer && (
            <OfferConfirmationCard
              title="Surge waiver threshold"
              thresholdField="surgeWaiverThreshold"
              thresholdValue={formFields.surgeWaiverThreshold}
              onThresholdChange={onFieldChange}
              thresholdError={fieldErrors.surgeWaiverThreshold}
              feeKey="surge"
              feeLabel="Surge charge"
              feeEffectiveValue={effectiveSurgeFee}
              basisValue={confirmations.surgeThresholdBasis ?? confirmations.thresholdBasis}
              onBasisChange={(val) => onConfirmationChange('surgeThresholdBasis', val)}
              waivedFees={confirmations.surgeWaivedFees}
              onToggleFee={(key) => toggleSingleOfferFee('surgeWaivedFees', key)}
              formFields={formFields}
            />
          )}
          {showDeliveryOffer && (
            <OfferConfirmationCard
              title="Free delivery threshold"
              thresholdField="freeDeliveryThreshold"
              thresholdValue={formFields.freeDeliveryThreshold}
              onThresholdChange={onFieldChange}
              thresholdError={fieldErrors.freeDeliveryThreshold}
              feeKey="delivery"
              feeLabel="Delivery charge"
              feeEffectiveValue={effectiveDeliveryFee}
              basisValue={confirmations.deliveryThresholdBasis ?? confirmations.thresholdBasis}
              onBasisChange={(val) => onConfirmationChange('deliveryThresholdBasis', val)}
              waivedFees={confirmations.deliveryWaivedFees}
              onToggleFee={(key) => toggleSingleOfferFee('deliveryWaivedFees', key)}
              formFields={formFields}
            />
          )}
        </div>
      )}

      {/* Optional expandable section for original total, advertised savings & manual offer thresholds */}
      <div className="mt-4 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => setShowMoreDetails((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-medium text-slate-600 hover:text-navy-900"
        >
          <span>
            More details (optional)
            {hasMoreContent && <span className="ml-1.5 text-[10px] text-teal-700">• filled</span>}
          </span>
          {showMoreDetails ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showMoreDetails && (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <MoneyInput
                fieldKey="originalItemsTotal"
                label="Original total (MRP)"
                value={formFields.originalItemsTotal}
                onChange={onFieldChange}
                error={fieldErrors.originalItemsTotal}
                placeholder="Optional"
                highlightMissing={missingSet.has('originalItemsTotal')}
              />
              <MoneyInput
                fieldKey="advertisedSavings"
                label="Advertised savings"
                value={formFields.advertisedSavings}
                onChange={onFieldChange}
                error={fieldErrors.advertisedSavings}
                placeholder="Optional"
              />
            </div>

            {(!showSurgeOffer || !showDeliveryOffer) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {!showSurgeOffer && (
                  <MoneyInput
                    fieldKey="surgeWaiverThreshold"
                    label="Surge waiver threshold"
                    value={formFields.surgeWaiverThreshold}
                    onChange={onFieldChange}
                    error={fieldErrors.surgeWaiverThreshold}
                    placeholder="None"
                  />
                )}
                {!showDeliveryOffer && (
                  <MoneyInput
                    fieldKey="freeDeliveryThreshold"
                    label="Free delivery threshold"
                    value={formFields.freeDeliveryThreshold}
                    onChange={onFieldChange}
                    error={fieldErrors.freeDeliveryThreshold}
                    placeholder="None"
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={hasAnyError || isCalculating}
        onClick={onCalculate}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Calculator className="h-4 w-4 text-teal-400" />
        <span>{isCalculating ? 'Calculating…' : 'Calculate Recommendation'}</span>
      </button>
    </section>
  );
}
