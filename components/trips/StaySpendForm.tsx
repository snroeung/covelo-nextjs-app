'use client';

import { useState } from 'react';
import { btn } from '@/components/ui/button';
import { FIELD } from '@/components/ui/field';
import { staySpendError, type StaySpend } from '@/lib/bookmarks';

const LABEL = 'flex flex-col gap-1.5 text-[11px] font-semibold text-gph-muted';

function Toggle<T extends string>({
  label, value, options, onChange,
}: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className={LABEL}>
      {label}
      <div role="group" aria-label={label} className="grid grid-cols-2 p-0.5 rounded-lg bg-gph-bg min-h-11">
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={`min-h-10 px-3 rounded-md text-xs font-semibold ${value === v ? 'bg-gph-card text-gph-ink shadow-sm' : 'text-gph-muted'}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** "What you spent" on a saved stay: nights, cash or points, per night or total. Buttons match the flight form. */
export function StaySpendForm({
  hotelName, initial, defaultNights, onSave, onCancel,
}: {
  hotelName: string;
  initial?: StaySpend;
  defaultNights: number;
  onSave: (spend: StaySpend) => void;
  onCancel: () => void;
}) {
  const [nights, setNights] = useState(String(initial?.nights ?? Math.max(1, defaultNights)));
  const [paidWith, setPaidWith] = useState<StaySpend['paidWith']>(initial?.paidWith ?? 'cash');
  const [basis, setBasis] = useState<StaySpend['basis']>(initial?.basis ?? 'per_night');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [program, setProgram] = useState(initial?.program ?? '');
  const [error, setError] = useState<string | null>(null);

  const amountLabel = `${paidWith === 'cash' ? 'Price' : 'Points'} ${basis === 'per_night' ? 'per night' : 'total'}`;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const spend: StaySpend = {
      nights: Number(nights),
      paidWith,
      basis,
      amount: Number(amount.replace(/[$,\s]/g, '')),
      ...(paidWith === 'points' && program.trim() ? { program: program.trim() } : {}),
    };
    const problem = staySpendError(spend);
    if (problem) { setError(problem); return; }
    onSave(spend);
  }

  return (
    <form onSubmit={submit} data-testid="stay-spend-form" aria-label={`What you spent at ${hotelName}`} className="flex flex-col gap-3.5">
      <p className="font-mono text-[10px] font-bold tracking-[0.12em] text-gph-muted">WHAT YOU SPENT</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className={LABEL}>
          Nights
          <input value={nights} onChange={(e) => setNights(e.target.value)} inputMode="numeric" className={`${FIELD} min-h-11`} />
        </label>
        <Toggle label="Paid with" value={paidWith} onChange={setPaidWith} options={[['cash', 'Cash'], ['points', 'Points']] as const} />
        <Toggle label="Amount is" value={basis} onChange={setBasis} options={[['per_night', 'Per night'], ['total', 'Total']] as const} />
        <label className={LABEL}>
          {amountLabel}
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder={paidWith === 'cash' ? '$219' : '30,000'}
            className={`${FIELD} min-h-11`}
          />
        </label>
        {paidWith === 'points' && (
          <label className={LABEL}>
            Program (optional)
            <input value={program} onChange={(e) => setProgram(e.target.value)} placeholder="World of Hyatt" className={`${FIELD} min-h-11`} />
          </label>
        )}
      </div>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <div className="grid grid-cols-2 md:flex md:justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={btn('secondary', 'md')}>Cancel</button>
        <button type="submit" className={btn('accent', 'md')}>Save stay</button>
      </div>
    </form>
  );
}
