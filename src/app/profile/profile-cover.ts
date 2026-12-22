// Use the same fallback in the live profile and its editor. A saved photo
// always takes precedence and removing it restores the stable cover.
const covers = [
  "/assets/landing/hero-course-desktop.avif",
  "/assets/landing/final-green-desktop.avif",
  "/assets/landing/practice-job.avif",
  "/assets/companion/practice-focus-v2.avif",
] as const;

export function profileHeaderImageUrl(headerImageUrl: string | null | undefined, username: string) {
  if (headerImageUrl) return headerImageUrl;
  let index = 0;
  for (const letter of username) index = (index * 31 + letter.charCodeAt(0)) % covers.length;
  return covers[index]!;
}
