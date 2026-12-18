-- Starter drafts for the CPD, Educator, Leadership, Clinical Cases and Career programs.
-- Saved as DRAFTS only. They must be reviewed for clinical accuracy by a qualified person
-- and published by someone who is neither the author nor the last editor.
-- No accredited credit is claimed: points are 0 and no credit authority is recorded.
begin;
select set_config('request.jwt.claims', json_build_object('sub','29864639-26b8-42d2-b9f3-de6fe1c208fe','role','authenticated')::text, true);

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Hand hygiene: the five moments$q$, 'cpd', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='cpd'),
    $q$When and how to clean your hands to prevent healthcare-associated infection.$q$, $q$Healthcare-associated infections are spread mainly on the hands of staff. The World Health Organization describes five moments for hand hygiene:
1. Before touching a patient.
2. Before a clean or aseptic procedure.
3. After exposure to body fluids (or after removing gloves).
4. After touching a patient.
5. After touching the patient's surroundings.

Alcohol-based hand rub is the preferred method when hands are not visibly soiled; rub all surfaces for about 20 to 30 seconds until dry. Wash with soap and water for about 40 to 60 seconds when hands are visibly dirty or soiled with blood or body fluids, and after caring for a patient with suspected or confirmed Clostridioides difficile or other spore-forming organisms, because alcohol does not kill spores reliably.

Gloves do not replace hand hygiene. Clean your hands before putting gloves on for a clean procedure and after taking them off. Keep nails short, avoid artificial nails in clinical areas, and follow your facility policy on jewellery.$q$, $q$World Health Organization. WHO Guidelines on Hand Hygiene in Health Care (2009).
Centers for Disease Control and Prevention. Guideline for Hand Hygiene in Health-Care Settings.
Always follow your own facility's current infection prevention policy.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Hand hygiene: the five moments$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "A nurse has just finished caring for a client with C. difficile infection. Which is the best way to clean her hands?", "stage": "", "choices": ["Alcohol-based hand rub for 20 seconds", "Wash with soap and water", "Put on a fresh pair of gloves", "Wipe hands with a damp paper towel"], "correct": 1, "rationale": "Alcohol rub does not reliably kill C. difficile spores. Soap and water physically removes them."}, {"prompt": "Which of these is one of the five moments for hand hygiene?", "stage": "", "choices": ["After charting at the desk", "Before a clean or aseptic procedure", "After entering the break room", "Before reading the care plan"], "correct": 1, "rationale": "Before a clean or aseptic procedure is one of the five moments. The others are before touching a patient, after body fluid exposure, after touching a patient and after touching the patient's surroundings."}, {"prompt": "Hands are not visibly soiled and the nurse is about to touch a client. What is correct?", "stage": "", "choices": ["Skip hand hygiene because gloves will be worn", "Use alcohol-based hand rub and let it dry", "Rinse with water only", "Hand hygiene is needed only after the visit"], "correct": 1, "rationale": "Hand hygiene is needed before touching a patient, and gloves do not replace it. Alcohol rub is the preferred method for hands that are not visibly soiled."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Medication safety: the rights and high-alert medications$q$, 'cpd', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='cpd'),
    $q$Checks that prevent medication errors, and the drugs that need extra care.$q$, $q$Most medication errors can be prevented by a consistent routine. The commonly taught "rights" are: right patient, right drug, right dose, right route and right time, with right documentation, right reason and right response added in many curricula.

Use at least two patient identifiers (for example full name and date of birth) every time, never the room number. Check the medication label three times: when taking it from storage, when preparing it and at the bedside before giving it. Question any order that is unclear, illegible or unusual for the patient, and do not give the drug until it is clarified.

High-alert medications carry a higher risk of serious harm when used in error. Examples include insulin, anticoagulants such as heparin, opioids, concentrated electrolytes such as potassium chloride, and chemotherapy. Many facilities require an independent double check by a second nurse for these drugs. Report every error and near miss through your incident system so that the process can be fixed, not just the person.$q$, $q$Institute for Safe Medication Practices (ISMP). List of High-Alert Medications in Acute Care Settings.
The Joint Commission. National Patient Safety Goals (patient identification and medication safety).
Follow your own facility's medication policy.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Medication safety: the rights and high-alert medications$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which is an acceptable way to identify a client before giving a medication?", "stage": "", "choices": ["Room number and bed number", "Full name and date of birth", "Asking \"Are you Mr. Mensah?\"", "The name written on the door"], "correct": 1, "rationale": "Two unique identifiers such as full name and date of birth are required. Room numbers and leading questions are unreliable."}, {"prompt": "A prescriber orders a dose that is far higher than usual for the client. What should the nurse do first?", "stage": "", "choices": ["Give the dose and monitor", "Reduce the dose without telling anyone", "Hold the drug and clarify the order with the prescriber", "Ask a colleague to give it"], "correct": 2, "rationale": "An unusual or unclear order must be clarified before the drug is given."}, {"prompt": "Which medication is generally treated as high-alert?", "stage": "", "choices": ["Heparin", "Multivitamin tablet", "Calamine lotion", "Saline eye drops"], "correct": 0, "rationale": "Anticoagulants such as heparin, along with insulin, opioids, concentrated potassium chloride and chemotherapy, are high-alert drugs that often need an independent double check."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Sepsis: early recognition and first-hour actions$q$, 'cpd', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='cpd'),
    $q$Spot the signs of sepsis early and know what must happen quickly.$q$, $q$Sepsis is life-threatening organ dysfunction caused by the body's response to infection. Early recognition and treatment improve survival, so treat suspected sepsis as an emergency.

