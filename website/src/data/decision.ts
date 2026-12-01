/**
 * Brent Council's decision (30 November 2026), our response, and the case we put.
 * Page: /protect-brent-athletics/
 *
 * STAFF: all the wording on that page lives in this file. Change the text between the quote
 * marks and save. Keep the quote marks and commas. See CAMPAIGN-EDITING.md for step-by-step help.
 * The response wording was approved by the CEO and we are taking legal advice: check before changing it.
 */

export const decision = {
  date: '30 November 2026',
  // Big line in the update box.
  headline: 'Brent Council has decided to turn the indoor running track into a bigger gym.',
  keyFacts: [
    'No works on the indoor track before January 2027.',
    'December bookings in the tube will be honoured.',
    'The outdoor track is not affected.',
  ],
  reportPdf: '/pdfs/Brent-Council-decision-report-30-Nov-2026.pdf',
  reportLabel: 'Recordable Officer Decision, 30 November 2026. Public version without the exempt appendices.',
};

/** "Our response to the decision", paragraph by paragraph. */
export const response = {
  paragraphs: [
    'On 30 November 2026 Brent Council decided to go ahead with the gym reconfiguration, which will end athletics use of the indoor running tube. We are incredibly disappointed.',
    'The community spoke loudly, and the Council’s own report shows how loudly. It records 426 emails (265 asking to keep the track), a petition of about 1,800 signatures, about 495 personal statements, and representations from seven local organisations and seven elected representatives. Thank you to everyone who took part.',
    'The report accepts that the sports hall and the new multi-use space are “not like-for-like replacements” for the indoor track. It accepts that the change has adverse impacts on girls, disabled young people, young people from ethnically diverse communities and low-income households, and that there is currently no alternative indoor space confirmed for our Saturday session once works begin.',
    'It also shows that the decision relied on a funding package agreed by Cabinet in June, before the Council invited representations in November, and on the timetable for recovering the Council’s money by 2031. A shared layout that kept the track was never costed or formally appraised, and even a trial was ruled out on timing grounds. The financial case itself is in appendices the public cannot see.',
  ],
  points: [
    'We are reviewing the decision and our options carefully, including with legal advice.',
    'No building works will start in the indoor running tube until January 2027.',
    'Current bookings for the indoor tube will be honoured throughout December.',
  ],
  closing:
    'This is not the end of our work to protect access to athletics in Brent. The loss of the indoor track will be felt deeply, particularly by the nearly 600 young athletes who rely on Track Academy. We will keep championing their needs and press the Council for provision that meets them.',
};

/** "The case we put to the Council" intro. */
export const caseIntro = [
  'This is the case we put to Brent Council before it decided. We are not against investment. We are against being offered only a gym or a track, when a mixed-use space has never been tested.',
  'Track Academy is a Brent youth athletics, education and mentoring charity. We have trained young people on this track for 17 years. Our detailed representation, with every figure sourced, was submitted on 20 November 2026.',
];

/** The four headline numbers in the case. */
export const caseFigures = [
  { number: '589', label: 'young people trained here between 1 January and 20 November 2026' },
  { number: '1,809', label: 'petition signatures, 1,156 from Brent residents' },
  { number: '495', label: 'named testimonials from people who use or rely on the track' },
  { number: '11×', label: 'the space the gym needs is what the scheme takes' },
];

/** We are not against investment. */
export const notAgainstInvestment = [
  'Track Academy supports spending on Willesden Sports Centre, provided it is useful. The spin studio, extra studio space and new equipment elsewhere in the building can go ahead without the track. A modest increase in gym stations would meet the gym’s need. The rest of the money would do more good in the track and in mixed use of the indoor space: marketing, a published timetable, online booking, schools and clubs, and more sessions.',
  'Today the Council’s own athletics page lists no prices, no timetable and no online booking. Lee Valley Athletics Centre runs indoor athletics as a core public offer and sells passes online. Willesden has never been run that way.',
  'Track Academy spends over £300,000 a year on young people in Brent, against hire income to the Council of roughly £15,000. That spending stays in Brent only if the programme can keep operating here. We have partners ready to help, including DG Sports CIC and London Marathon Events (in addition to funding we have received from Go! London) and England Athletics.',
];

/** The option nobody has tested: mixed use. */
export const mixedUseCase = {
  intro:
    'Brent presents a binary choice: a bigger gym, or the track as it is. That is a false choice. The tube has always been a shared space. Classes, bootcamp, boxercise, football skills, gymnastics and children’s parties have used the track area alongside athletics for as long as the centre has run, and the Council’s own webpage says the tube has not run as a dedicated 60 m indoor athletics track since Covid.',
  brentOffers: ['A gym with 62 more stations and no track', 'Or nothing changes', 'No mixed-use design has been put forward or costed'],
  weAsked: [
    'Athletics at peak times, other activity when the track is not in use',
    'A narrower track sharing the tube with a functional training area',
    'A partly moveable training area around the track',
    'Space for women-only sessions and activities for disabled people',
  ],
  closing:
    'Track Academy has said from the start that we will work with any redesign that keeps a usable track. The question is not who uses a 60 m track. It is why a large indoor space is being designed around one activity when it has always hosted many.',
};

/** Who the track is for. */
export const whoItsFor = {
  intro: 'Brent says its programme aims to reach girls, disabled young people and ethnically diverse communities. Those are the young people who train here.',
  figures: [
    { pct: 58, label: 'girls' },
    { pct: 64, label: 'from lower-income households' },
    { pct: 90, label: 'from ethnically diverse communities' },
    { pct: 29, label: 'with a disability or health condition' },
  ],
  note: 'The Council’s own equality assessment says the alternatives it offers are “not like-for-like replacements for indoor athletics provision”. It also says the proposal has adverse impacts on girls, disabled young people and ethnically diverse communities.',
};

