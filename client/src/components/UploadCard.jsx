import { useRef, useState } from 'react';
import {
  FileImage,
  FlaskConical,
  Loader2,
  PenLine,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatFileSize } from '../utils/format.js';
import { DEFAULT_MAX_UPLOAD_MB, validateScreenshotFile } from '../utils/validation.js';
import { StatusBanner } from './StatusBanner.jsx';

export function UploadCard({
  selectedFile,
  previewUrl,
  onFileSelect,
  onClearFile,
  onExtract,
  isExtracting,
  extractionError,
  onDismissError,
  onLoadDemo,
  onStartManual,
  maxUploadMb = DEFAULT_MAX_UPLOAD_MB,
  sarvamConfigured,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState(null);

  const handleCandidateFile = (file) => {
    setLocalError(null);
    onDismissError?.();
    const error = validateScreenshotFile(file, maxUploadMb);
    if (error) {
      setLocalError(error);
      return;
    }
    onFileSelect(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      handleCandidateFile(file);
    }
  };

  const handleInputChange = (event) => {
    const file = event.target?.files?.[0];
    if (file) {
      handleCandidateFile(file);
    }
    event.target.value = '';
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-navy-900">Upload Cart Screenshot</h2>
        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
          PNG / JPG
        </span>
      </div>

      {!selectedFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
            isDragging
              ? 'border-teal-500 bg-teal-50/70'
              : 'border-slate-200 bg-slate-50/70 hover:border-teal-300'
          }`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-teal-600 shadow-sm ring-1 ring-slate-200">
            <Upload className="h-4.5 w-4.5" />
          </div>
          <p className="mt-2.5 text-sm font-semibold text-navy-900">
            Drop your checkout screenshot
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Max {maxUploadMb} MB</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-800"
          >
            <FileImage className="h-3.5 w-3.5" />
            Choose File
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,.png,.jpg,.jpeg"
            onChange={handleInputChange}
            className="hidden"
          />
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <img
              src={previewUrl}
              alt="Cart screenshot preview"
              className="mx-auto max-h-56 w-full object-contain p-2"
            />
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-navy-900">{selectedFile.name}</p>
              <p className="text-[11px] text-slate-500">{formatFileSize(selectedFile.size)}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isExtracting}
                onClick={() => inputRef.current?.click()}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Replace
              </button>
              <button
                type="button"
                disabled={isExtracting}
                onClick={onClearFile}
                className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                aria-label="Remove screenshot"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                onChange={handleInputChange}
                className="hidden"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={isExtracting}
            onClick={onExtract}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Extracting cart details…</span>
              </>
            ) : (
              <>
                <ScanLine className="h-4 w-4" />
                <span>Extract Details</span>
              </>
            )}
          </button>

          {!isExtracting && sarvamConfigured === false && (
            <p className="text-[11px] text-amber-700">
              Live extraction is not configured right now. Try Demo Cart or Manual Entry below.
            </p>
          )}
        </div>
      )}

      {localError && (
        <div className="mt-3">
          <StatusBanner
            variant="error"
            message={localError}
            onDismiss={() => setLocalError(null)}
          />
        </div>
      )}

      {extractionError && (
        <div className="mt-3">
          <StatusBanner
            variant="error"
            title="Extraction failed"
            message={extractionError}
            onDismiss={onDismissError}
          />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
        <span className="text-[11px] font-medium text-slate-500">Or try without uploading</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onStartManual}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <PenLine className="h-3 w-3" />
            Manual
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-100"
          >
            <FlaskConical className="h-3 w-3" />
            Demo Cart
          </button>
        </div>
      </div>
    </section>
  );
}