Cues to watch for: a known or suspected infection with fever or low temperature, fast heart rate, fast breathing, low or falling blood pressure, new confusion or drowsiness, reduced urine output, and mottled or cold skin. Older adults and people with weak immunity may not have a fever.

Actions commonly included in first-hour care, depending on your facility protocol: escalate at once to the provider or rapid response team; measure a lactate level; take blood cultures before antibiotics, as long as this does not delay antibiotics; give broad-spectrum antibiotics promptly; start intravenous crystalloid fluids for low blood pressure or high lactate (an initial volume of about 30 mL/kg is commonly recommended); and reassess often. If blood pressure stays low after fluids, the provider may start vasopressors with a target such as a mean arterial pressure of at least 65 mmHg.

Monitor vital signs, urine output and mental status closely and document the time of recognition and each action.$q$, $q$Evans L, et al. Surviving Sepsis Campaign: International Guidelines for Management of Sepsis and Septic Shock 2021. Critical Care Medicine.
Always follow your own facility's sepsis protocol, which may differ.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Sepsis: early recognition and first-hour actions$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which finding most suggests a client with pneumonia may be developing sepsis?", "stage": "", "choices": ["A mild cough", "New confusion with low blood pressure and fast breathing", "Appetite slightly reduced", "A normal temperature of 37 °C with no other change"], "correct": 1, "rationale": "New confusion, low blood pressure and fast breathing point to organ dysfunction, which is the hallmark of sepsis."}, {"prompt": "When should blood cultures be collected in suspected sepsis?", "stage": "", "choices": ["After 24 hours of antibiotics", "Before antibiotics, without delaying them", "Only if the fever continues", "Never, the diagnosis is clinical"], "correct": 1, "rationale": "Cultures should be taken before antibiotics where this does not delay treatment, because antibiotics can make cultures negative."}, {"prompt": "A nurse suspects sepsis. What is the best first step?", "stage": "", "choices": ["Wait for the next scheduled vital signs", "Escalate immediately to the provider or rapid response team", "Offer extra oral fluids", "Document and review at the end of the shift"], "correct": 1, "rationale": "Sepsis is time-critical. Escalate immediately so tests, fluids and antibiotics are started."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Reflective practice and keeping a CPD portfolio$q$, 'cpd', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='cpd'),
    $q$How to record learning so that it counts at licence renewal or revalidation.$q$, $q$Continuing professional development (CPD) is the learning you do to keep your practice safe and up to date. Regulators and employers expect you to record it, and most also want you to reflect on how it changed your practice.

Requirements differ by country and by board, so always check your own regulator. As one example, the Nursing and Midwifery Council in the UK asks for, over three years, 35 hours of CPD (including 20 hours of participatory learning), five pieces of practice-related feedback and five written reflective accounts, along with practice hours and a confirmation from a third party.

Keep for each activity: the title, provider, date, hours, what you learned, and evidence such as a certificate. A simple reflective model asks three questions: What happened or what did I learn? So what: why does it matter to my patients and practice? Now what: what will I do differently? Record the reflection soon after the activity and avoid any information that identifies a patient.

Use the Record external learning form in the CPD Centre to log courses completed elsewhere. Platform learning is assessed here, while external activities remain self-reported.$q$, $q$Nursing and Midwifery Council (UK). Revalidation requirements.
Rolfe G, Freshwater D, Jasper M. Critical Reflection in Nursing and the Helping Professions (2001).
Check your own licensing board for the rules that apply to you.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Reflective practice and keeping a CPD portfolio$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which is the best content for a CPD reflection?", "stage": "", "choices": ["The patient's full name and diagnosis", "What I learned, why it matters and what I will change", "A copy of the course slides", "Only the number of hours"], "correct": 1, "rationale": "A reflection explains the learning and the change in practice. It must not identify patients."}, {"prompt": "Who decides how many CPD hours you need to renew your licence?", "stage": "", "choices": ["Your colleagues", "Your licensing regulator or board", "The course provider", "The learning platform"], "correct": 1, "rationale": "Requirements are set by your regulator, so always check the current rules for your board."}, {"prompt": "Which record is most useful as CPD evidence?", "stage": "", "choices": ["A verbal agreement", "A certificate or attendance record showing provider, date and hours", "A photograph of the venue", "Nothing, because hours are self-declared"], "correct": 1, "rationale": "A certificate or attendance record that shows the provider, date and hours can be checked if you are audited."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Writing measurable learning outcomes with Bloom's taxonomy$q$, 'lesson', 'school',
    (select id from public.learning_taxonomy where kind='program' and code='educator'),
    $q$Turn "understand" into outcomes you can teach and assess.$q$, $q$A learning outcome states what a learner will be able to do by the end of a lesson. Good outcomes are specific and measurable, so you can teach to them and assess them.

The revised Bloom's taxonomy describes six levels of thinking, from lower to higher: remember, understand, apply, analyze, evaluate and create. Pair each level with an observable verb:
- Remember: list, name, recall.
- Understand: explain, describe, summarize.
- Apply: calculate, demonstrate, administer.
- Analyze: compare, differentiate, prioritize.
- Evaluate: justify, appraise, critique.
- Create: design, develop, construct.

Avoid vague verbs such as "know", "understand" or "appreciate" because you cannot observe them. A simple formula is: By the end of the session, the learner will be able to (verb) (content) (standard or condition). For example: "Calculate a paediatric weight-based dose correctly using the unit's reference chart."

