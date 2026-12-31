'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CardFront } from '@/components/cards/CardFaces';
import { btn } from '@/components/ui/button';
import { FIELD, LABEL } from '@/components/ui/field';
import { cardKeys } from '@/hooks/useCardCatalog';
import { CARD_IMAGES } from '@/lib/cardImages';
import { BACK_FEATURE_LIMIT, moveItem, newCardId } from '@/lib/cards/catalog';
import { ISSUER_LABELS } from '@/lib/discover/offerCopy';
import { CARD_NAMES, type CardId, type PortalId } from '@/lib/points/types';
import { trpc } from '@/lib/trpc-client';
import type { AdminCatalogCard, CardFeature } from '@/lib/types/cards';

const ICON_BTN = btn('secondary', 'icon', 'shrink-0');
const MAX_FEE = 100_000; // the router's limit

interface FeatureRow extends CardFeature { key: number }

interface Form {
  issuer: PortalId;
  name: string;
  annualFee: string;
  points: string;
  earnRates: string;
  issuerUrl: string;
  imageKey: string;
  visible: boolean;
  features: FeatureRow[];
}

function toForm(card: AdminCatalogCard | null): Form {
  return {
    issuer: card?.issuer ?? 'chase',
    name: card?.name ?? '',
    annualFee: card?.annual_fee?.toString() ?? '',
    points: card?.points_currency ?? '',
    earnRates: card?.earn_rates ?? '',
    issuerUrl: card?.issuer_url ?? '',
    imageKey: card?.image_key ?? '',
    visible: card?.visible ?? true,
    features: (card?.features ?? []).map((f, key) => ({ ...f, key })),
  };
}

