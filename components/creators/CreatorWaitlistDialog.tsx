'use client';

import { useId, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '@/components/board/shared/Dialog';
import { btn } from '@/components/ui/button';
import { FIELD, LABEL } from '@/components/ui/field';
import { describeError } from '@/lib/board/errors';
import {
  AUDIENCE_SIZES, MAX_LINKS, PLATFORMS, checkWaitlist,
  type AudienceSizeId, type PlatformId, type WaitlistDraft, type WaitlistErrors,
} from '@/lib/creators/waitlist';
import { trpc } from '@/lib/trpc-client';

export const EMPTY_DRAFT: WaitlistDraft = { name: '', email: '', platforms: [], links: [''], audienceSize: '' };
/** Give up waiting after this long. Trying again is safe: a repeat email changes nothing. */
const SEND_TIMEOUT_MS = 15_000;
const INPUT = `${FIELD} min-h-11`;
const BAD = 'border-gph-danger!';

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return <p id={id} className="mt-1.5 text-xs font-semibold leading-snug text-gph-danger">{children}</p>;
}

/** Name, email, where they post and profile links, then a confirmation. Centered on desktop, a bottom sheet on phones. */
export function CreatorWaitlistDialog({ draft, setDraft, onClose }: {
  draft: WaitlistDraft;
  setDraft: Dispatch<SetStateAction<WaitlistDraft>>;
  onClose: () => void;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Nothing is marked wrong before the first try; after it, each fix clears its message at once
  const checked = checkWaitlist(draft);
  const errors: WaitlistErrors = tried && 'errors' in checked ? checked.errors : { links: {} };

  // Typing waits while a save is under way: it would be missing from what was sent
  const set = (patch: Partial<WaitlistDraft>) => { if (!sending) setDraft((d) => ({ ...d, ...patch })); };
  const togglePlatform = (p: PlatformId) =>
    set({ platforms: draft.platforms.includes(p) ? draft.platforms.filter((x) => x !== p) : [...draft.platforms, p] });

  /** Link boxes come and go; wait for the render, then focus one of them. */
  const focusLink = (index: number) => {
    if (!sending) requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[data-link="${index}"]`)?.focus());
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    setTried(true);
    setFailure(null);
    if ('errors' in checked) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSending(true);
    const signal = AbortSignal.timeout(SEND_TIMEOUT_MS);
    try {
      await trpc.creators.joinWaitlist.mutate(checked.entry, { signal });
      setSentTo(checked.entry.email);
      setDraft(EMPTY_DRAFT);
    } catch (err) {
      setFailure(signal.aborted ? 'This is taking too long. Your signup may have gone through. Try again to be sure.' : describeError(err).message);
    } finally {
      setSending(false);
    }
  }

  // Stay open until the save answers, so nobody is left guessing whether it worked
  const close = () => { if (!sending) onClose(); };

  return (
    <Dialog label="Join the creator waitlist" onClose={close} sheetOnPhone>
      <DialogHeader kicker="CREATOR PROGRAM" title="Join the creator waitlist" onClose={close} />
      {sentTo ? (
        <>
          <DialogBody className="flex flex-col items-center gap-2.5 py-9! text-center">
            <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-gph-ok-soft text-gph-ok">
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <div id={`${id}-sent`}>
              <h3 className="mt-1 text-2xl font-extrabold leading-tight tracking-[-0.03em] text-gph-ink">You&apos;re on the waitlist</h3>
              <p className="mx-auto mt-2.5 max-w-[360px] text-sm leading-[1.55] text-gph-muted">
                We&apos;ll email <strong className="break-all text-gph-ink">{sentTo}</strong> when creator spots open. There&apos;s nothing else to do for now.
              </p>
            </div>
          </DialogBody>
          <DialogFooter>
            {/* The focused submit button just went away; keep focus inside the popup, and have the confirmation read out with it */}
            <button type="button" autoFocus aria-describedby={`${id}-sent`} onClick={onClose} className={btn('primary')}>Done</button>
          </DialogFooter>
        </>
      ) : (
        <form ref={form} noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              <div>
                <label htmlFor={`${id}-name`} className={LABEL}>NAME</label>
                <input
                  id={`${id}-name`} type="text" autoComplete="name" placeholder="Your name" required
                  value={draft.name} onChange={(e) => set({ name: e.target.value })}
                  aria-invalid={!!errors.name} aria-describedby={errors.name && `${id}-name-err`}
                  className={`${INPUT} ${errors.name ? BAD : ''}`}
                />
                <FieldError id={`${id}-name-err`}>{errors.name}</FieldError>
              </div>
              <div>
                <label htmlFor={`${id}-email`} className={LABEL}>EMAIL</label>
                <input
                  id={`${id}-email`} type="email" autoComplete="email" placeholder="you@example.com" required
                  value={draft.email} onChange={(e) => set({ email: e.target.value })}
                  aria-invalid={!!errors.email} aria-describedby={errors.email && `${id}-email-err`}
                  className={`${INPUT} ${errors.email ? BAD : ''}`}
                />
                <FieldError id={`${id}-email-err`}>{errors.email}</FieldError>
              </div>
            </div>

            <fieldset className="min-w-0">
              <legend className={LABEL}>WHERE DO YOU POST? PICK ALL THAT APPLY</legend>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map((p) => (
                  <label
                    key={p.id}
                    className="relative inline-flex min-h-11 cursor-pointer items-center rounded-full border border-gph-line bg-gph-card px-3.5 text-[13px] font-semibold text-gph-ink has-checked:border-gph-ink has-checked:bg-gph-ink has-checked:text-gph-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gph-ink"
                  >
                    <input
                      type="checkbox" checked={draft.platforms.includes(p.id)} onChange={() => togglePlatform(p.id)}
                      aria-invalid={!!errors.platforms} aria-describedby={errors.platforms && `${id}-platforms-err`}
                      className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
                    />
                    {p.label}
                  </label>
                ))}
              </div>
              <FieldError id={`${id}-platforms-err`}>{errors.platforms}</FieldError>
            </fieldset>

            <fieldset className="min-w-0">
              <legend className={LABEL}>LINKS TO YOUR PROFILES</legend>
              <div className="flex flex-col gap-2">
                {draft.links.map((value, i) => (
                  <div key={i}>
                    <div className="flex gap-2">
                      <input
                        type="url" inputMode="url" data-link={i} aria-label={`Profile link ${i + 1}`} placeholder="https://"
                        value={value} onChange={(e) => set({ links: draft.links.map((l, x) => (x === i ? e.target.value : l)) })}
                        aria-invalid={!!errors.links[i]} aria-describedby={errors.links[i] && `${id}-link-${i}-err`}
                        className={`${INPUT} min-w-0 flex-1 ${errors.links[i] ? BAD : ''}`}
                      />
                      {draft.links.length > 1 && (
                        <button
                          type="button" aria-label={`Remove link ${i + 1}`} className={btn('secondary', 'icon', 'shrink-0')}
                          onClick={() => { set({ links: draft.links.filter((_, x) => x !== i) }); focusLink(Math.max(i - 1, 0)); }}
                        >
                          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                        </button>
                      )}
                    </div>
                    <FieldError id={`${id}-link-${i}-err`}>{errors.links[i]}</FieldError>
                  </div>
                ))}
              </div>
              {draft.links.length < MAX_LINKS && (
                <button
                  type="button" className={btn('link', 'md', 'px-0.5!')}
                  onClick={() => { set({ links: [...draft.links, ''] }); focusLink(draft.links.length); }}
                >
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                  Add another link
                </button>
              )}
            </fieldset>

            <div>
              <label htmlFor={`${id}-size`} className={LABEL}>AUDIENCE SIZE (OPTIONAL)</label>
              <select
                id={`${id}-size`} value={draft.audienceSize} className={INPUT}
                onChange={(e) => set({ audienceSize: e.target.value as AudienceSizeId | '' })}
              >
                <option value="">Choose a range</option>
                {AUDIENCE_SIZES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
            <p className="text-xs leading-normal text-gph-muted">We&apos;ll only use this to contact you about the creator program.</p>
          </DialogBody>
          <DialogFooter>
            {failure && <p role="alert" className="w-full text-[13px] font-semibold leading-snug text-gph-danger">{failure}</p>}
            <button type="button" aria-disabled={sending} onClick={close} className={btn('secondary')}>Cancel</button>
            <button type="submit" aria-disabled={sending} className={btn('primary')}>{sending ? 'Joining…' : 'Join waitlist'}</button>
          </DialogFooter>
        </form>
      )}
    </Dialog>
  );
}
