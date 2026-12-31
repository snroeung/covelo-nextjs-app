'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { CardBack, CardFront } from '@/components/cards/CardFaces';
import { CardDetails } from '@/components/cards/CardDetails';
import { CardSheet } from '@/components/cards/CardSheet';
import { CardsLoading } from '@/components/cards/CardsLoading';
import { DesktopCardStack, MobileCardStack } from '@/components/cards/CardStacks';
import { btn } from '@/components/ui/button';
import { CardSelector } from '@/components/wallet/CardSelector';
import { useAuth } from '@/contexts/AuthContext';
import { useSelectedCards } from '@/contexts/SelectedCardsContext';
import { useCardCatalog } from '@/hooks/useCardCatalog';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cardsInWallet } from '@/lib/cards/catalog';
import type { CardSlot } from '@/lib/cards/stackGesture';
import { ISSUER_LABELS } from '@/lib/discover/offerCopy';

const MONO = 'font-mono text-[10px] font-extrabold tracking-[0.14em] text-gph-muted';

export function CardsPage() {
  const { data, isError, isFetching, isPaused, refetch } = useCardCatalog();
  const { user, profile, loading: authLoading } = useAuth();
  // Until the profile arrives the wallet looks empty, and picking a card would overwrite the saved ones
  const walletReady = !authLoading && (!user || !!profile);
  const { selectedCards } = useSelectedCards();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [mineOnly, setMineOnly] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ id: string; slot: CardSlot } | null>(null);
  const [closing, setClosing] = useState(false);

  const all = useMemo(() => data ?? [], [data]);
  const allNames = useMemo(() => all.map((c) => c.name), [all]);
  const cards = mineOnly ? cardsInWallet(all, selectedCards) : all;
  // The picked card may be filtered out by "My cards only"
  const selected = cards.find((c) => c.id === selectedId) ?? cards[0];
  const open = cards.find((c) => c.id === opened?.id);
  // Its sheet is gone (wider screen, card filtered out), so it must not come back on its own
  if (opened && (isDesktop || !open)) {
    setOpened(null);
    setClosing(false);
  }
  const onClosing = useCallback(() => setClosing(true), []);
  const onClose = useCallback(() => { setOpened(null); setClosing(false); }, []);

  function showMine(on: boolean) {
    setMineOnly(on);
    setPicking(false);
  }

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 pt-5 pb-12 md:px-6 md:pt-8">
      <div className="flex items-end justify-between gap-4 md:border-b-2 md:border-gph-ink md:pb-4">
        <div>
          <p className={MONO}>DISCOVER · CARD GUIDE</p>
          <h1 className="mt-1.5 text-[34px] font-extrabold leading-none tracking-[-0.035em] text-gph-ink md:mt-2 md:text-5xl">Cards</h1>
          <p className="mt-2.5 hidden text-[15px] text-gph-muted md:block">Pick a card to see its biggest features.</p>
        </div>
        <label className="hidden min-h-11 cursor-pointer items-center gap-2 text-[13px] font-semibold text-gph-ink md:flex">
          <input type="checkbox" checked={mineOnly} onChange={(e) => showMine(e.target.checked)} className="h-[18px] w-[18px] accent-cv-green-800" />
          My cards only
        </label>
        <button
          type="button"
          aria-pressed={mineOnly}
          onClick={() => showMine(!mineOnly)}
          className={`min-h-11 rounded-full border px-4 text-[13px] font-bold focus-visible:outline-2 focus-visible:outline-gph-ink md:hidden ${
            mineOnly ? 'border-gph-ink bg-gph-ink text-gph-card' : 'border-gph-line bg-gph-card text-gph-ink'
          }`}
        >
          My cards
        </button>
      </div>
      <p className="mt-2.5 text-sm leading-normal text-gph-muted md:hidden">Tap a card to flip it over and see its biggest features.</p>

      <div className="mt-4.5 md:mt-7">
        {picking ? (
          <section aria-label="Add your cards" className="max-w-md rounded-xl border border-gph-line bg-gph-card p-4 [&_button]:min-h-11">
            <CardSelector />
            {!user && !authLoading && (
              <p className="mt-4 text-sm text-gph-muted">
                These last until you leave. <Link href="/auth?mode=signin" className={btn('link')}>Sign in</Link> to save cards to your account.
              </p>
            )}
            <button type="button" onClick={() => setPicking(false)} className={btn('primary', 'md', 'mt-4 w-full')}>Done</button>
          </section>
        ) : !data && !isError && !isPaused ? (
          <CardsLoading />
        ) : !data ? (
          <div role="alert" className="flex flex-col items-start gap-3 py-6">
            <p className="text-sm text-gph-muted">The cards didn’t load. Check your connection and try again.</p>
            <button type="button" className={btn('secondary')} disabled={isFetching} onClick={() => refetch()}>
              {isFetching ? 'Trying again…' : 'Try again'}
            </button>
          </div>
        ) : !selected ? (
          <p className="py-6 text-sm text-gph-muted">
            {mineOnly && all.length > 0 && !walletReady ? 'Your wallet hasn’t loaded yet.' : mineOnly && all.length > 0 ? (
              <>None of the cards here are in your wallet yet. <button type="button" onClick={() => setPicking(true)} className={btn('link')}>Add your cards</button></>
            ) : 'No cards to show yet.'}
          </p>
        ) : (
          <>
            <div className="md:hidden">
              <MobileCardStack
                cards={cards}
                openId={open?.id ?? null}
                parted={!!open && !closing}
                // One at a time: slots can't be measured while the stack is still moving
                onOpen={(id, slot) => { if (!opened) setOpened({ id, slot }); }}
              />
            </div>
            <div className="hidden items-start gap-10 md:flex">
              <DesktopCardStack cards={cards} selectedId={selected.id} onSelect={setSelectedId} />
              {/* Sticky: the stack is taller than most screens, so a card picked low down still shows its details */}
              <article aria-labelledby="card-name" className="sticky top-6 min-w-0 flex-1">
                <p className={`${MONO} uppercase`}>{ISSUER_LABELS[selected.issuer]}</p>
                <h2 id="card-name" className="mt-1.5 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-gph-ink">{selected.name}</h2>
                <div className="mt-4.5 flex flex-wrap gap-5">
                  <div className="w-[340px] max-w-full">
                    <p className={`mb-2 ${MONO}`}>FRONT</p>
                    <CardFront card={selected} sizes="340px" />
                  </div>
                  <div className="w-[340px] max-w-full">
                    <p className={`mb-2 ${MONO}`}>BACK</p>
                    <CardBack card={selected} />
                  </div>
                </div>
                <CardDetails card={selected} allNames={allNames} />
              </article>
            </div>
          </>
        )}
      </div>

      {open && opened && !isDesktop && (
        <CardSheet
          key={open.id}
          card={open}
          slot={opened.slot}
          pile={cards.filter((c) => c.id !== open.id).slice(0, 3)}
          allNames={allNames}
          onClosing={onClosing}
          onClose={onClose}
        />
      )}
    </div>
  );
}