Match the assessment to the level. An outcome at the apply level needs a task or case, not only a recall question. Aim for most nursing outcomes to reach apply or above, since NCLEX and clinical practice test judgment.$q$, $q$Anderson LW, Krathwohl DR (eds). A Taxonomy for Learning, Teaching, and Assessing: A Revision of Bloom's Taxonomy of Educational Objectives (2001).$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Writing measurable learning outcomes with Bloom's taxonomy$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which learning outcome is measurable?", "stage": "", "choices": ["Understand heart failure", "Appreciate patient safety", "Prioritize care for a client with heart failure using a case scenario", "Know the drug list"], "correct": 2, "rationale": "\"Prioritize\" is observable and can be assessed. \"Understand\", \"appreciate\" and \"know\" cannot be observed."}, {"prompt": "Which verb belongs to the \"analyze\" level?", "stage": "", "choices": ["List", "Differentiate", "Design", "Name"], "correct": 1, "rationale": "Differentiate (compare, prioritize) is an analyze-level verb. List and name are remember; design is create."}, {"prompt": "An outcome says \"Demonstrate a sterile dressing change\". What is the best assessment?", "stage": "", "choices": ["A multiple-choice question about dressings", "Observed skills check against a checklist", "An essay on wound healing", "A group discussion"], "correct": 1, "rationale": "A performance outcome needs a performance assessment. Observation with a checklist matches the level."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Writing good multiple-choice questions$q$, 'lesson', 'school',
    (select id from public.learning_taxonomy where kind='program' and code='educator'),
    $q$Item-writing rules that make questions fair and valid.$q$, $q$A well-written multiple-choice question tests an important idea clearly and fairly. Its parts are the stem (the question) and the options: one best answer and several distractors.

Good practice:
- Put the main idea in the stem and make it answerable without reading the options.
- Write one clearly best answer. Avoid disputes by checking it against a current reference.
- Use plausible distractors that reflect common misconceptions.
- Keep options similar in length, grammar and detail. A longer or more detailed option is often wrongly the key.
- Avoid "all of the above" and "none of the above", and avoid absolute words such as "always" and "never".
- Avoid negative stems such as "Which is NOT". If you must use one, emphasise the word.
- Test application and judgment (a short clinical scenario) rather than simple recall where possible.
- Do not give clues in one item that answer another.

After a test, review each item. If strong learners often miss it, or weak learners often get it right, the item may be flawed. Revise or retire it, and keep a record of changes.$q$, $q$Haladyna TM, Downing SM, Rodriguez MC. A review of multiple-choice item-writing guidelines for classroom assessment. Applied Measurement in Education 15(3), 2002.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Writing good multiple-choice questions$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which is a weakness in a multiple-choice item?", "stage": "", "choices": ["Plausible distractors", "The correct option is clearly longer than the others", "A short clinical scenario in the stem", "One best answer"], "correct": 1, "rationale": "A longer, more detailed option often gives away the key."}, {"prompt": "Why are \"all of the above\" options usually avoided?", "stage": "", "choices": ["They are too hard to mark", "A learner can answer using partial knowledge", "They need a longer stem", "They are not allowed in exams"], "correct": 1, "rationale": "If a learner knows two options are right, they can pick \"all of the above\" without knowing the rest."}, {"prompt": "After a test, an item is answered correctly mostly by low scorers and wrongly by high scorers. What should you do?", "stage": "", "choices": ["Keep it unchanged", "Review the item for flaws, such as a wrong key", "Add it to the next test twice", "Remove the high scorers' results"], "correct": 1, "rationale": "That pattern usually means the item is flawed, for example a mis-keyed answer or confusing wording."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Debriefing after simulation$q$, 'lesson', 'school',
    (select id from public.learning_taxonomy where kind='program' and code='educator'),
    $q$A simple structure for learning conversations after a simulated scenario.$q$, $q$Debriefing is where most of the learning in simulation happens. It is a guided conversation that helps learners reflect on what they did and why, and plan to improve.

Before the scenario, run a pre-brief: explain the aims, the roles, the equipment and the fiction contract. Create psychological safety by saying that the focus is learning and that what is said in the room stays in the room.

A common debrief has three phases:
1. Reactions: ask learners how they feel and let emotions settle.
2. Analysis: explore what happened, the thinking behind actions, and what went well and why. Use open questions such as "What were you thinking when...?" and link to objectives and clinical standards.
3. Summary: ask learners to state the key take-home points and how they will apply them in practice.

The facilitator speaks less than the learners. Be honest and respectful, not judgemental, and focus on actions rather than the person. Use video review only if it supports the objectives. Plan enough time; a debrief is often as long as the scenario or longer.$q$, $q$INACSL Healthcare Simulation Standards of Best Practice: Debriefing; Prebriefing.
Rudolph JW, Simon R, Dufresne RL, Raemer DB. There's no such thing as "nonjudgmental" debriefing. Simulation in Healthcare 1(1), 2006.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Debriefing after simulation$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "What is the main purpose of the pre-brief?", "stage": "", "choices": ["To grade the learners", "To set aims, roles and psychological safety before the scenario", "To reveal the diagnosis", "To shorten the debrief"], "correct": 1, "rationale": "The pre-brief prepares learners and establishes a safe learning environment."}, {"prompt": "Which statement is best at the analysis phase?", "stage": "", "choices": ["\"You did that wrong.\"", "\"What were you thinking when the heart rate rose?\"", "\"Everyone passed.\"", "\"We will skip this part.\""], "correct": 1, "rationale": "Open questions that explore thinking help learners reflect."}, {"prompt": "Who should do most of the talking in a good debrief?", "stage": "", "choices": ["The facilitator", "The learners", "The observers outside the room", "The technician"], "correct": 1, "rationale": "The facilitator guides, but learners should do most of the reflecting aloud."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Giving effective clinical feedback$q$, 'lesson', 'school',
    (select id from public.learning_taxonomy where kind='program' and code='educator'),
    $q$Feedback that learners can use right away.$q$, $q$Feedback is information about performance that helps a learner improve. It works best when it is timely, specific, based on what you saw, and focused on behaviour rather than character.

A practical structure is ask-tell-ask:
1. Ask: invite the learner to assess their own performance first ("How do you think that went?").
2. Tell: share what you observed, saying what went well and what to change, with a concrete example.
3. Ask: check understanding and agree a plan for the next attempt.

Tips:
- Give feedback soon after the event, in a private place when it is corrective.
- Describe the behaviour, not the person: "You did not check the second identifier" rather than "You are careless".
- Be specific and limit points to the most important one to three.
- Balance honesty with respect. Do not hide a safety concern; stop unsafe practice at once and discuss it afterwards.
- Agree on a next step and follow up.

Document formal feedback according to your programme's policy.$q$, $q$Ende J. Feedback in clinical medical education. JAMA 250(6), 1983.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Giving effective clinical feedback$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "What is the first step of ask-tell-ask?", "stage": "", "choices": ["Tell the learner what they did wrong", "Ask the learner to assess their own performance", "Write the grade", "Compare with another student"], "correct": 1, "rationale": "Starting with self-assessment engages the learner and shows where their view differs from yours."}, {"prompt": "Which feedback statement is most useful?", "stage": "", "choices": ["\"You are not good at this.\"", "\"You did not wash your hands before the dressing change; next time clean them first.\"", "\"Try harder.\"", "\"Everyone struggles.\""], "correct": 1, "rationale": "It describes a specific behaviour and gives a clear action."}, {"prompt": "A student is about to give a medication to the wrong patient. What should the educator do?", "stage": "", "choices": ["Wait until the end to give feedback", "Stop the action immediately, then discuss afterwards", "Let them learn from the mistake", "Report them without speaking to them"], "correct": 1, "rationale": "Patient safety comes first. Stop the unsafe action, then use feedback to learn from it."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Delegation and the five rights$q$, 'lesson', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='leadership'),
    $q$What the nurse may delegate, to whom, and what stays with the nurse.$q$, $q$Delegation means transferring responsibility for a task to another person while the nurse remains accountable for the outcome. The National Council of State Boards of Nursing and the American Nurses Association describe five rights of delegation:
1. Right task: the task is within the delegate's scope and is routine.
2. Right circumstance: the patient is stable and the setting is suitable.
3. Right person: the delegate has the training and competence.
4. Right direction and communication: clear instructions on what, how, limits and when to report.
5. Right supervision and evaluation: follow-up, feedback and review.

Tasks that depend on nursing judgment stay with the registered nurse: assessment, nursing diagnosis, planning, teaching, evaluating care and triage. Routine, predictable tasks such as bathing, taking vital signs on a stable client, and feeding a client without swallowing problems can often be delegated to unlicensed assistive personnel, according to local law and policy.

Always check your own scope-of-practice rules and employer policy, which vary. Do not delegate a task the person is not trained to do. If a delegate reports an abnormal finding, the nurse reassesses.$q$, $q$NCSBN and ANA. National Guidelines for Nursing Delegation. Journal of Nursing Regulation 7(1), 2016.
Check your board of nursing's rules on delegation.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Delegation and the five rights$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which task is most appropriate to delegate to a nursing assistant?", "stage": "", "choices": ["Assessing a client with new chest pain", "Taking routine vital signs on a stable client", "Teaching insulin self-injection", "Evaluating the effect of an analgesic"], "correct": 1, "rationale": "Routine, predictable tasks on stable clients can be delegated. Assessment, teaching and evaluation need nursing judgment."}, {"prompt": "Which is part of \"right supervision\"?", "stage": "", "choices": ["Leaving without further contact", "Following up and giving feedback after the task", "Assigning the task to the first available person", "Documenting for the assistant"], "correct": 1, "rationale": "The nurse stays accountable, so must follow up and evaluate."}, {"prompt": "After a delegated task, the assistant reports a client's blood pressure of 78/40. What does the nurse do?", "stage": "", "choices": ["Ask for a repeat in an hour", "Reassess the client promptly and act", "Tell the assistant to document it", "Assume the cuff is wrong"], "correct": 1, "rationale": "An abnormal finding needs the nurse's own assessment and action."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$SBAR and structured handoff$q$, 'lesson', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='leadership'),
    $q$A short, structured way to communicate a patient's condition.$q$, $q$Poor communication is a leading cause of patient harm. A structured format helps you say the important things briefly and in a predictable order. SBAR stands for:
- Situation: who you are, who the patient is, and the problem right now.
- Background: relevant history, admission reason, treatments and recent results.
- Assessment: what you think is happening, including vital signs and your level of concern.
- Recommendation: what you need, such as a review, an order or a transfer, and by when.

Example: "This is Nurse Ama on ward 3 about Mr. Boateng in bed 5. His blood pressure has fallen to 88/50 and his heart rate is 118. He had abdominal surgery this morning. I think he may be bleeding. I need you to review him now."

Before you call, gather vital signs, the chart, medication list and code status, and have the record in front of you. Repeat back any orders. At shift handoff, give the report at the bedside where possible, include the patient in the conversation, and highlight pending tasks and risks. Escalate using the chain of command if you do not get a timely response.$q$, $q$Institute for Healthcare Improvement. SBAR Tool: Situation-Background-Assessment-Recommendation.
The Joint Commission. Hand-off communications guidance.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$SBAR and structured handoff$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "In SBAR, which part states what you need from the provider?", "stage": "", "choices": ["Situation", "Background", "Assessment", "Recommendation"], "correct": 3, "rationale": "The recommendation states the request, such as a review, an order or a transfer."}, {"prompt": "Before calling a provider about a deteriorating client, what should the nurse have ready?", "stage": "", "choices": ["Only the room number", "Vital signs, relevant history and the chart", "A written apology", "Nothing, to save time"], "correct": 1, "rationale": "Having the data ready makes the call quick and accurate."}, {"prompt": "A provider gives a verbal order over the phone. What should the nurse do?", "stage": "", "choices": ["Write it and say nothing", "Write it down and read it back to confirm", "Ask a colleague to remember it", "Wait for a written order before acting in an emergency"], "correct": 1, "rationale": "Read-back confirms that the order was heard correctly."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Just culture and reporting errors$q$, 'lesson', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='leadership'),
    $q$How to respond fairly to errors so that people report them.$q$, $q$A just culture balances learning with accountability. It recognises that most errors come from system problems, but still holds people accountable for their choices. Three kinds of behaviour are commonly described:
- Human error: an unintentional slip or lapse. The response is to console the person and fix the system.
- At-risk behaviour: a choice where the risk is not recognised or is believed to be justified, such as a workaround. The response is coaching and removing incentives for the shortcut.
- Reckless behaviour: knowingly ignoring a substantial and unjustifiable risk. The response is disciplinary action.

Staff report errors and near misses only if they trust that the response will be fair. Reporting finds weak points before they cause harm. When an event happens: make the patient safe, tell the provider, report it using your incident system, document the facts (not blame) in the record and the incident report as policy requires, and take part in the review. Disclose to the patient and family according to policy.

Leaders should ask "What happened and why?" before "Who did it?", share learning, and follow up on the actions agreed.$q$, $q$Marx D. Patient Safety and the "Just Culture": A Primer for Health Care Executives (2001).
Follow your organisation's incident reporting and disclosure policy.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Just culture and reporting errors$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "A nurse mistakenly picks up the wrong vial because two similar labels were stored side by side. How is this best classified?", "stage": "", "choices": ["Reckless behaviour", "Human error, with a system fix needed", "Intentional harm", "At-risk behaviour that needs discipline"], "correct": 1, "rationale": "This is an unintentional slip made more likely by the system. Console the nurse and fix the storage."}, {"prompt": "Why do leaders encourage reporting of near misses?", "stage": "", "choices": ["To find who to blame", "To find weaknesses before they harm a patient", "To reduce paperwork", "To meet a quota"], "correct": 1, "rationale": "Near misses show where the system can fail, so it can be fixed before harm occurs."}, {"prompt": "What is the appropriate response to reckless behaviour in a just culture?", "stage": "", "choices": ["Coaching only", "Consoling the person", "Disciplinary action under policy", "No action"], "correct": 2, "rationale": "Knowingly ignoring a substantial risk calls for disciplinary action."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Managing conflict on the team$q$, 'lesson', 'clinical',
    (select id from public.learning_taxonomy where kind='program' and code='leadership'),
    $q$Five conflict styles and when each is useful.$q$, $q$Conflict is normal on busy clinical teams. How it is handled decides whether it becomes a problem or an opportunity. The Thomas-Kilmann model describes five styles, based on how much a person values their own goals and the relationship:
