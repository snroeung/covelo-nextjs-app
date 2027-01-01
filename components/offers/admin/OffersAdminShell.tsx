'use client';

import { btn } from '@/components/ui/button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { OptionList } from '@/components/ui/OptionList';
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NavBar } from '@/components/layout/NavBar';
import { AdminOffersTable, offerStatus } from '@/components/offers/admin/AdminOffersTable';
import { AdminAdsTable, adStatus } from '@/components/offers/admin/AdminAdsTable';
import { AdminAdEditor } from '@/components/offers/admin/AdminAdEditor';
import { AdminCardsTab } from '@/components/offers/admin/AdminCardsTab';
import { AdminOfferEditor } from '@/components/offers/admin/AdminOfferEditor';
import { PendingReviewTable } from '@/components/offers/admin/PendingReviewTable';
import { SyncRunsLog } from '@/components/offers/admin/SyncRunsLog';
import { AdminTransferPartnerEditor } from '@/components/offers/admin/AdminTransferPartnerEditor';
import { AdminHotelCollectionEditor } from '@/components/offers/admin/AdminHotelCollectionEditor';
import { AdminTransferPartnersTable, partnerStatus } from '@/components/offers/admin/AdminTransferPartnersTable';
import { AdminTravelCollectionsTable, collectionStatus } from '@/components/offers/admin/AdminTravelCollectionsTable';
import { AdminPointsValuationEditor } from '@/components/offers/admin/AdminPointsValuationEditor';
import { AdminPointsValuationsTable, valuationStatus } from '@/components/offers/admin/AdminPointsValuationsTable';
import { StatusFilterTabs, IssuerFilterSelect, ISSUER_FILTER_OPTIONS, type StatusFilter, type IssuerFilter } from '@/components/offers/admin/adminTableShared';
import { useTheme } from '@/contexts/ThemeContext';
import { trpc } from '@/lib/trpc-client';
import type { SponsoredAd, TransferBonus, SpendingBonus } from '@/lib/types/offers';
import { isBoardPendingTable, type TransferPartnerRow, type TravelCollection, type PointsValuation, type PendingReviewRow } from '@/lib/types/portalData';

type Tab = 'offers' | 'ads' | 'pending' | 'partners' | 'collections' | 'valuations' | 'cards';

const SECTION_TABS: { key: Tab; label: string }[] = [
  { key: 'offers', label: 'Offers' },
  { key: 'ads', label: 'Sponsored ads' },
  { key: 'partners', label: 'Transfer partners' },
  { key: 'collections', label: 'Travel collections' },
  { key: 'valuations', label: 'Points valuations' },
  { key: 'cards', label: 'Cards' },
  { key: 'pending', label: 'Pending review' },
];
type OfferTypeFilter = 'all' | 'transfer' | 'spending';

const OFFER_TYPE_TABS: { key: OfferTypeFilter; label: string }[] = [
  { key: 'all',      label: 'All' },
  { key: 'transfer', label: 'Transfer bonuses' },
  { key: 'spending', label: 'Spending bonuses' },
];

// Sponsored ads carry no structured issuer column, only a free-text
// `partner` string — match it against the issuer label as a best effort.
function adMatchesIssuer(ad: { partner: string }, issuer: IssuerFilter): boolean {
  if (issuer === 'all') return true;
  const label = ISSUER_FILTER_OPTIONS.find((o) => o.key === issuer)?.label ?? '';
  return ad.partner.toLowerCase().includes(label.toLowerCase());
}

function statusCounts<T>(items: T[], statusOf: (item: T) => StatusFilter): Record<StatusFilter, number> {
  const counts = { all: items.length, live: 0, scheduled: 0, expired: 0, paused: 0 };
  for (const item of items) counts[statusOf(item)]++;
  return counts;
}

