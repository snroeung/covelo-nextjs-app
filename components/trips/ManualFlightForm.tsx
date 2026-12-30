'use client';

import { useState } from 'react';
import { btn } from '@/components/ui/button';
import { FIELD } from '@/components/ui/field';
import {
  buildManualOffer, manualFlightError, type ManualCabin, type ManualFlightInput, type ManualLeg,
} from '@/lib/flights/manualOffer';

const LABEL = 'flex flex-col gap-1.5 text-[11px] font-semibold text-gph-muted';
const SECTION = 'font-mono text-[10px] font-bold tracking-[0.12em] text-gph-muted';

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
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const priceNum = price.trim() ? Number(price.replace(/[$,\s]/g, '')) : undefined;
    const input: ManualFlightInput = {
      outbound: out,
      inbound: roundTrip ? back : undefined,
      cabin,
      pricePaid: priceNum,
    };
    const problem = manualFlightError(input);
    if (problem) { setError(problem); return; }
    const offer = buildManualOffer(input, `manual:${crypto.randomUUID()}`);
    onSave(offer, `${out.airline.trim()} · ${out.from.toUpperCase()} → ${out.to.toUpperCase()}`);
  }

  const field = (
    leg: LegDraft, set: (l: LegDraft) => void, key: keyof LegDraft, label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className={LABEL}>
      {label}
      <input
        {...props}
        value={leg[key]}
        onChange={(e) => set({ ...leg, [key]: props.maxLength === 3 ? e.target.value.toUpperCase() : e.target.value })}
        className={`${FIELD} min-h-11`}
      />
    </label>
  );

  return (
    <form
      onSubmit={submit}
      data-testid="manual-flight-form"
      className="rounded-xl border border-gph-ink p-4 md:p-6 flex flex-col gap-4 bg-gph-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-bold text-gph-ink">Add a flight</h3>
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
        {field(out, setOut, 'airline', 'Airline', { placeholder: 'United', autoComplete: 'off' })}
        {field(out, setOut, 'flightNumber', 'Flight number', { placeholder: 'UA 1532', autoComplete: 'off' })}
        {field(out, setOut, 'from', 'From', { placeholder: 'PHL', maxLength: 3, autoComplete: 'off' })}
        {field(out, setOut, 'to', 'To', { placeholder: 'SFO', maxLength: 3, autoComplete: 'off' })}
        {field(out, setOut, 'departDate', 'Departs', { type: 'date' })}
        {field(out, setOut, 'departTime', 'Time', { type: 'time', 'aria-label': 'Outbound departure time' })}
        {field(out, setOut, 'arriveDate', 'Arrives', { type: 'date' })}
        {field(out, setOut, 'arriveTime', 'Time', { type: 'time', 'aria-label': 'Outbound arrival time' })}
      </div>

      {roundTrip && (
        <>
          <p className={SECTION}>RETURN</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {field(back, setBack, 'airline', 'Airline', { placeholder: 'United', autoComplete: 'off', 'aria-label': 'Return airline' })}
            {field(back, setBack, 'flightNumber', 'Flight number', { placeholder: 'UA 1871', autoComplete: 'off', 'aria-label': 'Return flight number' })}
            {field(back, setBack, 'departDate', 'Departs', { type: 'date', 'aria-label': 'Return departure date' })}
            {field(back, setBack, 'departTime', 'Time', { type: 'time', 'aria-label': 'Return departure time' })}
            {field(back, setBack, 'arriveDate', 'Arrives', { type: 'date', 'aria-label': 'Return arrival date' })}
            {field(back, setBack, 'arriveTime', 'Time', { type: 'time', 'aria-label': 'Return arrival time' })}
          </div>
        </>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <label className={LABEL}>
          Cabin
          {/* Same box as the text fields beside it */}
          <select value={cabin} onChange={(e) => setCabin(e.target.value as ManualCabin)} className={`${FIELD} min-h-11`}>
            <option value="economy">Economy</option>
            <option value="premium_economy">Premium economy</option>
            <option value="business">Business</option>
            <option value="first">First</option>
          </select>
        </label>
        <label className={LABEL}>
          Price you paid (optional)
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="$312"
            className={`${FIELD} min-h-11`}
          />
        </label>
      </div>

      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}

      <div className="grid grid-cols-2 md:flex md:justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={btn('secondary', 'md')}>Cancel</button>
        <button type="submit" className={btn('accent', 'md')}>Save flight</button>
      </div>
    </form>
  );
}