function savedLine(card: AdminCatalogCard): string {
  const date = new Date(card.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `UPDATED ${date} · ${card.updated_by_name ?? 'seeded'}`.toUpperCase();
}

/** Remount (key by card id) to switch cards. `card` null = adding one. */
export function AdminCardEditor({ card, others, onDirtyChange, onSaved, onDiscard }: {
  card: AdminCatalogCard | null;
  /** Every other card, to refuse a second one with the same name */
  others: readonly AdminCatalogCard[];
  onDirtyChange: (dirty: boolean) => void;
  onSaved: (id: string) => void;
  /** New card thrown away; an existing one just goes back to its saved values */
  onDiscard: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>(() => toForm(card));
  const [nextKey, setNextKey] = useState(card?.features.length ?? 0);

  // What the form is compared with: the loaded card, or what was last saved from here
  const [base, setBase] = useState(form);
  const dirty = JSON.stringify(form) !== JSON.stringify(base);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  // A newer row arrived (a save, or another admin): show it unless there are unsaved edits
  const [seen, setSeen] = useState(card?.updated_at);
  if (card && card.updated_at !== seen) {
    setSeen(card.updated_at);
    if (!dirty) {
      const fresh = toForm(card);
      setForm(fresh);
      setBase(fresh);
      setNextKey(card.features.length);
    }
  }

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const setFeature = (i: number, patch: Partial<CardFeature>) =>
    set({ features: form.features.map((f, j) => (j === i ? { ...f, ...patch } : f)) });

  const fee = form.annualFee.trim();
  const name = form.name.trim().toLowerCase();
  const link = form.issuerUrl.trim();
  const problem =
    !name ? 'Card name is required.'
    : others.some((c) => c.issuer === form.issuer && c.name.toLowerCase() === name) ? 'That card is already in the list.'
    : fee && !/^\d{1,6}$/.test(fee) ? 'Annual fee must be a whole number of dollars.'
    : Number(fee) > MAX_FEE ? 'Annual fee can’t be more than $100,000.'
    : link && !(link.startsWith('https://') && URL.canParse(link)) ? 'Issuer page link must start with https://.'
    : form.features.some((f) => !f.title.trim()) ? 'Every feature needs a title.'
    : null;

  const save = useMutation({
    mutationFn: () => trpc.cards.upsert.mutate({
      isNew: card === null,
      id: card?.id ?? newCardId(form.issuer, form.name),
      issuer: form.issuer,
      name: form.name,
      annual_fee: fee ? Number(fee) : null,
      points_currency: form.points,
      earn_rates: form.earnRates,
      issuer_url: form.issuerUrl.trim() || null,
      image_key: form.imageKey || null,
      features: form.features.map(({ title, description, short_label }) => ({ title, description, short_label })),
      visible: form.visible,
    }),
    onSuccess: async ({ id }) => {
      setBase(form);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cardKeys.adminList }),
        queryClient.invalidateQueries({ queryKey: cardKeys.list }),
      ]);
      onSaved(id);
    },
  });

  function discard() {
    save.reset();
    if (!card) { onDiscard(); return; }
    const fresh = toForm(card);
    setForm(fresh);
    setBase(fresh);
  }

  return (
    <form
      aria-labelledby="card-editor-title"
      onSubmit={(e) => { e.preventDefault(); if (!problem) save.mutate(); }}
      className="min-w-0 rounded-xl border-[1.5px] border-gph-ink bg-gph-card p-4 md:p-5"
    >
      <fieldset disabled={save.isPending} className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="card-editor-title" className="text-[22px] font-extrabold tracking-tight text-gph-ink">
          {card ? `Edit ${card.name}` : 'Add card'}
        </h2>
        {card && <span className="font-mono text-[10px] font-extrabold tracking-[0.14em] text-gph-muted">{savedLine(card)}</span>}
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="w-32 shrink-0 [--card-radius:8px] md:w-40">
          <CardFront
            card={{ id: card?.id ?? '', issuer: form.issuer, name: form.name || 'New card', image_key: form.imageKey || null }}
            sizes="160px"
          />
        </div>
        <label className="min-w-0 flex-1">
          <span className={LABEL}>CARD IMAGE (FROM ASSETS/CARDS)</span>
          <select value={form.imageKey} onChange={(e) => set({ imageKey: e.target.value })} className={`${FIELD} min-h-11`}>
            <option value="">No image</option>
            {(Object.keys(CARD_IMAGES) as CardId[]).map((id) => <option key={id} value={id}>{CARD_NAMES[id]}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label>
          <span className={LABEL}>CARD NAME</span>
          <input value={form.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} className={`${FIELD} min-h-11`} />
        </label>
        <label>
          <span className={LABEL}>ISSUER</span>
          <select value={form.issuer} onChange={(e) => set({ issuer: e.target.value as PortalId })} className={`${FIELD} min-h-11`}>
            {Object.entries(ISSUER_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>
          <span className={LABEL}>ANNUAL FEE (US DOLLARS)</span>
          <input value={form.annualFee} inputMode="numeric" onChange={(e) => set({ annualFee: e.target.value })} className={`${FIELD} min-h-11`} />
        </label>
        <label>
          <span className={LABEL}>POINTS</span>
          <input value={form.points} maxLength={60} onChange={(e) => set({ points: e.target.value })} className={`${FIELD} min-h-11`} />
        </label>
        <label className="md:col-span-2">
          <span className={LABEL}>EARN RATES</span>
          <input value={form.earnRates} maxLength={400} onChange={(e) => set({ earnRates: e.target.value })} className={`${FIELD} min-h-11`} />
        </label>
        <label className="md:col-span-2">
          <span className={LABEL}>ISSUER PAGE LINK</span>
          <input type="url" value={form.issuerUrl} maxLength={500} onChange={(e) => set({ issuerUrl: e.target.value })} className={`${FIELD} min-h-11`} />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-mono text-[10px] font-extrabold tracking-[0.14em] text-gph-accent-green">BIGGEST FEATURES</h3>
        <span className="text-xs text-gph-muted">Top {BACK_FEATURE_LIMIT} with a short label show on the card’s back</span>
      </div>
      <ol className="mt-2.5 flex flex-col gap-3">
        {form.features.map((f, i) => (
          <li key={f.key} className="flex flex-col gap-2 border-b border-gph-line pb-3 lg:flex-row lg:items-center lg:border-0 lg:pb-0">
            <input
              aria-label={`Feature ${i + 1} title`} placeholder="Title" maxLength={60} value={f.title}
              onChange={(e) => setFeature(i, { title: e.target.value })} className={`${FIELD} min-h-11 lg:flex-[2]`}
            />
            <input
              aria-label={`Feature ${i + 1} description`} placeholder="One line about it" maxLength={240} value={f.description}
              onChange={(e) => setFeature(i, { description: e.target.value })} className={`${FIELD} min-h-11 lg:flex-[3]`}
            />
            <input
              aria-label={`Feature ${i + 1} short label for the card back`} placeholder="Short label" maxLength={32} value={f.short_label}
              onChange={(e) => setFeature(i, { short_label: e.target.value })} className={`${FIELD} min-h-11 lg:flex-[2]`}
            />
            <div className="flex gap-1.5">
              <button type="button" aria-label={`Move feature ${i + 1} up`} disabled={i === 0} onClick={() => set({ features: moveItem(form.features, i, -1) })} className={ICON_BTN}>
                <span aria-hidden="true">↑</span>
              </button>
              <button type="button" aria-label={`Move feature ${i + 1} down`} disabled={i === form.features.length - 1} onClick={() => set({ features: moveItem(form.features, i, 1) })} className={ICON_BTN}>
                <span aria-hidden="true">↓</span>
              </button>
              <button type="button" aria-label={`Remove feature ${i + 1}`} onClick={() => set({ features: form.features.filter((_, j) => j !== i) })} className={ICON_BTN}>
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        disabled={form.features.length >= 12}
        onClick={() => { set({ features: [...form.features, { key: nextKey, title: '', description: '', short_label: '' }] }); setNextKey(nextKey + 1); }}
        className={btn('secondary', 'md', 'mt-3 border-dashed')}
      >
        + Add feature
      </button>

      {(save.error || (problem && form.name)) && (
        <p role="alert" className="mt-4 text-sm font-semibold text-gph-ink">{problem ?? save.error?.message}</p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-gph-line pt-4">
        <label className="mr-auto flex min-h-11 cursor-pointer items-center gap-2 text-[13px] font-semibold text-gph-ink">
          <input type="checkbox" checked={form.visible} onChange={(e) => set({ visible: e.target.checked })} className="h-[18px] w-[18px] accent-cv-green-800" />
          <span>
            Show on the Cards page
            <span className="block text-xs font-normal text-gph-muted">Hidden cards also lose their fee in onboarding</span>
          </span>
        </label>
        <button type="button" onClick={discard} disabled={save.isPending} className={btn('secondary')}>Discard</button>
        <button type="submit" disabled={!!problem || save.isPending} className={btn('accent')}>
          {save.isPending ? 'Saving…' : 'Save card'}
        </button>
      </div>
      </fieldset>
    </form>
  );
}
