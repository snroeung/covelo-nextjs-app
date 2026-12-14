'use client';

// "What's next": two large coming-soon cards (Covelo AI, creator program) on
// top, then the smaller planned features in the Features tile style.
// Cards use the same gph-card surface as every other tile in both themes.

const COMING_SOON =
  'rounded bg-gph-gold px-2.5 py-1 font-mono text-[10px] font-extrabold tracking-[0.12em] text-black';
const EYEBROW = 'font-mono text-[10px] font-extrabold tracking-[0.14em] text-gph-muted';
const BIG_CARD = 'flex flex-col gap-3 rounded-[14px] border border-gph-line bg-gph-card p-6 sm:p-8';
const BIG_TITLE = 'mt-2 text-[28px] font-extrabold leading-[1.05] tracking-[-0.03em] text-gph-ink sm:text-[38px]';
const BIG_BODY = 'max-w-[520px] text-[15px] leading-[1.55] text-gph-muted';
const TILE = 'flex flex-col gap-2.5 rounded-[14px] border border-gph-line bg-gph-card px-6 pb-6 pt-[22px]';

const REELS = [
  { label: 'TRIP REPORT', dur: '0:42', tint: 'var(--gph-accent-green) 18%' },
  { label: 'AWARD BOOKING', dur: '1:05', tint: '#f59e0b 18%' },
  { label: 'HOTEL TOUR', dur: '0:28', tint: 'var(--gph-ink) 14%' },
  { label: 'POINTS TIP', dur: '0:51', tint: 'var(--gph-accent-green) 10%' },
];

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" className="text-gph-ink">
      <path d="M8 5v14l11-7z" fill="currentColor" />
    </svg>
  );
}

export function Roadmap() {
  return (
    <section id="next" className="mx-auto max-w-[1280px] px-6 pt-20" style={{ scrollSnapAlign: 'start' }}>
      <div className="mt-3 border-b-2 border-gph-ink pb-4">
        <h2 className="text-[40px] font-extrabold leading-none tracking-[-0.04em] text-gph-ink sm:text-[56px]">What&apos;s next</h2>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Covelo AI */}
        <div className={BIG_CARD}>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={COMING_SOON}>COMING SOON</span>
            <span className={EYEBROW}>COVELO AI · PREMIUM TRAVEL ASSISTANT</span>
          </div>
          <h3 className={BIG_TITLE}>Covelo AI</h3>
          <p className={BIG_BODY}>Surprise-me itineraries, trip ideas and smart points recommendations &mdash; a premium travel assistant.</p>
          <div role="img" aria-label="Sample Covelo AI chat" className="mt-1.5 overflow-hidden rounded-xl border border-gph-line bg-gph-bg">
            <div className="flex items-center justify-between border-b border-gph-line px-3.5 py-2.5">
              <span className="text-[13px] font-bold text-gph-ink">Covelo AI</span>
              <span className="font-mono text-[10px] tracking-[0.08em] text-gph-muted">SAMPLE CHAT</span>
            </div>
            <div className="flex flex-col gap-2.5 p-3.5">
              <div className="max-w-[78%] self-end rounded-[12px_12px_4px_12px] bg-gph-ink px-3 py-2.5 text-[13px] leading-[1.45] text-gph-bg">
                I have 80,000 Chase points. Where could I go for a long weekend in March?
              </div>
              <div className="max-w-[86%] self-start rounded-[12px_12px_12px_4px] border border-gph-line bg-gph-card px-3 py-2.5 text-[13px] leading-[1.45] text-gph-ink">
                Lisbon is a good fit. Book the flight through the portal and transfer to World of Hyatt for the hotel, and you&apos;d still have points left over.
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {['SEE FLIGHTS', 'SEE HOTELS', 'ADD TO TRIP'].map((chip) => (
                    <span key={chip} className="rounded-full bg-gph-linesoft px-2 py-1 font-mono text-[10px] text-gph-ink">{chip}</span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mx-3.5 mb-3.5 flex items-center gap-2 rounded-[10px] border border-gph-line bg-gph-card px-3 py-2.5">
              <span className="grow text-[13px] text-gph-muted">Ask about a trip or your points</span>
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-gph-ink">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="text-gph-bg">
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              </span>
            </div>
          </div>
        </div>

        {/* Creator program */}
        <div className={BIG_CARD}>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={COMING_SOON}>COMING SOON</span>
            <span className={EYEBROW}>CREATOR PROGRAM · INVITE ONLY STAGE</span>
          </div>
          <h3 className={BIG_TITLE}>Bring your audience to covelo</h3>
          <p className={BIG_BODY}>
            Creators will be able to publish short-form video, trip reports, and award-booking walkthroughs directly onto
            Discover — placed alongside the offers they reference, and paid on the bookings they drive.
          </p>
          <div role="img" aria-label="Placeholder short-form videos" className="mt-1.5 grid grid-cols-4 gap-2.5">
            {REELS.map((r) => (
              <div key={r.label} className="min-w-0">
                <div
                  className="relative grid aspect-[9/16] place-items-center rounded-[10px] border border-gph-line"
                  style={{ background: `linear-gradient(180deg, var(--gph-linesoft), color-mix(in srgb, ${r.tint}, var(--gph-linesoft)))` }}
                >
                  <span className="grid h-[34px] w-[34px] place-items-center rounded-full border border-gph-line bg-gph-card">
                    <PlayIcon />
                  </span>
                  <span className="absolute bottom-2 left-2 rounded bg-gph-card px-1.5 py-0.5 font-mono text-[10px] text-gph-ink">{r.dur}</span>
                </div>
                <div className="mt-1.5 truncate font-mono text-[10px] text-gph-muted">{r.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className={TILE}>
          <div className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-gph-linesoft">
            <svg aria-hidden="true" viewBox="0 0 16 16" width="20" height="20" fill="currentColor" className="text-gph-ink" style={{ shapeRendering: 'crispEdges' }}><path d="M2 2h12v8H9v2H8v2H7v-2H6v-2H2z" /></svg>
          </div>
          <h3 className="mt-1.5 text-xl font-extrabold tracking-[-0.02em] text-gph-ink">Claude and ChatGPT connector</h3>
          <p className="text-sm leading-[1.55] text-gph-muted">Ask your AI assistant to search Covelo and compare portal prices without leaving the chat.</p>
        </div>
        <div className={TILE}>
          <div className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-gph-linesoft">
            <svg aria-hidden="true" viewBox="0 0 16 16" width="20" height="20" fill="currentColor" className="text-gph-ink" style={{ shapeRendering: 'crispEdges' }}><path d="M7 1h2v1H7zM5 2h6v1H5zM4 3h8v5H4zM3 8h10v2H3zM2 10h12v2H2zM6 13h4v2H6z" /></svg>
          </div>
          <h3 className="mt-1.5 text-xl font-extrabold tracking-[-0.02em] text-gph-ink">Price notifications</h3>
          <p className="text-sm leading-[1.55] text-gph-muted">Get an alert when a flight or hotel you&apos;re watching drops in points or cash.</p>
        </div>
      </div>
    </section>
  );
}
