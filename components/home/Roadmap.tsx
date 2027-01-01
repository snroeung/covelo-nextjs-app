import type { ReactNode } from 'react';
import { btn } from '@/components/ui/button';

// "What's next": Covelo AI and the creator program on top, then the smaller
// planned features. The tinted panel is what marks this as planned work, so
// there are no status badges and no subtext under the heading.
const EYEBROW = 'font-mono text-[10px] font-extrabold tracking-[0.14em] text-gph-muted';
const BIG_CARD = 'flex flex-col gap-3 rounded-[14px] border border-gph-line bg-gph-card p-5 sm:p-7';
const BIG_TITLE = 'mt-1.5 text-[28px] font-extrabold leading-[1.05] tracking-[-0.03em] text-gph-ink sm:text-[34px]';
const BIG_BODY = 'max-w-[520px] text-[15px] leading-[1.55] text-gph-muted';
const TILE = 'flex flex-col gap-2.5 rounded-[14px] border border-gph-line bg-gph-card px-5 pb-[22px] pt-5';

// SearchApi is a planned price source: plain text only, no logo and no partnership wording.
const PLANNED: { title: string; body: string; icon: ReactNode }[] = [
  {
    title: 'Covelo for iPhone',
    body: 'Deals, the board and the card guide in an app for iPhone.',
    icon: <><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  },
  {
    title: 'Points price search',
    body: 'Compare flights and hotels in cash and points. Flight and hotel prices will come from SearchApi.',
    icon: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></>,
  },
  {
    title: 'Price alerts',
    body: 'Get an alert when a flight or hotel you’re watching drops in points or cash.',
    icon: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 21h4" /></>,
  },
  {
    title: 'Claude and ChatGPT connector',
    body: 'Ask your AI assistant about Covelo deals and your cards without leaving the chat.',
    icon: <><path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0z" /><path d="M12 17v4" /></>,
  },
];

const REELS = [
  { label: 'TRIP REPORT', dur: '0:42' },
  { label: 'AWARD BOOKING', dur: '1:05' },
  { label: 'HOTEL TOUR', dur: '0:28' },
  { label: 'POINTS TIP', dur: '0:51' },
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
    <section id="next" aria-labelledby="next-heading" className="mx-auto max-w-[1280px] px-4 pt-12 sm:px-6 sm:pt-[72px]" style={{ scrollSnapAlign: 'start' }}>
      <div
        className="rounded-2xl border border-gph-line px-4 py-5 sm:rounded-[18px] sm:p-8"
        style={{ background: 'color-mix(in srgb, var(--color-gph-gold) 9%, var(--gph-card))' }}
      >
        <div className="border-b-2 border-gph-ink pb-4">
          <h2 id="next-heading" className="text-[40px] font-extrabold leading-none tracking-[-0.04em] text-gph-ink sm:text-[56px]">What&apos;s next</h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Covelo AI */}
          <div className={BIG_CARD}>
            <span className={EYEBROW}>COVELO AI · TRAVEL ASSISTANT</span>
            <h3 className={BIG_TITLE}>Covelo AI</h3>
            <p className={BIG_BODY}>Surprise-me itineraries, trip ideas and smart points recommendations, from a travel assistant that knows your cards.</p>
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
                  Lisbon is a good fit. There&apos;s a live Chase transfer bonus on Discover, and you&apos;d still have points left over.
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {['SEE THE BONUS', 'SEE MY CARDS', 'ADD TO TRIP'].map((chip) => (
                      <span key={chip} className="rounded-full bg-gph-linesoft px-2 py-1 font-mono text-[10px] text-gph-ink">{chip}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Creator program */}
          <div className={BIG_CARD}>
            <span className={EYEBROW}>CREATOR PROGRAM · INVITE ONLY</span>
            <h3 className={BIG_TITLE}>Bring your audience to covelo</h3>
            <p className={BIG_BODY}>
              Creators will be able to publish short-form video, trip reports and award-booking walkthroughs directly onto
              Discover, placed alongside the offers they reference.
            </p>
            {/* No destination yet, same as the button in DiscoverCreatorBanner: the waitlist form is a separate task. */}
            <button type="button" className={btn('primary', 'md', 'self-start')}>
              Join the creator waitlist
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M2 6h8M6.5 2.5L10 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div role="img" aria-label="Placeholder short-form videos" className="mt-1.5 grid grid-cols-4 gap-2.5">
              {REELS.map((r) => (
                <div key={r.label} className="min-w-0">
                  <div className="relative grid aspect-[9/16] place-items-center rounded-[10px] border border-gph-line bg-gph-linesoft">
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

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PLANNED.map((p) => (
            <div key={p.title} className={TILE}>
              <span className="grid h-11 w-11 place-items-center rounded-[10px] bg-gph-linesoft text-gph-ink">
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{p.icon}</svg>
              </span>
              <h3 className="mt-1 text-lg font-extrabold tracking-[-0.02em] text-gph-ink">{p.title}</h3>
              <p className="text-sm leading-[1.55] text-gph-muted">{p.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