export function OffersAdminShell() {
  const { isDark } = useTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('offers');
  const [cardsDirty, setCardsDirty] = useState(false);

  /** Section menu: leaving Cards unmounts its editor, so ask before dropping unsaved edits. */
  function switchTab(key: Tab) {
    if (key !== tab && cardsDirty && !window.confirm('Discard your unsaved changes?')) return;
    if (key !== tab) setCardsDirty(false);
    setTab(key);
  }
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const closeSections = useCallback(() => setSectionsOpen(false), []);
  const [offerFilter, setOfferFilter] = useState<StatusFilter>('all');
  const [offerTypeFilter, setOfferTypeFilter] = useState<OfferTypeFilter>('all');
  const [offerIssuerFilter, setOfferIssuerFilter] = useState<IssuerFilter>('all');
  const [adFilter, setAdFilter] = useState<StatusFilter>('all');
  const [adIssuerFilter, setAdIssuerFilter] = useState<IssuerFilter>('all');
  const [partnerStatusFilter, setPartnerStatusFilter] = useState<StatusFilter>('all');
  const [collectionStatusFilter, setCollectionStatusFilter] = useState<StatusFilter>('all');
  const [editingAd, setEditingAd] = useState<SponsoredAd | null | undefined>(undefined); // undefined = hidden, null = new
  const [editingOffer, setEditingOffer] = useState<
    null | { mode: 'new' } | { mode: 'transfer'; offer: TransferBonus } | { mode: 'spending'; offer: SpendingBonus }
  >(null);
  // Review & publish: the offer editor opened from a member-created offer post
  const [reviewing, setReviewing] = useState<null | NonNullable<React.ComponentProps<typeof AdminOfferEditor>['fromPost']>>(null);
  const [editingPartner, setEditingPartner] = useState<TransferPartnerRow | null | undefined>(undefined); // undefined = hidden, null = new
  const [editingCollection, setEditingCollection] = useState<TravelCollection | null | undefined>(undefined); // undefined = hidden, null = new
  const [editingValuation, setEditingValuation] = useState<PointsValuation | null | undefined>(undefined); // undefined = hidden, null = new
  const [partnerFilter, setPartnerFilter] = useState<IssuerFilter>('all');
  const [collectionFilter, setCollectionFilter] = useState<IssuerFilter>('all');

  // Every editor here renders as the first element of its tab's content —
  // directly under the header/section tabs — but each tab's own list is
  // long and unpaginated (hundreds of rows). If the page was scrolled down
  // when an editor opens (e.g. a "Save & approve"-adjacent Edit click, or a
  // Pending review row jumping here via handleEditPendingOffer below), the
  // editor renders off-screen above the current scroll position. Snap back
  // to the top whenever one opens so it's actually visible.
  const anyEditorOpen =
    editingOffer !== null || editingAd !== undefined || editingPartner !== undefined ||
    editingCollection !== undefined || editingValuation !== undefined;
  useEffect(() => {
    if (anyEditorOpen) window.scrollTo({ top: 0 });
  }, [anyEditorOpen]);
  const [valuationStatusFilter, setValuationStatusFilter] = useState<StatusFilter>('all');

  const { data: offersData, isLoading: loadingOffers } = useQuery({
    queryKey: ['offers.admin.listAll'],
    queryFn:  () => trpc.offers.admin.listAll.query(),
  });

  const { data: adsData = [], isLoading: loadingAds } = useQuery({
    queryKey: ['offers.admin.listAds'],
    queryFn:  () => trpc.offers.admin.listAds.query(),
  });

  const { data: pendingRows = [], isLoading: loadingPending } = useQuery({
    queryKey: ['portalData.admin.listAll'],
    queryFn:  () => trpc.portalData.admin.listAll.query(),
  });

  // Header counts and the tab badge need the queue whichever tab is open
  const pendingCounts = pendingRows.reduce(
    (acc, item) => {
      if (isBoardPendingTable(item.table)) {
        acc.board++;
        if (item.row.queue_reason === 'held') acc.held++;
        if (item.row.queue_reason === 'reported') acc.reported++;
      } else if (item.row.status !== 'pending') {
        return acc;
      }
      acc.total++;
      return acc;
    },
    { total: 0, board: 0, held: 0, reported: 0 },
  );

  const { data: syncRuns = [], isLoading: loadingSyncRuns } = useQuery({
    queryKey: ['portalData.admin.listSyncRuns'],
    queryFn:  () => trpc.portalData.admin.listSyncRuns.query(),
    enabled:  tab === 'pending',
  });

  const { data: allTransferPartners = [], isLoading: loadingPartners } = useQuery({
    queryKey: ['portalData.listTransferPartners'],
    queryFn:  () => trpc.portalData.admin.listTransferPartners.query(),
    enabled:  tab === 'partners',
  });

  // Admin-scoped query (not the public listTravelCollections, which filters
  // to active:true — that would drop a row from this table entirely the
  // moment it's deactivated, with no way to find it again to reactivate).
  const { data: hotelCollections = [], isLoading: loadingCollections } = useQuery({
    queryKey: ['portalData.listTravelCollections'],
    queryFn:  () => trpc.portalData.admin.listTravelCollections.query(),
    enabled:  tab === 'collections',
  });

  const { data: pointsValuations = [], isLoading: loadingValuations } = useQuery({
    queryKey: ['portalData.admin.listPointsValuations'],
    queryFn:  () => trpc.portalData.admin.listPointsValuations.query(),
    enabled:  tab === 'valuations',
  });

  // A pending transfer_bonuses/spending_bonuses row edits on the same
  // AdminOfferEditor a published offer uses — jump to the Offers tab and
  // open it there instead of duplicating that editor inside Pending review.
  function handleEditPendingOffer(item: PendingReviewRow) {
    if (item.table === 'transfer_bonuses') {
      setEditingOffer({ mode: 'transfer', offer: item.row as unknown as TransferBonus });
    } else if (item.table === 'spending_bonuses') {
      setEditingOffer({ mode: 'spending', offer: item.row as unknown as SpendingBonus });
    }
    setTab('offers');
  }

  // A member-created offer is verified by publishing it: open the offer
  // editor on the Offers tab, prefilled from what the member submitted.
  function handleReviewPublish(item: PendingReviewRow) {
    const memberOffer = item.row.member_offer as Record<string, unknown> | null;
    if (!memberOffer) return;
    const topics = (item.row.topics ?? []) as Array<{ id: string; name: string }>;
    setReviewing({
      postId: item.row.id as string,
      memberOffer,
      author: item.row.author_name as string | undefined,
      post: { title: String(item.row.title ?? ''), body: String(item.row.body ?? ''), topicIds: topics.map((t) => t.id), topics },
    });
    setEditingOffer({ mode: 'new' });
    setTab('offers');
  }

  const pageBg   = isDark ? 'bg-gph-dark-bg' : 'bg-gray-100';
  const ink      = isDark ? 'text-gph-dark-ink'   : 'text-gray-900';
  const muted    = isDark ? 'text-gph-dark-muted' : 'text-gray-600';
  const heroBg   = isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200';
  const tabBar   = isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200';

  function navTabCls(active: boolean) {
    const base = 'px-4 py-2 rounded-lg text-sm font-semibold transition-colors';
    if (active) return `${base} ${isDark ? 'bg-white text-gray-900' : 'bg-gray-900 text-white'}`;
    return `${base} ${isDark ? 'text-gph-dark-muted hover:text-gph-dark-ink' : 'text-gray-500 hover:text-gray-900'}`;
  }

  function filterTabCls(active: boolean) {
    const base = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-colors';
    if (active) return `${base} ${isDark ? 'bg-gph-dark-linesoft text-gph-dark-ink' : 'bg-gray-100 text-gray-900'}`;
    return `${base} ${isDark ? 'text-gph-dark-muted hover:text-gph-dark-ink' : 'text-gray-600 hover:text-gray-700'}`;
  }

  const pendingBadge = pendingCounts.total > 0 && (
    <span aria-label={`${pendingCounts.total} pending`} className="ml-1.5 rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-gray-900">
      {pendingCounts.total}
    </span>
  );

  const liveAdsCount = adsData.filter((a) => adStatus(a) === 'live').length;
  const filteredAds = adsData
    .filter((a) => adFilter === 'all' || adStatus(a) === adFilter)
    .filter((a) => adMatchesIssuer(a, adIssuerFilter));
  const filteredTransferBonuses = (offersData?.transferBonuses ?? [])
    .filter((o) => offerIssuerFilter === 'all' || o.issuer === offerIssuerFilter);
  const filteredSpendingBonuses = (offersData?.spendingBonuses ?? [])
    .filter((o) => offerIssuerFilter === 'all' || o.issuer === offerIssuerFilter);
  const filteredPartners = allTransferPartners
    .filter((p) => partnerFilter === 'all' || p.portal_id === partnerFilter)
    .filter((p) => partnerStatusFilter === 'all' || partnerStatus(p) === partnerStatusFilter);
  const filteredCollections = hotelCollections
    .filter((c) => collectionFilter === 'all' || c.issuer === collectionFilter)
    .filter((c) => collectionStatusFilter === 'all' || collectionStatus(c) === collectionStatusFilter);
  const filteredValuations = pointsValuations
    .filter((v) => valuationStatusFilter === 'all' || valuationStatus(v) === valuationStatusFilter);

  return (
    <div className={`flex flex-col min-h-screen ${pageBg}`}>
      <NavBar />

      <main>
      {/* Admin page header */}
      <div className={`px-4 md:px-8 py-6 border-b ${heroBg}`}>
        <div className="max-w-6xl mx-auto flex items-start justify-between gap-6 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-600'
              }`}>
                ADMIN
              </span>
              <span className={`text-[10px] font-mono font-bold tracking-widest ${muted}`}>· OFFERS MANAGEMENT</span>
            </div>
            <h1 className={`text-3xl font-bold tracking-tight ${ink}`}>
              Offers
            </h1>
            <p className={`text-sm mt-1 ${muted}`}>
              {(offersData?.transferBonuses.length ?? 0) + (offersData?.spendingBonuses.length ?? 0)} total ·{' '}
              {liveAdsCount} ads live ·{' '}
              {pendingCounts.total} pending
              {pendingCounts.board > 0 && ` (${pendingCounts.board} from the board${pendingCounts.held ? `, ${pendingCounts.held} held` : ''}${pendingCounts.reported ? `, ${pendingCounts.reported} reported` : ''})`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {tab === 'offers' && (
              <button
                onClick={() => setEditingOffer({ mode: 'new' })}
                className={btn('primary', 'md', 'text-sm!')}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                  <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                New offer
              </button>
            )}
            {tab === 'ads' && (
              <button
                onClick={() => setEditingAd(null)}
                className={btn('primary', 'md', 'text-sm!')}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                  <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                New ad
              </button>
            )}
            {tab === 'partners' && (
              <button
                onClick={() => setEditingPartner(null)}
                className={btn('primary', 'md', 'text-sm!')}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                  <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                New partner
              </button>
            )}
            {tab === 'collections' && (
              <button
                onClick={() => setEditingCollection(null)}
                className={btn('primary', 'md', 'text-sm!')}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                  <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                New collection
              </button>
            )}
            {tab === 'valuations' && (
              <button
                onClick={() => setEditingValuation(null)}
                className={btn('primary', 'md', 'text-sm!')}
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                  <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                New valuation
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section tabs: a row from md up; on a phone the current section opens a bottom sheet of all of them */}
      <div className={`px-4 md:px-8 py-3 border-b ${tabBar}`}>
        <div className="max-w-6xl mx-auto hidden md:flex items-center gap-1">
          {SECTION_TABS.map(({ key, label }) => (
            <button key={key} onClick={() => switchTab(key)} className={navTabCls(tab === key)}>
              {label}
              {key === 'pending' && pendingBadge}
            </button>
          ))}
        </div>

        <div className="md:hidden">
          <button
            type="button"
            onClick={() => setSectionsOpen(true)}
            aria-haspopup="dialog"
            className="flex w-full min-h-12 items-center justify-between gap-3 rounded-lg border border-gph-line bg-gph-card px-4 text-sm font-semibold text-gph-ink"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-gph-muted">Section</span>
              <span className="truncate">{SECTION_TABS.find((t) => t.key === tab)?.label}</span>
              {tab !== 'pending' && pendingCounts.total > 0 && pendingBadge}
            </span>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <BottomSheet open={sectionsOpen} onClose={closeSections} label="Admin sections">
            <OptionList
              label="Admin sections"
              className="-mx-4"
              options={SECTION_TABS.map(({ key, label }) => ({ value: key, label, trailing: key === 'pending' ? pendingBadge : undefined }))}
              value={tab}
              onSelect={(key) => { switchTab(key); closeSections(); }}
            />
          </BottomSheet>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 md:px-8 py-8 max-w-6xl mx-auto w-full flex flex-col gap-6">
        {tab === 'offers' && (
          <>
            {/* Create / edit offer editor */}
            {editingOffer !== null && (
              <AdminOfferEditor
                initial={
                  editingOffer.mode === 'transfer' ? { type: 'transfer', offer: editingOffer.offer } :
                  editingOffer.mode === 'spending' ? { type: 'spending', offer: editingOffer.offer } :
                  undefined
                }
                fromPost={reviewing ?? undefined}
                onSave={() => {
                  // Covers the case this editor was opened from a pending
                  // row (Pending review → Edit) — its own list otherwise
                  // wouldn't reflect the edit until Pending review refetches.
                  queryClient.invalidateQueries({ queryKey: ['portalData.admin.listAll'] });
                  setEditingOffer(null);
                  setReviewing(null);
                }}
                onCancel={() => { setEditingOffer(null); setReviewing(null); }}
                isDark={isDark}
              />
            )}

            {/* Offer type filter tabs — isolate spending bonuses from transfer bonuses */}
            <div className="flex items-center gap-1 flex-wrap justify-between">
              <div className="flex items-center gap-1 flex-wrap">
                {OFFER_TYPE_TABS.map((t) => {
                  const count = t.key === 'all'
                    ? filteredTransferBonuses.length + filteredSpendingBonuses.length
                    : t.key === 'transfer'
                      ? filteredTransferBonuses.length
                      : filteredSpendingBonuses.length;
                  return (
                    <button key={t.key} onClick={() => setOfferTypeFilter(t.key)} className={filterTabCls(offerTypeFilter === t.key)}>
                      {t.label}
                      <span className={`ml-1.5 text-[10px] font-mono ${offerTypeFilter === t.key ? '' : muted}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <IssuerFilterSelect value={offerIssuerFilter} onChange={setOfferIssuerFilter} isDark={isDark} />
            </div>

            {/* Offer status filter tabs */}
            <StatusFilterTabs
              value={offerFilter}
              onChange={setOfferFilter}
              filterTabCls={filterTabCls}
              mutedCls={muted}
              counts={statusCounts(
                [
                  ...(offerTypeFilter === 'spending' ? [] : filteredTransferBonuses),
                  ...(offerTypeFilter === 'transfer' ? [] : filteredSpendingBonuses),
                ],
                offerStatus,
              )}
            />

            {loadingOffers ? (
              <div className={`h-64 rounded-xl animate-pulse ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`} />
            ) : (
              <AdminOffersTable
                transferBonuses={offerTypeFilter === 'spending' ? [] : filteredTransferBonuses}
                spendingBonuses={offerTypeFilter === 'transfer' ? [] : filteredSpendingBonuses}
                filter={offerFilter}
                isDark={isDark}
                onEdit={(offer) => {
                  if (offer._type === 'transfer') {
                    setEditingOffer({ mode: 'transfer', offer });
                  } else {
                    setEditingOffer({ mode: 'spending', offer });
                  }
                }}
              />
            )}
          </>
        )}

        {tab === 'ads' && (
          <>
            {editingAd !== undefined && (
              <AdminAdEditor
                ad={editingAd ?? undefined}
                onSave={() => setEditingAd(undefined)}
                onCancel={() => setEditingAd(undefined)}
                isDark={isDark}
              />
            )}

            {/* Ad status filter chips + issuer filter */}
            <div className="flex items-center gap-1 flex-wrap justify-between">
              <StatusFilterTabs
                value={adFilter}
                onChange={setAdFilter}
                filterTabCls={filterTabCls}
                mutedCls={muted}
                counts={statusCounts(adsData.filter((a) => adMatchesIssuer(a, adIssuerFilter)), adStatus)}
              />
              <IssuerFilterSelect value={adIssuerFilter} onChange={setAdIssuerFilter} isDark={isDark} />
            </div>

            {loadingAds ? (
              <div className={`h-64 rounded-xl animate-pulse ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`} />
            ) : (
              <AdminAdsTable
                ads={filteredAds}
                onEdit={(ad) => setEditingAd(ad)}
                isDark={isDark}
              />
            )}
          </>
        )}

        {tab === 'pending' && (
          <>
            {loadingPending || loadingSyncRuns ? (
              <div className={`h-64 rounded-xl animate-pulse ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`} />
            ) : (
              <>
                <PendingReviewTable rows={pendingRows} isDark={isDark} onEditOffer={handleEditPendingOffer} onReviewPublish={handleReviewPublish} />
                <SyncRunsLog runs={syncRuns} isDark={isDark} />
              </>
            )}
          </>
        )}

        {tab === 'partners' && (
          <>
            {editingPartner !== undefined && (
              <AdminTransferPartnerEditor
                initial={editingPartner ?? null}
                onSave={() => setEditingPartner(undefined)}
                onCancel={() => setEditingPartner(undefined)}
                isDark={isDark}
              />
            )}

            {/* Status filter tabs + issuer filter */}
            <div className="flex items-center gap-1 flex-wrap justify-between">
              <StatusFilterTabs
                value={partnerStatusFilter}
                onChange={setPartnerStatusFilter}
                filterTabCls={filterTabCls}
                mutedCls={muted}
                counts={statusCounts(
                  allTransferPartners.filter((p) => partnerFilter === 'all' || p.portal_id === partnerFilter),
                  partnerStatus,
                )}
              />
              <IssuerFilterSelect value={partnerFilter} onChange={setPartnerFilter} isDark={isDark} />
            </div>

            {loadingPartners ? (
              <div className={`h-64 rounded-xl animate-pulse ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`} />
            ) : (
              <AdminTransferPartnersTable
                partners={filteredPartners}
                onEdit={(partner) => setEditingPartner(partner)}
                isDark={isDark}
              />
            )}
          </>
        )}

        {tab === 'collections' && (
          <>
            {editingCollection !== undefined && (
              <AdminHotelCollectionEditor
                initial={editingCollection ?? null}
                onSave={() => setEditingCollection(undefined)}
                onCancel={() => setEditingCollection(undefined)}
                isDark={isDark}
              />
            )}

            {/* Status filter tabs + issuer filter */}
            <div className="flex items-center gap-1 flex-wrap justify-between">
              <StatusFilterTabs
                value={collectionStatusFilter}
                onChange={setCollectionStatusFilter}
                filterTabCls={filterTabCls}
                mutedCls={muted}
                counts={statusCounts(
                  hotelCollections.filter((c) => collectionFilter === 'all' || c.issuer === collectionFilter),
                  collectionStatus,
                )}
              />
              <IssuerFilterSelect value={collectionFilter} onChange={setCollectionFilter} isDark={isDark} />
            </div>

            {loadingCollections ? (
              <div className={`h-64 rounded-xl animate-pulse ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`} />
            ) : (
              <AdminTravelCollectionsTable
                collections={filteredCollections}
                onEdit={(collection) => setEditingCollection(collection)}
                isDark={isDark}
              />
            )}
          </>
        )}

        {tab === 'cards' && <AdminCardsTab dirty={cardsDirty} onDirtyChange={setCardsDirty} />}

        {tab === 'valuations' && (
          <>
            {editingValuation !== undefined && (
              <AdminPointsValuationEditor
                initial={editingValuation ?? null}
                onSave={() => setEditingValuation(undefined)}
                onCancel={() => setEditingValuation(undefined)}
                isDark={isDark}
              />
            )}

            {/* Status filter tabs */}
            <StatusFilterTabs
              value={valuationStatusFilter}
              onChange={setValuationStatusFilter}
              filterTabCls={filterTabCls}
              mutedCls={muted}
              counts={statusCounts(pointsValuations, valuationStatus)}
            />

            {loadingValuations ? (
              <div className={`h-64 rounded-xl animate-pulse ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`} />
            ) : (
              <AdminPointsValuationsTable
                valuations={filteredValuations}
                onEdit={(valuation) => setEditingValuation(valuation)}
                isDark={isDark}
              />
            )}
          </>
        )}
      </div>
      </main>
    </div>
  );
}
