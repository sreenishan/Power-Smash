// The State Open demo scripts for the DEVELOPMENT database: the pasted data is what the engines make today, and the guards are there.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildStateOpenDemo, STATE_OPEN_ID_PREFIX } from '../../src/lib/competition/demo';
import { stateOpenSqlSpec, stateOpenSqlSpecText } from '../../src/lib/competition/demo/sql-spec';

const read = (f: string) => readFileSync(new URL(`../../supabase/demo/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const add = read('state-open-demo.sql');
const remove = read('state-open-demo-remove.sql');

describe('supabase/demo/state-open-demo.sql', () => {
  it('holds exactly the data of the real engines, whatever the day', () => {
    const pasted = JSON.parse(add.split('$spec$')[1]!) as unknown;
    for (const day of ['2026-12-24', '2027-03-01']) {
      const demo = buildStateOpenDemo(day);
      expect(pasted).toEqual(JSON.parse(JSON.stringify(stateOpenSqlSpec(demo))));
      expect(pasted).toEqual(JSON.parse(stateOpenSqlSpecText(demo)));
    }
  });
  it('both scripts are one transaction, name the reserved ids and stay locked until the owner names the project', () => {
    for (const sql of [add, remove]) {
      expect(sql.match(/^begin;$/gm)).toHaveLength(1);
      expect(sql.match(/^commit;$/gm)).toHaveLength(1);
      expect(sql).toContain(STATE_OPEN_ID_PREFIX);
    }
    expect(add).toContain("constant text := 'PASTE-THE-DEVELOPMENT-PROJECT-REFERENCE-HERE'");
    expect(add).not.toMatch(/@[a-z]|\b\d{10}\b/i);
  });
});
