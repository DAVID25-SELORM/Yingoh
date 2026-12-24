-- Spread the correct answers of the draft calculation questions across A to D (they were all B or C),
-- and correct one wrong-option explanation in the furosemide question. Only rows that are still
-- untouched drafts are changed, so a reviewer's edits or approval are never overwritten.
begin;

update public.questions set
  choices = $q$[{"id": "a", "text": "0.25 mL"}, {"id": "b", "text": "1 mL"}, {"id": "c", "text": "0.5 mL"}, {"id": "d", "text": "2 mL"}]$q$::jsonb,
  correct_answer = $q${"ids": ["c"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": false, "explanation": "This would give only 2,500 units, half of the ordered dose."}, "b": {"is_correct": false, "explanation": "This would give 10,000 units, double the ordered dose."}, "c": {"is_correct": true, "explanation": "5,000 units / 10,000 units per mL = 0.5 mL, which delivers exactly 5,000 units."}, "d": {"is_correct": false, "explanation": "This would give 20,000 units, four times the ordered dose. Heparin errors can cause serious bleeding."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$A client is prescribed heparin 5,000 units subcutaneously. The vial is labeled 10,000 units/mL. How many mL will the nurse administer? (Round to the nearest tenth if needed.)$q$
  and choices = $q$[{"id": "a", "text": "0.25 mL"}, {"id": "b", "text": "0.5 mL"}, {"id": "c", "text": "1 mL"}, {"id": "d", "text": "2 mL"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "10 mL"}, {"id": "b", "text": "2 mL"}, {"id": "c", "text": "5 mL"}, {"id": "d", "text": "20 mL"}]$q$::jsonb,
  correct_answer = $q${"ids": ["a"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": true, "explanation": "250 mg / 125 mg x 5 mL = 10 mL, which delivers 250 mg."}, "b": {"is_correct": false, "explanation": "This would give only 50 mg. It comes from forgetting to multiply by the 5 mL in the label."}, "c": {"is_correct": false, "explanation": "This would give 125 mg, half of the ordered dose."}, "d": {"is_correct": false, "explanation": "This would give 500 mg, double the ordered dose."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$The prescriber orders amoxicillin 250 mg orally. The suspension is labeled 125 mg/5 mL. How many mL will the nurse give?$q$
  and choices = $q$[{"id": "a", "text": "2 mL"}, {"id": "b", "text": "5 mL"}, {"id": "c", "text": "10 mL"}, {"id": "d", "text": "20 mL"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "8 mL/hour"}, {"id": "b", "text": "100 mL/hour"}, {"id": "c", "text": "250 mL/hour"}, {"id": "d", "text": "125 mL/hour"}]$q$::jsonb,
  correct_answer = $q${"ids": ["d"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": false, "explanation": "This rate would take 125 hours. It comes from dividing hours by volume instead of volume by hours."}, "b": {"is_correct": false, "explanation": "This rate would finish in 10 hours, faster than ordered."}, "c": {"is_correct": false, "explanation": "This rate would finish in 4 hours, twice as fast as ordered."}, "d": {"is_correct": true, "explanation": "1,000 mL / 8 hours = 125 mL/hour."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$A client is to receive 1,000 mL of 0.9% sodium chloride over 8 hours by infusion pump. At what rate in mL/hour will the nurse set the pump?$q$
  and choices = $q$[{"id": "a", "text": "8 mL/hour"}, {"id": "b", "text": "100 mL/hour"}, {"id": "c", "text": "125 mL/hour"}, {"id": "d", "text": "250 mL/hour"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "15 gtt/min"}, {"id": "b", "text": "31 gtt/min"}, {"id": "c", "text": "62 gtt/min"}, {"id": "d", "text": "125 gtt/min"}]$q$::jsonb,
  correct_answer = $q${"ids": ["b"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": false, "explanation": "This rate would infuse only 240 mL in 4 hours, so the solution would run too slowly."}, "b": {"is_correct": true, "explanation": "500 mL x 15 gtt/mL / 240 minutes = 31.25, rounded to 31 gtt/min."}, "c": {"is_correct": false, "explanation": "This rate would infuse about 990 mL in 4 hours, double the ordered volume."}, "d": {"is_correct": false, "explanation": "125 is the rate in mL/hour for a pump. It is not a drop rate and would be far too fast by gravity."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$A client is to receive 500 mL of an IV solution over 4 hours by gravity. The drop factor is 15 gtt/mL. How many drops per minute will the nurse regulate? (Round to the nearest whole number.)$q$
  and choices = $q$[{"id": "a", "text": "15 gtt/min"}, {"id": "b", "text": "31 gtt/min"}, {"id": "c", "text": "62 gtt/min"}, {"id": "d", "text": "125 gtt/min"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "30 mg"}, {"id": "b", "text": "135 mg"}, {"id": "c", "text": "90 mg"}, {"id": "d", "text": "270 mg"}]$q$::jsonb,
  correct_answer = $q${"ids": ["c"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": false, "explanation": "This would be 90 mg per day, only a third of the ordered daily dose."}, "b": {"is_correct": false, "explanation": "This comes from dividing the daily dose by 2 instead of 3 and would give 405 mg per day."}, "c": {"is_correct": true, "explanation": "15 mg x 18 kg = 270 mg per day; 270 mg / 3 doses = 90 mg per dose."}, "d": {"is_correct": false, "explanation": "This is the whole daily dose given at one time, which would total 810 mg per day."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$A child weighs 18 kg. The prescriber orders an antibiotic 15 mg/kg/day divided equally every 8 hours. How many mg will the nurse give per dose?$q$
  and choices = $q$[{"id": "a", "text": "30 mg"}, {"id": "b", "text": "90 mg"}, {"id": "c", "text": "135 mg"}, {"id": "d", "text": "270 mg"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "4 mL"}, {"id": "b", "text": "0.4 mL"}, {"id": "c", "text": "2.5 mL"}, {"id": "d", "text": "40 mL"}]$q$::jsonb,
  correct_answer = $q${"ids": ["a"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": true, "explanation": "40 mg / 10 mg per mL = 4 mL."}, "b": {"is_correct": false, "explanation": "This would give only 4 mg, a decimal-point error that under-treats the client."}, "c": {"is_correct": false, "explanation": "This would give only 25 mg, less than the ordered 40 mg."}, "d": {"is_correct": false, "explanation": "This would give 400 mg, ten times the ordered dose."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$The prescriber orders furosemide 40 mg IV push. The vial is labeled 10 mg/mL. How many mL will the nurse draw up?$q$
  and choices = $q$[{"id": "a", "text": "0.4 mL"}, {"id": "b", "text": "2.5 mL"}, {"id": "c", "text": "4 mL"}, {"id": "d", "text": "40 mL"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "1.2 mL/hour"}, {"id": "b", "text": "24 mL/hour"}, {"id": "c", "text": "120 mL/hour"}, {"id": "d", "text": "12 mL/hour"}]$q$::jsonb,
  correct_answer = $q${"ids": ["d"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": false, "explanation": "This would run 120 units/hour, a tenth of the ordered dose."}, "b": {"is_correct": false, "explanation": "This rate would deliver 2,400 units/hour, double the order."}, "c": {"is_correct": false, "explanation": "This rate would deliver 12,000 units/hour, ten times the order."}, "d": {"is_correct": true, "explanation": "25,000 units / 250 mL = 100 units/mL; 1,200 units/hour / 100 units/mL = 12 mL/hour."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$A heparin infusion contains 25,000 units in 250 mL. The prescriber orders 1,200 units/hour. At what rate in mL/hour will the nurse set the pump?$q$
  and choices = $q$[{"id": "a", "text": "1.2 mL/hour"}, {"id": "b", "text": "12 mL/hour"}, {"id": "c", "text": "24 mL/hour"}, {"id": "d", "text": "120 mL/hour"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "56 kg"}, {"id": "b", "text": "70 kg"}, {"id": "c", "text": "77 kg"}, {"id": "d", "text": "338.8 kg"}]$q$::jsonb,
  correct_answer = $q${"ids": ["b"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": false, "explanation": "56 kg is about 123 lb, not 154 lb."}, "b": {"is_correct": true, "explanation": "154 lb / 2.2 = 70 kg."}, "c": {"is_correct": false, "explanation": "This comes from halving the pounds. A kilogram is 2.2 lb, not 2 lb."}, "d": {"is_correct": false, "explanation": "This comes from multiplying instead of dividing by 2.2 and gives an impossible weight."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$A client weighs 154 pounds. The nurse needs the weight in kilograms to calculate a dose. What is the weight in kg? (1 kg = 2.2 lb)$q$
  and choices = $q$[{"id": "a", "text": "56 kg"}, {"id": "b", "text": "70 kg"}, {"id": "c", "text": "77 kg"}, {"id": "d", "text": "338.8 kg"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "2 tablets"}, {"id": "b", "text": "1 tablet"}, {"id": "c", "text": "4 tablets"}, {"id": "d", "text": "0.5 tablet"}]$q$::jsonb,
  correct_answer = $q${"ids": ["a"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": true, "explanation": "0.1 mg = 100 mcg; 100 mcg / 50 mcg per tablet = 2 tablets."}, "b": {"is_correct": false, "explanation": "1 tablet is 50 mcg or 0.05 mg, half of the ordered 0.1 mg."}, "c": {"is_correct": false, "explanation": "4 tablets is 200 mcg or 0.2 mg, double the ordered dose."}, "d": {"is_correct": false, "explanation": "Half a tablet is 25 mcg, one quarter of the ordered dose."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$The prescriber orders levothyroxine 0.1 mg orally. The tablets available are 50 mcg each. How many tablets will the nurse give?$q$
  and choices = $q$[{"id": "a", "text": "1 tablet"}, {"id": "b", "text": "2 tablets"}, {"id": "c", "text": "4 tablets"}, {"id": "d", "text": "0.5 tablet"}]$q$::jsonb;

update public.questions set
  choices = $q$[{"id": "a", "text": "0.5 mL"}, {"id": "b", "text": "2.8 mL"}, {"id": "c", "text": "11.3 mL"}, {"id": "d", "text": "5.6 mL"}]$q$::jsonb,
  correct_answer = $q${"ids": ["d"]}$q$::jsonb,
  option_explanations = $q${"a": {"is_correct": false, "explanation": "This would give only 16 mg of acetaminophen. It comes from not multiplying the dose by the child's weight."}, "b": {"is_correct": false, "explanation": "This would give about 90 mg, half the ordered 180 mg."}, "c": {"is_correct": false, "explanation": "This would give about 360 mg, double the ordered dose."}, "d": {"is_correct": true, "explanation": "15 mg x 12 kg = 180 mg; 180 mg / 160 mg x 5 mL = 5.625 mL, rounded to 5.6 mL."}}$q$::jsonb
where source_batch = 'diagnostic-calculations-01' and status = 'draft' and clinical_review_status = 'pending'
  and prompt = $q$A child weighs 12 kg. The prescriber orders acetaminophen 15 mg/kg orally. The suspension is labeled 160 mg/5 mL. How many mL will the nurse give? (Round to the nearest tenth.)$q$
  and choices = $q$[{"id": "a", "text": "0.5 mL"}, {"id": "b", "text": "2.8 mL"}, {"id": "c", "text": "5.6 mL"}, {"id": "d", "text": "11.3 mL"}]$q$::jsonb;

commit;