- Competing: firm and direct. Useful in an emergency or when a safety rule must be enforced.
- Collaborating: working together to meet both sides' needs. Best for important issues that need a lasting solution.
- Compromising: each gives up something. Useful for moderate issues under time pressure.
- Avoiding: stepping back. Useful briefly for trivial matters or to cool down, but harmful if the issue is important.
- Accommodating: giving way to keep peace. Useful when the issue matters more to the other person or to build goodwill.

Practical steps: choose a private time; describe the behaviour and its effect without blaming; listen to the other view; focus on shared goals such as patient safety; agree specific actions and follow up. Escalate to a manager or use your organisation's process if the issue involves harassment, discrimination or patient safety.$q$, $q$Thomas KW, Kilmann RH. Thomas-Kilmann Conflict Mode Instrument.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Managing conflict on the team$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which style is best when a colleague refuses to follow a critical safety rule during an emergency?", "stage": "", "choices": ["Avoiding", "Competing", "Accommodating", "Compromising"], "correct": 1, "rationale": "A firm, direct approach is justified when safety is at risk and time is short."}, {"prompt": "Which approach is most likely to give a lasting solution to an important disagreement?", "stage": "", "choices": ["Collaborating", "Avoiding", "Accommodating", "Ignoring it"], "correct": 0, "rationale": "Collaborating works to meet both sides' needs."}, {"prompt": "Which is the better way to raise a concern with a colleague?", "stage": "", "choices": ["Criticise them in front of the team", "Describe the behaviour and its effect in private", "Send a group message", "Wait until it is a formal complaint"], "correct": 1, "rationale": "Describing behaviour and impact privately keeps the focus on the problem, not the person."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Case: Postoperative client with falling blood pressure$q$, 'case', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='clinical'),
    $q$Work through the cues, analysis and actions for a client who may be bleeding after surgery.$q$, $q$A 58-year-old client is 6 hours after an open abdominal surgery. Pain was 4/10 and is now 8/10. The dressing is saturated with bright red blood. Vital signs: heart rate 118, blood pressure 88/50 (it was 124/78 two hours ago), respiratory rate 24, SpO2 94% on room air, temperature 36.4 °C. Skin is cool and pale, the client is restless, and urine output has been 10 mL over the last 2 hours.

