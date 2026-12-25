// Migration 0041 (D-173) must not drift from src/lib/site-content (the views from source.ts, the limits, labels, service keys and link
// patterns from types.ts and rules.ts), and must keep the house rules: RLS on, no policies, everything revoked, the functions locked down
// and owner-only, audits without wording, nothing saved by default. Static: the SQL itself runs in supabase/checks/0041_assertions.sql.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MANIFEST } from '../../scripts/anon-harness.mjs';
import { SITE_CONTENT_RPCS } from '../../src/lib/admin/site-content/schemas';
import { SITE_CONTENT_ADMIN_COLUMNS } from '../../src/lib/admin/site-content/supabase-backend';
import { CONTACT_LINK_SOURCES } from '../../src/lib/site-content/rules';
import { SITE_CONTENT_VIEWS } from '../../src/lib/site-content/source';
import { GALLERY_LABELS, SERVICE_KEYS, SITE_CONTENT_LIMITS as L } from '../../src/lib/site-content/types';
import { statementsOf } from './migration-rules';

const sql = readFileSync('supabase/migrations/0041_site_content.sql', 'utf8').replace(/\r\n/g, '\n');
const check = readFileSync('supabase/checks/0041_assertions.sql', 'utf8').replace(/\r\n/g, '\n');
const statements = statementsOf(sql);
const fn = (name: string): string => statements.find((s) => s.startsWith(`create or replace function ${name}(`)) ?? '';

const viewColumns = (name: string): string[] => {
  const m = new RegExp(`create view api\\.${name} with \\(security_barrier = true\\) as\\s+select (.*?)\\s+from public\\.`, 's').exec(sql);
  expect(m, name).not.toBeNull();
  return m![1]!.split(',').map((c) => c.trim().replace(/^[a-z]\./, ''));
};
const tableColumns = (table: string): string[] => {
  const body = new RegExp(`create table public\\.${table} \\(([\\s\\S]*?)\\n\\);`).exec(sql)?.[1] ?? '';
  return body.split('\n').map((l) => /^\s+([a-z_]+)\s/.exec(l)?.[1]).filter((c): c is string => typeof c === 'string');
};

