// Which sitemap line robots.txt carries: the sitemap index, whenever indexing is allowed (D-173, the owner's brief asks for a
// sitemap). The index itself leaves the match and player sitemaps out while the archive is off (sitemapIndexEntries with
// archiveInBuild(), D-012), so advertising it never points a search engine at an archive page. `archivePages` stays in the options
// for the callers and the tests that pass it.
import { absoluteUrl } from '../urls';

export function robotsSitemapUrl(opts: { allowIndexing: boolean; archivePages: boolean; site: string | URL | undefined }): string | null {
  if (opts.allowIndexing !== true || !opts.site) return null;
  return absoluteUrl('/sitemap-index.xml', opts.site);
}
