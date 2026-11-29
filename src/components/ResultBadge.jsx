import { CheckCircle2, HelpCircle } from 'lucide-react';
import { getOwnerTheme } from '../utils/ownerColors';

export default function ResultBadge({ result, owners = [] }) {
  if (!result) return null;

  const isKnown = result.owner && result.owner !== 'Desconocido';
  const theme = isKnown ? getOwnerTheme(result.owner, owners) : null;

  const cardClass = isKnown
    ? theme.badgeCard
    : 'bg-zinc-800/90 text-zinc-200 border-zinc-600/60 shadow-black/60';
  const pillClass = isKnown ? theme.badgePill : 'bg-zinc-950/40 text-zinc-300';
  const eyebrow = isKnown ? `De ${result.owner}` : 'No identificada';
  const label = isKnown ? result.owner : 'Prenda no registrada';
  const Icon = isKnown ? CheckCircle2 : HelpCircle;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-ar-badge pointer-events-none mx-4 flex min-w-[220px] max-w-[300px] flex-col items-center rounded-3xl border px-6 py-5 text-center shadow-2xl backdrop-blur-md transition-transform ${cardClass}`}
    >
      <div
        className={`mb-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase ${pillClass}`}
      >
        <Icon className="h-3.5 w-3.5" />
        <span>{eyebrow}</span>
      </div>

      <p className={`font-bold tracking-tight ${isKnown ? 'text-4xl' : 'text-xl leading-snug'}`}>
        {label}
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
