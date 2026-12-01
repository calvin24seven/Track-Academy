/**
 * Our representation to Brent Council — the public headlines.
 * Page: /protect-brent-athletics/our-representation/
 *
 * STAFF: all the wording on that page lives in this file. Change the text between the quote
 * marks and save. Keep the quote marks and commas. See CAMPAIGN-EDITING.md for step-by-step help.
 */

export const representation = {
  slug: '/protect-brent-athletics/our-representation',
  submittedOn: '20 November 2026',
  // The full representation as submitted (file lives in public/pdfs).
  pdf: '/pdfs/Track-Academy-representation-20-Nov-2026.pdf',
  // Shown in the status line at the top of the page and in the site banner.
  decisionLine: 'Brent Council decided on 30 November to go ahead with the gym.',
  headline: 'Keep Brent’s only indoor athletics track.',
  lead:
    'On 20 November Track Academy formally objected to Brent Council’s plan to turn the indoor track at Willesden Sports Centre into more gym space. We are not against investment. We are asking Brent to invest in what is useful: the track.',
};

/** The big numbers under the hero. */
export const headlineFigures = [
  { number: '1,809', label: 'petition signatures, 1,156 of them from Brent residents' },
  { number: '495', label: 'named testimonials from families, athletes, schools and clubs' },
  { number: '589', label: 'young people trained with us here between 1 January and 20 November' },
  { number: '11×', label: 'the space the gym needs, by the operator’s own study' },
];

/** "Investment, if it is useful" — short intro paragraphs. */
export const position = [
  'Brent plans to spend £1.4 million converting the borough’s only indoor athletics track into more treadmills and rowing machines. On Brent’s own research, the gym doesn’t need that extra capacity.',
  'Indoor and outdoor track side by side is a unique feature in Brent. Marketed and bookable, it can draw athletes, schools and clubs from across Brent and the surrounding boroughs. A mixed-use alternative has never been tested.',
];

/** The six headline points from the representation. */
export const keyPoints = [
  {
    title: 'A forecast is being weighed against a fact',
    body: 'Brent sets a projected 600 extra gym members against about 589 young people already training here this year. The 600 is a forecast. The 589 are already here.',
  },
  {
    title: 'There is no evidence the track is under-used',
    body: 'Brent holds no study of how the track is used. The operator has said it has no reliable occupancy data. Brent’s webpage counts about 6.5 hours of formal bookings a week; Track Academy alone uses the track 15.5 hours a week.',
  },
  {
    title: 'The scheme takes more than ten times the space the gym needs',
    body: 'The operator’s own study says the gym needs 22 more items and 104 m². The scheme converts the whole 1,164 m² running track and adds 62 stations, when about 27 would do. Brent already has a borough-wide surplus of 218 gym stations.',
  },
  {
    title: 'It is a loan, not an investment',
    body: 'Brent’s own paper calls its £393,752 “effectively a below market rate loan to the operator”. Part of the £1.4 million headline is maintenance money that already exists, and the business case is redacted, so the figures can’t be checked.',
  },
  {
    title: 'Brent’s own equality assessment admits the harm',
    body: 'In Brent’s words, the alternatives are “not like-for-like replacements”. The assessment records adverse impacts on girls, disabled young people and ethnically diverse communities. Saturday sessions have no solution, and the first review is July 2027, after the track would be gone.',
  },
  {
    title: 'The decision comes before the strategy behind it',
    body: 'Brent’s Built Facilities Strategy is not adopted and its draft needs assessment is withheld. England Athletics reads that assessment as recommending both tracks are kept. Deciding now is premature.',
  },
];

/** What we have asked Brent to do — our concessions and offers. */
export const ourAsks = [
  {
    title: 'Keep the track, and invest in it',
    body: 'Keep it for athletics and mixed use, with marketing, a published timetable, online booking, schools and clubs. The spin studio, extra studio space and new equipment can go ahead elsewhere in the building.',
  },
  {
    title: 'Decide on a full record',
    body: 'Wait until the Built Facilities Strategy is adopted and the new Director of Public Health & Leisure is in post in January 2027. Publish the withheld needs assessment and the evidence of track use first.',
  },
  {
    title: 'If a decision must be taken now, trial it first',
    body: 'Keep the track for a full season to at least March 2027, properly marketed and bookable, and publish the usage figures before any works begin. Confirm the track stays until a funded, year-round, like-for-like alternative is agreed with Track Academy and Queen’s Park Harriers.',
  },
  {
    title: 'Work with us',
    body: 'Make Track Academy’s athletes and families 1Life members, or agree a subscription. That adds 500 or more members straight away, and income, without removing a facility. We will work with any redesign that keeps a usable track.',
  },
];

/** Who the track serves (Track Academy figures). */
export const whoItServes = [
  { number: '58%', label: 'girls' },
  { number: '64%', label: 'from lower-income households' },
  { number: '90%', label: 'from ethnically diverse communities' },
  { number: '29%', label: 'with a disability or health condition' },
];

export const mixedUse = [
  'The track area has always been shared: classes, bootcamp, boxercise, football skills, gymnastics and children’s parties all use it alongside athletics.',
  'We are open to athletics at peak times and other activity when the track is free, a narrower track sharing the space, or a partly moveable training area, with room for women-only and disability sessions.',
  'Partners including London Marathon Events, England Athletics, Go! London and DG Sports CIC are ready to help bring more people onto the track.',
];

export const closing =
  'We would welcome the chance to discuss these asks with the council, and remain ready to work on a mixed-use plan that invests in what is useful: the track.';
