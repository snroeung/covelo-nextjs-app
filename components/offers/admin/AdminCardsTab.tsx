'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CardFront } from '@/components/cards/CardFaces';
import { AdminCardEditor } from '@/components/offers/admin/AdminCardEditor';
import { btn } from '@/components/ui/button';
import { Shimmer } from '@/components/ui/loading/primitives';
import { cardKeys } from '@/hooks/useCardCatalog';
import { ISSUER_LABELS } from '@/lib/discover/offerCopy';
import { trpc } from '@/lib/trpc-client';

/** Admin → Cards: every card_catalog row on the left, the editor for the picked one on the right. */
export function AdminCardsTab({ dirty, onDirtyChange }: {
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: cardKeys.adminList,
    queryFn: () => trpc.cards.adminList.query(),
  });
  // null = first card, 'new' = the add form
  const [picked, setPicked] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div role="status">
        <span className="sr-only">Loading cards</span>
        <Shimmer className="h-64 rounded-xl!" />
      </div>
    );
  }
  // Only with nothing to show: a failed refetch must not unmount a half-filled editor
  if (!data) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-sm text-gph-muted">The cards didn’t load.</p>
        <button type="button" onClick={() => refetch()} className={btn('secondary')}>Try again</button>
      </div>
    );
  }

  const cards = data;
  const adding = picked === 'new';
  const editing = adding ? null : cards.find((c) => c.id === picked) ?? cards[0] ?? null;

  function pick(id: string) {
    if (id === (adding ? 'new' : editing?.id)) return;
    if (dirty && !window.confirm('Discard your unsaved changes?')) return;
    setSavedId(null);
    setPicked(id);
    // The list and editor stack below lg; bring the editor into view there
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      requestAnimationFrame(() => document.getElementById('card-editor')?.scrollIntoView({ block: 'start' }));
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <section aria-labelledby="card-list-title" className="overflow-hidden rounded-xl border border-gph-line bg-gph-card">
        <div className="flex items-center justify-between gap-3 border-b border-gph-line px-4 py-3">
          <h2 id="card-list-title" className="font-mono text-[10px] font-extrabold tracking-[0.14em] text-gph-muted">
            {cards.length} {cards.length === 1 ? 'CARD' : 'CARDS'}
          </h2>
          <button type="button" onClick={() => pick('new')} className={btn('primary')}>+ Add card</button>
        </div>
        <ul>
          {cards.map((c) => (
            <li key={c.id} className="border-b border-gph-line last:border-0">
              <button
                type="button"
                aria-pressed={c.id === editing?.id}
                onClick={() => pick(c.id)}
                className={`flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-gph-linesoft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gph-ink ${
                  c.id === editing?.id ? 'bg-gph-linesoft' : ''
                }`}
              >
                <span className="w-16 shrink-0 [--card-radius:5px]" aria-hidden="true">
                  {c.image_key
                    ? <CardFront card={c} sizes="64px" decorative />
                    : <span className="block aspect-[1.586/1] rounded-[5px] border border-dashed border-gph-line" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-gph-ink">{c.name}</span>
                  <span className="mt-0.5 block font-mono text-[9px] font-extrabold uppercase tracking-[0.14em] text-gph-muted">
                    {ISSUER_LABELS[c.issuer]} · {c.features.length} {c.features.length === 1 ? 'feature' : 'features'}{c.visible ? '' : ' · hidden'}
                  </span>
                </span>
                <span className="text-xs font-bold text-gph-muted">Edit</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div id="card-editor" className="min-w-0 scroll-mt-4">
        <p role="status" className={savedId ? 'mb-3 text-sm font-semibold text-gph-accent-green' : 'sr-only'}>
          {savedId ? `${cards.find((c) => c.id === savedId)?.name ?? 'Card'} saved` : ''}
        </p>
        {(adding || editing) && (
          <AdminCardEditor
            key={adding ? 'new' : editing!.id}
            card={editing}
            others={cards.filter((c) => c.id !== editing?.id)}
            onDirtyChange={onDirtyChange}
            // Another card may have been picked while this one was saving
            onSaved={(id) => { setPicked((p) => (p === picked ? id : p)); setSavedId(id); }}
            onDiscard={() => setPicked(null)}
          />
        )}
      </div>
    </div>
  );
}
