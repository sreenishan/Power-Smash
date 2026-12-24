-- supabase/demo/state-open-demo.sql: ONE large MADE-UP tournament for the DEVELOPMENT Supabase project (or the local database) ONLY.
--
-- What it is: "Demo Tamil Nadu State Open", four days, on its third day when you run it: men's singles (28 players, 8 seeds, byes; two
-- quarter-finals being played, two next up), men's doubles (four groups, then the knockout), mixed doubles and women's singles (finished),
-- boys' singles under 19 (not started). With a walkover, a retirement, a 30-29, videos, fee marks, rules text and a last day to register.
-- Every person, club, hall and town in it is invented: people are "Demo <first name> <letter>", clubs are "Demo ...", the town is
-- "Demopuram"; only the district names are real places. No phone number, no email, no contact row of any kind. The video ids are not real.
--
-- NEVER run this on the production project. It changes no setting. The live scores of the two matches show on the site only while live
-- scores are switched on (admin, Scoring), and count as live for a few minutes after it ran.
--
-- Run on the local database on 2026-12-24: added, refused a second time, and removed again with only the audit rows left. The tests
-- (tests/competition/demo-sql.test.ts) read the text. It needs migrations up to 0037 (it refuses otherwise).
--
-- How to use (owner, phone or PC): Supabase dashboard, the DEVELOPMENT project, SQL Editor, New query, paste this whole file ONCE.
-- Then, BEFORE Run, change the one line below that says PASTE-THE-DEVELOPMENT-PROJECT-REFERENCE-HERE: put the development project's
-- reference there (the short code in that project's web address; it is not a secret). Until that line is changed the script refuses
-- and adds nothing. Then Run. It is one transaction: either everything is added or nothing is. A second run refuses and changes nothing.
-- To take it all away again: supabase/demo/state-open-demo-remove.sql, the same way.
-- With supabase/demo/competition-demo.sql: both can be there together, but run that one FIRST (it refuses while any "demo-" tournament
-- exists). Neither removal script touches the rows of the other.
--
-- How it writes: the owner's own admin functions with the REAL owner (profiles.role = 'owner') as the actor, so every rule, check and
-- audit row runs exactly as in the admin. Only the tournament and the players are plain inserts, within every constraint and trigger.
--
-- How the rows are marked (the removal script deletes these and nothing else): the tournament and the players have fixed ids starting
-- de000000-0000-4000-8001- (a reserved prefix, not the 8000 one of competition-demo.sql) and names starting "Demo "; everything else
-- hangs off the tournament, or is the hall "Demo State Indoor Stadium" in Demopuram. Audit rows stay: that log is append-only by design.
--
-- The JSON below is made by src/lib/competition/demo/sql-spec.ts from the real draw, bracket, scoring and scheduling engines. Do not edit
-- it by hand: a test compares it. No psql commands (it pastes into the SQL editor as it is), no secrets, no role change.

begin;

do $demo$
declare
  -- >>> CHANGE THIS ONE LINE before Run: the DEVELOPMENT project's reference (never the live project's). <<<
  c_development_project_ref constant text := 'PASTE-THE-DEVELOPMENT-PROJECT-REFERENCE-HERE';
  c_reason constant text := 'State Open demo data (made up) for the private preview';
  c_prefix constant text := 'de000000-0000-4000-8001-';
  c_city constant text := 'Demopuram';
  v_owner text;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_spec jsonb;
  v_t jsonb;
  v_tid uuid;
  v_start date;
  v_venue uuid;
  v_courts uuid[] := '{}';
  v_adults uuid[] := '{}';
  v_pid uuid;
  v_event uuid;
  v_draw uuid;
  v_match uuid;
  v_rev integer;
  v_entries uuid[];
  v_record jsonb;
  v_players jsonb;
  v_slots jsonb;
  v_games jsonb;
  v_knockout jsonb;
  v_loser text;
  v_res jsonb;
  pl jsonb;
  ev jsonb;
  en jsonb;
  mt jsonb;
  rs jsonb;
  v_label text;
  v_rallies text;
  v_first text;
  i integer;
  v_n integer;
