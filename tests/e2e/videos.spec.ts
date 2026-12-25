// The video gallery (D-173) in a real browser, with fictional data only: /api/youtube-feed is answered by a stub (made-up ids and
// titles), YouTube's image host and the youtube-nocookie player are answered locally, so nothing leaves the machine.
// What it proves (the Privacy Policy's YouTube bullet, G1_REREAD_CHECKLIST youtubeEmbeds): the player is NOT requested before the
// visitor taps a video; the tap opens the privacy-enhanced embed in the dialog; closing it removes the player; filters work.
import { expect, test, type Page } from '@playwright/test';
import { installStubs } from './helpers';

const FEED = {
  videos: [
    { id: 'AAAAAAAAAA1', title: 'FINAL - Fake Player A vs Fake Player B || Fictional Open 2026', published: '2026-12-20T10:00:00+00:00', url: 'https://www.youtube.com/watch?v=AAAAAAAAAA1', thumbnail: 'https://i.ytimg.com/vi/AAAAAAAAAA1/hqdefault.jpg', label: 'final', isShort: false },
    { id: 'AAAAAAAAAA2', title: 'Fake Player C vs Fake Player D || Quarters - Fictional Open 2026', published: '2026-12-19T10:00:00+00:00', url: 'https://www.youtube.com/watch?v=AAAAAAAAAA2', thumbnail: 'https://i.ytimg.com/vi/AAAAAAAAAA2/hqdefault.jpg', label: 'quarterfinal', isShort: false },
    { id: 'AAAAAAAAAA3', title: 'Fake Player E vs Fake Player F || Fictional League 2026', published: '2026-12-18T10:00:00+00:00', url: 'https://www.youtube.com/watch?v=AAAAAAAAAA3', thumbnail: 'https://i.ytimg.com/vi/AAAAAAAAAA3/hqdefault.jpg', label: 'match', isShort: false },
    { id: 'AAAAAAAAAA4', title: 'A Fictional Rally Clip || Power Smash', published: '2026-12-17T10:00:00+00:00', url: 'https://www.youtube.com/shorts/AAAAAAAAAA4', thumbnail: 'https://i.ytimg.com/vi/AAAAAAAAAA4/hqdefault.jpg', label: 'rally', isShort: true },
  ],
};
// 1 x 1 transparent GIF for the thumbnails
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

async function stubYouTube(page: Page): Promise<{ player: string[] }> {
  const seen = { player: [] as string[] };
  await page.route('**/api/youtube-feed', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FEED) }));
  await page.route(/^https:\/\/i\.ytimg\.com\//, (route) => route.fulfill({ status: 200, contentType: 'image/gif', body: GIF }));
  await page.route(/^https:\/\/www\.youtube-nocookie\.com\//, (route) => {
    seen.player.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>player stub</title>' });
  });
  return seen;
}

test('the gallery shows the feed, filters it, and loads the player only after a tap', async ({ page }) => {
  await installStubs(page);
  const seen = await stubYouTube(page);
  await page.goto('/videos/');
  const gallery = page.locator('[data-gallery]');
  await expect(gallery).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 });

  // three long-form cards in the grid, one Short in the rail
  await expect(page.locator('[data-gallery-grid] [data-video-card]')).toHaveCount(3);
  await expect(page.locator('[data-gallery-shorts] [data-video-card]')).toHaveCount(1);
  await expect(page.getByText('Videos play from YouTube when you tap them')).toBeVisible();
  expect(seen.player, 'no player request before a tap').toEqual([]);

  // filter: Final only
  await page.getByRole('button', { name: /^Final/ }).click();
  await expect(page.locator('[data-video-card]:visible')).toHaveCount(1);
  await expect(page.locator('[data-gallery-shorts-wrap]')).toBeHidden();
  await page.getByRole('button', { name: /^All/ }).click();
  await expect(page.locator('[data-video-card]:visible')).toHaveCount(4);

  // a tap opens the privacy-enhanced player in the dialog
  await page.locator('a[data-play="AAAAAAAAAA1"]').click();
  const dialog = page.locator('dialog[data-player]');
  await expect(dialog).toBeVisible();
  const frame = dialog.locator('iframe');
  await expect(frame).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/AAAAAAAAAA1\?/);
  await expect(dialog.locator('a[data-player-open]')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=AAAAAAAAAA1');

  // closing removes the player (playback stops)
  await dialog.getByRole('button', { name: 'Close the video' }).click();
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('iframe')).toHaveCount(0);
});

test('without the feed the gallery says so and links to YouTube', async ({ page }) => {
  await installStubs(page);
  await page.route('**/api/youtube-feed', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ videos: [] }) }));
  await page.goto('/videos/');
  await expect(page.locator('[data-gallery]')).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 });
  await expect(page.getByText('The latest videos could not be loaded just now.')).toBeVisible();
  await expect(page.getByText('No videos match this filter yet.')).toBeHidden();
});

test('the Home page booking and video buttons lead to the right pages', async ({ page }) => {
  await installStubs(page);
  await stubYouTube(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your Tournament.');
  await expect(page.getByRole('link', { name: /Book Tournament Coverage/ }).first()).toHaveAttribute('href', '/book/');
  await expect(page.getByRole('link', { name: /Watch Our Videos/ })).toHaveAttribute('href', '/videos/');
});
