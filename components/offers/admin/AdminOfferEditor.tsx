'use client';

import { btn } from '@/components/ui/button';
import Image from 'next/image';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@/lib/trpc-client';
import { CARD_NAMES, ISSUER_CARDS, type CardId, type PortalId } from '@/lib/points/types';
import { PARTNER_IMAGES } from '@/lib/partnerImages';
import { OFFER_CATEGORIES, OFFER_CATEGORY_LABELS, type Issuer, type OfferCategory, type TransferBonus, type SpendingBonus } from '@/lib/types/offers';
import { OFFER_TAGS, prefillFromMemberOffer } from '@/lib/board/memberOffer';
import { TopicMultiSelect } from './TopicMultiSelect';
import { issuersForPartner, partnerLabel, partnersForIssuer, soleIssuer } from '@/lib/points/partnerOptions';

type OfferType = 'transfer' | 'spending';

const ISSUERS: Issuer[] = ['chase', 'amex', 'c1', 'bilt', 'citi'];

const ISSUER_LABELS: Record<Issuer, string> = {
  chase: 'Chase',
  amex:  'American Express',
  c1:    'Capital One',
  bilt:  'Bilt',
  citi:  'Citi',
};

const ISSUER_TO_PORTAL: Record<Issuer, PortalId> = {
  chase: 'chase',
  amex:  'amex',
  c1:    'c1',
  bilt:  'bilt',
  citi:  'citi',
};

interface TransferForm {
  issuer:           Issuer | '';
  transfer_partner: string;
  bonus_pct:        string;
  min_transfer_points: string;
  description:      string;
  tags:             string[];
  start_date:       string;
  end_date:         string;
  is_targeted:      boolean;
  for_status_transfer: boolean;
  card_ids:         string[];
  source_url:       string;
  country:          string;
  active:           boolean;
  post_to_board:    boolean;
  board_topic:      string;
  board_post_title: string;
  board_post_body:  string;
}

interface SpendingForm {
  issuer:           Issuer | '';
  merchant_name:    string;
  category:         OfferCategory | '';
  bonus_multiplier: string;
  bonus_type:       'points_multiplier' | 'cash_back_pct' | 'dollar_amount';
  spending_minimum: string;
  minimum_nights:   string;
  description:      string;
  tags:             string[];
  card_ids:         string[];
  start_date:       string;
  end_date:         string;
  is_targeted:      boolean;
  source_url:       string;
  country:          string;
  active:           boolean;
  post_to_board:    boolean;
  board_topic:      string;
  board_post_title: string;
  board_post_body:  string;
}

type InitialOffer =
  | { type: 'transfer'; offer: TransferBonus }
  | { type: 'spending'; offer: SpendingBonus };

interface Props {
  initial?: InitialOffer;
  /** Review & publish: a member-created offer, shown as the editor's starting point */
  fromPost?: {
    postId: string;
    memberOffer: Record<string, unknown>;
    author?: string;
    /** The member's own post, as written: shown for review and saved with the publish */
    post: { title: string; body: string; topicIds: string[]; topics: Array<{ id: string; name: string }> };
  };
  onSave:   () => void;
  onCancel: () => void;
  isDark:   boolean;
}

function labelCls(isDark: boolean) {
  return `text-[10px] font-mono font-bold tracking-widest ${isDark ? 'text-gph-dark-muted' : 'text-gray-500'}`;
}

function inputCls(isDark: boolean) {
  return `w-full px-3 py-2 rounded-lg text-sm border outline-none transition-colors ${
    isDark
      ? 'bg-gph-dark-bg border-gph-dark-line text-gph-dark-ink placeholder-gph-dark-muted focus:border-blue-500'
      : 'bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20'
  }`;
}