describe('migration 0041 website content', () => {
  it('the two public views select exactly the columns the build reads, and the admin reads columns that exist', () => {
    expect(viewColumns(SITE_CONTENT_VIEWS.content.name)).toEqual([...SITE_CONTENT_VIEWS.content.columns]);
    expect(viewColumns(SITE_CONTENT_VIEWS.gallery.name)).toEqual([...SITE_CONTENT_VIEWS.gallery.columns]);
    for (const v of [SITE_CONTENT_VIEWS.content.name, SITE_CONTENT_VIEWS.gallery.name]) expect(sql).toContain(`grant select on api.${v} to anon, authenticated;`);
    for (const c of SITE_CONTENT_ADMIN_COLUMNS.site_content.split(',')) expect(tableColumns('site_content'), c).toContain(c);
    for (const c of SITE_CONTENT_ADMIN_COLUMNS.gallery_videos.split(',')) expect(tableColumns('gallery_videos'), c).toContain(c);
    // the content view shows the one row only
    expect(sql).toMatch(/from public\.site_content s\s+where s\.id = 1;/);
  });

  it('the SQL limits, labels and service keys match the shared rule', () => {
    expect(sql).toContain(`length(title) between 1 and ${L.galleryTitle}`);
    expect(sql).toContain(`length(tournament) between 1 and ${L.galleryTournament}`);
    expect(sql).toContain(`position between 0 and ${L.galleryVideos - 1}`);
    expect(sql).toContain(`jsonb_array_length(p_videos) > ${L.galleryVideos}`);
    expect(sql).toContain(`year between ${L.galleryYearMin} and ${L.galleryYearMax}`);
    expect(sql).toContain(`v_year not between ${L.galleryYearMin} and ${L.galleryYearMax}`);
    expect(sql).toContain(`app.site_text_ok(v_service -> 'title', ${L.serviceTitle})`);
    expect(sql).toContain(`app.site_text_ok(v_service -> 'summary', ${L.serviceSummary})`);
    expect(sql).toContain(`app.site_text_ok(v_line, ${L.receivesLine})`);
    expect(sql).toContain(`not between 1 and ${L.receivesLines}`);
    expect(sql).toContain(`app.site_text_ok(v_e -> 'title', ${L.galleryTitle})`);
    expect(sql).toContain(`app.site_text_ok(v_e -> 'tournament', ${L.galleryTournament})`);
    expect(sql).toContain(`app.site_text_ok(v_img -> 'alt', ${L.heroImageAlt})`);
    for (const f of ['dayChargeBasis', 'travelNote', 'foodNote', 'estimateNote']) expect(sql).toContain(`app.site_text_ok(p_pricing -> '${f}', ${L.pricingNote})`);
    expect(sql).toContain(`::integer between 1 and ${L.dayChargeMaxPaise}`);
    expect(sql).toContain(`length(p_value #>> '{}') <= ${L.url}`);
    const labels = `(${GALLERY_LABELS.map((l) => `'${l}'`).join(', ')})`;
    expect(sql).toContain(`label in ${labels}`);
    expect(sql).toContain(`v_label not in ${labels}`);
    expect(sql).toContain(`array[${SERVICE_KEYS.map((k) => `'${k}'`).join(', ')}]`);
    expect(sql).toContain(`for v_i in 0 .. ${SERVICE_KEYS.length - 1} loop`);
    expect(sql).toContain(`jsonb_array_length(p_services) <> ${SERVICE_KEYS.length}`);
    expect(sql.match(/\^\[A-Za-z0-9_-\]\{11\}\$/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('each contact link is checked with exactly the pattern the admin stores (src/lib/site-content/rules.ts)', () => {
    for (const [field, pattern] of Object.entries(CONTACT_LINK_SOURCES)) {
      expect(sql, field).toContain(`app.site_link_ok(p_contact -> '${field}', '${pattern}')`);
    }
    // the photo path is a stored picture name only (src/lib/contracts/poster.ts POSTER_FILE)
    expect(sql).toContain("(v_img ->> 'path') !~ '^[0-9a-f]{32}\\.jpg$'");
  });

  it('turns RLS on, revokes everything, grants the service role select only, and writes only through the locked-down functions', () => {
    for (const t of ['site_content', 'gallery_videos']) {
      expect(sql).toContain(`alter table public.${t} enable row level security;`);
      expect(sql).toContain(`revoke all on table public.${t} from public, anon, authenticated, service_role;`);
      expect(sql).toContain(`grant select on public.${t} to service_role;`);
      expect(sql).not.toMatch(new RegExp(`grant (insert|update|delete|all)[^;]*public\\.${t}\\b`, 'i'));
    }
    expect(sql).not.toMatch(/create policy/i);
    const signatures: Record<string, string> = {
      admin_save_site_content: 'p_actor text, p_services jsonb, p_pricing jsonb, p_contact jsonb, p_reason text',
      admin_save_gallery: 'p_actor text, p_videos jsonb, p_reason text',
      admin_save_site_media: 'p_actor text, p_media jsonb, p_reason text',
    };
    expect(Object.keys(signatures).sort()).toEqual([...SITE_CONTENT_RPCS].sort());
    for (const [name, args] of Object.entries(signatures)) {
      const types = args.split(', ').map((a) => a.split(' ')[1]).join(', ');
      expect(sql).toMatch(new RegExp(`create or replace function public\\.${name}\\(${args}\\)\\s+returns jsonb\\s+language plpgsql\\s+security definer\\s+set search_path = ''`));
      // the owner check is the very first statement, the reason the second
      expect(fn(`public.${name}`)).toMatch(/\bbegin perform app\.require_owner\(p_actor\); if p_reason is null or length\(btrim\(p_reason\)\) = 0 then raise exception 'INVALID: /);
      expect(sql).toContain(`revoke all on function public.${name}(${types}) from public, anon, authenticated;`);
      expect(sql).toContain(`grant execute on function public.${name}(${types}) to service_role;`);
      expect(fn(`public.${name}`)).toContain('perform app.mark_dirty(');
    }
    for (const helper of ['app.site_text_ok(jsonb, integer)', 'app.site_paise_ok(jsonb)', 'app.site_link_ok(jsonb, text)']) {
      expect(sql).toContain(`revoke all on function ${helper} from public, anon, authenticated;`);
      expect(sql).not.toContain(`grant execute on function ${helper}`);
    }
  });

  it('refuses unknown keys and never coerces: every field list and type is checked', () => {
    expect(fn('public.admin_save_site_content')).toContain("if v_key not in ('key', 'title', 'summary', 'receives') then raise exception 'INVALID: unknown service field %'");
    expect(fn('public.admin_save_site_content')).toContain("if v_key not in ('dayChargeMinPaise', 'dayChargeMaxPaise', 'dayChargeBasis', 'travelNote', 'foodNote', 'estimateNote') then");
    expect(fn('public.admin_save_site_content')).toContain("if v_key not in ('youtubeUrl', 'instagramUrl', 'facebookUrl', 'whatsappCommunityUrl') then");
    expect(fn('public.admin_save_gallery')).toContain("if v_key not in ('videoId', 'title', 'label', 'tournament', 'year', 'isShort', 'featured') then");
    expect(fn('public.admin_save_gallery')).toContain("jsonb_typeof(v_e -> 'isShort') <> 'boolean'");
    expect(fn('public.admin_save_site_media')).toContain("if v_key not in ('path', 'alt') then");
    // a charge is a JSON number with digits only: never a text or a decimal turned into a number
    expect(fn('app.site_paise_ok')).toContain("jsonb_typeof(p_value) <> 'number' then false");
    expect(fn('app.site_paise_ok')).toContain("!~ '^[0-9]{1,8}$' then false");
    // a text is refused, not trimmed, when it has spaces at either end
    expect(fn('app.site_text_ok')).toContain("(p_value #>> '{}') = btrim(p_value #>> '{}')");
    expect(sql).not.toMatch(/btrim\(p_(services|pricing|contact|videos|media)\b/);
  });

  it('saves nothing by default, never audits the wording, a link or a title, and lists the new tables in the anon harness', () => {
    expect(sql).toContain("insert into public.site_content (id, services, pricing, contact, media, updated_by) values (1, null, null, null, null, 'migration 0041');");
    expect(sql).not.toMatch(/insert into public\.gallery_videos[^;]*values \('/i);
    const audits = [...sql.matchAll(/perform app\.audit\(([\s\S]*?)\);\n/g)].map((m) => m[1] ?? '');
    expect(audits).toHaveLength(3);
    for (const a of audits) {
      expect(a).not.toMatch(/'title'|'summary'|'receives'|'alt'|Url'|p_services\b(?! is not null)|p_contact\b(?! is not null)|v_new\b(?!\))|->> 'title'/);
    }
    const names = (MANIFEST as Array<{ name: string; schema?: string; expectSelect?: boolean }>).map((m) => `${m.schema ?? 'public'}.${m.name}:${m.expectSelect === true}`);
    for (const n of ['public.site_content:false', 'public.gallery_videos:false', 'api.public_site_content:true', 'api.public_gallery_videos:true']) expect(names).toContain(n);
    expect(readFileSync('supabase/checks/0006_assertions.sql', 'utf8')).toMatch(/'public_site_content', 'public_gallery_videos'/);
  });

  it('the check file tests the refusals, the rollback and the audit, with fictional values only', () => {
    expect(check).toContain("select 'ok: 0041_site_content assertions passed' as result;");
    for (const label of ['an editor actor', 'the services out of order', 'a charge given as text', 'a wa.me link (it carries a phone number)', 'more than 120 videos', 'a path that is not a picture name']) {
      expect(check).toContain(label);
    }
    expect(check).toContain("raise exception 'ps_rollback';");
    expect(check).not.toMatch(/PowerSmash|power_smash|61574339204550|Fj1S0Qp/);
  });
});
