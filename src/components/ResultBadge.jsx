import { CheckCircle2, HelpCircle, Sparkles } from 'lucide-react';

const OWNER_STYLES = {
  Alec: {
    card: 'bg-emerald-500/90 text-white border-emerald-300/60 shadow-emerald-950/50',
    pill: 'bg-emerald-950/30 text-emerald-50',
    label: 'Alec',
    eyebrow: 'De Alec',
    Icon: CheckCircle2,
  },
  Andhy: {
    card: 'bg-blue-600/90 text-white border-blue-300/60 shadow-blue-950/50',
    pill: 'bg-blue-950/30 text-blue-50',
    label: 'Andhy',
    eyebrow: 'De Andhy',
    Icon: Sparkles,
  },
  Desconocido: {
    card: 'bg-zinc-800/90 text-zinc-200 border-zinc-600/60 shadow-black/60',
    pill: 'bg-zinc-950/40 text-zinc-300',
    label: 'Prenda no registrada',
    eyebrow: 'No identificada',
    Icon: HelpCircle,
  },
};

export default function ResultBadge({ result }) {
  if (!result) return null;

  const config = OWNER_STYLES[result.owner] || OWNER_STYLES.Desconocido;
  const { Icon } = config;
  const isKnown = result.owner === 'Alec' || result.owner === 'Andhy';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-ar-badge pointer-events-none mx-4 flex min-w-[220px] max-w-[300px] flex-col items-center rounded-3xl border px-6 py-5 text-center shadow-2xl backdrop-blur-md transition-transform ${config.card}`}
    >
      <div
        className={`mb-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase ${config.pill}`}
      >
        <Icon className="h-3.5 w-3.5" />
        <span>{config.eyebrow}</span>
      </div>

      <p className={`font-bold tracking-tight ${isKnown ? 'text-4xl' : 'text-xl leading-snug'}`}>
        {config.label}
      </p>

      {isKnown ? (
        <p className="mt-1.5 text-sm font-medium opacity-95">
          {result.percentage}% de coincidencia
        </p>
      ) : (
        <p className="mt-1.5 text-xs text-zinc-300">
          Mueve la cámara hacia otra prenda o agrégala al catálogo
        </p>
      )}
    </div>
  );
}
