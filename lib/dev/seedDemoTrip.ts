// Dev-only: seeds a demo Paris trip (timed itinerary + booked hotels) into localStorage.
// Called from app/dev/seed-trip/page.tsx. Returns the trip id.
export function seedDemoTrip(): string {
  const TRIP_ID = 'demo-paris-0000-0000-0000-000000000001';
  const now = new Date().toISOString();
  const act = (name: string, address: string, lat: number, lng: number, time: string, duration: string, price = 0) => ({
    id: crypto.randomUUID(), name, address, lat, lng, time, duration, price,
    price_type: 'per_person', added_at: now,
  });
  const days = {
    '2026-12-14': [
      act('Louvre Museum', 'Rue de Rivoli, 75001 Paris', 48.8606, 2.3376, '10:00', '03:00', 22),
      act('Jardin des Tuileries', 'Place de la Concorde, 75001 Paris', 48.8635, 2.3275, '13:30', '01:00'),
      act('Café de Flore', '172 Bd Saint-Germain, 75006 Paris', 48.8541, 2.3326, '15:00', '01:30', 25),
      act('Musée d’Orsay', '1 Rue de la Légion d’Honneur, 75007 Paris', 48.86, 2.3266, '16:45', '02:00', 16),
    ],
    '2026-12-15': [
      act('Eiffel Tower', 'Champ de Mars, 75007 Paris', 48.8584, 2.2945, '09:30', '02:30', 30),
      act('Trocadéro Gardens', 'Place du Trocadéro, 75016 Paris', 48.8616, 2.2893, '12:15', '01:00'),
      act('Arc de Triomphe', 'Place Charles de Gaulle, 75008 Paris', 48.8738, 2.295, '14:00', '01:30', 16),
      act('Champs-Élysées', 'Av. des Champs-Élysées, 75008 Paris', 48.8698, 2.3076, '16:00', '02:00'),
      act('Le Grand Colbert', '2 Rue Vivienne, 75002 Paris', 48.8656, 2.3395, '19:30', '02:00', 60),
    ],
    '2026-12-16': [
      act('Sainte-Chapelle', '10 Bd du Palais, 75001 Paris', 48.8554, 2.345, '09:00', '01:00', 13),
      act('Notre-Dame Cathedral', '6 Parvis Notre-Dame, 75004 Paris', 48.853, 2.3499, '10:30', '01:30'),
      act('Shakespeare and Company', '37 Rue de la Bûcherie, 75005 Paris', 48.8526, 2.3471, '12:30', '01:00'),
      act('Panthéon', 'Place du Panthéon, 75005 Paris', 48.8462, 2.3464, '14:30', '01:30', 13),
      act('Jardin du Luxembourg', '75006 Paris', 48.8462, 2.3372, '16:30', '01:30'),
    ],
    '2026-12-17': [
      act('Sacré-Cœur', '35 Rue du Chevalier de la Barre, 75018 Paris', 48.8867, 2.3431, '09:30', '01:30'),
      act('Montmartre — Place du Tertre', '75018 Paris', 48.8865, 2.3408, '11:15', '01:00'),
      act('Moulin Rouge', '82 Bd de Clichy, 75018 Paris', 48.8841, 2.3322, '13:00', '00:30'),
      act('Opéra Garnier', 'Place de l’Opéra, 75009 Paris', 48.872, 2.3316, '14:30', '01:30', 15),
      act('Galeries Lafayette', '40 Bd Haussmann, 75009 Paris', 48.8738, 2.3319, '16:30', '02:00'),
    ],
    '2026-12-18': [
      act('Marché des Enfants Rouges', '39 Rue de Bretagne, 75003 Paris', 48.8629, 2.3629, '10:00', '01:30', 20),
      act('Place des Vosges', '75004 Paris', 48.8556, 2.3658, '12:00', '01:00'),
      act('Centre Pompidou', 'Place Georges-Pompidou, 75004 Paris', 48.8606, 2.3522, '13:30', '02:00', 18),
      act('Seine River Cruise', 'Port de la Bourdonnais, 75007 Paris', 48.8610, 2.2960, '17:30', '01:00', 18),
    ],
  };
  const trip = {
    id: TRIP_ID, title: '[DEMO] Paris', destination: 'Paris, France',
    destination_lat: 48.8566, destination_lng: 2.3522,
    start_date: '2026-12-14', end_date: '2026-12-18',
    travelers: { adults: 2, children: 0, pets: 0 },
    activities: [], pins: [], itinerary_days: days,
    user_id: localStorage.getItem('covelo_user_id') || crypto.randomUUID(),
    created_at: now,
  };
  localStorage.setItem('covelo_user_id', trip.user_id);
  const trips = JSON.parse(localStorage.getItem('covelo_trips') || '[]').filter((t: { id: string }) => t.id !== TRIP_ID);
  localStorage.setItem('covelo_trips', JSON.stringify([...trips, trip]));

  const hotel = (id: string, name: string, line: string, lat: number, lng: number, checkIn: string, checkOut: string, room: string) => ({
    id: crypto.randomUUID(), trip_id: TRIP_ID, type: 'hotel', item_id: id, title: name, saved_at: now,
    data: { id, accommodation: { id, name, location: {
      address: { line_one: line, city_name: 'Paris', postal_code: '75001', country_code: 'FR' },
      geographic_coordinates: { latitude: lat, longitude: lng } } } },
    booking: { check_in: checkIn, check_out: checkOut, room_type: room },
  });
  const bms = JSON.parse(localStorage.getItem('covelo_bookmarks') || '[]').filter((b: { trip_id: string }) => b.trip_id !== TRIP_ID);
  bms.push(
    hotel('demo-h1', 'Hôtel Le Meurice', '228 Rue de Rivoli', 48.8654, 2.3283, '2026-12-14', '2026-12-16', 'Deluxe King'),
    hotel('demo-h2', 'Hôtel Providence', '90 Rue René Boulanger', 48.8693, 2.3623, '2026-12-16', '2026-12-18', 'Double Room'),
  );
  localStorage.setItem('covelo_bookmarks', JSON.stringify(bms));
  window.dispatchEvent(new Event('covelo:bookmarks'));
  return TRIP_ID;
}