/** Six reasons to keep it. `scale: true` shows the to-scale tube drawing under that reason. */
export const sixReasons = [
  {
    title: 'A forecast set against real children',
    body: 'The Council weighs 600 extra gym members, a forecast, against the young people already here. Without the indoor track, many would stop coming. They message their coaches on wet, cold evenings to check whether a session is indoors before they set off.',
  },
  {
    title: 'Nobody has measured how much the track is used',
    body: 'The Council holds no study of the track’s use. The phrase “relatively low usage” appears without figures. The Council’s webpage puts formal indoor athletics bookings at about 6.5 hours a week. Track Academy alone uses the tube 15.5 hours a week. This year around 20 of our sessions moved indoors from the outdoor track because of extreme heat, so it is a summer facility too.',
  },
  {
    title: 'The scheme takes far more space than the gym needs',
    body: 'The operator’s own study says the gym needs 22 more pieces of equipment and 104 m². The scheme converts the whole 1,164 m² tube. On the Council’s figures the gym has 31.8 members per station, against a benchmark of 25 to 30. Reaching 30 with 600 more members needs about 27 more stations. The scheme adds 62.',
    scale: true,
  },
  {
    title: 'A loan, and money that may be counted twice',
    body: 'Council papers describe its £393,752 as “effectively providing a below market rate loan to the operator”, repaid with financing costs of about 6%. The Council says its contribution unlocks about £1 million, but £617,775 of that is existing contract lifecycle money. The business case is redacted, so none of this can be checked.',
  },
  {
    title: 'The harm is already on the record',
    body: 'The equality assessment records ethnicity for only 2.3% of users. Its first formal review is in July 2027, after the track would be gone. Brent held no safeguarding assessment of the alternatives when we asked.',
  },
  {
    title: 'The plans that should justify the decision are not finished',
    body: 'The Built Facilities Strategy is described by the Council as “emerging”. The draft needs assessment, which England Athletics reads as recommending that both tracks are kept, has been withheld. A decision made first and justified later is premature.',
  },
];

/** To-scale drawing of the tube (97 m × 12 m). */
export const spaceComparison = {
  needM2: 104,
  takesM2: 1164,
  tubeLengthM: 97,
  caption:
    'Drawn to scale along the 12 m width of the tube. The 104 m² figure comes from the operator’s own study (Track My Gym simulation, May 2023). The tube measurement is ours.',
};

/** A safe space, and what it saves. */
export const safeSpace = [
  'Our young people come disproportionately from the groups most likely to be excluded from school. National research (IPPR and The Difference, 2024) finds that children eligible for free school meals are nearly five times more likely to be permanently excluded, and children with identified special educational needs about five times more likely. The same research estimates each permanent exclusion costs the state around £170,000 over a lifetime.',
  'Over 17 years, schools have referred young people to us because they were at risk of exclusion. Head teachers, school staff, young people and families have told us our support kept them in education.',
  'In our anonymous survey of young people in April 2026 (52 respondents), 98% said they feel supported by trusted adults, 96% feel close to others at Track Academy and 92% feel they belong in their community. Brent ranks 4th in London for anti-social behaviour and 6th for violence against the person (April 2025 to March 2026). A supervised, structured place with trusted adults is the kind of space the Council says young people want.',
];

/** What we asked the Council to do. */
export const whatWeAsked = [
  { title: 'Keep the indoor track and explore mixed use.', body: 'Invest in the track and in a shared indoor space. Go ahead with the spin studio, extra studio space and new equipment elsewhere in the building.' },
  { title: 'Decide on a full record.', body: 'Wait until the Built Facilities Strategy is adopted and the new Director of Public Health and Leisure is in post (18 January 2027). Publish the withheld needs assessment and any evidence of track use first.' },
  { title: 'If a decision must be taken now, keep the track for a trial.', body: 'At least a full season to March 2027, with marketing, a timetable and online booking, and published usage figures before any works begin that cannot be undone.' },
  { title: 'Work with us.', body: 'Agree a membership or subscription model for Track Academy’s athletes and families that adds income without removing a facility.' },
];

/** What happens next. */
export const nextSteps = [
  { when: 'Until January 2027', what: 'No works in the indoor tube; December bookings honoured' },
  { when: 'Outdoor track', what: 'Not affected by the decision' },
  { when: 'Our next steps', what: 'We are reviewing the decision and our options, and will keep supporters updated' },
];

/** Where the figures come from. */
export const sources = [
  'Brent Council, Proposed improvements at Willesden Sports Centre webpage (updated 12 November 2026): member and station numbers, bookings, equality assessment quotations.',
  'Brent Council Capital Programme Board paper and Cabinet briefing; Cabinet report of 22 June 2026; Freedom of Information responses.',
  'Track My Gym simulation, May 2023 (space the gym needs); our own measurement of the tube (97 m × 12 m).',
  'Track Academy attendance records (Upshot database), timetable, and anonymous survey (April 2026, n=52).',
  'IPPR and The Difference (2024) on school exclusion; Mayor of London, A Future Shot (2023); Brent crime fact sheets, April 2025 to March 2026.',
  'Our financial figures are our own model, because Brent’s business case is withheld. They are set out in full in our representation.',
];
