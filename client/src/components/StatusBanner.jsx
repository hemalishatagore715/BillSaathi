import { AlertTriangle, CheckCircle2, Info, FlaskConical, XCircle, X } from 'lucide-react';

const STYLES = {
  info: {
    container: 'border-slate-200 bg-slate-50 text-slate-700',
    icon: Info,
    iconColor: 'text-slate-500',
  },
  demo: {
    container: 'border-teal-200 bg-teal-50/70 text-teal-900',
    icon: FlaskConical,
    iconColor: 'text-teal-600',
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  warning: {
    container: 'border-amber-200 bg-amber-50 text-amber-900',
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
  },
  error: {
    container: 'border-rose-200 bg-rose-50 text-rose-900',
    icon: XCircle,
    iconColor: 'text-rose-600',
  },
};

export function StatusBanner({ variant = 'info', title, message, onDismiss, action }) {
  const style = STYLES[variant] || STYLES.info;
  const Icon = style.icon;

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm animate-fade-up ${style.container}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold leading-5">{title}</p>}
        {message && <p className={`text-xs leading-5 ${title ? 'mt-0.5 opacity-90' : ''}`}>{message}</p>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-md p-0.5 opacity-60 transition hover:opacity-100"
          aria-label="Dismiss message"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
