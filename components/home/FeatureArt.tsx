// Small drawings of the real screens, one per Features tile. Decorative: the
// tile's title and text say the same thing, so each root is aria-hidden.

const TAG = 'font-mono text-[9px] font-extrabold tracking-[0.14em]';

const LATTICE =
  'repeating-linear-gradient(45deg, rgba(255,255,255,.08) 0 1px, transparent 1px 13px), repeating-linear-gradient(-45deg, rgba(255,255,255,.08) 0 1px, transparent 1px 13px)';

/** Discover's lead offer: issuer-colored art with the bonus chip, then the headline */
export function DealArt() {
  return (
    <div aria-hidden="true" className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-3">
      <div className="relative h-[110px] rounded-md bg-blue-700" style={{ backgroundImage: LATTICE }}>
        <span className="absolute bottom-1.5 right-1.5 rounded bg-gph-action px-1.5 py-1 font-mono text-[15px] font-extrabold leading-none tracking-[-0.02em] text-gph-bg">+30%</span>
      </div>
      <div className="min-w-0">
        <span className={`${TAG} block text-gph-action`}>TRANSFER BONUS</span>
        <span className="mt-1 block text-sm font-extrabold leading-[1.15] tracking-[-0.02em] text-gph-ink">Chase points go 30% further at a hotel partner</span>
        <span className={`${TAG} mt-1.5 block text-gph-muted`}>2H AGO</span>
      </div>
    </div>
  );
}

/** One post from the board feed: vote rail, topic tag, title, actions */
export function BoardArt() {
  return (
    <div aria-hidden="true" className="grid grid-cols-[30px_minmax(0,1fr)] gap-1.5 rounded-[10px] border border-gph-line bg-gph-card py-2 pl-1 pr-2.5">
      <div className="flex flex-col items-center gap-0.5 pt-0.5 text-gph-muted">
        <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 2l4 5H2z" fill="currentColor" /></svg>
        <span className="font-mono text-[11px] font-bold text-gph-ink">88</span>
        <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 10L2 5h8z" fill="currentColor" /></svg>
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 whitespace-nowrap font-mono">
          <span className="rounded bg-gph-linesoft px-1.5 py-0.5 text-[9px] font-bold tracking-widest text-gph-ink">TRAVEL TIP</span>
          <span className="truncate text-[10px] text-gph-muted">railfan · 5h</span>
        </div>
        <span className="mt-1 block text-[13px] font-bold leading-[1.3] text-gph-ink">Japan rail tip: book Shinkansen seats online early</span>
        <span className="mt-1 flex gap-3 whitespace-nowrap font-mono text-[10px] text-gph-muted">
          <span>21 comments</span><span>Share</span><span>Save</span>
        </span>
      </div>
    </div>
  );
}

// Names only: nothing on a card may suggest a stored card number
const PILE = [
  { name: 'Sapphire Preferred', bg: '#1e3a5f', place: 'left-0 right-[30px] top-0' },
  { name: 'Venture X', bg: '#2b2b30', place: 'left-2.5 right-5 top-[26px]' },
  { name: 'Gold', bg: '#7d5f26', place: 'left-5 right-2.5 top-[52px]' },
];

/** The card guide's pile */
export function CardsArt() {
  return (
    <div aria-hidden="true" className="relative h-[112px]">
      {PILE.map((c) => (
        <div
          key={c.name}
          className={`absolute ${c.place} flex h-[60px] justify-between rounded-[10px] px-3 py-2.5 text-xs font-bold text-white shadow-[0_4px_12px_rgba(0,0,0,.14)]`}
          style={{ background: c.bg }}
        >
          <span>{c.name}</span>
          <span className="font-mono text-[9px] tracking-[0.12em]">POINTS</span>
        </div>
      ))}
    </div>
  );
}

const STOPS = [
  { name: 'Ferry Building', kind: 'FOOD', pin: 'left-[57px] top-[15px]' },
  { name: 'Lands End', kind: 'PLACE', pin: 'left-[15px] top-[55px]' },
  { name: 'North Beach', kind: 'DRINK', pin: 'left-[51px] top-[75px]' },
];
const DOT = 'grid shrink-0 place-items-center rounded-full bg-gph-ink font-mono font-bold text-gph-bg';

/** A planner day: numbered stops next to the same pins on a map */
export function TripArt() {
  return (
    <div aria-hidden="true" className="grid grid-cols-[minmax(0,1fr)_86px] items-center gap-2.5">
      <div className="flex min-w-0 flex-col gap-[7px]">
        <span className={`${TAG} text-gph-muted`}>DAY 2 · 3 STOPS</span>
        {STOPS.map((s, i) => (
          <div key={s.name} className="flex items-center gap-[7px] text-xs font-semibold text-gph-ink">
            <span className={`${DOT} h-[18px] w-[18px] text-[9.5px]`}>{i + 1}</span>
            <span className="truncate">{s.name}</span>
            <span className="ml-auto font-mono text-[8.5px] font-bold tracking-widest text-gph-muted">{s.kind}</span>
          </div>
        ))}
      </div>
      <div
        className="relative h-[104px] overflow-hidden rounded-lg border border-gph-line bg-gph-linesoft"
        style={{
          backgroundImage: 'linear-gradient(var(--gph-line) 1px, transparent 1px), linear-gradient(90deg, var(--gph-line) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        <svg width="86" height="104" viewBox="0 0 86 104" className="absolute inset-0 text-gph-accent-green">
          <path d="M64 22 C50 40 30 44 22 62 S40 86 58 82" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" />
        </svg>
        {STOPS.map((s, i) => (
          <span key={s.name} className={`${DOT} absolute ${s.pin} h-[15px] w-[15px] text-[8px]`}>{i + 1}</span>
        ))}
      </div>
    </div>
  );
}
