// The website content the owner edits without code (D-173): coverage services, coverage charges, the video gallery and the public
// contact links. This file is the DEFAULT, used by every build unless the build variable PS_CONTENT_SOURCE is exactly "supabase"
// (then the owner's admin "Website" screens are the source; see src/lib/site-content/source.ts).
//
// Wording rules (the owner's brief, 2026-12-25, and power-smash-website-spec.md section 0):
//   - describe what the organiser receives; never promise equipment, turnaround times or production capabilities nobody confirmed;
//   - the one-day charge is the owner's range; travel and food are charged separately and NEVER get an invented amount;
//   - the gallery starts empty: until the owner adds videos, the pages show the channel's latest uploads from YouTube's public feed.
import { site } from './site';
import type { SiteContent } from '../lib/site-content/types';

export const defaultSiteContent: SiteContent = {
  services: [
    {
      key: 'tournament',
      title: 'Tournament coverage',
      summary:
        'We come to your venue and film the matches of your badminton tournament, so players, families and fans who could not be there can still watch.',
      receives: [
        'Match videos filmed at your tournament',
        'Videos published on the Power Smash YouTube channel',
        'Your tournament named on every video',
        'Coverage days agreed with you before the event',
      ],
    },
    {
      key: 'knockouts',
      title: 'Final, semifinal and quarterfinal videos',
      summary: 'Long-form videos of your most important knockout matches, so the biggest moments of the tournament stay on record.',
      receives: [
        'Full-length videos of the knockout matches you choose',
        'The round and the tournament named on each video',
        'A YouTube link you can share with players and parents',
      ],
    },
    {
      key: 'highlights',
      title: 'Match highlights',
      summary: 'Edited highlights that capture the key moments of a match: the long rallies, the big smashes and the match points.',
      receives: ['Edited highlight videos of selected matches', 'Shared on the Power Smash channels', 'Easy to share in your players’ groups'],
    },
    {
      key: 'rallies',
      title: 'Intense rally shorts and reels',
      summary: 'Short, engaging clips of the best rallies, made for YouTube Shorts, Instagram Reels and Facebook Reels.',
      receives: [
        'Vertical rally clips made for phones',
        'Posted on Power Smash YouTube, Instagram and Facebook',
        'Your players and your venue seen by a wider audience',
      ],
    },
    {
      key: 'promotion',
      title: 'Academy and court promotion',
      summary:
        'Help more players discover your academy, club or court. We showcase your players, facilities, tournaments and events to the Power Smash audience.',
      receives: [
        'Your academy, club or court featured in our videos and posts',
        'Your players, facilities and events in front of new viewers',
        'Content you can share on your own pages',
      ],
    },
  ],

  pricing: {
    // Owner's brief (2026-12-25): "one-day charge ₹2,000–₹2,500 depending on distance; travel allowance and food allowance separately".
    dayChargeMinPaise: 200000,
    dayChargeMaxPaise: 250000,
    dayChargeBasis: 'depending on the distance',
    travelNote: 'Charged separately',
    foodNote: 'Charged separately',
    estimateNote:
      'This is not an all-inclusive package. We confirm the final estimate after we discuss your location, dates, duration and the coverage you need.',
  },

  gallery: [],

  contact: {
    youtubeUrl: site.youtubeUrl,
    instagramUrl: site.instagramUrl,
    facebookUrl: site.facebookUrl,
    whatsappCommunityUrl: site.whatsappChannelUrl,
  },
};
