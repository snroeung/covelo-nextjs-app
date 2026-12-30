import { http, HttpResponse } from 'msw';

export const handlers = [
  // Google Places Autocomplete (New) — POST
  http.post('https://places.googleapis.com/v1/places:autocomplete', () => {
    return HttpResponse.json({ suggestions: [] });
  }),
];
