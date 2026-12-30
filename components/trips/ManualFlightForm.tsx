'use client';

import { useRef, useState } from 'react';
import { btn } from '@/components/ui/button';
import { FIELD } from '@/components/ui/field';
import { AirportField } from '@/components/trips/AirportField';
import {
  buildManualOffer, manualFlightFieldErrors, type ManualCabin, type ManualFieldKey, type ManualFlightInput, type ManualLeg,
} from '@/lib/flights/manualOffer';

const LABEL = 'flex flex-col gap-1.5 text-[11px] font-semibold text-gph-muted';
const SECTION = 'font-mono text-[10px] font-bold tracking-[0.12em] text-gph-muted';
/** A field with a problem: red border and ring, so it stands out among the others. */
const INVALID = '!border-red-600 ring-2 ring-red-600/15';
const ERROR_TEXT = 'text-[11px] font-medium text-red-700';

function RequiredMark() {
  return <span aria-hidden className="text-red-700"> *</span>;
}

type LegDraft = ManualLeg;

const emptyLeg = (date: string): LegDraft => ({
  airline: '', flightNumber: '', from: '', to: '', departDate: date, departTime: '', arriveDate: date, arriveTime: '',
});

/** "Add a flight" form: the traveller types the flight in, and it saves in the search-result shape. */
export function ManualFlightForm({
  startDate, endDate, onSave, onCancel,
}: {
  startDate: string;
  endDate: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSave: (offer: any, title: string) => void;
  onCancel: () => void;
}) {
  const [roundTrip, setRoundTrip] = useState(true);
  const [out, setOut] = useState<LegDraft>(() => emptyLeg(startDate));
  const [back, setBack] = useState<LegDraft>(() => emptyLeg(endDate));
  const [cabin, setCabin] = useState<ManualCabin>('economy');
  const [price, setPrice] = useState('');
  // Errors show only after the first Save, then update as fields are fixed.
  const [tried, setTried] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const input: ManualFlightInput = {
    outbound: out,
    inbound: roundTrip ? back : undefined,
    cabin,
    pricePaid: price.trim() ? Number(price.replace(/[$,\s]/g, '')) : undefined,
  };
  const errors = tried ? manualFlightFieldErrors(input) : {};
  const errorCount = Object.keys(errors).length;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = manualFlightFieldErrors(input);
    if (Object.keys(found).length > 0) {
      setTried(true);
      // Move to the first field that needs attention.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const offer = buildManualOffer(input, `manual:${crypto.randomUUID()}`);
    onSave(offer, `${out.airline.trim()} · ${out.from.toUpperCase()} → ${out.to.toUpperCase()}`);
  }

  const field = (
    prefix: 'outbound' | 'inbound', leg: LegDraft, set: (l: LegDraft) => void, key: keyof LegDraft, label: string,
    { required = true, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { required?: boolean } = {},
  ) => {
    const name = `${prefix}.${key}` as ManualFieldKey;
    const err = errors[name];
    const errId = `${prefix}-${key}-error`;
    return (
      <label className={LABEL}>
        <span>
          {label}
          {required ? <RequiredMark /> : <span className="font-normal"> (optional)</span>}
        </span>
        <input
          {...props}
          name={name}
          required={required}
          aria-required={required}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? errId : undefined}
          value={leg[key]}
          onChange={(e) => set({ ...leg, [key]: props.maxLength === 3 ? e.target.value.toUpperCase() : e.target.value })}
          className={`${FIELD} min-h-11 ${err ? INVALID : ''}`}
        />
        {err && <span id={errId} data-testid="field-error" className={ERROR_TEXT}>{err}</span>}
      </label>
    );
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      data-testid="manual-flight-form"
      className="rounded-xl border border-gph-ink p-4 md:p-6 flex flex-col gap-4 bg-gph-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-gph-ink">Add a flight</h3>
          <p className="text-[11px] text-gph-muted mt-0.5"><span aria-hidden className="text-red-700">*</span> Required</p>
        </div>
        <div role="group" aria-label="Trip type" className="grid grid-cols-2 p-0.5 rounded-lg bg-gph-bg">
          {([['One way', false], ['Round trip', true]] as const).map(([label, value]) => (
            <button
              key={label}
              type="button"
              aria-pressed={roundTrip === value}
              onClick={() => setRoundTrip(value)}
              className={`min-h-11 px-4 rounded-md text-xs font-semibold ${roundTrip === value ? 'bg-gph-card text-gph-ink shadow-sm' : 'text-gph-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className={SECTION}>OUTBOUND</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {field('outbound', out, setOut, 'airline', 'Airline', { placeholder: 'United', autoComplete: 'off' })}
        {field('outbound', out, setOut, 'flightNumber', 'Flight number', { placeholder: 'UA 1532', autoComplete: 'off', required: false })}
        <AirportField
          label="From"
          code={out.from}
          onChange={(from) => setOut({ ...out, from })}
          error={errors['outbound.from']}
          labelClassName="text-[11px] font-semibold text-gph-muted"
          inputClassName={errors['outbound.from'] ? INVALID : ''}
        />
        <AirportField
          label="To"
          code={out.to}
          onChange={(to) => setOut({ ...out, to })}
          error={errors['outbound.to']}
          labelClassName="text-[11px] font-semibold text-gph-muted"
          inputClassName={errors['outbound.to'] ? INVALID : ''}
        />
        {field('outbound', out, setOut, 'departDate', 'Departs', { type: 'date' })}
        {field('outbound', out, setOut, 'departTime', 'Time', { type: 'time', 'aria-label': 'Outbound departure time' })}
        {field('outbound', out, setOut, 'arriveDate', 'Arrives', { type: 'date' })}
        {field('outbound', out, setOut, 'arriveTime', 'Time', { type: 'time', 'aria-label': 'Outbound arrival time' })}
      </div>

      {roundTrip && (
        <>
          <p className={SECTION}>RETURN</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {field('inbound', back, setBack, 'airline', 'Airline', { placeholder: 'United', autoComplete: 'off', 'aria-label': 'Return airline' })}
            {field('inbound', back, setBack, 'flightNumber', 'Flight number', { placeholder: 'UA 1871', autoComplete: 'off', 'aria-label': 'Return flight number', required: false })}
            {field('inbound', back, setBack, 'departDate', 'Departs', { type: 'date', 'aria-label': 'Return departure date' })}
            {field('inbound', back, setBack, 'departTime', 'Time', { type: 'time', 'aria-label': 'Return departure time' })}
            {field('inbound', back, setBack, 'arriveDate', 'Arrives', { type: 'date', 'aria-label': 'Return arrival date' })}
            {field('inbound', back, setBack, 'arriveTime', 'Time', { type: 'time', 'aria-label': 'Return arrival time' })}
          </div>
        </>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <label className={LABEL}>
          <span>Cabin<RequiredMark /></span>
          {/* Same box as the text fields beside it */}
          <select value={cabin} onChange={(e) => setCabin(e.target.value as ManualCabin)} className={`${FIELD} min-h-11`}>
            <option value="economy">Economy</option>
            <option value="premium_economy">Premium economy</option>
            <option value="business">Business</option>
            <option value="first">First</option>
          </select>
        </label>
        <label className={LABEL}>
          <span>Price you paid<span className="font-normal"> (optional)</span></span>
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="$312"
            aria-invalid={errors.price ? true : undefined}
            aria-describedby={errors.price ? 'price-error' : undefined}
            className={`${FIELD} min-h-11 ${errors.price ? INVALID : ''}`}
          />
          {errors.price && <span id="price-error" data-testid="field-error" className={ERROR_TEXT}>{errors.price}</span>}
        </label>
      </div>

      {errorCount > 0 && (
        <p role="alert" data-testid="manual-flight-error" className="text-sm font-medium text-red-700">
          {errorCount === 1 ? 'Fix the highlighted field to save this flight.' : `Fix the ${errorCount} highlighted fields to save this flight.`}
        </p>
      )}

      <div className="grid grid-cols-2 md:flex md:justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={btn('secondary', 'md')}>Cancel</button>
        <button type="submit" className={btn('accent', 'md')}>Save flight</button>
      </div>
    </form>
  );
}