Work through each stage of the case: recognise the cues, analyse them and decide on the action.$q$, $q$Tanner CA. Thinking like a nurse: a research-based model of clinical judgment in nursing. Journal of Nursing Education 45(6), 2006.
NCSBN. Clinical Judgment Measurement Model.
Follow your facility's rapid response and post-operative protocols.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Case: Postoperative client with falling blood pressure$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which findings are most concerning? Choose the best answer.", "stage": "Recognize cues", "choices": ["Temperature of 36.4 °C and SpO2 of 94%", "Heart rate 118, blood pressure 88/50, restlessness and low urine output", "Pain increased from 4 to 8 only", "Respiratory rate 24 only"], "correct": 1, "rationale": "A rising heart rate, falling blood pressure, restlessness and low urine output together are signs of shock."}, {"prompt": "Which condition is most likely?", "stage": "Analyze cues", "choices": ["Pain only, needing analgesia", "Hypovolemic shock from bleeding", "Anxiety", "Normal recovery"], "correct": 1, "rationale": "Bright red drainage, tachycardia, hypotension, cool skin and low urine output suggest hypovolemia from hemorrhage."}, {"prompt": "What is the best first action?", "stage": "Take action", "choices": ["Give the PRN analgesic and recheck in an hour", "Offer oral fluids", "Activate the rapid response or notify the surgeon immediately, give oxygen and maintain IV access", "Document the findings and reassess at the next routine check"], "correct": 2, "rationale": "This is an emergency. Escalate now, support breathing and keep IV access ready for fluid or blood."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Case: Heart failure with worsening breathlessness$q$, 'case', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='clinical'),
    $q$Recognise fluid overload, act, and evaluate the response.$q$, $q$A 72-year-old client with known heart failure comes to the clinic with increased shortness of breath for 3 days, needing three pillows to sleep. Weight is up 2.5 kg in 3 days. Findings: bilateral crackles at the lung bases, 2+ pitting edema of both legs, jugular vein distension, SpO2 92% on room air, heart rate 104, blood pressure 138/84.

Work through the stages.$q$, $q$Heidenreich PA, et al. 2022 AHA/ACC/HFSA Guideline for the Management of Heart Failure. Circulation 2022.
NCSBN. Clinical Judgment Measurement Model.
Follow the orders of the provider and your facility protocol.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Case: Heart failure with worsening breathlessness$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which cue most strongly suggests fluid overload?", "stage": "Recognize cues", "choices": ["Weight gain of 2.5 kg in 3 days with edema and crackles", "Blood pressure of 138/84", "Age 72", "Appetite change only"], "correct": 0, "rationale": "Rapid weight gain with edema, crackles and JVD indicates fluid retention."}, {"prompt": "What is the best immediate nursing action?", "stage": "Take action", "choices": ["Lay the client flat", "Sit the client upright, give oxygen as ordered and notify the provider", "Encourage large fluid intake", "Give a sedative"], "correct": 1, "rationale": "Upright positioning eases breathing, oxygen corrects low saturation, and the provider needs to be told."}, {"prompt": "Which finding best shows the treatment is working?", "stage": "Evaluate outcomes", "choices": ["Weight is increasing", "Urine output increases, weight falls and the lungs sound clearer", "Crackles are louder", "Edema is worse"], "correct": 1, "rationale": "Diuresis with falling weight and clearer lungs shows fluid is being removed."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Case: Diabetic ketoacidosis$q$, 'case', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='clinical'),
    $q$Recognise DKA and prioritise fluids, insulin and potassium.$q$, $q$A 19-year-old with type 1 diabetes arrives with 2 days of vomiting, abdominal pain and extreme thirst. Findings: deep, rapid breathing, fruity-smelling breath, dry mucous membranes, heart rate 122, blood pressure 96/58, blood glucose 520 mg/dL, ketones positive, serum potassium 4.9 mmol/L.

