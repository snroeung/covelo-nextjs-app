'use client';

import { useState } from 'react';
import { isEnabled } from '@/lib/feature-flags';
import { CreatorWaitlistDialog, EMPTY_DRAFT } from './CreatorWaitlistDialog';

/** Opens the creator waitlist popup. The caller styles it; hidden while signups are switched off. */
export function CreatorWaitlistButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false);
  // Kept here so closing the popup by accident doesn't lose what was typed
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  if (!isEnabled('api:creators')) return null;
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={className}>
        Join the creator waitlist
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M2 6h8M6.5 2.5L10 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && <CreatorWaitlistDialog draft={draft} setDraft={setDraft} onClose={() => setOpen(false)} />}
    </>
  );
}
