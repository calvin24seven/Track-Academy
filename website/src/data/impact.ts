/**
 * Latest attendee reporting figures, edited by Track Academy staff in Sanity
 * (Studio → Impact stats). Shared by the Homepage, Impact and Support pages.
 */
import { sanityClient } from '../lib/sanity';

type ImpactStats = {
  youngPeopleReached: number;
  demographics: { _key: string; percentage: number; label: string }[];
  annualReport: { year: number; url: string; size: number };
};

const stats = await sanityClient.fetch<ImpactStats | null>(
  `*[_type == "impactStats" && _id == "impactStats"][0]{
    youngPeopleReached,
    demographics[]{ _key, percentage, label },
    annualReport{ year, "url": file.asset->url, "size": file.asset->size }
  }`,
);

if (!stats?.youngPeopleReached || !stats.demographics?.length || !stats.annualReport?.url) {
  throw new Error('Sanity: "Impact stats" is missing or incomplete. Publish it in the Studio before building.');
}

export const latestReportedYoungPeople = stats.youngPeopleReached;

export const latestReportedDemographics = stats.demographics.map(({ percentage, label }) => ({
  number: percentage,
  label,
}));

export const latestAnnualReport = {
  year: stats.annualReport.year,
  href: `${stats.annualReport.url}?dl=track-academy-annual-report-${stats.annualReport.year}.pdf`,
  sizeLabel: `${Math.max(1, Math.round(stats.annualReport.size / 1_000_000))}MB`,
};
