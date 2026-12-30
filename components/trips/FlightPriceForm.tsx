'use client';

import { useState } from 'react';
import { btn } from '@/components/ui/button';
import { FIELD } from '@/components/ui/field';

/** Edit what was paid for a flight typed in by hand. Empty clears the price. */
export function FlightPriceForm({
  initial, onSave, onCancel,
}: {
  initial?: number;
  onSave: (price: number | undefined) => void;
  onCancel: () => void;
}) {
  const [price, setPrice] = useState(initial ? String(initial) : '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const raw = price.replace(/[$,\s]/g, '');
    if (!raw) { onSave(undefined); return; }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) { setError('Enter a number'); return; }
    onSave(n);
  }

  return (
    <form onSubmit={submit} noValidate data-testid="flight-price-form" className="flex flex-col gap-3 md:flex-row md:items-end">
      <label className="flex flex-col gap-1.5 text-[11px] font-semibold text-gph-muted md:w-56">
        Price you paid
        <input
          autoFocus
          value={price}
          onChange={(e) => { setPrice(e.target.value); setError(null); }}
          inputMode="decimal"
          placeholder="$312"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'flight-price-error' : undefined}
          className={`${FIELD} min-h-11 ${error ? '!border-gph-danger ring-2 ring-gph-danger/20' : ''}`}
        />
        {error && <span id="flight-price-error" data-testid="field-error" className="text-[11px] font-medium text-gph-danger">{error}</span>}
      </label>
      <div className="grid grid-cols-2 md:flex gap-2.5">
        <button type="button" onClick={onCancel} className={btn('secondary', 'md')}>Cancel</button>
        <button type="submit" className={btn('accent', 'md')}>Save price</button>
      </div>
    </form>
  );
}
