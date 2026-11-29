/**
 * Paleta determinística de colores por dueño para que los badges, pestañas
 * y retícula AR mantengan identidad visual consistente aunque se agreguen nuevos dueños.
 */

const OWNER_PALETTE = [
  {
    badgeCard: 'bg-emerald-500/90 text-white border-emerald-300/60 shadow-emerald-950/50',
    badgePill: 'bg-emerald-950/30 text-emerald-50',
    reticleBorder: 'border-emerald-400 shadow-[0_0_36px_rgba(16,185,129,0.35)]',
    dot: 'bg-emerald-400',
    tabActive: 'bg-emerald-500 text-white',
    chipSelected: 'border-emerald-400 bg-emerald-500/20 text-emerald-200',
    tag: 'bg-emerald-500/90 text-white',
    pillSoft: 'bg-emerald-500/20 text-emerald-200',
  },
  {
    badgeCard: 'bg-blue-600/90 text-white border-blue-300/60 shadow-blue-950/50',
    badgePill: 'bg-blue-950/30 text-blue-50',
    reticleBorder: 'border-blue-500 shadow-[0_0_36px_rgba(59,130,246,0.35)]',
    dot: 'bg-blue-400',
    tabActive: 'bg-blue-600 text-white',
    chipSelected: 'border-blue-400 bg-blue-600/20 text-blue-200',
    tag: 'bg-blue-600/90 text-white',
    pillSoft: 'bg-blue-500/20 text-blue-200',
  },
  {
    badgeCard: 'bg-violet-600/90 text-white border-violet-300/60 shadow-violet-950/50',
    badgePill: 'bg-violet-950/30 text-violet-50',
    reticleBorder: 'border-violet-400 shadow-[0_0_36px_rgba(139,92,246,0.35)]',
    dot: 'bg-violet-400',
    tabActive: 'bg-violet-600 text-white',
    chipSelected: 'border-violet-400 bg-violet-600/20 text-violet-200',
    tag: 'bg-violet-600/90 text-white',
    pillSoft: 'bg-violet-500/20 text-violet-200',
  },
  {
    badgeCard: 'bg-rose-600/90 text-white border-rose-300/60 shadow-rose-950/50',
    badgePill: 'bg-rose-950/30 text-rose-50',
    reticleBorder: 'border-rose-400 shadow-[0_0_36px_rgba(244,63,94,0.35)]',
    dot: 'bg-rose-400',
    tabActive: 'bg-rose-600 text-white',
    chipSelected: 'border-rose-400 bg-rose-600/20 text-rose-200',
    tag: 'bg-rose-600/90 text-white',
    pillSoft: 'bg-rose-500/20 text-rose-200',
  },
  {
    badgeCard: 'bg-cyan-600/90 text-white border-cyan-300/60 shadow-cyan-950/50',
    badgePill: 'bg-cyan-950/30 text-cyan-50',
    reticleBorder: 'border-cyan-400 shadow-[0_0_36px_rgba(6,182,212,0.35)]',
    dot: 'bg-cyan-400',
    tabActive: 'bg-cyan-600 text-white',
    chipSelected: 'border-cyan-400 bg-cyan-600/20 text-cyan-200',
    tag: 'bg-cyan-600/90 text-white',
    pillSoft: 'bg-cyan-500/20 text-cyan-200',
  },
];

export function getOwnerTheme(ownerName, owners = []) {
  const index = owners.findIndex(
    (o) => o.name.toLowerCase() === String(ownerName).toLowerCase()
  );
  if (index >= 0) {
    return OWNER_PALETTE[index % OWNER_PALETTE.length];
  }

  let hash = 0;
  const text = String(ownerName || '');
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return OWNER_PALETTE[hash % OWNER_PALETTE.length];
}