Work through the stages.$q$, $q$Kitabchi AE, et al. Hyperglycemic crises in adult patients with diabetes. Diabetes Care 32(7), 2009.
Follow your facility's DKA protocol and the provider's orders.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Case: Diabetic ketoacidosis$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which findings indicate diabetic ketoacidosis?", "stage": "Recognize cues", "choices": ["Slow, shallow breathing and cold sweats", "Deep, rapid breathing, fruity breath and a very high glucose with ketones", "Tremor and sweating with low glucose", "A normal glucose and thirst"], "correct": 1, "rationale": "Kussmaul breathing, fruity breath, very high glucose and ketones are typical for DKA."}, {"prompt": "What is typically started first?", "stage": "Prioritize hypotheses", "choices": ["A rapid insulin bolus only", "Intravenous isotonic fluids to correct dehydration", "Oral carbohydrate", "Potassium restriction"], "correct": 1, "rationale": "Dehydration is severe, so IV isotonic fluid is given first. Insulin infusion follows once potassium is checked."}, {"prompt": "The provider will start an insulin infusion. What must be checked first?", "stage": "Generate solutions", "choices": ["Serum potassium", "Serum calcium", "Hemoglobin A1c", "Urine colour"], "correct": 0, "rationale": "Insulin moves potassium into cells and can cause dangerous hypokalemia, so potassium must be known and replaced if low."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Case: Suspected acute ischemic stroke$q$, 'case', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='clinical'),
    $q$Recognise a stroke and prioritise the first steps.$q$, $q$A 67-year-old client has sudden right-sided facial droop, slurred speech and weak right arm. The spouse says the symptoms were noticed 40 minutes ago, and the client was last seen normal 1 hour ago. Blood pressure 182/98, glucose 110 mg/dL.

Work through the stages.$q$, $q$Powers WJ, et al. Guidelines for the Early Management of Patients With Acute Ischemic Stroke: 2019 update. Stroke 50(12), 2019.
Follow your facility's stroke protocol.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Case: Suspected acute ischemic stroke$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "Which information is most important to establish immediately?", "stage": "Recognize cues", "choices": ["The client's occupation", "The time the client was last known to be well", "Dietary history", "Insurance details"], "correct": 1, "rationale": "The last known well time decides eligibility for time-limited treatments."}, {"prompt": "What is the best first action?", "stage": "Take action", "choices": ["Give aspirin", "Activate the stroke alert and prepare for urgent brain imaging", "Give food and fluids", "Lower the blood pressure quickly with medication"], "correct": 1, "rationale": "Urgent imaging is needed to distinguish ischemic from hemorrhagic stroke before any treatment. Blood pressure is not lowered aggressively without orders."}, {"prompt": "Why should the client stay NPO until a swallow screen is done?", "stage": "Generate solutions", "choices": ["To reduce the risk of aspiration", "To prepare for surgery", "To lower blood sugar", "To prevent nausea only"], "correct": 0, "rationale": "Stroke can impair swallowing and put the client at risk of aspiration."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$The NCLEX-RN pathway for internationally educated nurses$q$, 'regulatory', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='career'),
    $q$The usual steps, and why you must check your own board first.$q$, $q$The path to taking the NCLEX-RN differs by state or territory board of nursing, so start by choosing the board where you want to be licensed and reading its requirements. The usual steps are:
1. Choose a board of nursing and read its rules for internationally educated nurses.
2. Have your education and licence reviewed. Many boards require a credential evaluation by an approved organisation, and some require proof of English proficiency.
3. Apply to the board. Complete the application, background checks and fees.
4. Register for the NCLEX with Pearson VUE and pay the exam fee. This is separate from the board application.
5. Receive your Authorization to Test (ATT) from the board once you are eligible. The ATT has an expiry date, so schedule soon after receiving it. You cannot book your exam without it.
6. Sit the exam at a testing centre, and respond to any board requests after passing.

Rules, fees and timelines change. Use only the official websites of the board, NCSBN and Pearson VUE, and beware of agents who promise guaranteed results or ask for payments to unofficial accounts.$q$, $q$National Council of State Boards of Nursing (NCSBN). NCLEX Registration information (ncsbn.org).
Your chosen state board of nursing's official requirements.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$The NCLEX-RN pathway for internationally educated nurses$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "What should you do first when planning to take the NCLEX-RN?", "stage": "", "choices": ["Book a test date", "Choose a board of nursing and read its requirements", "Pay an agent", "Wait for an ATT"], "correct": 1, "rationale": "Requirements differ by board, so the board decides the steps and documents."}, {"prompt": "What do you need before you can schedule your exam?", "stage": "", "choices": ["A job offer", "An Authorization to Test (ATT)", "A visa", "A reference letter"], "correct": 1, "rationale": "The ATT is issued by the board once eligible and is required to schedule."}, {"prompt": "Which is a warning sign of a scam?", "stage": "", "choices": ["An official board website", "A guarantee of passing for a payment to a personal account", "Fees paid through the official portal", "Instructions in your board's application"], "correct": 1, "rationale": "No one can guarantee a pass, and official fees go through official channels."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Preparing for a nursing job interview$q$, 'lesson', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='career'),
    $q$Answer behavioural questions with the STAR method.$q$, $q$Nursing interviews often use behavioural questions such as "Tell me about a time when you handled a difficult patient". A good way to answer is the STAR method:
- Situation: briefly set the scene.
- Task: say what your responsibility was.
- Action: describe what you did, focusing on your own part.
- Result: state what happened and what you learned.

Prepare three or four stories from your clinical experience: a time you prioritised under pressure, communicated with a difficult family member, made or caught an error, and worked in a team. Never include information that identifies a patient.

Before the interview: read about the employer and unit; check the job description; prepare questions about orientation, staffing ratios, shifts and support for new nurses; have your documents and references ready. For online interviews test your camera and connection, and choose a quiet room.

