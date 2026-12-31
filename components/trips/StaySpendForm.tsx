'use client';

import { useRef, useState } from 'react';
import { btn } from '@/components/ui/button';
import { FIELD } from '@/components/ui/field';
import { staySpendFieldErrors, type StaySpend } from '@/lib/bookmarks';

const LABEL = 'flex flex-col gap-1.5 text-[11px] font-semibold text-gph-muted';
const INVALID = '!border-gph-danger ring-2 ring-gph-danger/20';
const ERROR_TEXT = 'text-[11px] font-medium text-gph-danger';

function RequiredMark() {
  return <span aria-hidden className="text-gph-danger"> *</span>;
}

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
  // Errors show after the first Save, then clear as each field is fixed.
  const [tried, setTried] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const amountLabel = `${paidWith === 'cash' ? 'Price' : 'Points'} ${basis === 'per_night' ? 'per night' : 'total'}`;

  const spend: StaySpend = {
    nights: Number(nights),
    paidWith,
    basis,
    amount: Number(amount.replace(/[$,\s]/g, '')),
    ...(paidWith === 'points' && program.trim() ? { program: program.trim() } : {}),
  };
  if (!amount.trim()) spend.amount = NaN;
  const errors = tried ? staySpendFieldErrors(spend) : {};
  const errorCount = Object.keys(errors).length;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (Object.keys(staySpendFieldErrors(spend)).length > 0) {
      setTried(true);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    onSave(spend);
  }

  return (
    <form ref={formRef} noValidate onSubmit={submit} data-testid="stay-spend-form" aria-label={`What you spent at ${hotelName}`} className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-[10px] font-bold tracking-[0.12em] text-gph-muted">WHAT YOU SPENT</p>
        <p className="text-[11px] text-gph-muted"><span aria-hidden className="text-gph-danger">*</span> Required</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className={LABEL}>
          <span>Nights<RequiredMark /></span>
          <input
            name="nights"
            required
            aria-required
            aria-invalid={errors.nights ? true : undefined}
            aria-describedby={errors.nights ? 'stay-nights-error' : undefined}
            value={nights}
            onChange={(e) => setNights(e.target.value)}
            inputMode="numeric"
            className={`${FIELD} min-h-11 ${errors.nights ? INVALID : ''}`}
          />
          {errors.nights && <span id="stay-nights-error" data-testid="field-error" className={ERROR_TEXT}>{errors.nights}</span>}
        </label>
        <Toggle label="Paid with" value={paidWith} onChange={setPaidWith} options={[['cash', 'Cash'], ['points', 'Points']] as const} />
        <Toggle label="Amount is" value={basis} onChange={setBasis} options={[['per_night', 'Per night'], ['total', 'Total']] as const} />
        <label className={LABEL}>
          <span>{amountLabel}<RequiredMark /></span>
          <input
            name="amount"
            required
            aria-required
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? 'stay-amount-error' : undefined}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder={paidWith === 'cash' ? '$219' : '30,000'}
            className={`${FIELD} min-h-11 ${errors.amount ? INVALID : ''}`}
          />
          {errors.amount && <span id="stay-amount-error" data-testid="field-error" className={ERROR_TEXT}>{errors.amount}</span>}
        </label>
        {paidWith === 'points' && (
          <label className={LABEL}>
            <span>Program<span className="font-normal"> (optional)</span></span>
            <input value={program} onChange={(e) => setProgram(e.target.value)} placeholder="World of Hyatt" className={`${FIELD} min-h-11`} />
          </label>
        )}
      </div>
      {errorCount > 0 && (
        <p role="alert" className="text-sm font-medium text-gph-danger">
          {errorCount === 1 ? 'Fix the highlighted field to save this stay.' : 'Fix the 2 highlighted fields to save this stay.'}
        </p>
      )}
      <div className="grid grid-cols-2 md:flex md:justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={btn('secondary', 'md')}>Cancel</button>
        <button type="submit" className={btn('accent', 'md')}>Save stay</button>
      </div>
    </form>
  );
}
