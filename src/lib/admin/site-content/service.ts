// The admin "Website" actions (D-173), shared by the memory store (tests, preview) and the Supabase store (the Vercel admin function):
// both give it a SiteContentBackend. Everything the owner typed is checked here first with the shared rules
// (src/lib/site-content/rules.ts), so a refusal comes back as a plain-English sentence beside the field and a refused form makes no
// database call at all; the 0041 functions check the same again, audit and mark the site for a rebuild. An unchanged save writes nothing.
import { defaultSiteContent } from '../../../content/site-content';
import {
  contactProblems,
  mediaProblems,
  pricingProblems,
  sameContent,
  servicesProblems,
  validateContact,
  validateGallery,
  validateHeroImage,
  validatePricing,
  validateServices,
  type StoredHeroImage,
} from '../../site-content/rules';
import type { ContactLinks, PricingContent, ServiceContent } from '../../site-content/types';
import { failResult, okResult, type AdminErrorCode, type StoreResult } from '../types';
import {
  SITE_CONTENT_SECTIONS,
  type SiteContentAdminStore,
  type SiteContentAdminView,
  type SiteContentBackend,
  type SiteContentParts,
  type SiteContentSection,
  type StoredSiteContent,
} from './types';

/** The database has no migration 0041 yet (the same words as DATABASE_UPDATE_NEEDED in supabase-store.ts; a test keeps them equal). */
export const SITE_CONTENT_UPDATE_NEEDED = 'This needs the latest database update, which is not applied yet. Nothing was changed.';
/** The new photo could not be copied to the public folder (Supabase Storage). */
export const PHOTO_NOT_COPIED = 'The photo could not be put in the public folder. Nothing was changed. Choose the photo again and try once more.';

const PASS_THROUGH: readonly AdminErrorCode[] = ['INVALID', 'NOT_FOUND', 'STALE', 'FORBIDDEN', 'BACKEND_ERROR'];

function toFailure(e: unknown) {
  const code = (e as { code?: unknown } | null)?.code;
  const detail = (e as { detail?: unknown } | null)?.detail;
  const missing = (e as { missing?: unknown } | null)?.missing === true;
  if (typeof code === 'string' && (PASS_THROUGH as readonly string[]).includes(code)) {
    const text = typeof detail === 'string' && detail !== '' ? detail : missing ? SITE_CONTENT_UPDATE_NEEDED : null;
    return text ? failResult(code as AdminErrorCode, { form: text }) : failResult(code as AdminErrorCode);
  }
  return failResult('BACKEND_ERROR');
}

async function guard<T>(fn: () => Promise<StoreResult<T>>): Promise<StoreResult<T>> {
  try {
    return await fn();
  } catch (e) {
    return toFailure(e);
  }
}

/** The stored parts that pass the checks (anything else counts as not saved: the default wording shows, and a save replaces it). */
function currentParts(stored: StoredSiteContent): SiteContentParts {
  return {
    services: stored.services !== null && servicesProblems(stored.services).length === 0 ? (stored.services as ServiceContent[]) : null,
    pricing: stored.pricing !== null && pricingProblems(stored.pricing).length === 0 ? (stored.pricing as PricingContent) : null,
    contact: stored.contact !== null && contactProblems(stored.contact).length === 0 ? (stored.contact as ContactLinks) : null,
  };
}

const currentHero = (stored: StoredSiteContent): StoredHeroImage | null =>
  stored.media !== null && mediaProblems(stored.media).length === 0 ? (stored.media as { heroImage: StoredHeroImage }).heroImage : null;

function viewOf(parts: SiteContentParts, hero: StoredHeroImage | null, viewUrl: (path: string) => string | null): SiteContentAdminView {
  const services = parts.services ?? defaultSiteContent.services;
  return {
    services: services.map((s) => ({ ...s, receives: [...s.receives] })),
    pricing: { ...(parts.pricing ?? defaultSiteContent.pricing) },
    contact: { ...(parts.contact ?? defaultSiteContent.contact) },
    saved: { services: parts.services !== null, pricing: parts.pricing !== null, contact: parts.contact !== null },
    heroImage: hero === null ? null : { path: hero.path, alt: hero.alt, viewUrl: viewUrl(hero.path) },
  };
}