At the interview, arrive early, dress professionally, listen to the full question, keep answers to about two minutes, be honest about what you do not know, and say how you would find out. Afterwards, send a short thank-you message.$q$, $q$Use your own professional experience. No single official source applies; follow the employer's instructions.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Preparing for a nursing job interview$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "What does the \"R\" in STAR stand for?", "stage": "", "choices": ["Reason", "Result", "Role", "Review"], "correct": 1, "rationale": "STAR means Situation, Task, Action, Result."}, {"prompt": "Which is the best way to include a patient example in your answer?", "stage": "", "choices": ["Use the patient's full name", "Describe the situation without identifying details", "Avoid all examples", "Share the diagnosis and room number"], "correct": 1, "rationale": "Protect patient confidentiality by removing identifying details."}, {"prompt": "You are asked about a clinical skill you have not performed. What is best?", "stage": "", "choices": ["Pretend you have done it", "Be honest, and explain how you would learn and be supervised", "Change the subject", "Say it is not your job"], "correct": 1, "rationale": "Honesty and a plan for safe learning show professional judgment."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Licensure by endorsement and the Nurse Licensure Compact$q$, 'regulatory', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='career'),
    $q$How a licence can be moved or used across states.$q$, $q$After you pass the NCLEX and are licensed in one state, you may want to work in another. There are two common routes:
- Licensure by endorsement: you apply to the new state's board, which verifies your existing licence and checks its own requirements. Each board has its own fees and rules.
- Multistate licence under the Nurse Licensure Compact (NLC): a nurse whose primary state of residence is a compact state and who holds a multistate licence there can practise in other compact states without applying for a separate licence in each. If you move your primary residence to another compact state, you apply for a new multistate licence in that state.

Not all states are members of the compact, and membership changes. Some boards issue a single-state licence if the nurse does not meet the compact's standards.

When practising in a state, you must follow the law of the state where the patient is located. Telehealth across state lines also depends on these rules. Keep your licence active by completing any renewal and continuing education the board requires, and update your address with the board.$q$, $q$National Council of State Boards of Nursing. Nurse Licensure Compact (nursecompact.com).
Your board of nursing's rules on endorsement.$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Licensure by endorsement and the Nurse Licensure Compact$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "A multistate licence under the compact allows a nurse to", "stage": "", "choices": ["Practise in any country", "Practise in other compact states without a separate licence each", "Practise without any renewal", "Skip the NCLEX"], "correct": 1, "rationale": "The compact allows practice in other participating states under one multistate licence."}, {"prompt": "Which route involves a new board verifying your existing licence?", "stage": "", "choices": ["Endorsement", "Reciprocity of the exam", "Honorary licence", "None"], "correct": 0, "rationale": "Licensure by endorsement relies on the new board verifying your current licence."}, {"prompt": "Where must you follow the law when giving care?", "stage": "", "choices": ["Where you are licensed only", "Where the patient is located", "Where your employer is headquartered", "Where you trained"], "correct": 1, "rationale": "The practice laws of the state where the patient is located apply."}]$q$::jsonb from new_item;

with new_item as (
  insert into public.learning_items(title, kind, audience, program_id, summary, body, references_text, next_review_on, hours, points, credit_authority, pass_score, status)
  select $q$Communication and professionalism in US healthcare$q$, 'lesson', 'nclex',
    (select id from public.learning_taxonomy where kind='program' and code='career'),
    $q$Expectations that often differ from nurses' prior settings.$q$, $q$Many internationally educated nurses find that practising in the United States involves differences in culture and expectations. Knowing these early helps you settle in.

- Patient autonomy and informed consent: patients have the right to understand and decide about their care, including refusing it. Explain clearly and respect their choice, and document it.
- Direct, clear communication: speak up respectfully about concerns and use a chain of command if a safety concern is not resolved. Asking questions is a sign of safe practice, not weakness.
- Scope of practice and delegation: follow the rules of your licence and your employer's policy.
- Documentation: if it is not documented, it is considered not done. Document facts, times and patient responses clearly.
- Privacy: protect patient information under the Health Insurance Portability and Accountability Act (HIPAA). Do not discuss patients in public areas or on personal social media.
- Language and interpreters: use a qualified interpreter, not a family member, for important conversations with patients who have limited English.
- Teamwork: use first names or titles as the unit does, ask for feedback and accept it positively.

Seek a mentor or preceptor during orientation, and use your employer's resources for language and cultural support.$q$, $q$U.S. Department of Health and Human Services. HIPAA Privacy Rule summary.
ANA. Code of Ethics for Nurses with Interpretive Statements (2015).$q$, date '2027-06-18', 0.5, 0, '', 66, 'draft'
  where not exists (select 1 from public.learning_items where title = $q$Communication and professionalism in US healthcare$q$)
  returning id)
insert into public.learning_assessments(item_id, questions)
select id, $q$[{"prompt": "A patient with capacity declines a treatment. What is the nurse's best response?", "stage": "", "choices": ["Give it anyway", "Explain the benefits and risks, respect the decision and document it", "Tell the family to persuade them", "Ignore the refusal"], "correct": 1, "rationale": "Patients have the right to refuse. The nurse informs, respects and documents, and informs the provider."}, {"prompt": "Which is the best way to communicate with a patient who has limited English for a consent discussion?", "stage": "", "choices": ["Use a family member", "Use a qualified interpreter", "Use gestures only", "Skip the discussion"], "correct": 1, "rationale": "A qualified interpreter reduces the risk of errors and protects privacy."}, {"prompt": "Which action protects privacy?", "stage": "", "choices": ["Discussing a case in the lift", "Posting about a patient without a name", "Discussing patient information only where needed and in private", "Sharing a patient's photo with friends"], "correct": 2, "rationale": "Patient information should be shared only as needed for care and in private settings."}]$q$::jsonb from new_item;

commit;
