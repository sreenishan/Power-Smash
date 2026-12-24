// Static checks of migration 0038_registration_groups.sql (the behaviour is supabase/checks/0038_assertions.sql): the house rules, the
// owner's switch first, nothing private in an audit row, and the keep-for job clears every field that can hold personal text.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkMigration } from './migration-rules';

const read = (p: string): string => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const sql = read('supabase/migrations/0038_registration_groups.sql');
const body = sql.replace(/--.*$/gm, '');
const NEW_FIELDS = ['club', 'district', 'partner_club', 'partner_district'];

function definition(text: string, name: string): string {
  const start = text.lastIndexOf(`create or replace function ${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  return text.slice(start, text.indexOf('\n$$;\n', start) + 4);
}

describe('0038_registration_groups.sql (static)', () => {
  it('follows the house rules and gives the API roles nothing', () => {
    expect(checkMigration(sql).problems).toEqual([]);
    expect(body).not.toMatch(/create policy|grant [^;]* to [^;]*\b(anon|authenticated)\b|create (or replace )?view api\./i);
    for (const f of ['public.registration_submit(jsonb)', 'public.registration_submit_group(jsonb)', 'public.registration_lookup_group(uuid, uuid[], text)']) {
      expect(body).toContain(`revoke all on function ${f} from public, anon, authenticated;`);
      expect(body).toContain(`grant execute on function ${f} to service_role;`);
    }
  });

  it('checks the owner switch before anything else in both submit functions', () => {
    for (const f of ['public.registration_submit', 'public.registration_submit_group']) {
      expect(definition(body, f), f).toMatch(/\nbegin\n\s*if not coalesce\(\(select s\.registration_enabled from public\.competition_settings/);
    }
  });

  it('writes no name, contact, club or district into the audit log', () => {
    const calls = [...body.matchAll(/app\.audit\([^;]*;/g)]
      // yes/no facts are fine: 'has_email', v_email is not null
      .map((m) => m[0].replace(/'has_\w+', (?:nullif\([^)]*\)|\w+) is not null/g, ''));
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).not.toMatch(/name|phone|email|club|district|payment_reference|paymentReference|ip_hash/i);
  });

  it('the keep-for job is the 0025 job plus the four new fields', () => {
    const now = definition(sql, 'app.platform_retention');
    const before = definition(read('supabase/migrations/0025_platform_retention.sql'), 'app.platform_retention');
    const update = /update public\.event_registrations[\s\S]*?where/.exec(now)?.[0] ?? '';
    for (const f of NEW_FIELDS) expect(update, f).toMatch(new RegExp(`\\b${f} = null`));
    const squash = (s: string): string => s.replace(/\s+/g, '');
    let rest = squash(now);
    for (const f of NEW_FIELDS) rest = rest.replace(`,${f}=null`, '');
    expect(rest).toBe(squash(before));
  });

  it('a cleaned row can hold none of the new fields', () => {
    const constraint = /event_registrations_anonymised_clean[^;]*check[^;]*;/i.exec(body)?.[0] ?? '';
    for (const f of NEW_FIELDS) expect(constraint, f).toMatch(new RegExp(`\\b${f} is null`));
  });
});
