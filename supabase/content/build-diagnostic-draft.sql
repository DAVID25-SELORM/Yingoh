-- Builds a DRAFT 150-question diagnostic form: 100 core (Part A), 30 clinical judgment (B), 10 prioritization (D).
-- The 10 medication-calculation slots (Part C, positions 131-140) are left empty on purpose: add the calculation
-- questions from Diagnostic Admin once a reviewer has approved them. Nothing is published or assigned here.
-- Run once, as an administrator: the profile id on the next line is the one the form is recorded under.
begin;
select set_config('request.jwt.claims', json_build_object('sub', '5b11d966-7566-4687-928d-0667ae9980cc', 'role', 'authenticated')::text, true);

do $$
declare
  f uuid;
  alloc record;
  r record;
  pos integer;
begin
  if exists (select 1 from public.diagnostic_forms where name = 'NCLEX Readiness Diagnostic') then
    raise notice 'The draft form already exists; nothing was changed.';
    return;
  end if;
  f := public.admin_diagnostic_create_form('NCLEX Readiness Diagnostic');
  perform public.admin_diagnostic_propose_items(f, 'nclex-readiness-1', 100);

  -- Part B: 30 clinical-judgment questions, spread over the six steps within each client-needs area.
  pos := 100;
  for alloc in select * from (values
    ('Management of Care', 3), ('Safety and Infection Prevention and Control', 4), ('Health Promotion and Maintenance', 2),
    ('Psychosocial Integrity', 3), ('Basic Care and Comfort', 2), ('Pharmacological and Parenteral Therapies', 4),
    ('Reduction of Risk Potential', 5), ('Physiological Adaptation', 7)) a(need, n)
  loop
    for r in
      select x.id, x.topic, x.cj from (
        select q.id, q.topic, q.clinical_judgment cj,
          row_number() over (partition by q.clinical_judgment order by md5(q.id::text || 'b')) within_step
        from public.questions q
        where q.client_need = alloc.need and public.diagnostic_question_ok(q)
          and q.clinical_judgment in ('Recognize Cues','Analyze Cues','Prioritize Hypotheses','Generate Solutions','Take Action','Evaluate Outcomes')
          and not exists (select 1 from public.diagnostic_items di where di.question_id = q.id)
      ) x order by x.within_step, md5(x.id::text || 'c') limit alloc.n
    loop
      pos := pos + 1;
      perform public.admin_diagnostic_set_item(f, pos, r.id, 'B', alloc.need, left(r.topic, 120), r.cj, null);
    end loop;
  end loop;

  -- Part D: 10 prioritization or delegation questions (8 Management of Care, 2 Physiological Adaptation).
  pos := 140;
  for alloc in select * from (values ('Management of Care', 8), ('Physiological Adaptation', 2)) a(need, n) loop
    for r in
      select q.id, q.topic, q.clinical_judgment cj from public.questions q
      where q.client_need = alloc.need and public.diagnostic_question_ok(q)
        and (q.topic ilike '%prioriti%' or q.topic ilike '%delegat%' or q.prompt ~* 'priorit|delegat|assign|should the nurse (see|assess|address|respond to|take|do) first|first action|first step')
        and not exists (select 1 from public.diagnostic_items di where di.question_id = q.id)
      order by md5(q.id::text || 'd') limit alloc.n
    loop
      pos := pos + 1;
      perform public.admin_diagnostic_set_item(f, pos, r.id, 'D', alloc.need, left(r.topic, 120),
        case when r.cj in ('Recognize Cues','Analyze Cues','Prioritize Hypotheses','Generate Solutions','Take Action','Evaluate Outcomes') then r.cj end, null);
    end loop;
  end loop;
end $$;
commit;
