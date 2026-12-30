'use client';

import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trpc } from '@/lib/trpc-client';
import { useDebounce } from '@/hooks/useDebounce';
import { FIELD } from '@/components/ui/field';

const IATA_IN = /\(([A-Z]{3})\)/;

/** "Philadelphia International Airport (PHL), Philadelphia, United States" → parts for the list. */
export function splitAirportDescription(description: string): { code: string | null; name: string; place: string } {
  const code = description.match(IATA_IN)?.[1] ?? null;
  const [head, ...rest] = description.split(/\),\s*/);
  const name = head.replace(IATA_IN, '').replace(/\s*\([A-Z]{3}$/, '').trim();
  return { code, name, place: rest.join(', ') };
}

/**
 * From/To on the "Add a flight" form: the airport lookup the old search used (the bundled
 * airport list, Google only as a fallback). Picking a row stores its 3-letter code; typing a
 * bare code also works. No Place Details call, since the form only needs the code.
 */
export function AirportField({
  label, code, onChange, error, required = true, inputClassName = '', labelClassName = '',
}: {
  label: string;
  /** The stored value: a 3-letter code once picked, or the raw text while typing. */
  code: string;
  onChange: (code: string) => void;
  error?: string;
  required?: boolean;
  inputClassName?: string;
  labelClassName?: string;
}) {
  const id = useId();
  const listboxId = `${id}-list`;
  const errorId = `${id}-error`;
  const [text, setText] = useState(code);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [sessionToken] = useState(() => crypto.randomUUID());
  const debounced = useDebounce(text, 200);

  const { data } = useQuery({
    queryKey: ['places.autocomplete', debounced, 'airport-field'],
    queryFn: () => trpc.places.autocomplete.query({ input: debounced, sessionToken, types: 'airport' }),
    enabled: open && debounced.trim().length >= 2,
    staleTime: 10 * 60 * 1000,
  });
  const options = useMemo(
    () => (data ?? []).map((s) => ({ ...splitAirportDescription(s.description), id: s.placeId }))
      .filter((o): o is { code: string; name: string; place: string; id: string } => !!o.code),
    [data],
  );
  const showList = open && text.trim().length >= 2 && options.length > 0;

  function type(value: string) {
    setText(value);
    setOpen(true);
    setActive(0);
    const bare = value.trim();
    onChange(/^[a-z]{3}$/i.test(bare) ? bare.toUpperCase() : bare);
  }

  function pick(o: { code: string; name: string }) {
    setText(`${o.code} · ${o.name}`);
    onChange(o.code);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showList) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(options[active]); }
    else if (e.key === 'Escape') setOpen(false);
  }

  return (
    <div className="relative">
      <label htmlFor={id} className={labelClassName}>
        <span>
          {label}
          {required ? <span aria-hidden className="text-gph-danger"> *</span> : <span className="font-normal"> (optional)</span>}
        </span>
      </label>
      <div className="relative mt-1.5">
        <svg aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gph-muted" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
        </svg>
        <input
          id={id}
          name={label}
          type="text"
          role="combobox"
          autoComplete="off"
          placeholder="City or airport"
          aria-expanded={showList}
          aria-controls={showList ? listboxId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={showList ? `${listboxId}-${active}` : undefined}
          aria-required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          value={text}
          onChange={(e) => type(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          className={`${FIELD} min-h-11 pl-9 ${inputClassName}`}
        />
      </div>
      {error && <span id={errorId} data-testid="field-error" className="mt-1.5 block text-[11px] font-medium text-gph-danger">{error}</span>}
      {showList && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${label} airports`}
          className="absolute z-50 mt-1 left-0 w-full md:w-[min(26rem,calc(100vw-3rem))] rounded-lg border border-gph-line bg-gph-card p-1 shadow-lg"
        >
          {options.map((o, i) => (
            <li
              key={o.id}
              id={`${listboxId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center gap-2.5 px-3 min-h-11 py-2 rounded-md cursor-pointer ${i === active ? 'bg-gph-bg' : ''}`}
            >
              <span className="shrink-0 rounded bg-gph-ink text-gph-card font-mono text-xs font-extrabold px-1.5 py-0.5">{o.code}</span>
              <span className="flex flex-col min-w-0">
                <span className="text-[13px] font-semibold text-gph-ink truncate">{o.name}</span>
                {o.place && <span className="text-[11px] text-gph-muted truncate">{o.place}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