export function createSiteContentService(b: SiteContentBackend): SiteContentAdminStore {
  return {
    getSiteContent: () =>
      guard(async () => {
        const stored = await b.load();
        return okResult(viewOf(currentParts(stored), currentHero(stored), (p) => b.viewUrl(p)));
      }),

    saveSiteContent: (actor, input) =>
      guard(async () => {
        // checked first: a refused form makes no database call at all
        const errors: Record<string, string> = {};
        const next: Partial<SiteContentParts> = {};
        if (input.services !== undefined) {
          const v = input.services === null ? null : validateServices(input.services);
          if (v === null) next.services = null;
          else if (v.ok) next.services = v.value;
          else Object.assign(errors, v.errors);
        }
        if (input.pricing !== undefined) {
          const v = input.pricing === null ? null : validatePricing(input.pricing);
          if (v === null) next.pricing = null;
          else if (v.ok) next.pricing = v.value;
          else Object.assign(errors, v.errors);
        }
        if (input.contact !== undefined) {
          const v = input.contact === null ? null : validateContact(input.contact);
          if (v === null) next.contact = null;
          else if (v.ok) next.contact = v.value;
          else Object.assign(errors, v.errors);
        }
        if (Object.keys(errors).length > 0) return failResult('INVALID', errors);
        const stored = await b.load();
        const current = currentParts(stored);
        // a part the screen did not send stays as it is (the function takes all three at once)
        const parts: SiteContentParts = {
          services: next.services !== undefined ? next.services : current.services,
          pricing: next.pricing !== undefined ? next.pricing : current.pricing,
          contact: next.contact !== undefined ? next.contact : current.contact,
        };
        const fields: SiteContentSection[] = SITE_CONTENT_SECTIONS.filter((s) => !sameContent(parts[s], current[s]));
        if (fields.length > 0) await b.save(actor, parts, input.reason.trim());
        return okResult({ content: viewOf(parts, currentHero(stored), (p) => b.viewUrl(p)), fields });
      }),

    getGallery: () => guard(async () => okResult(await b.loadGallery())),

    saveGallery: (actor, input) =>
      guard(async () => {
        const v = validateGallery(input.videos);
        if (!v.ok) return failResult('INVALID', v.errors);
        const unchanged = sameContent(await b.loadGallery(), v.value);
        if (!unchanged) await b.saveGallery(actor, v.value, input.reason.trim());
        return okResult({ gallery: v.value, fields: unchanged ? [] : ['videos'] });
      }),

    saveSiteMedia: (actor, input) =>
      guard(async () => {
        let next: StoredHeroImage | null = null;
        if (input.posterId !== null) {
          const v = validateHeroImage({ posterId: input.posterId, alt: input.alt });
          if (!v.ok) return failResult('INVALID', v.errors);
          next = v.value;
        }
        const current = currentHero(await b.load());
        const view = (h: StoredHeroImage | null) => (h === null ? null : { path: h.path, alt: h.alt, viewUrl: b.viewUrl(h.path) });
        if (sameContent(next, current)) return okResult({ heroImage: view(current), fields: [] });
        // a NEW picture goes to the public folder first (the same copy as a tournament poster, D-139); a description-only change needs none
        if (next !== null && input.posterId !== null && next.path !== current?.path && !(await b.publishUpload(input.posterId))) {
          return failResult('BACKEND_ERROR', { form: PHOTO_NOT_COPIED });
        }
        await b.saveMedia(actor, next, input.reason.trim());
        return okResult({ heroImage: view(next), fields: ['media'] });
      }),
  };
}
