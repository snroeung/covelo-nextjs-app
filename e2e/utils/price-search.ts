import { isEnabled } from '../../lib/feature-flags';

// Price search (Duffel/HotelBeds) was removed and its pages are flagged off. Specs that drive
// /search, /hotels or /flights skip while these are false and come back when a source is wired in.
export const SEARCH_ON = isEnabled('ui:search');
export const HOTELS_ON = isEnabled('ui:hotels');
export const FLIGHTS_ON = isEnabled('ui:flights');
