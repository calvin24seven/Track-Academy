/**
 * Sanity content (team, events, fixtures, impact stats).
 *
 * Content is fetched once at build time, so the live site stays fully static.
 * Staff edit in the Studio (studio/ folder, hosted at trackacademy.sanity.studio);
 * publishing triggers a site rebuild through a deploy hook.
 *
 * If Sanity can't be reached the build fails, so a broken page is never published
 * and the live site stays as it was.
 */
import { createClient } from '@sanity/client';
import { createImageUrlBuilder, type SanityImageSource } from '@sanity/image-url';

export const sanityClient = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID || '4ojuby7c',
  dataset: import.meta.env.PUBLIC_SANITY_DATASET || 'production',
  apiVersion: '2026-12-01',
  // Always read fresh published content when building.
  useCdn: false,
  perspective: 'published',
});

const imageBuilder = createImageUrlBuilder(sanityClient);

export const urlFor = (source: SanityImageSource) => imageBuilder.image(source).auto('format');

/** srcset for a cropped image at a fixed aspect ratio (respects the editor's hotspot). */
export function croppedSrcSet(source: SanityImageSource, widths: number[], aspect: number) {
  return widths
    .map((w) => `${urlFor(source).width(w).height(Math.round(w * aspect)).fit('crop').url()} ${w}w`)
    .join(', ');
}

export type TeamCategory = 'team' | 'coach' | 'mentor' | 'tutor' | 'trustee';

export type TeamMember = {
  _id: string;
  name: string;
  role?: string;
  category: TeamCategory;
  photo: SanityImageSource;
};

export async function getTeamMembers(): Promise<TeamMember[]> {
  return sanityClient.fetch(
    `*[_type == "teamMember" && defined(photo.asset)] | order(coalesce(order, 100) asc, name asc){
      _id, name, role, category, photo
    }`,
  );
}
