import { z } from 'zod';

// The creator waitlist form: its choices, limits and checks, shared by the popup
// and server/routers/creators.ts. The ids are also in migration 041's CHECKs.

export const PLATFORMS = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'blog', label: 'Blog' },
  { id: 'other', label: 'Other' },
] as const;
export type PlatformId = (typeof PLATFORMS)[number]['id'];

export const AUDIENCE_SIZES = [
  { id: 'under_5k', label: 'Under 5,000' },
  { id: '5k_25k', label: '5,000 to 25,000' },
  { id: '25k_100k', label: '25,000 to 100,000' },
  { id: 'over_100k', label: 'Over 100,000' },
] as const;
export type AudienceSizeId = (typeof AUDIENCE_SIZES)[number]['id'];

export const MAX_LINKS = 5;
export const MAX_NAME = 100;
export const MAX_LINK = 300;

const ids = <T extends string>(list: readonly { id: T }[]) => list.map((x) => x.id) as [T, ...T[]];

/** A web address with a real host. Only http(s), so a saved link is safe to open later. */
function isProfileLink(value: string): boolean {
  if (!/^https?:\/\/\S+$/i.test(value)) return false;
  try {
    return /[^.]\.[^.]/.test(new URL(value).hostname);
  } catch {
    return false;
  }
}

export const waitlistSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(MAX_NAME, `Keep your name under ${MAX_NAME} characters.`),
  email: z.string().trim().toLowerCase().max(254, 'That email is too long.')
    .pipe(z.email('Enter a full email, like you@example.com.')),
  platforms: z.array(z.enum(ids(PLATFORMS))).min(1, 'Pick at least one.').transform((p) => [...new Set(p)]),
  links: z.array(
    z.string().trim().max(MAX_LINK, 'That link is too long.').refine(isProfileLink, 'Add a link that starts with https://.'),
  ).min(1).max(MAX_LINKS),
  audienceSize: z.enum(ids(AUDIENCE_SIZES)).nullable(),
});
export type WaitlistEntry = z.output<typeof waitlistSchema>;

/** What the form holds while it is being filled in. */
export interface WaitlistDraft {
  name: string;
  email: string;
  platforms: PlatformId[];
  links: string[];
  audienceSize: AudienceSizeId | '';
}

export interface WaitlistErrors {
  name?: string;
  email?: string;
  platforms?: string;
  /** Message per link box, by its position in the form */
  links: Record<number, string>;
}

/** Check a draft. Extra link boxes left empty are dropped; the first one is required. */
export function checkWaitlist(draft: WaitlistDraft): { entry: WaitlistEntry } | { errors: WaitlistErrors } {
  const boxes = draft.links.map((value, box) => ({ value, box })).filter(({ value }) => value.trim());
  const links = boxes.length > 0 ? boxes : [{ value: '', box: 0 }];
  const parsed = waitlistSchema.safeParse({
    ...draft,
    links: links.map((l) => l.value),
    audienceSize: draft.audienceSize || null,
  });
  if (parsed.success) return { entry: parsed.data };

  const errors: WaitlistErrors = { links: {} };
  for (const { path, message } of parsed.error.issues) {
    const [field, index] = path;
    if (field === 'links' && typeof index === 'number') errors.links[links[index].box] ??= message;
    else if (field === 'name' || field === 'email' || field === 'platforms') errors[field] ??= message;
  }
  return { errors };
}