export function AdminOfferEditor({ initial, fromPost, onSave, onCancel, isDark }: Props) {
  const queryClient = useQueryClient();
  const isEditing = !!initial;

  // Editing starts from the saved row; reviewing a member's offer from their submission
  const seed: InitialOffer | undefined = initial ?? (fromPost ? (prefillFromMemberOffer(fromPost.memberOffer) as unknown as InitialOffer) : undefined);
  const [offerType, setOfferType] = useState<OfferType>(
    seed?.type ?? 'transfer'
  );
  const [error, setError] = useState<string | null>(null);
  // Reviewing a member's offer shows only what a member could fill in; the
  // admin-only controls (tags and country) sit
  // behind "Admin extras". They stay mounted so their values still save.
  const [showExtras, setShowExtras] = useState(!fromPost);
  // The member's own post, editable while reviewing (title, body, topics)
  const [postTitle, setPostTitle] = useState(fromPost?.post.title ?? '');
  const [postBody, setPostBody] = useState(fromPost?.post.body ?? '');
  const [postTopicIds, setPostTopicIds] = useState<string[]>(fromPost?.post.topicIds ?? []);
  const adminOnly = showExtras ? '' : 'hidden';

  const initT = seed?.type === 'transfer' ? seed.offer : undefined;
  const initS = seed?.type === 'spending' ? seed.offer : undefined;

  const [transfer, setTransfer] = useState<TransferForm>({
    issuer:           initT?.issuer           ?? '',
    transfer_partner: initT?.transfer_partner ?? '',
    bonus_pct:        initT?.bonus_pct?.toString() ?? '',
    min_transfer_points: initT?.min_transfer_points?.toString() ?? '',
    description:      initT?.description      ?? '',
    tags:             initT?.tags             ?? [],
    start_date:       initT?.start_date       ?? '',
    end_date:         initT?.end_date         ?? '',
    is_targeted:      initT?.is_targeted      ?? false,
    for_status_transfer: initT?.for_status_transfer ?? false,
    card_ids:         initT?.card_ids         ?? [],
    source_url:       initT?.source_url       ?? '',
    country:          initT?.country          ?? 'US',
    active:           initT?.active           ?? true,
    post_to_board:    initT?.post_to_board    ?? false,
    board_topic:      initT?.board_topic      ?? '',
    board_post_title: initT?.board_post_title ?? '',
    board_post_body:  initT?.board_post_body  ?? '',
  });

  const [spending, setSpending] = useState<SpendingForm>({
    issuer:           initS?.issuer                  ?? '',
    merchant_name:    initS?.merchant_name           ?? '',
    category:         initS?.category                ?? '',
    bonus_multiplier: initS?.bonus_multiplier?.toString() ?? '',
    bonus_type:       initS?.bonus_type              ?? 'points_multiplier',
    spending_minimum: initS?.spending_minimum?.toString() ?? '',
    minimum_nights:   initS?.minimum_nights?.toString()   ?? '',
    description:      initS?.description             ?? '',
    tags:             initS?.tags                    ?? [],
    card_ids:         initS?.card_ids                ?? [],
    start_date:       initS?.start_date              ?? '',
    end_date:         initS?.end_date                ?? '',
    is_targeted:      initS?.is_targeted             ?? false,
    source_url:       initS?.source_url              ?? '',
    country:          initS?.country                 ?? 'US',
    active:           initS?.active                  ?? true,
    post_to_board:    initS?.post_to_board           ?? false,
    board_topic:      initS?.board_topic             ?? '',
    board_post_title: initS?.board_post_title        ?? '',
    board_post_body:  initS?.board_post_body         ?? '',
  });

  const card  = isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200';
  const ink   = isDark ? 'text-gph-dark-ink'   : 'text-gray-900';
  const muted = isDark ? 'text-gph-dark-muted' : 'text-gray-500';
  const line  = isDark ? 'border-gph-dark-line' : 'border-gray-200';
  const subBg = isDark ? 'bg-gph-dark-bg'       : 'bg-gray-50';

  const lCls = labelCls(isDark);
  const iCls = inputCls(isDark);

  const { data: transferPartners } = useQuery({
    queryKey: ['portalData.transferPartners'],
    queryFn:  () => trpc.portalData.listTransferPartners.query(),
  });

  const { data: boardTopics } = useQuery({
    queryKey: ['board.topics.admin'],
    queryFn:  () => trpc.board.topics.list.query({}),
  });

  // Transfer partner options filtered by issuer — DB-approved partners only
  const partnerOptions = partnersForIssuer(transferPartners, (transfer.issuer ? ISSUER_TO_PORTAL[transfer.issuer as Issuer] : '') as PortalId | '');
  const issuerChoices = issuersForPartner(transferPartners, transfer.transfer_partner, ISSUERS);

  // Card checkboxes filtered by issuer
  const transferCardOptions = transfer.issuer
    ? (ISSUER_CARDS[transfer.issuer as PortalId] ?? [])
    : [];
  const spendingCardOptions = spending.issuer
    ? (ISSUER_CARDS[spending.issuer as PortalId] ?? [])
    : [];

  // Derived effective ratio (read-only, mirrors DB GENERATED column)
  const bonusPctNum    = parseFloat(transfer.bonus_pct);
  const minPointsNum   = parseInt(transfer.min_transfer_points, 10);
  const effectiveRatio = !isNaN(bonusPctNum) && bonusPctNum > 0
    ? (1 + bonusPctNum / 100).toFixed(4)
    : '—';

  // The editor's "Post to board" section. Title and body are stored as written.
  const boardFields = (f: { post_to_board: boolean; board_topic: string; board_post_title: string; board_post_body: string }) => ({
    post_to_board:    f.post_to_board,
    board_topic:      f.board_topic || null,
    board_post_title: f.board_post_title || null,
    board_post_body:  f.board_post_body || null,
  });

  function transferCreatePayload() {
    return {
      issuer:           transfer.issuer as Issuer,
      transfer_partner: transfer.transfer_partner,
      bonus_pct:        transfer.bonus_pct ? parseFloat(transfer.bonus_pct) : null,
      min_transfer_points: transfer.min_transfer_points ? parseInt(transfer.min_transfer_points, 10) : null,
      description:      transfer.description || null,
      tags:             transfer.tags,
      start_date:       transfer.start_date,
      end_date:         transfer.end_date,
      // A member can't set "targeted" directly: specific cards means targeted
      is_targeted:      fromPost ? transfer.card_ids.length > 0 : transfer.is_targeted,
      for_status_transfer: transfer.for_status_transfer,
      card_ids:         transfer.card_ids,
      source_url:       transfer.source_url || null,
      country:          transfer.country,
      active:           transfer.active,
      ...boardFields(transfer),
    };
  }

  const { mutate: createTransfer, isPending: creatingTransfer } = useMutation({
    mutationFn: () => trpc.offers.admin.createTransferBonus.mutate(transferCreatePayload()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers.admin.listAll'] });
      onSave();
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Save failed'),
  });

  function spendingCreatePayload() {
    return {
      issuer:           spending.issuer as Issuer,
      merchant_name:    spending.merchant_name,
      category:         spending.category || null,
      bonus_multiplier: parseFloat(spending.bonus_multiplier),
      bonus_type:       spending.bonus_type,
      spending_minimum: spending.spending_minimum ? parseFloat(spending.spending_minimum) : null,
      minimum_nights:   spending.minimum_nights ? parseInt(spending.minimum_nights, 10) : null,
      description:      spending.description || null,
      tags:             spending.tags,
      card_ids:         spending.card_ids,
      start_date:       spending.start_date,
      end_date:         spending.end_date,
      is_targeted:      fromPost ? spending.card_ids.length > 0 : spending.is_targeted,
      source_url:       spending.source_url || null,
      country:          spending.country,
      active:           spending.active,
      ...boardFields(spending),
    };
  }

  const { mutate: createSpending, isPending: creatingSpending } = useMutation({
    mutationFn: () => trpc.offers.admin.createSpendingBonus.mutate(spendingCreatePayload()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers.admin.listAll'] });
      onSave();
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Save failed'),
  });

  // Review & publish: the member's offer goes into the catalog, their post
  // links to it and is verified — one server step (board.admin.publish).
  const { mutate: publishFromPost, isPending: publishingFromPost } = useMutation({
    mutationFn: () => {
      if (!fromPost) throw new Error('No post to publish');
      const post = { title: postTitle.trim(), body: postBody.trim(), topicIds: postTopicIds };
      return offerType === 'transfer'
        ? trpc.board.admin.publish.mutate({ postId: fromPost.postId, table: 'transfer_bonuses', offer: transferCreatePayload(), post })
        : trpc.board.admin.publish.mutate({ postId: fromPost.postId, table: 'spending_bonuses', offer: spendingCreatePayload(), post });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers.admin.listAll'] });
      queryClient.invalidateQueries({ queryKey: ['portalData.admin.listAll'] });
      queryClient.invalidateQueries({ queryKey: ['board'] });
      onSave();
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Publish failed'),
  });

  // Shared with the Publish action below — publishing re-saves the form's
  // current fields (not just whatever the row already had) before approving.
  function transferUpdatePayload() {
    return {
      id:               (initT as TransferBonus).id,
      issuer:           transfer.issuer as Issuer,
      transfer_partner: transfer.transfer_partner,
      bonus_pct:        transfer.bonus_pct ? parseFloat(transfer.bonus_pct) : null,
      min_transfer_points: transfer.min_transfer_points ? parseInt(transfer.min_transfer_points, 10) : null,
      description:      transfer.description || null,
      tags:             transfer.tags,
      start_date:       transfer.start_date || null,
      end_date:         transfer.end_date,
      is_targeted:      transfer.is_targeted,
      for_status_transfer: transfer.for_status_transfer,
      card_ids:         transfer.card_ids,
      source_url:       transfer.source_url || null,
      country:          transfer.country,
      active:           transfer.active,
      ...boardFields(transfer),
    };
  }

  function spendingUpdatePayload() {
    return {
      id:               (initS as SpendingBonus).id,
      issuer:           spending.issuer as Issuer,
      merchant_name:    spending.merchant_name,
      category:         spending.category || null,
      bonus_multiplier: parseFloat(spending.bonus_multiplier),
      bonus_type:       spending.bonus_type,
      spending_minimum: spending.spending_minimum ? parseFloat(spending.spending_minimum) : null,
      minimum_nights:   spending.minimum_nights ? parseInt(spending.minimum_nights, 10) : null,
      description:      spending.description || null,
      tags:             spending.tags,
      card_ids:         spending.card_ids,
      start_date:       spending.start_date || null,
      end_date:         spending.end_date,
      is_targeted:      spending.is_targeted,
      source_url:       spending.source_url || null,
      country:          spending.country,
      active:           spending.active,
      ...boardFields(spending),
    };
  }

  const { mutate: updateTransfer, isPending: updatingTransfer } = useMutation({
    mutationFn: () => trpc.offers.admin.updateTransferBonus.mutate(transferUpdatePayload()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers.admin.listAll'] });
      onSave();
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Save failed'),
  });

  const { mutate: updateSpending, isPending: updatingSpending } = useMutation({
    mutationFn: () => trpc.offers.admin.updateSpendingBonus.mutate(spendingUpdatePayload()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers.admin.listAll'] });
      onSave();
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Save failed'),
  });

  // Publish = save the form's current fields, then flip the pending row to
  // status: approved / active: true (the same transition Pending review's
  // own Approve button makes) — one action instead of "Save changes" then
  // switching tabs back to Pending review to click Approve separately.
  const { mutate: publishPending, isPending: publishing } = useMutation({
    mutationFn: async () => {
      if (offerType === 'transfer') {
        await trpc.offers.admin.updateTransferBonus.mutate(transferUpdatePayload());
        return trpc.portalData.admin.approve.mutate({ table: 'transfer_bonuses', id: (initT as TransferBonus).id });
      }
      await trpc.offers.admin.updateSpendingBonus.mutate(spendingUpdatePayload());
      return trpc.portalData.admin.approve.mutate({ table: 'spending_bonuses', id: (initS as SpendingBonus).id });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['offers.admin.listAll'] });
      queryClient.invalidateQueries({ queryKey: ['portalData.admin.listAll'] });
      onSave();
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Publish failed'),
  });

  const isPending = creatingTransfer || creatingSpending || updatingTransfer || updatingSpending || publishing || publishingFromPost;

  // A row synced in by the scraper (source: 'cron') stays status: 'pending'
  // until an admin approves it — offer to publish it directly from here
  // instead of requiring a trip back to Pending review's Approve button.
  const isPendingOffer = isEditing && (offerType === 'transfer' ? initT?.status === 'pending' : initS?.status === 'pending');

  function setT<K extends keyof TransferForm>(key: K, value: TransferForm[K]) {
    setTransfer((prev) => ({ ...prev, [key]: value }));
  }

  function setS<K extends keyof SpendingForm>(key: K, value: SpendingForm[K]) {
    setSpending((prev) => ({ ...prev, [key]: value }));
  }

  // Issuer and partner can be picked in either order: a partner the new issuer
  // doesn't reach is dropped, and a partner picked first fills in its issuer
  // when only one reaches it.
  function handleTransferIssuerChange(issuer: string) {
    const keeps = !!issuer && partnersForIssuer(transferPartners, issuer as PortalId).some((p) => p.program === transfer.transfer_partner);
    setTransfer((prev) => ({ ...prev, issuer: issuer as Issuer, transfer_partner: keeps ? prev.transfer_partner : '', card_ids: [] }));
  }

  function handleTransferPartnerChange(program: string) {
    const only = transfer.issuer ? '' : soleIssuer(transferPartners, program);
    setTransfer((prev) => ({ ...prev, transfer_partner: program, ...(only ? { issuer: only as Issuer, card_ids: [] } : {}) }));
  }

  function handleSpendingIssuerChange(issuer: string) {
    setSpending((prev) => ({ ...prev, issuer: issuer as Issuer, card_ids: [] }));
  }

  // Shared "All cards" / "Specific cards" toggle + checkbox grid used by both
  // the transfer and spending forms — empty card_ids means "all cards", a
  // real semantic rather than an unfilled-checkbox error state.
  function renderCardEligibility(
    cardIds: string[],
    setCardIds: (ids: string[]) => void,
    options: CardId[],
    hasIssuer: boolean,
  ) {
    const allCards = cardIds.length === 0;
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setCardIds([])} className={toggleBtnCls(allCards)}>
            All cards
          </button>
          <button
            type="button"
            disabled={!hasIssuer}
            onClick={() => allCards && setCardIds(options.slice(0, 1))}
            className={`${toggleBtnCls(!allCards)} disabled:opacity-40`}
          >
            Specific cards
          </button>
        </div>
        {!allCards && (
          !hasIssuer ? (
            <p className={`text-sm ${muted}`}>Select an issuer above to see eligible cards.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {options.map((cardId) => {
                const checked = cardIds.includes(cardId);
                return (
                  <label key={cardId} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setCardIds(checked ? cardIds.filter((id) => id !== cardId) : [...cardIds, cardId])}
                      className="w-4 h-4 rounded accent-blue-500"
                    />
                    <span className={`text-sm font-medium transition-colors ${checked ? ink : muted}`}>
                      {CARD_NAMES[cardId]}
                    </span>
                  </label>
                );
              })}
              {options.length > 1 && (
                <button
                  type="button"
                  onClick={() => setCardIds(options.slice())}
                  className={`self-start text-[10px] font-mono font-bold ${isDark ? 'text-blue-400 hover:text-blue-300' : 'text-blue-600 hover:text-blue-800'}`}
                >
                  Select all
                </button>
              )}
            </div>
          )
        )}
      </div>
    );
  }

  function handlePublish() {
    setError(null);
    if (fromPost) {
      publishFromPost();
    } else if (isEditing) {
      if (offerType === 'transfer') updateTransfer();
      else updateSpending();
    } else {
      if (offerType === 'transfer') createTransfer();
      else createSpending();
    }
  }

  function handlePublishPending() {
    setError(null);
    publishPending();
  }

  const transferChecks = [
    { label: 'Issuer selected',           ok: !!transfer.issuer },
    { label: 'Transfer partner selected', ok: !!transfer.transfer_partner },
    { label: 'Bonus % or min points set',  ok: (!isNaN(bonusPctNum) && bonusPctNum > 0) || (!isNaN(minPointsNum) && minPointsNum > 0) },
    { label: 'Start date set',            ok: !!transfer.start_date },
    { label: 'End date set',              ok: !!transfer.end_date },
    { label: 'Source URL valid (if set)', ok: !transfer.source_url || /^https?:\/\/.+/.test(transfer.source_url) },
  ];

  const spendingBonusNum = parseFloat(spending.bonus_multiplier);
  const spendingChecks = [
    { label: 'Issuer selected',           ok: !!spending.issuer },
    { label: 'Merchant name filled',      ok: spending.merchant_name.trim().length > 0 },
    { label: 'Bonus value is positive',   ok: !isNaN(spendingBonusNum) && spendingBonusNum > 0 },
    { label: 'Start date set',            ok: !!spending.start_date },
    { label: 'End date set',              ok: !!spending.end_date },
    { label: 'Source URL valid (if set)', ok: !spending.source_url || /^https?:\/\/.+/.test(spending.source_url) },
  ];

  const boardForm = offerType === 'transfer' ? transfer : spending;
  const boardChecks = fromPost
    ? [
        { label: 'Post title filled', ok: postTitle.trim().length > 0 },
        { label: 'At least one topic', ok: postTopicIds.length > 0 },
      ]
    : boardForm.post_to_board
    ? [
        { label: 'Board post title filled', ok: boardForm.board_post_title.trim().length > 0 },
        { label: 'Board topic picked',      ok: boardForm.board_topic.trim().length > 0 },
      ]
    : [];
  const checks = [...(offerType === 'transfer' ? transferChecks : spendingChecks), ...boardChecks];
  const allValid = checks.every((c) => c.ok);

  const toggleBtnCls = (active: boolean) =>
    `px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
      active
        ? isDark ? 'bg-white text-gray-900' : 'bg-gray-900 text-white'
        : isDark ? 'text-gph-dark-muted hover:text-gph-dark-ink' : 'text-gray-500 hover:text-gray-900'
    }`;

  const toggleSwitchCls = (on: boolean, color = 'bg-green-500') =>
    `relative w-9 h-5 rounded-full transition-colors ${on ? color : isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`;

  return (
    <div role="region" aria-label={fromPost ? 'Review member offer' : isEditing ? 'Edit offer' : 'New offer'} className={`rounded-xl border overflow-hidden ${card}`}>
      {/* Header */}
      <div className={`flex items-center justify-between px-5 py-4 border-b ${line}`}>
        <div>
          <div className={`text-[10px] font-mono font-bold tracking-widest mb-1 ${muted}`}>
            {fromPost ? 'REVIEW & PUBLISH' : isEditing ? 'EDIT OFFER' : 'NEW OFFER'}
          </div>
          <h3 className={`text-lg font-bold ${ink}`}>
            {fromPost ? 'Review member offer' : isEditing ? 'Edit offer' : 'Create a new offer'}
          </h3>
        </div>
        <button
          onClick={onCancel}
          className={`text-sm font-semibold px-3 py-1.5 rounded-lg transition-colors ${
            isDark ? 'text-gph-dark-muted hover:text-gph-dark-ink hover:bg-white/5' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
          }`}
        >
          Cancel
        </button>
      </div>

      {/* Offer type toggle */}
      <div className={`px-5 py-3 border-b flex items-center gap-2 ${line} ${subBg}`}>
        <button
          onClick={() => !isEditing && !fromPost && setOfferType('transfer')}
          className={toggleBtnCls(offerType === 'transfer')}
          disabled={isEditing || !!fromPost}
        >
          Transfer Bonus
        </button>
        <button
          onClick={() => !isEditing && !fromPost && setOfferType('spending')}
          className={toggleBtnCls(offerType === 'spending')}
          disabled={isEditing || !!fromPost}
        >
          Spending Bonus
        </button>
        {(isEditing || fromPost) && (
          <span className={`ml-2 text-[10px] font-mono ${muted}`}>{fromPost ? 'Type is set by the member’s offer' : 'Type is locked when editing'}</span>
        )}
      </div>

      <div className="grid md:grid-cols-[1.2fr_1fr]">
        {/* ── Form ── */}
        <div className={`p-5 md:p-6 flex flex-col gap-5 border-r ${line}`}>

          {fromPost && (
            <div role="group" aria-label="Submitted by the member" className={`rounded-lg border p-4 ${line} ${subBg}`}>
              <div className={`text-[10px] font-mono font-bold tracking-widest mb-1.5 ${muted}`}>
                SUBMITTED BY {(fromPost.author ?? 'A MEMBER').toUpperCase()}
              </div>
              <div className={`text-sm font-bold ${ink}`}>{fromPost.post.title}</div>
              <div className={`text-xs font-mono mt-0.5 ${muted}`}>
                {[fromPost.memberOffer.name, fromPost.memberOffer.ends_label ? `ends ${fromPost.memberOffer.ends_label}` : null].filter(Boolean).join(' · ')}
              </div>
              <p className={`text-xs mt-2 ${muted}`}>
                These are the fields the member filled in. Check them against the source, correct anything that is off, then publish.
              </p>
              <button
                type="button"
                aria-expanded={showExtras}
                onClick={() => setShowExtras((v) => !v)}
                className={`mt-2 min-h-11 text-xs font-bold underline underline-offset-2 ${isDark ? 'text-gph-dark-ink' : 'text-gray-700'}`}
              >
                {showExtras ? 'Hide admin extras' : 'Show admin extras'}
                <span className={`ml-1 font-normal ${muted}`}>(tags and country)</span>
              </button>
            </div>
          )}

          {offerType === 'transfer' ? (
            <>
              {/* 1. Issuer & Partner */}
              <section>
                <div className={`mb-3 ${lCls}`}>1 · ISSUER & PARTNER</div>
                <div className="flex flex-col gap-3">
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>ISSUER</label>
                    <select
                      className={iCls}
                      value={transfer.issuer}
                      onChange={(e) => handleTransferIssuerChange(e.target.value)}
                    >
                      <option value="">Select issuer…</option>
                      {issuerChoices.map((iss) => (
                        <option key={iss} value={iss}>{ISSUER_LABELS[iss]}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>TRANSFER PARTNER</label>
                    <select
                      className={iCls}
                      value={transfer.transfer_partner}
                      onChange={(e) => handleTransferPartnerChange(e.target.value)}
                    >
                      <option value="">Select partner…</option>
                      {partnerOptions.map((p) => (
                        <option key={p.program} value={p.program}>
                          {partnerLabel(p, (transfer.issuer ? ISSUER_TO_PORTAL[transfer.issuer as Issuer] : '') as PortalId | '', (i) => ISSUER_LABELS[i as Issuer])}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>DESCRIPTION <span className={muted}>— optional</span></label>
                    <textarea
                      rows={2}
                      className={iCls}
                      value={transfer.description}
                      onChange={(e) => setT('description', e.target.value)}
                      placeholder="e.g. Limited-time 30% bonus when transferring Chase points to Hyatt through Dec 31."
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>BONUS %</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className={iCls}
                        value={transfer.bonus_pct}
                        onChange={(e) => setT('bonus_pct', e.target.value)}
                        placeholder="e.g. 30"
                      />
                    </div>
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>EFFECTIVE RATIO</label>
                      <div className={`${iCls} font-mono cursor-default select-none ${muted}`}>
                        {effectiveRatio}:1
                      </div>
                    </div>
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>MIN TRANSFER PTS (status-only)</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={iCls}
                        value={transfer.min_transfer_points}
                        onChange={(e) => setT('min_transfer_points', e.target.value)}
                        placeholder="e.g. 5000 (no % bonus, status match only)"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Eligible Cards */}
              <section>
                <div className={`mb-3 ${lCls}`}>2 · ELIGIBLE CARDS</div>
                {renderCardEligibility(
                  transfer.card_ids,
                  (ids) => setT('card_ids', ids),
                  transferCardOptions,
                  !!transfer.issuer,
                )}
              </section>

              {/* 3. Tags, Dates & Flags */}
              <section>
                <div className={`mb-3 ${lCls}`}>3 · TAGS, DATES & FLAGS</div>
                <div className="flex flex-col gap-3">
                  <div className={adminOnly}>
                    <label className={`block mb-1.5 ${lCls}`}>TAGS <span className={muted}>— select all that apply</span></label>
                    <div className="flex flex-wrap gap-2">
                      {OFFER_TAGS.map((tag) => {
                        const checked = transfer.tags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setT('tags', checked ? transfer.tags.filter((t) => t !== tag) : [...transfer.tags, tag])}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition-colors ${
                              checked
                                ? isDark ? 'bg-white text-gray-900' : 'bg-gray-900 text-white'
                                : isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted hover:text-gph-dark-ink' : 'bg-gray-100 text-gray-500 hover:text-gray-700'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>START DATE</label>
                      <input type="date" className={iCls} value={transfer.start_date} onChange={(e) => setT('start_date', e.target.value)} />
                    </div>
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>END DATE <span className="text-red-500">*</span></label>
                      <input type="date" className={iCls} value={transfer.end_date} onChange={(e) => setT('end_date', e.target.value)} />
                    </div>
                    <div className={`col-span-2 ${adminOnly}`}>
                      <label className={`block mb-1.5 ${lCls}`}>COUNTRY / REGION</label>
                      <select className={iCls} value={transfer.country} onChange={(e) => setT('country', e.target.value)}>
                        <option value="US">United States</option>
                        <option value="Global">Global</option>
                        <option value="CA">Canada</option>
                        <option value="GB">United Kingdom</option>
                        <option value="AU">Australia</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>SOURCE URL</label>
                    <input
                      className={`${iCls} font-mono text-xs`}
                      value={transfer.source_url}
                      onChange={(e) => setT('source_url', e.target.value)}
                      placeholder="https://…"
                    />
                  </div>
                  <div className={`flex items-center gap-3 ${fromPost ? 'hidden' : adminOnly}`}>
                    <button
                      type="button"
                      onClick={() => setT('is_targeted', !transfer.is_targeted)}
                      className={toggleSwitchCls(transfer.is_targeted, 'bg-amber-500')}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${transfer.is_targeted ? 'translate-x-4' : 'translate-x-0.5'}`} />
                    </button>
                    <span className={`text-sm font-semibold ${ink}`}>
                      {transfer.is_targeted ? 'Targeted — not available to all cardholders' : 'Available to all cardholders'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setT('for_status_transfer', !transfer.for_status_transfer)}
                      className={toggleSwitchCls(transfer.for_status_transfer, 'bg-cv-amber-400')}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${transfer.for_status_transfer ? 'translate-x-4' : 'translate-x-0.5'}`} />
                    </button>
                    <span className={`text-sm font-semibold ${ink}`}>
                      {transfer.for_status_transfer ? 'Counts toward elite/award status with partner' : 'Points bonus only — no status transfer'}
                    </span>
                  </div>
                  <div className={`flex items-center gap-3 ${fromPost ? 'hidden' : adminOnly}`}>
                    <button
                      type="button"
                      onClick={() => setT('active', !transfer.active)}
                      className={`relative w-9 h-5 rounded-full transition-colors ${transfer.active ? 'bg-green-500' : isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${transfer.active ? 'translate-x-4' : 'translate-x-0.5'}`} />
                    </button>
                    <span className={`text-sm font-semibold ${ink}`}>
                      {transfer.active ? 'Active — visible to users' : 'Inactive — hidden from users'}
                    </span>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* 1. Issuer & Merchant */}
              <section>
                <div className={`mb-3 ${lCls}`}>1 · ISSUER & MERCHANT</div>
                <div className="flex flex-col gap-3">
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>ISSUER</label>
                    <select
                      className={iCls}
                      value={spending.issuer}
                      onChange={(e) => handleSpendingIssuerChange(e.target.value)}
                    >
                      <option value="">Select issuer…</option>
                      {ISSUERS.map((iss) => (
                        <option key={iss} value={iss}>{ISSUER_LABELS[iss]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>MERCHANT</label>
                    <input
                      className={iCls}
                      value={spending.merchant_name}
                      onChange={(e) => setS('merchant_name', e.target.value)}
                      placeholder="e.g. Restaurants, Gas Stations, Amazon"
                    />
                  </div>
                  <div className={adminOnly}>
                    <label htmlFor="offer-category" className={`block mb-1.5 ${lCls}`}>CATEGORY <span className={muted}>— groups this offer on the Cards page</span></label>
                    <select
                      id="offer-category"
                      className={iCls}
                      value={spending.category}
                      onChange={(e) => setS('category', e.target.value as SpendingForm['category'])}
                    >
                      <option value="">Other</option>
                      {OFFER_CATEGORIES.map((c) => <option key={c} value={c}>{OFFER_CATEGORY_LABELS[c]}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>
                        {spending.bonus_type === 'dollar_amount' ? 'DOLLAR AMOUNT ($)' : 'BONUS MULTIPLIER'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step={spending.bonus_type === 'dollar_amount' ? '1' : '0.01'}
                        className={iCls}
                        value={spending.bonus_multiplier}
                        onChange={(e) => setS('bonus_multiplier', e.target.value)}
                        placeholder={spending.bonus_type === 'dollar_amount' ? 'e.g. 50' : 'e.g. 5'}
                      />
                    </div>
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>BONUS TYPE</label>
                      <select
                        className={iCls}
                        value={spending.bonus_type}
                        onChange={(e) => setS('bonus_type', e.target.value as SpendingForm['bonus_type'])}
                      >
                        <option value="points_multiplier">Points Multiplier</option>
                        <option value="cash_back_pct">Cash Back %</option>
                        <option value="dollar_amount">Dollar Amount</option>
                      </select>
                    </div>
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>SPENDING MINIMUM ($) <span className={muted}>— optional</span></label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={iCls}
                        value={spending.spending_minimum}
                        onChange={(e) => setS('spending_minimum', e.target.value)}
                        placeholder="e.g. 500"
                      />
                    </div>
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>MINIMUM NIGHTS <span className={muted}>— optional</span></label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        className={iCls}
                        value={spending.minimum_nights}
                        onChange={(e) => setS('minimum_nights', e.target.value)}
                        placeholder="e.g. 2"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className={`block mb-1.5 ${lCls}`}>DESCRIPTION <span className={muted}>— optional</span></label>
                      <textarea
                        rows={2}
                        className={iCls}
                        value={spending.description}
                        onChange={(e) => setS('description', e.target.value)}
                        placeholder="e.g. Earn 5x points at restaurants through June 30 with the Amex Gold card."
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Eligible Cards */}
              <section>
                <div className={`mb-3 ${lCls}`}>2 · ELIGIBLE CARDS</div>
                {renderCardEligibility(
                  spending.card_ids,
                  (ids) => setS('card_ids', ids),
                  spendingCardOptions,
                  !!spending.issuer,
                )}
              </section>

              {/* 3. Tags, Dates & Flags */}
              <section>
                <div className={`mb-3 ${lCls}`}>3 · TAGS, DATES & FLAGS</div>
                <div className="flex flex-col gap-3">
                  <div className={adminOnly}>
                    <label className={`block mb-1.5 ${lCls}`}>TAGS <span className={muted}>— select all that apply</span></label>
                    <div className="flex flex-wrap gap-2">
                      {OFFER_TAGS.map((tag) => {
                        const checked = spending.tags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setS('tags', checked ? spending.tags.filter((t) => t !== tag) : [...spending.tags, tag])}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition-colors ${
                              checked
                                ? isDark ? 'bg-white text-gray-900' : 'bg-gray-900 text-white'
                                : isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted hover:text-gph-dark-ink' : 'bg-gray-100 text-gray-500 hover:text-gray-700'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>START DATE</label>
                      <input type="date" className={iCls} value={spending.start_date} onChange={(e) => setS('start_date', e.target.value)} />
                    </div>
                    <div>
                      <label className={`block mb-1.5 ${lCls}`}>END DATE <span className="text-red-500">*</span></label>
                      <input type="date" className={iCls} value={spending.end_date} onChange={(e) => setS('end_date', e.target.value)} />
                    </div>
                    <div className={`col-span-2 ${adminOnly}`}>
                      <label className={`block mb-1.5 ${lCls}`}>COUNTRY / REGION</label>
                      <select className={iCls} value={spending.country} onChange={(e) => setS('country', e.target.value)}>
                        <option value="US">United States</option>
                        <option value="Global">Global</option>
                        <option value="CA">Canada</option>
                        <option value="GB">United Kingdom</option>
                        <option value="AU">Australia</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>SOURCE URL</label>
                    <input
                      className={`${iCls} font-mono text-xs`}
                      value={spending.source_url}
                      onChange={(e) => setS('source_url', e.target.value)}
                      placeholder="https://…"
                    />
                  </div>
                  <div className={`flex items-center gap-3 ${fromPost ? 'hidden' : adminOnly}`}>
                    <button
                      type="button"
                      onClick={() => setS('is_targeted', !spending.is_targeted)}
                      className={toggleSwitchCls(spending.is_targeted, 'bg-amber-500')}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${spending.is_targeted ? 'translate-x-4' : 'translate-x-0.5'}`} />
                    </button>
                    <span className={`text-sm font-semibold ${ink}`}>
                      {spending.is_targeted ? 'Targeted — not available to all cardholders' : 'Available to all cardholders'}
                    </span>
                  </div>
                  <div className={`flex items-center gap-3 ${fromPost ? 'hidden' : adminOnly}`}>
                    <button
                      type="button"
                      onClick={() => setS('active', !spending.active)}
                      className={`relative w-9 h-5 rounded-full transition-colors ${spending.active ? 'bg-green-500' : isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${spending.active ? 'translate-x-4' : 'translate-x-0.5'}`} />
                    </button>
                    <span className={`text-sm font-semibold ${ink}`}>
                      {spending.active ? 'Active — visible to users' : 'Inactive — hidden from users'}
                    </span>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* 4. Board post. Reviewing a member's offer: their own post, prefilled, editable. Otherwise: the covelo post for this offer. */}
          {fromPost ? (
            <section role="group" aria-label="The member's post">
              <div className={`mb-3 ${lCls}`}>4 · MEMBER&apos;S POST</div>
              <div className="flex flex-col gap-3">
                <div>
                  <label htmlFor="review-post-title" className={`block mb-1.5 ${lCls}`}>POST TITLE</label>
                  <input id="review-post-title" className={iCls} maxLength={200} value={postTitle} onChange={(e) => setPostTitle(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="review-post-body" className={`block mb-1.5 ${lCls}`}>POST BODY <span className={muted}>— optional</span></label>
                  <textarea id="review-post-body" rows={4} className={iCls} value={postBody} onChange={(e) => setPostBody(e.target.value)} />
                </div>
                <div>
                  <span className={`block mb-1.5 ${lCls}`}>TOPICS <span className={muted}>— the first is the primary topic</span></span>
                  <TopicMultiSelect
                    options={[
                      ...fromPost.post.topics,
                      ...(boardTopics ?? []).filter((t) => !fromPost.post.topics.some((m) => m.id === t.id)).map((t) => ({ id: t.id, name: t.name })),
                    ]}
                    value={postTopicIds}
                    onChange={setPostTopicIds}
                    isDark={isDark}
                    inputClassName={iCls}
                  />
                </div>
              </div>
            </section>
          ) : (
          <section className={adminOnly}>
            <div className={`mb-3 ${lCls}`}>4 · BOARD POST</div>
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={boardForm.post_to_board}
                  aria-label="Post this offer to the board"
                  onClick={() => (offerType === 'transfer' ? setT('post_to_board', !transfer.post_to_board) : setS('post_to_board', !spending.post_to_board))}
                  className={toggleSwitchCls(boardForm.post_to_board)}
                >
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${boardForm.post_to_board ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </button>
                <span className={`text-sm font-semibold ${ink}`}>
                  {boardForm.post_to_board ? 'Posted to the board by covelo' : 'Not on the board'}
                </span>
              </div>

              {boardForm.post_to_board && (
                <>
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>BOARD TOPIC</label>
                    <select
                      className={iCls}
                      value={boardForm.board_topic}
                      onChange={(e) => (offerType === 'transfer' ? setT('board_topic', e.target.value) : setS('board_topic', e.target.value))}
                    >
                      <option value="">Select topic…</option>
                      {boardForm.board_topic && !(boardTopics ?? []).some((t) => t.name === boardForm.board_topic) && (
                        <option value={boardForm.board_topic}>{boardForm.board_topic}</option>
                      )}
                      {(boardTopics ?? []).map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>POST TITLE</label>
                    <input
                      className={iCls}
                      maxLength={140}
                      value={boardForm.board_post_title}
                      onChange={(e) => (offerType === 'transfer' ? setT('board_post_title', e.target.value) : setS('board_post_title', e.target.value))}
                      placeholder="Written by the sync for scraped offers; write one for hand-made ones"
                    />
                  </div>
                  <div>
                    <label className={`block mb-1.5 ${lCls}`}>POST BODY <span className={muted}>— optional</span></label>
                    <textarea
                      rows={3}
                      className={iCls}
                      value={boardForm.board_post_body}
                      onChange={(e) => (offerType === 'transfer' ? setT('board_post_body', e.target.value) : setS('board_post_body', e.target.value))}
                    />
                  </div>
                </>
              )}
            </div>
          </section>
          )}

          {error && <p className="text-sm text-red-500 font-semibold">{error}</p>}

          <div className={`flex items-center justify-end gap-3 pt-4 border-t ${line}`}>
            <button
              onClick={onCancel}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                isDark ? 'text-gph-dark-muted hover:text-gph-dark-ink' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Cancel
            </button>
            <button
              disabled={isPending || !allValid}
              onClick={handlePublish}
              className={btn('primary', 'md', 'text-sm!')}
            >
              {isPending
                ? (isEditing ? 'Saving…' : 'Publishing…')
                : (fromPost ? 'Publish & verify' : isEditing ? 'Save changes' : 'Publish offer')}
            </button>
            {isPendingOffer && (
              <button
                disabled={isPending || !allValid}
                onClick={handlePublishPending}
                className="px-4 py-2 rounded-lg text-sm font-bold bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                {publishing ? 'Publishing…' : 'Publish'}
              </button>
            )}
          </div>
        </div>

        {/* ── Validation checklist + preview ── */}
        <div className={`p-5 md:p-6 flex flex-col gap-4 ${subBg}`}>
          <div className={`text-[10px] font-mono font-bold tracking-widest ${muted}`}>VALIDATION</div>
          <div className="flex flex-col gap-2">
            {checks.map((c) => (
              <div key={c.label} className="flex items-center gap-2.5">
                <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${c.ok ? 'bg-green-100' : 'bg-red-100'}`}>
                  {c.ok ? (
                    <svg className="w-2.5 h-2.5 text-green-600" viewBox="0 0 12 12" fill="none">
                      <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  ) : (
                    <svg className="w-2.5 h-2.5 text-red-600" viewBox="0 0 12 12" fill="none">
                      <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                    </svg>
                  )}
                </div>
                <span className={`text-xs font-medium ${c.ok ? ink : 'text-red-500'}`}>{c.label}</span>
                {!c.ok && <span className="ml-auto text-[10px] font-mono font-bold text-red-500">REQUIRED</span>}
              </div>
            ))}
          </div>

          {/* Preview card */}
          <div className={`mt-2 rounded-xl border overflow-hidden ${isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'}`}>
            <div className={`text-[10px] font-mono font-bold tracking-widest px-4 pt-3 pb-1 ${muted}`}>PREVIEW</div>
            {offerType === 'transfer' ? (() => {
              const partnerImg = transfer.transfer_partner ? PARTNER_IMAGES[transfer.transfer_partner] : undefined;
              return (
                <div className="flex items-center gap-3 px-4 pb-4">
                  {partnerImg && (
                    <div className="shrink-0 w-16 h-10 relative rounded-md overflow-hidden bg-white border border-gray-100 flex items-center justify-center p-1">
                      <Image src={partnerImg} alt={transfer.transfer_partner} fill className="object-contain p-1" />
                    </div>
                  )}
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className={`text-sm font-bold truncate ${ink}`}>
                      {transfer.issuer ? ISSUER_LABELS[transfer.issuer as Issuer] : '—'} → {transfer.transfer_partner || '—'}
                    </div>
                    <div className={`text-xs font-mono ${muted}`}>
                      {transfer.bonus_pct
                        ? `+${transfer.bonus_pct}% bonus · ${effectiveRatio}:1 ratio`
                        : transfer.min_transfer_points
                          ? `Status match at ${transfer.min_transfer_points}+ pts transferred`
                          : 'No bonus % or min points set'}
                    </div>
                    <div className={`text-[10px] font-mono truncate ${muted}`}>
                      {transfer.card_ids.length > 0
                        ? transfer.card_ids.map((id) => CARD_NAMES[id as CardId]).join(', ')
                        : 'All cards'}
                    </div>
                    {transfer.end_date && (
                      <div className={`text-[10px] font-mono ${muted}`}>
                        Expires {new Date(transfer.end_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                        {transfer.is_targeted && ' · TARGETED'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })() : (
              <div className="flex items-center gap-3 px-4 pb-4">
                {/* Image placeholder — upload coming soon */}
                <div className={`shrink-0 w-16 h-10 rounded-md border flex items-center justify-center ${
                  isDark ? 'bg-gph-dark-bg border-gph-dark-line' : 'bg-gray-50 border-gray-200'
                }`}>
                  <svg className={`w-5 h-5 ${muted}`} viewBox="0 0 14 14" fill="none">
                    <rect x="1" y="1" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1"/>
                    <circle cx="4.5" cy="4.5" r="1" fill="currentColor"/>
                    <path d="M1 10l3.5-3.5 2.5 2.5 2-2 3 3" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <div className={`text-sm font-bold truncate ${ink}`}>{spending.merchant_name || '—'}</div>
                  <div className={`text-xs font-mono ${muted}`}>
                    {spending.bonus_type === 'dollar_amount'
                      ? `$${spending.bonus_multiplier || '0'} credit`
                      : spending.bonus_type === 'cash_back_pct'
                        ? `${spending.bonus_multiplier || '0'}% cash back`
                        : `${spending.bonus_multiplier || '0'}x points`}
                    {spending.spending_minimum ? ` · min. $${spending.spending_minimum}` : ''}
                    {spending.issuer ? ` · ${ISSUER_LABELS[spending.issuer as Issuer]}` : ''}
                  </div>
                  <div className={`text-[10px] font-mono truncate ${muted}`}>
                    {spending.card_ids.length > 0
                      ? spending.card_ids.map((id) => CARD_NAMES[id as CardId]).join(', ')
                      : 'All cards'}
                  </div>
                  {spending.end_date && (
                    <div className={`text-[10px] font-mono ${muted}`}>
                      Expires {new Date(spending.end_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                      {spending.is_targeted && ' · TARGETED'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <p className={`text-[10px] font-mono leading-relaxed mt-auto ${muted}`}>
            Admin-created offers publish immediately with <span className={isDark ? 'text-gph-dark-ink' : 'text-gray-700'}>status: admin</span> and are visible on the public offers page without review.
          </p>
        </div>
      </div>
    </div>
  );
}
