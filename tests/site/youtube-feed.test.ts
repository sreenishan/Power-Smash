// The latest-uploads fallback of the video gallery (D-173): parsing YouTube's public feed and the label read from a title.
// Fictional titles and ids only (CLAUDE.md: real titles live only in tests/fixtures/).
import { describe, expect, it } from 'vitest';
import { labelFromTitle, parseFeed, thumbnailFor } from '../../src/lib/site-content/youtube-feed';
import { dayChargeRange, dayChargeRangeLabel } from '../../src/lib/site-content/format';
import { defaultSiteContent } from '../../src/content/site-content';

const entry = (id: string, title: string, href: string) => `
  <entry>
    <id>yt:video:${id}</id>
    <yt:videoId>${id}</yt:videoId>
    <title>${title}</title>
    <link rel="alternate" href="${href}"/>
    <published>2026-12-20T10:00:00+00:00</published>
    <media:group><media:thumbnail url="https://evil.example/x.jpg" width="480" height="360"/></media:group>
  </entry>`;

describe('labelFromTitle', () => {
  it.each([
    ['FINAL - Fake A/Fake B vs Fake C/Fake D || Fictional Open 2026', 'final'],
    ['Grand Finals || Fictional Cup', 'final'],
    ['Fake A vs Fake B || Semi Final - Fictional Open', 'semifinal'],
    ['Fake A vs Fake B || Semifinals', 'semifinal'],
    ['Fake A vs Fake B || SF - Fictional Open', 'semifinal'],
    ['Fake A vs Fake B || Quarters - Fictional Open', 'quarterfinal'],
    ['Fake A vs Fake B || League Quarter - Fictional League', 'quarterfinal'],
    ['Quarter-final: Fake A vs Fake B', 'quarterfinal'],
    ['Match Highlights || Fictional Open 2026', 'highlights'],
    ['A Simple Drop || Power Smash', 'rally'],
    ['Back To Back Save || Fictional Nationals', 'rally'],
    ['Rally On Another Level || Power Smash', 'rally'],
    ['Fake A vs Fake B || Fictional League 2026', 'match'],
    ['Channel update for subscribers', 'other'],
  ])('%s -> %s', (title, label) => {
    expect(labelFromTitle(title)).toBe(label);
  });

  it('a rally word inside a match title is still a match', () => {
    expect(labelFromTitle('Smash Kings: Fake A vs Fake B || Fictional Open')).toBe('match');
  });
});

describe('parseFeed', () => {
  const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
    <link rel="alternate" href="https://www.youtube.com/channel/UCxxxxxxxxxxxxxxxxxxxxxx"/>
    ${entry('AAAAAAAAAA1', 'FINAL - Fake A vs Fake B &amp; Co || Fictional Open', 'https://www.youtube.com/watch?v=AAAAAAAAAA1')}
    ${entry('AAAAAAAAAA2', 'A Fictional Dive', 'https://www.youtube.com/shorts/AAAAAAAAAA2')}
    ${entry('not-an-id', 'Broken entry', 'https://www.youtube.com/watch?v=x')}
    ${entry('AAAAAAAAAA3', '', 'https://www.youtube.com/watch?v=AAAAAAAAAA3')}
  </feed>`;

  it('keeps well-formed entries, decodes entities, marks Shorts from their /shorts/ link', () => {
    const videos = parseFeed(xml);
    expect(videos.map((v) => v.id)).toEqual(['AAAAAAAAAA1', 'AAAAAAAAAA2']);
    expect(videos[0]).toMatchObject({ title: 'FINAL - Fake A vs Fake B & Co || Fictional Open', label: 'final', isShort: false, url: 'https://www.youtube.com/watch?v=AAAAAAAAAA1' });
    expect(videos[1]).toMatchObject({ label: 'rally', isShort: true, url: 'https://www.youtube.com/shorts/AAAAAAAAAA2' });
  });

  it('builds the thumbnail from the id on YouTube’s image host, never from a URL in the feed', () => {
    for (const v of parseFeed(xml)) {
      expect(v.thumbnail).toBe(thumbnailFor(v.id));
      expect(v.thumbnail).toMatch(/^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/hqdefault\.jpg$/);
    }
  });

  it('stops at the limit and survives an empty or broken feed', () => {
    expect(parseFeed(xml, 1)).toHaveLength(1);
    expect(parseFeed('')).toEqual([]);
    expect(parseFeed('<feed><entry>broken')).toEqual([]);
  });
});

describe('the coverage charge wording (the owner brief: travel + food + a one-day range, nothing invented)', () => {
  it('shows the range on one line, and in words for screen readers', () => {
    const p = defaultSiteContent.pricing;
    expect(dayChargeRange(p)).toBe('₹2,000–⁠₹2,500');
    expect(dayChargeRangeLabel(p)).toBe('₹2,000 to ₹2,500');
    expect(dayChargeRange({ ...p, dayChargeMaxPaise: p.dayChargeMinPaise })).toBe('₹2,000');
  });

  it('never gives travel or food an amount, and says the package is not all-inclusive', () => {
    const p = defaultSiteContent.pricing;
    expect(p.travelNote).not.toMatch(/\d|₹/);
    expect(p.foodNote).not.toMatch(/\d|₹/);
    expect(p.estimateNote).toMatch(/not an all-inclusive package/);
  });

  it('the five services are the brief’s, and none promises a delivery time', () => {
    expect(defaultSiteContent.services.map((s) => s.key)).toEqual(['tournament', 'knockouts', 'highlights', 'rallies', 'promotion']);
    const text = defaultSiteContent.services.flatMap((s) => [s.title, s.summary, ...s.receives]).join(' ');
    expect(text).not.toMatch(/\b\d+\s*(hours?|days?|weeks?)\b/i);
    expect(text).not.toMatch(/\bcamera(s)?\b|\b4K\b|\bdrone\b/i);
  });
});
