'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { DISCOVER_SECTIONS, discoverSection, type DiscoverSection } from '@/lib/discover/sections';

function Chevron({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" className={open ? 'rotate-180' : ''}>
      <path d="M3 4.5l3 3 3-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Close on an outside press, on Escape, and on navigation. */
function useMenu() {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);

  function close() { setOpen(false); setPinned(false); }

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      close();
      if (ref.current?.contains(document.activeElement)) toggleRef.current?.focus();
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Adjusted during render (React's documented alternative to an effect for this)
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    close();
  }

  return { ref, toggleRef, open, setOpen, pinned, setPinned, close, current: discoverSection(pathname) };
}

function MenuItem({ section, active, onClick }: { section: DiscoverSection; active: boolean; onClick: () => void }) {
  return (
    <Link
      href={section.href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-11 flex-col justify-center rounded-lg px-3.5 py-2.5 transition-colors hover:bg-gph-linesoft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gph-ink ${active ? 'bg-gph-linesoft' : ''}`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold tracking-tight text-gph-ink">{section.label}</span>
        {active && (
          <svg aria-hidden="true" className="h-3 w-3 text-gph-ink" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 6.5l2.5 2.5 4.5-4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {section.description && <span className="mt-0.5 font-mono text-[10.5px] tracking-wide text-gph-muted">{section.description}</span>}
    </Link>
  );
}

/** Desktop nav item: the word goes to Discover, hovering (or the chevron) opens Offers / The board / Cards. */
export function DiscoverNavItem() {
  const { ref, toggleRef, open, setOpen, pinned, setPinned, close, current } = useMenu();
  const lit = !!current || open;

  return (
    <div
      ref={ref}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => { if (!pinned) setOpen(false); }}
    >
      <div className={`flex items-center rounded-lg transition-colors ${lit ? 'bg-cv-green-800 text-white' : 'text-gph-muted hover:text-gph-accent-green'}`}>
        <Link
          href="/discover"
          onClick={close}
          className="flex items-center gap-1.5 rounded-lg py-1.5 pl-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gph-ink"
        >
          Discover
          {current && (
            <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-cv-green-800">
              {current.badge}
            </span>
          )}
        </Link>
        {/* 44×44 target inside a shorter pill: the negative margins keep the bar's height */}
        <button
          ref={toggleRef}
          type="button"
          aria-label="Discover menu"
          aria-expanded={open}
          onClick={() => { if (pinned) close(); else { setPinned(true); setOpen(true); } }}
          className="-my-2 -ml-1 grid h-11 w-11 place-items-center rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-6 focus-visible:outline-current"
        >
          <Chevron open={open} />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 top-full z-50 w-[250px] pt-1.5">
          <div className="flex flex-col gap-1 overflow-hidden rounded-xl border border-gph-line bg-gph-card p-1.5 shadow-lg">
            {DISCOVER_SECTIONS.filter((s) => s.enabled && s.key !== 'home').map((s) => (
              <MenuItem key={s.key} section={s} active={s.key === current?.key} onClick={close} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Phone top bar, Discover pages only: a button naming the current section that opens the rest. */
export function DiscoverMobileMenu() {
  const { ref, toggleRef, open, setOpen, close, current } = useMenu();
  if (!current) return null;

  return (
    <div ref={ref} className="relative md:hidden">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 items-center gap-1.5 rounded-lg border border-gph-line bg-gph-card px-3 text-[13.5px] font-bold text-gph-ink focus-visible:outline-2 focus-visible:outline-gph-ink"
      >
        {current.current}
        <span className="sr-only">menu</span>
        <Chevron open={open} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 w-[260px] pt-1.5">
          <div className="flex flex-col gap-1 overflow-hidden rounded-xl border border-gph-line bg-gph-card p-1.5 shadow-lg">
            {DISCOVER_SECTIONS.filter((s) => s.enabled).map((s) => (
              <MenuItem key={s.key} section={s} active={s.key === current.key} onClick={close} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
