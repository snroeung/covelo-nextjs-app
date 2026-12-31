import { describe, expect, it } from 'vitest';
import { hotelBookmarkFromPlace, isPlaceHotel, placeHotelItemId } from '@/lib/bookmarks';
import { stayPhaseForDay } from '@/lib/bookmarks';

const place = { id: 'gp_1', name: 'Harbor Hotel', address: '1 Dock St', lat: 39.95, lng: -75.16, photoUrl: '/api/place-photo?ref=x' };

describe('hotels shortlisted from the trip map', () => {
  it('builds a stay that HotelCard can render, with no price', () => {
    const data = hotelBookmarkFromPlace(place, '2027-03-01', '2027-03-04');
    expect(data.accommodation.name).toBe('Harbor Hotel');
    expect(data.accommodation.location.address.line_one).toBe('1 Dock St');
    expect(data.accommodation.photos).toEqual([{ url: '/api/place-photo?ref=x' }]);
    expect(data.check_in_date).toBe('2027-03-01');
    expect(data.check_out_date).toBe('2027-03-04');
    expect('cheapest_rate_total_amount' in data).toBe(false);
  });

  it('is marked as a map hotel and keyed apart from old search results', () => {
    const data = hotelBookmarkFromPlace({ ...place, photoUrl: null }, '2027-03-01', '2027-03-04');
    expect(isPlaceHotel(data)).toBe(true);
    expect(isPlaceHotel({ accommodation: { id: 'acc_1' } })).toBe(false);
    expect(placeHotelItemId('gp_1')).toBe('place:gp_1');
    expect(data.accommodation.photos).toEqual([]);
  });

  it('still works with booked stay dates', () => {
    expect(stayPhaseForDay('2027-03-02', { check_in: '2027-03-01', check_out: '2027-03-04' })).toBe('staying');
  });
});
