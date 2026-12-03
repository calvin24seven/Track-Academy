import { sanityClient } from '../lib/sanity';

export type ClubFixture = {
  date: string;
  title: string;
  competition: string;
  venue: string;
  ages: string;
  entry: string;
  status: 'selected-squad' | 'self-entry';
};

export type HolidayProgramme = {
  startDate: string;
  endDate: string;
  title: string;
  venue: string;
  ages: string;
  bookingUrl: string;
  bookingLabel: string;
};

export type TrackEvent = {
  startDate: string;
  endDate?: string;
  title: string;
  type: 'open-meet' | 'community' | 'schools';
  venue: string;
  audience: string;
  details: string;
  actionUrl: string;
  actionLabel: string;
};

// This is the public Track Academy calendar. Fixtures and events come from Sanity; holiday
// programmes and links below are still edited here. Completed items hide themselves in the browser.
// Do not add every open meeting here: Power of 10 remains the authoritative live finder.
export const calendarLinks = {
  powerOf10: 'https://www.thepowerof10.info/fixtures/fixtureslookup.aspx',
  spond: 'https://spond.com/invite/DGRNR',
  competingMembership: 'mailto:admin@trackacademy.co.uk?subject=Competing%20club%20membership%20enquiry',
};

export const calendarLastReviewed = '2026-07-24';

// Club fixtures and public events are edited by staff in Sanity (Studio → Fixtures / Events).
// Past items are hidden automatically in the visitor's browser.
const sanityCalendar = await sanityClient.fetch<{
  fixtures: ClubFixture[];
  events: TrackEvent[];
  lastUpdated: string | null;
}>(`{
  "fixtures": *[_type == "fixture" && defined(date)] | order(date asc){
    date, title, competition, venue, ages, entry, status
  },
  "events": *[_type == "event" && defined(startDate)] | order(startDate asc){
    startDate, endDate, title, type, venue, audience, details, actionUrl, actionLabel
  },
  "lastUpdated": *[_type in ["fixture", "event"]] | order(_updatedAt desc)[0]._updatedAt
}`);

export const clubFixtures: ClubFixture[] = sanityCalendar.fixtures;

/** When staff last changed an event or fixture in Sanity (YYYY-MM-DD). */
export const sanityCalendarLastUpdated = sanityCalendar.lastUpdated?.slice(0, 10) ?? calendarLastReviewed;

// Add confirmed school-holiday offers here only once the registration route, dates,
// venue and age range are approved. An empty calendar is intentional and truthful.
export const holidayProgrammes: HolidayProgramme[] = [];

// Only confirmed public events belong in Sanity. Completed events are automatically
// hidden in the browser, so the page never presents last season's dates as current.
export const trackEvents: TrackEvent[] = sanityCalendar.events;