begin
  -- ---------------------------------------------------------------------------------------------- refuse when it cannot run safely
  -- Fail closed: the owner must say on purpose which project this is (the development one). Nothing in the database can tell the
  -- development project from the live one, so the reference typed above is the deliberate step; it goes into the audit row.
  if c_development_project_ref = 'PASTE-THE-DEVELOPMENT-PROJECT-REFERENCE-HERE' or c_development_project_ref !~ '^[a-z0-9]{8,40}$' then
    raise exception 'DEMO: this does not look like the development project: the line c_development_project_ref at the top still holds the placeholder (or not a project reference). Put the DEVELOPMENT project''s reference there (the short code in its web address), then run it again. Never run this on the live project. Nothing was added.';
  end if;
  if to_regprocedure('public.admin_make_knockout(text, uuid, jsonb, text)') is null then
    raise exception 'DEMO: this database does not have migration 0037 yet. Apply the migrations first, then run this again. Nothing was added.';
  end if;
  select p.id::text into v_owner from public.profiles p where p.role = 'owner' limit 1;
  if v_owner is null then
    raise exception 'DEMO: no owner account found (public.profiles has no row with role owner). Finish the owner sign-in set-up first (OT-51), then run this again. Nothing was added.';
  end if;

  -- ---------------------------------------------------------------------------------------------- the made-up data, in one place
  -- Players: "n" is the last part of the fixed id. Entries: "p" player numbers, in order of strength; slots and matches name an entry by
  -- its place in that list, a slot is [entry or null for a bye, group]. Matches: "day" counts from the first day, "at" is India time,
  -- "court" is the number of the court. A result: s = status, w = the side that won, g = games [side A points, side B points].
  v_spec := $spec$
  {
    "tournament": {"suffix":1,"slug":"demo-tamil-nadu-state-open","name":"Demo Tamil Nadu State Open","level":"state","city":"Demopuram","district":"Tiruchirappalli","venue":"Demo State Indoor Stadium","startOffset":-2,"days":4,"deadlineOffset":-7,"categories":["MS","MD","XD","WS","BS"],"ageGroups":["U19"],"rules":"These are sample rules for a made-up tournament.\nReport to the desk 30 minutes before your match.\nA player who is not on court 10 minutes after the call loses by walkover.\nFeather shuttles are used in every event.\nPlayers get at least 30 minutes of rest between two matches.\nUnder 19 players bring proof of age to the desk.\nThe decision of the referee is final.","organization":"Demo Shuttle Association","entryFee":"Rs 500 singles, Rs 800 a pair"},
    "courts": ["Court 1","Court 2","Court 3","Court 4"],
    "players": [
      {"n":1001,"name":"Demo Arun W","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Chennai"},
      {"n":1002,"name":"Demo Bala T","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Madurai"},
      {"n":1003,"name":"Demo Charan V","age":"adult_confirmed","public":true,"club":"Demo Granite Club","district":"Erode"},
      {"n":1004,"name":"Demo Dinesh Q","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Thanjavur"},
      {"n":1005,"name":"Demo Elango M","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Kancheepuram"},
      {"n":1006,"name":"Demo Farid N","age":"adult_confirmed","public":true,"club":"Demo Lotus Academy","district":"Coimbatore"},
      {"n":1007,"name":"Demo Gokul W","age":"adult_confirmed","public":true,"club":"Demo Banyan Academy","district":"Salem"},
      {"n":1008,"name":"Demo Harish Y","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Vellore"},
      {"n":1009,"name":"Demo Ilango P","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Tirunelveli"},
      {"n":1010,"name":"Demo Jagan D","age":"adult_confirmed","public":true,"club":"Demo Granite Club","district":"Chennai"},
      {"n":1011,"name":"Demo Karthi Z","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Madurai"},
      {"n":1012,"name":"Demo Lokesh U","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Erode"},
      {"n":1013,"name":"Demo Madhan J","age":"adult_confirmed","public":true,"club":"Demo Lotus Academy","district":"Thanjavur"},
      {"n":1014,"name":"Demo Naveen X","age":"adult_confirmed","public":true,"club":"Demo Banyan Academy","district":"Kancheepuram"},
      {"n":1015,"name":"Demo Omkar L","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Coimbatore"},
      {"n":1016,"name":"Demo Prabhu F","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Salem"},
      {"n":1017,"name":"Demo Ramesh Q","age":"adult_confirmed","public":false,"club":"Demo Quiet Corner Club","district":"The Nilgiris"},
      {"n":1018,"name":"Demo Saravanan W","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Tirunelveli"},
      {"n":1019,"name":"Demo Tamizh O","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Chennai"},
      {"n":1020,"name":"Demo Udhay C","age":"adult_confirmed","public":true,"club":"Demo Lotus Academy","district":"Madurai"},
      {"n":1021,"name":"Demo Vasanth Z","age":"adult_confirmed","public":true,"club":"Demo Banyan Academy","district":"Erode"},
      {"n":1022,"name":"Demo Yuvan E","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Thanjavur"},
      {"n":1023,"name":"Demo Anbu G","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Kancheepuram"},
      {"n":1024,"name":"Demo Bharath U","age":"adult_confirmed","public":true,"club":"Demo Granite Club","district":"Coimbatore"},
      {"n":1025,"name":"Demo Cheran I","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Salem"},
      {"n":1026,"name":"Demo Deva Y","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Vellore"},
      {"n":1027,"name":"Demo Ezhil O","age":"adult_confirmed","public":true,"club":"Demo Lotus Academy","district":"Tirunelveli"},
      {"n":1028,"name":"Demo Ganesh X","age":"adult_confirmed","public":true,"club":"Demo Banyan Academy","district":"Chennai"},
      {"n":1029,"name":"Demo Hari Z","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Madurai"},
      {"n":1030,"name":"Demo Inba F","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Erode"},
      {"n":1031,"name":"Demo Jeeva Q","age":"adult_confirmed","public":true,"club":"Demo Granite Club","district":"Thanjavur"},
      {"n":1032,"name":"Demo Kumaran E","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Kancheepuram"},
      {"n":1033,"name":"Demo Logesh Y","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Coimbatore"},
      {"n":1034,"name":"Demo Mugil A","age":"adult_confirmed","public":true,"club":"Demo Lotus Academy","district":"Salem"},
      {"n":1035,"name":"Demo Nandha W","age":"adult_confirmed","public":true,"club":"Demo Banyan Academy","district":"Vellore"},
      {"n":1036,"name":"Demo Pari U","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Tirunelveli"},
      {"n":1037,"name":"Demo Rishi Z","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Chennai"},
      {"n":1038,"name":"Demo Senthil X","age":"adult_confirmed","public":true,"club":"Demo Granite Club","district":"Madurai"},
      {"n":1039,"name":"Demo Thiru I","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Erode"},
      {"n":1040,"name":"Demo Vetri O","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Thanjavur"},
      {"n":1041,"name":"Demo Yogesh Q","age":"adult_confirmed","public":true,"club":"Demo Lotus Academy","district":"Kancheepuram"},
      {"n":1042,"name":"Demo Raghav Z","age":"adult_confirmed","public":true,"club":"Demo Banyan Academy","district":"Coimbatore"},
      {"n":1043,"name":"Demo Zubin H","age":"unknown","public":false},
      {"n":1101,"name":"Demo Anitha Z","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Chennai"},
      {"n":1102,"name":"Demo Bhavani Y","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Madurai"},
      {"n":1103,"name":"Demo Chitra Q","age":"adult_confirmed","public":true,"club":"Demo Granite Club","district":"Erode"},
      {"n":1104,"name":"Demo Devi X","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Thanjavur"},
      {"n":1105,"name":"Demo Eswari U","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Kancheepuram"},
      {"n":1106,"name":"Demo Gayathri O","age":"adult_confirmed","public":true,"club":"Demo Lotus Academy","district":"Coimbatore"},
      {"n":1107,"name":"Demo Hema W","age":"adult_confirmed","public":true,"club":"Demo Banyan Academy","district":"Salem"},
      {"n":1108,"name":"Demo Indu Z","age":"adult_confirmed","public":true,"club":"Demo Falcon Club","district":"Vellore"},
      {"n":1109,"name":"Demo Janani Q","age":"adult_confirmed","public":true,"club":"Demo Harbour Club","district":"Tirunelveli"},
      {"n":1110,"name":"Demo Kavitha Y","age":"adult_confirmed","public":true,"club":"Demo Granite Club","district":"Chennai"},
      {"n":1111,"name":"Demo Lalitha X","age":"adult_confirmed","public":true,"club":"Demo Hilltop Shuttlers","district":"Madurai"},
      {"n":1112,"name":"Demo Malar U","age":"adult_confirmed","public":true,"club":"Demo Sunrise Shuttlers","district":"Erode"},
      {"n":1201,"name":"Demo Aadhi Z","age":"minor_suspected","public":false},
      {"n":1202,"name":"Demo Kavin Q","age":"unknown","public":false},
      {"n":1203,"name":"Demo Nithin X","age":"minor_suspected","public":false},
      {"n":1204,"name":"Demo Pranav W","age":"unknown","public":false},
      {"n":1205,"name":"Demo Rohan Y","age":"minor_suspected","public":false},
      {"n":1206,"name":"Demo Sanjay U","age":"unknown","public":false},
      {"n":1207,"name":"Demo Tarun O","age":"minor_suspected","public":false},
      {"n":1208,"name":"Demo Varun Z","age":"unknown","public":false}
    ],
    "events": [
      {"key":"ms","category":"MS","ageGroup":null,"format":"knockout","ruleset":{"gamesToWin":2,"pointsToWin":21,"winBy":2,"pointCap":30,"intervalAt":11,"changeEndsInDecidingGameAt":11},"capacity":32,"feePaise":50000,"drawSeed":20270,"advance":null,
       "entries": [{"p":[1001],"seed":1,"pay":"paid"},{"p":[1002],"seed":2,"pay":"paid"},{"p":[1003],"seed":3,"pay":"paid"},{"p":[1004],"seed":4,"pay":"paid"},{"p":[1005],"seed":5,"pay":"paid"},{"p":[1006],"seed":6,"pay":"paid"},{"p":[1007],"seed":7,"pay":"paid"},{"p":[1008],"seed":8,"pay":"waived"},{"p":[1009],"seed":null,"pay":"paid"},{"p":[1010],"seed":null,"pay":"pending"},{"p":[1011],"seed":null,"pay":"paid"},{"p":[1012],"seed":null,"pay":"paid"},{"p":[1013],"seed":null,"pay":"paid"},{"p":[1014],"seed":null,"pay":"paid"},{"p":[1015],"seed":null,"pay":"paid"},{"p":[1016],"seed":null,"pay":"waived"},{"p":[1017],"seed":null,"pay":"paid"},{"p":[1018],"seed":null,"pay":"paid"},{"p":[1019],"seed":null,"pay":"paid"},{"p":[1020],"seed":null,"pay":"pending"},{"p":[1021],"seed":null,"pay":"paid"},{"p":[1022],"seed":null,"pay":"paid"},{"p":[1023],"seed":null,"pay":"paid"},{"p":[1024],"seed":null,"pay":"waived"},{"p":[1025],"seed":null,"pay":"paid"},{"p":[1026],"seed":null,"pay":"paid"},{"p":[1027],"seed":null,"pay":"paid"},{"p":[1028],"seed":null,"pay":"paid"}],
       "slots": [[1,null],[null,null],[15,null],[23,null],[6,null],[28,null],[11,null],[22,null],[4,null],[null,null],[20,null],[18,null],[8,null],[10,null],[25,null],[19,null],[14,null],[27,null],[16,null],[5,null],[12,null],[9,null],[null,null],[3,null],[21,null],[24,null],[17,null],[7,null],[26,null],[13,null],[null,null],[2,null]],
       "matches": [
         {"n":2,"round":"R32","group":null,"a":15,"b":23,"day":0,"at":"09:00","court":1,"result":{"s":"completed","w":"A","g":[[21,14],[21,14]]}},
         {"n":3,"round":"R32","group":null,"a":6,"b":28,"day":0,"at":"09:00","court":2,"result":{"s":"walkover","w":"A","g":[]}},
         {"n":4,"round":"R32","group":null,"a":11,"b":22,"day":0,"at":"09:00","court":3,"result":{"s":"completed","w":"A","g":[[22,20],[21,18]]}},
         {"n":6,"round":"R32","group":null,"a":20,"b":18,"day":0,"at":"09:00","court":4,"result":{"s":"completed","w":"A","g":[[21,19],[21,19]]}},
         {"n":7,"round":"R32","group":null,"a":8,"b":10,"day":0,"at":"09:45","court":1,"result":{"s":"completed","w":"A","g":[[21,14],[12,21],[21,9]]}},
         {"n":8,"round":"R32","group":null,"a":25,"b":19,"day":0,"at":"09:45","court":2,"result":{"s":"completed","w":"B","g":[[17,21],[21,19],[22,24]]}},
         {"n":9,"round":"R32","group":null,"a":14,"b":27,"day":0,"at":"09:45","court":3,"result":{"s":"completed","w":"A","g":[[21,12],[21,18]]}},
         {"n":10,"round":"R32","group":null,"a":16,"b":5,"day":0,"at":"09:45","court":4,"result":{"s":"completed","w":"B","g":[[19,21],[13,21]]}},
         {"n":11,"round":"R32","group":null,"a":12,"b":9,"day":0,"at":"10:30","court":1,"result":{"s":"completed","w":"B","g":[[19,21],[24,22],[22,24]]}},
         {"n":13,"round":"R32","group":null,"a":21,"b":24,"day":0,"at":"10:30","court":2,"result":{"s":"completed","w":"A","g":[[21,12],[21,17]]}},
         {"n":14,"round":"R32","group":null,"a":17,"b":7,"day":0,"at":"10:30","court":3,"result":{"s":"completed","w":"B","g":[[21,11],[11,21],[9,21]]},"video":{"id":"DEMOVIDEO04","start":null}},
         {"n":15,"round":"R32","group":null,"a":26,"b":13,"day":0,"at":"10:30","court":4,"result":{"s":"completed","w":"B","g":[[21,23],[21,16],[16,21]]}},
         {"n":17,"round":"R16","group":null,"a":1,"b":15,"day":1,"at":"09:00","court":1,"result":{"s":"completed","w":"A","g":[[24,22],[21,17]]}},
         {"n":18,"round":"R16","group":null,"a":6,"b":11,"day":1,"at":"09:00","court":2,"result":{"s":"completed","w":"A","g":[[21,15],[21,9]]}},
         {"n":19,"round":"R16","group":null,"a":4,"b":20,"day":1,"at":"09:00","court":3,"result":{"s":"completed","w":"B","g":[[21,10],[18,21],[11,21]]},"video":{"id":"DEMOVIDEO03","start":3725}},
         {"n":20,"round":"R16","group":null,"a":8,"b":19,"day":1,"at":"09:00","court":4,"result":{"s":"completed","w":"A","g":[[21,16],[21,15]]}},
         {"n":21,"round":"R16","group":null,"a":14,"b":5,"day":1,"at":"09:45","court":1,"result":{"s":"completed","w":"B","g":[[18,21],[19,21]]}},
         {"n":22,"round":"R16","group":null,"a":9,"b":3,"day":1,"at":"09:45","court":2,"result":{"s":"completed","w":"B","g":[[20,22],[10,21]]}},
         {"n":23,"round":"R16","group":null,"a":21,"b":7,"day":1,"at":"09:45","court":3,"result":{"s":"completed","w":"B","g":[[15,21],[17,21]]}},
         {"n":24,"round":"R16","group":null,"a":13,"b":2,"day":1,"at":"09:45","court":4,"result":{"s":"completed","w":"B","g":[[21,14],[8,21],[18,21]]}},
         {"n":25,"round":"QF","group":null,"a":1,"b":6,"day":2,"at":"10:30","court":1,"live":{"first":"A","rallies":"ABABABABABAABABABABAABABABABAABABABABAABABABABABAABABABABA"}},
         {"n":26,"round":"QF","group":null,"a":20,"b":8,"day":2,"at":"10:30","court":2,"live":{"first":"B","rallies":"ABBABABABABABABABABABBABABABABABABABABABABABABAABABABA"}},
         {"n":27,"round":"QF","group":null,"a":5,"b":3,"day":2,"at":"11:15","court":1},
         {"n":28,"round":"QF","group":null,"a":7,"b":2,"day":2,"at":"11:15","court":2},
         {"n":29,"round":"SF","group":null,"a":null,"b":null,"day":3,"at":"09:30","court":1},
         {"n":30,"round":"SF","group":null,"a":null,"b":null,"day":3,"at":"09:30","court":2},
         {"n":31,"round":"F","group":null,"a":null,"b":null,"day":3,"at":"16:00","court":1}
       ]},
      {"key":"md","category":"MD","ageGroup":null,"format":"groups_knockout","ruleset":{"gamesToWin":2,"pointsToWin":21,"winBy":2,"pointCap":30,"intervalAt":11,"changeEndsInDecidingGameAt":11},"capacity":12,"feePaise":80000,"drawSeed":20271,"advance":2,
       "entries": [{"p":[1029,1030],"seed":1,"pay":"paid"},{"p":[1031,1032],"seed":2,"pay":"pending"},{"p":[1005,1033],"seed":3,"pay":"paid"},{"p":[1034,1035],"seed":4,"pay":"waived"},{"p":[1009,1036],"seed":null,"pay":"paid"},{"p":[1037,1038],"seed":null,"pay":"paid"},{"p":[1011,1012],"seed":null,"pay":"paid"},{"p":[1039,1040],"seed":null,"pay":"paid"},{"p":[1013,1041],"seed":null,"pay":"paid"},{"p":[1014,1020],"seed":null,"pay":"paid"},{"p":[1042,1022],"seed":null,"pay":"paid"},{"p":[1023,1043],"seed":null,"pay":"pending"}],
       "slots": [[1,"A"],[11,"A"],[8,"A"],[2,"B"],[10,"B"],[5,"B"],[3,"C"],[9,"C"],[7,"C"],[4,"D"],[12,"D"],[6,"D"]],
       "matches": [
         {"n":1,"round":"group","group":"A","a":11,"b":8,"day":1,"at":"10:30","court":1,"result":{"s":"completed","w":"B","g":[[13,21],[13,21]]}},
         {"n":2,"round":"group","group":"A","a":8,"b":1,"day":1,"at":"11:45","court":1,"result":{"s":"completed","w":"B","g":[[19,21],[22,24]]}},
         {"n":3,"round":"group","group":"A","a":1,"b":11,"day":1,"at":"13:00","court":1,"result":{"s":"completed","w":"A","g":[[12,21],[23,21],[21,9]]}},
         {"n":4,"round":"group","group":"B","a":10,"b":5,"day":1,"at":"11:00","court":2,"result":{"s":"completed","w":"B","g":[[22,20],[15,21],[18,21]]}},
         {"n":5,"round":"group","group":"B","a":5,"b":2,"day":1,"at":"12:15","court":2,"result":{"s":"completed","w":"B","g":[[9,21],[9,21]]}},
         {"n":6,"round":"group","group":"B","a":2,"b":10,"day":1,"at":"13:30","court":2,"result":{"s":"completed","w":"A","g":[[21,18],[21,15]]}},
         {"n":7,"round":"group","group":"C","a":9,"b":7,"day":1,"at":"11:00","court":3,"result":{"s":"completed","w":"B","g":[[13,21],[10,21]]}},
         {"n":8,"round":"group","group":"C","a":7,"b":3,"day":1,"at":"12:15","court":3,"result":{"s":"completed","w":"B","g":[[16,21],[18,21]]}},
         {"n":9,"round":"group","group":"C","a":3,"b":9,"day":1,"at":"13:30","court":3,"result":{"s":"completed","w":"A","g":[[21,11],[12,21],[21,12]]}},
         {"n":10,"round":"group","group":"D","a":12,"b":6,"day":1,"at":"10:30","court":4,"result":{"s":"completed","w":"B","g":[[10,21],[21,11],[19,21]]},"video":{"id":"DEMOVIDEO05","start":40}},
         {"n":11,"round":"group","group":"D","a":6,"b":4,"day":1,"at":"11:45","court":4,"result":{"s":"completed","w":"B","g":[[12,21],[11,21]]}},
         {"n":12,"round":"group","group":"D","a":4,"b":12,"day":1,"at":"13:00","court":4,"result":{"s":"completed","w":"A","g":[[21,10],[21,11]]}},
         {"n":13,"round":"QF","group":null,"a":1,"b":5,"day":2,"at":"09:00","court":1,"result":{"s":"completed","w":"A","g":[[21,14],[16,21],[21,11]]}},
         {"n":14,"round":"QF","group":null,"a":3,"b":6,"day":2,"at":"09:00","court":2,"result":{"s":"completed","w":"A","g":[[22,20],[21,15]]}},
         {"n":15,"round":"QF","group":null,"a":4,"b":7,"day":2,"at":"09:00","court":3,"result":{"s":"completed","w":"B","g":[[21,14],[16,21],[22,24]]}},
         {"n":16,"round":"QF","group":null,"a":2,"b":8,"day":2,"at":"09:00","court":4,"result":{"s":"completed","w":"A","g":[[21,15],[21,14]]}},
         {"n":17,"round":"SF","group":null,"a":1,"b":3,"day":2,"at":"16:00","court":1},
         {"n":18,"round":"SF","group":null,"a":7,"b":2,"day":2,"at":"16:00","court":2},
         {"n":19,"round":"F","group":null,"a":null,"b":null,"day":3,"at":"14:00","court":1}
       ]},
      {"key":"xd","category":"XD","ageGroup":null,"format":"knockout","ruleset":{"gamesToWin":2,"pointsToWin":15,"winBy":2,"pointCap":21,"intervalAt":8,"changeEndsInDecidingGameAt":8},"capacity":16,"feePaise":80000,"drawSeed":20272,"advance":null,
       "entries": [{"p":[1029,1101],"seed":1,"pay":"paid"},{"p":[1030,1102],"seed":2,"pay":"paid"},{"p":[1031,1103],"seed":3,"pay":"paid"},{"p":[1032,1104],"seed":4,"pay":"paid"},{"p":[1033,1105],"seed":null,"pay":"paid"},{"p":[1034,1106],"seed":null,"pay":"paid"},{"p":[1035,1107],"seed":null,"pay":"paid"},{"p":[1036,1108],"seed":null,"pay":"waived"},{"p":[1037,1109],"seed":null,"pay":"paid"},{"p":[1038,1110],"seed":null,"pay":"pending"},{"p":[1039,1111],"seed":null,"pay":"paid"},{"p":[1040,1112],"seed":null,"pay":"paid"}],
       "slots": [[1,null],[null,null],[5,null],[7,null],[4,null],[null,null],[12,null],[10,null],[8,null],[6,null],[null,null],[3,null],[11,null],[9,null],[null,null],[2,null]],
       "matches": [
         {"n":2,"round":"R16","group":null,"a":5,"b":7,"day":0,"at":"11:15","court":1,"result":{"s":"completed","w":"A","g":[[15,11],[17,15]]}},
         {"n":4,"round":"R16","group":null,"a":12,"b":10,"day":0,"at":"11:15","court":2,"result":{"s":"completed","w":"B","g":[[15,13],[10,15],[11,15]]}},
         {"n":5,"round":"R16","group":null,"a":8,"b":6,"day":0,"at":"11:15","court":3,"result":{"s":"completed","w":"B","g":[[9,15],[15,13],[14,16]]}},
         {"n":7,"round":"R16","group":null,"a":11,"b":9,"day":0,"at":"11:15","court":4,"result":{"s":"completed","w":"B","g":[[7,15],[11,15]]}},
         {"n":9,"round":"QF","group":null,"a":1,"b":5,"day":1,"at":"15:00","court":1,"result":{"s":"completed","w":"A","g":[[15,6],[13,15],[15,10]]}},
         {"n":10,"round":"QF","group":null,"a":4,"b":10,"day":1,"at":"15:00","court":2,"result":{"s":"completed","w":"A","g":[[13,15],[15,8],[18,16]]}},
         {"n":11,"round":"QF","group":null,"a":6,"b":3,"day":1,"at":"15:00","court":3,"result":{"s":"retired","w":"B","g":[[11,15],[5,7]]}},
         {"n":12,"round":"QF","group":null,"a":9,"b":2,"day":1,"at":"15:00","court":4,"result":{"s":"completed","w":"B","g":[[10,15],[13,15]]}},
         {"n":13,"round":"SF","group":null,"a":1,"b":4,"day":1,"at":"16:05","court":1,"result":{"s":"completed","w":"A","g":[[15,8],[12,15],[15,6]]}},
         {"n":14,"round":"SF","group":null,"a":3,"b":2,"day":1,"at":"16:05","court":2,"result":{"s":"completed","w":"A","g":[[15,10],[9,15],[15,9]]}},
         {"n":15,"round":"F","group":null,"a":1,"b":3,"day":1,"at":"17:10","court":1,"result":{"s":"completed","w":"A","g":[[15,7],[15,6]]},"video":{"id":"DEMOVIDEO01","start":95}}
       ]},
      {"key":"ws","category":"WS","ageGroup":null,"format":"round_robin","ruleset":{"gamesToWin":1,"pointsToWin":30,"winBy":1,"pointCap":30,"intervalAt":15,"changeEndsInDecidingGameAt":15},"capacity":6,"feePaise":50000,"drawSeed":20273,"advance":null,
       "entries": [{"p":[1101],"seed":1,"pay":"paid"},{"p":[1103],"seed":2,"pay":"paid"},{"p":[1102],"seed":null,"pay":"paid"},{"p":[1105],"seed":null,"pay":"waived"},{"p":[1108],"seed":null,"pay":"paid"}],
       "slots": [[1,null],[2,null],[4,null],[3,null],[5,null]],
       "matches": [
         {"n":1,"round":"league","group":null,"a":2,"b":5,"day":0,"at":"13:00","court":1,"result":{"s":"completed","w":"A","g":[[30,23]]}},
         {"n":2,"round":"league","group":null,"a":4,"b":3,"day":0,"at":"13:00","court":2,"result":{"s":"completed","w":"B","g":[[22,30]]}},
         {"n":3,"round":"league","group":null,"a":5,"b":1,"day":0,"at":"13:55","court":1,"result":{"s":"completed","w":"B","g":[[25,30]]}},
         {"n":4,"round":"league","group":null,"a":2,"b":4,"day":0,"at":"13:55","court":2,"result":{"s":"completed","w":"A","g":[[30,18]]}},
         {"n":5,"round":"league","group":null,"a":1,"b":3,"day":0,"at":"14:50","court":1,"result":{"s":"completed","w":"A","g":[[30,13]]}},
         {"n":6,"round":"league","group":null,"a":5,"b":4,"day":0,"at":"14:50","court":2,"result":{"s":"completed","w":"B","g":[[28,30]]}},
         {"n":7,"round":"league","group":null,"a":4,"b":1,"day":0,"at":"15:45","court":1,"result":{"s":"completed","w":"B","g":[[18,30]]}},
         {"n":8,"round":"league","group":null,"a":3,"b":2,"day":0,"at":"15:45","court":2,"result":{"s":"completed","w":"B","g":[[19,30]]}},
         {"n":9,"round":"league","group":null,"a":1,"b":2,"day":0,"at":"16:40","court":1,"result":{"s":"completed","w":"A","g":[[30,29]]},"video":{"id":"DEMOVIDEO02","start":null}},
         {"n":10,"round":"league","group":null,"a":3,"b":5,"day":0,"at":"16:40","court":2,"result":{"s":"completed","w":"A","g":[[30,17]]}}
       ]},
      {"key":"bs","category":"BS","ageGroup":"U19","format":"knockout","ruleset":{"gamesToWin":2,"pointsToWin":21,"winBy":2,"pointCap":30,"intervalAt":11,"changeEndsInDecidingGameAt":11},"capacity":8,"feePaise":50000,"drawSeed":20274,"advance":null,
       "entries": [{"p":[1201],"seed":1,"pay":"paid"},{"p":[1202],"seed":2,"pay":"paid"},{"p":[1203],"seed":null,"pay":"pending"},{"p":[1204],"seed":null,"pay":"paid"},{"p":[1205],"seed":null,"pay":"paid"},{"p":[1206],"seed":null,"pay":"paid"},{"p":[1207],"seed":null,"pay":"waived"},{"p":[1208],"seed":null,"pay":"paid"}],
       "slots": [[1,null],[8,null],[4,null],[5,null],[3,null],[7,null],[6,null],[2,null]],
       "matches": [
         {"n":1,"round":"QF","group":null,"a":1,"b":8,"day":2,"at":"13:00","court":1},
         {"n":2,"round":"QF","group":null,"a":4,"b":5,"day":2,"at":"13:00","court":2},
         {"n":3,"round":"QF","group":null,"a":3,"b":7,"day":2,"at":"13:00","court":3},
         {"n":4,"round":"QF","group":null,"a":6,"b":2,"day":2,"at":"13:00","court":4},
         {"n":5,"round":"SF","group":null,"a":null,"b":null,"day":2,"at":"14:15","court":1},
         {"n":6,"round":"SF","group":null,"a":null,"b":null,"day":2,"at":"14:15","court":2},
         {"n":7,"round":"F","group":null,"a":null,"b":null,"day":3,"at":"11:00","court":1}
       ]}
    ]
  }
  $spec$::jsonb;
  v_t := v_spec -> 'tournament';
  v_tid := (c_prefix || lpad(v_t ->> 'suffix', 12, '0'))::uuid;
  v_start := v_today + (v_t ->> 'startOffset')::integer;

  if exists (select 1 from public.tournaments x where x.id::text like c_prefix || '%' or x.slug = v_t ->> 'slug')
     or exists (select 1 from public.players x where x.id::text like c_prefix || '%')
     or exists (select 1 from public.venues x where x.name = v_t ->> 'venue' and x.city = c_city) then
    raise exception 'DEMO: the State Open demo (or part of it) is already in this database. Nothing was added. To start again, run supabase/demo/state-open-demo-remove.sql first, then this file.';
  end if;

  -- ---------------------------------------------------------------------------------------------- the tournament (a plain insert)
  insert into public.tournaments (id, slug, name, series_key, edition_year, level, region, city, district, venue, start_date, end_date,
                                  categories, age_groups, status, source, visibility, is_minor_signal)
    values (v_tid, v_t ->> 'slug', v_t ->> 'name', lower(v_t ->> 'name'), extract(year from v_start)::smallint, v_t ->> 'level', 'tamil_nadu',
            v_t ->> 'city', v_t ->> 'district', v_t ->> 'venue', v_start, v_start + (v_t ->> 'days')::integer - 1,
            array(select jsonb_array_elements_text(v_t -> 'categories')), array(select jsonb_array_elements_text(v_t -> 'ageGroups')),
            'published', 'admin', 'public', false);
  perform public.admin_set_tournament_listing_details(v_owner, v_tid, jsonb_build_object('organization', v_t ->> 'organization', 'entryFee', v_t ->> 'entryFee'), c_reason);
  perform public.admin_set_tournament_rules(v_owner, v_tid, v_t ->> 'rules', v_start + (v_t ->> 'deadlineOffset')::integer, c_reason);

  -- ---------------------------------------------------------------------------------------------- players
  -- Inserted unconfirmed (a player can never be created as adult_confirmed outside an admin action, D-012); the adults are then
  -- confirmed, get their club and district and are made public through the owner's own admin functions. One adult stays hidden on purpose.
  for pl in select value from jsonb_array_elements(v_spec -> 'players') loop
    v_pid := (c_prefix || lpad(pl ->> 'n', 12, '0'))::uuid;
    insert into public.players (id, display_name, name_normalized, identity_tier, age_status, is_provisional, created_source)
      values (v_pid, pl ->> 'name', lower(pl ->> 'name'), 'multi_token',
              case pl ->> 'age' when 'minor_suspected' then 'minor_suspected' else 'unknown' end, false, 'admin');
    if pl ->> 'age' = 'adult_confirmed' then v_adults := v_adults || v_pid; end if;
  end loop;
  perform public.admin_set_age_status(v_owner, v_adults, 'adult_confirmed', 'Made-up demo player for the dev preview (fictional, not a real person)', c_reason);
  for pl in select value from jsonb_array_elements(v_spec -> 'players') loop
    continue when pl ->> 'age' <> 'adult_confirmed';
    v_pid := (c_prefix || lpad(pl ->> 'n', 12, '0'))::uuid;
    perform public.admin_update_player_profile(v_owner, v_pid, pl ->> 'district', pl ->> 'club', null, c_reason);
    if (pl ->> 'public')::boolean then perform public.admin_update_player(v_owner, v_pid, '{"visibility": "public"}'::jsonb, c_reason); end if;
  end loop;

  -- ---------------------------------------------------------------------------------------------- the hall and its courts
  v_venue := (public.admin_save_venue(v_owner, null, jsonb_build_object('name', v_t ->> 'venue', 'city', c_city), c_reason) ->> 'id')::uuid;
  i := 0;
  for v_label in select value from jsonb_array_elements_text(v_spec -> 'courts') loop
    i := i + 1;
    v_res := public.admin_save_court(v_owner, null, jsonb_build_object('tournamentId', v_tid, 'venueId', v_venue, 'label', v_label, 'sort', i), c_reason);
    v_courts := v_courts || (v_res ->> 'id')::uuid;
  end loop;

  -- ---------------------------------------------------------------------------------------------- events, entries, draws, matches
  for ev in select value from jsonb_array_elements(v_spec -> 'events') loop
    v_record := jsonb_build_object('tournamentId', v_tid, 'category', ev -> 'category', 'ageGroup', ev -> 'ageGroup', 'format', ev -> 'format',
      'ruleset', ev -> 'ruleset', 'capacity', ev -> 'capacity', 'status', 'open');
    v_event := (public.admin_save_event(v_owner, null, v_record, c_reason) ->> 'id')::uuid;
    -- the fee only: registration on the site stays closed, the tournament is under way
    perform public.admin_set_event_registration(v_owner, v_event, jsonb_build_object('open', false, 'entryFeePaise', ev -> 'feePaise'), c_reason);

    v_entries := '{}';
    for en in select value from jsonb_array_elements(ev -> 'entries') loop
      select jsonb_agg(c_prefix || lpad(p.n, 12, '0') order by p.o) into v_players from jsonb_array_elements_text(en -> 'p') with ordinality as p(n, o);
      v_res := public.admin_add_entry(v_owner, v_event, jsonb_build_object('players', v_players, 'seed', en -> 'seed', 'status', 'confirmed'), c_reason);
      v_entries := v_entries || (v_res ->> 'id')::uuid;
      if en ->> 'pay' <> 'pending' then perform public.admin_set_entry_payment(v_owner, (v_res ->> 'id')::uuid, en ->> 'pay', c_reason); end if;
    end loop;

    -- the draw with its recorded random seed number, then published (immutable from now on)
    select jsonb_agg(jsonb_build_object('position', s.o, 'entryId', v_entries[(s.v ->> 0)::integer], 'group', s.v -> 1) order by s.o) into v_slots
      from jsonb_array_elements(ev -> 'slots') with ordinality as s(v, o);
    v_draw := (public.admin_save_draw(v_owner, v_event, jsonb_build_object('seed', ev -> 'drawSeed', 'slots', v_slots, 'advancePerGroup', ev -> 'advance'), c_reason) ->> 'id')::uuid;
    perform public.admin_publish_draw(v_owner, v_draw, c_reason);

    -- the order of play, in match-number order; a result is recorded and confirmed before the matches it leads to
    v_knockout := null;
    for mt in select value from jsonb_array_elements(ev -> 'matches') loop
      v_match := null;
      v_rev := null;
      if ev ->> 'format' = 'groups_knockout' and mt ->> 'round' <> 'group' then
        -- every group result is in: the whole knockout is made at once, as the admin does it; its first round knows its sides
        if v_knockout is null then
          select jsonb_agg(jsonb_build_object('roundCode', k.v -> 'round', 'matchNumber', k.v -> 'n',
                   'sideA', case when k.v ->> 'round' = mt ->> 'round' then v_entries[(k.v ->> 'a')::integer] end,
                   'sideB', case when k.v ->> 'round' = mt ->> 'round' then v_entries[(k.v ->> 'b')::integer] end) order by k.o) into v_knockout
            from jsonb_array_elements(ev -> 'matches') with ordinality as k(v, o)
           where k.v ->> 'round' <> 'group';
          perform public.admin_make_knockout(v_owner, v_event, v_knockout, c_reason);
        end if;
        select m.id, m.revision into v_match, v_rev from public.competition_matches m where m.event_id = v_event and m.match_number = (mt ->> 'n')::integer;
      end if;
      v_res := public.admin_save_match(v_owner, v_match, jsonb_build_object(
        'eventId', v_event,
        'roundCode', mt -> 'round',
        'matchNumber', mt -> 'n',
        'groupLabel', mt -> 'group',
        'sideA', v_entries[(mt ->> 'a')::integer],
        'sideB', v_entries[(mt ->> 'b')::integer],
        'scheduledAt', to_char(v_start + (mt ->> 'day')::integer, 'YYYY-MM-DD') || 'T' || (mt ->> 'at') || ':00+05:30',
        'courtId', v_courts[(mt ->> 'court')::integer]), v_rev, c_reason);
      v_match := (v_res ->> 'id')::uuid;
      v_rev := (v_res ->> 'revision')::integer;

      if mt ? 'result' then
        rs := mt -> 'result';
        v_loser := case rs ->> 'w' when 'A' then 'B' else 'A' end;
        select coalesce(jsonb_agg(jsonb_build_object('a', g.v -> 0, 'b', g.v -> 1) order by g.o), '[]'::jsonb) into v_games
          from jsonb_array_elements(rs -> 'g') with ordinality as g(v, o);
        v_res := public.admin_record_result(v_owner, v_match, jsonb_build_object(
          'status', rs -> 's', 'games', v_games,
          'walkoverWinner', case when rs ->> 's' = 'walkover' then rs ->> 'w' end,
          'retiringSide', case when rs ->> 's' = 'retired' then v_loser end), v_rev, c_reason);
        if v_res ->> 'winnerSide' is distinct from rs ->> 'w' then
          raise exception 'DEMO: match % of % has another winner than planned. Nothing was added.', mt ->> 'n', ev ->> 'key';
        end if;
        perform public.admin_confirm_result(v_owner, v_match, (v_res ->> 'revision')::integer, c_reason);
      end if;

      -- a match being played: started, the first server, then every rally, as the scorer's phone sends them
      if mt ? 'live' then
        perform public.admin_live_match_status(v_owner, v_match, '{"action": "start", "endStatus": null, "retiringSide": null}'::jsonb, v_rev, c_reason);
        v_first := mt -> 'live' ->> 'first';
        v_rallies := mt -> 'live' ->> 'rallies';
        perform public.admin_live_score(v_owner, v_match, jsonb_build_object('kind', 'first_server', 'side', v_first, 'key', 'state-open-demo-0', 'expectedSeq', 0));
        for i in 1 .. length(v_rallies) loop
          perform public.admin_live_score(v_owner, v_match, jsonb_build_object('kind', 'rally', 'side', substr(v_rallies, i, 1), 'key', 'state-open-demo-' || i, 'expectedSeq', i));
        end loop;
      end if;

      if mt ? 'video' then
        perform public.admin_set_match_video(v_owner, v_match, mt -> 'video' ->> 'id', (mt -> 'video' ->> 'start')::integer, c_reason);
      end if;
    end loop;

    -- the tournament is under way: no more entries
    perform public.admin_save_event(v_owner, v_event, v_record || jsonb_build_object('status', 'closed'), c_reason);
  end loop;

  perform app.audit(v_owner, 'demo_state_open_seed', 'tournaments', v_tid::text,
    jsonb_build_object('project_ref', c_development_project_ref, 'players', jsonb_array_length(v_spec -> 'players'), 'events', jsonb_array_length(v_spec -> 'events')), c_reason);
  perform app.mark_dirty('state open demo data', false);

  -- ---------------------------------------------------------------------------------------------- the public views now show it, and hide who must be hidden
  select count(*) into v_n from api.public_competition_events x where x.tournament_id = v_tid;
  if v_n <> jsonb_array_length(v_spec -> 'events') then raise exception 'DEMO: expected % public events, found %. Nothing was added.', jsonb_array_length(v_spec -> 'events'), v_n; end if;
  select count(*) into v_n from api.public_competition_matches x join api.public_competition_events e on e.id = x.event_id where e.tournament_id = v_tid;
  if v_n <> (select sum(jsonb_array_length(e.value -> 'matches')) from jsonb_array_elements(v_spec -> 'events') e) then
    raise exception 'DEMO: the public pages would show % matches, not the planned number. Nothing was added.', v_n;
  end if;
  select count(*) into v_n
    from api.public_competition_draw_slots s
    join jsonb_array_elements(v_spec -> 'players') p on p.value ->> 'name' in (s.player1_name, s.player2_name)
   where not (p.value ->> 'public')::boolean;
  if v_n <> 0 then raise exception 'DEMO: a protected player would be named on the site. Nothing was added.'; end if;

  raise notice 'DEMO: added the Demo Tamil Nadu State Open (made up): % players, % events. Remove it with supabase/demo/state-open-demo-remove.sql.',
    jsonb_array_length(v_spec -> 'players'), jsonb_array_length(v_spec -> 'events');
end
$demo$;

commit;
