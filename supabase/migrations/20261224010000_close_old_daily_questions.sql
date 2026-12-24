-- A daily question is only open on its own day. Earlier days' email links no longer show the question,
-- its answer or its explanation, and can no longer be answered. "Today" is read in the time zone the
-- delivery was scheduled in.
create or replace function public.get_daily_delivery(p_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.daily_question_deliveries; q public.questions; content jsonb;
begin
 select * into d from public.daily_question_deliveries where id=p_id and user_id=auth.uid();
 if not found then raise exception 'Assigned question unavailable'; end if;
 if d.scheduled_date < (now() at time zone d.timezone)::date then raise exception 'This daily question has closed'; end if;
 select * into q from public.questions where id=d.question_id and status='published';
 if not found then raise exception 'Assigned question unavailable'; end if;
 content:=jsonb_build_object('id',q.id,'topic',q.topic,'question_type',q.question_type,'prompt',q.prompt,'choices',q.choices);
 if d.answered_at is not null then content:=content||jsonb_build_object('correct_answer',q.correct_answer,'rationale',q.rationale,'strategy',q.strategy,'reference_url',q.reference_url,'correct_answer_explanation',q.correct_answer_explanation,'option_explanations',q.option_explanations,'immediate_response',q.immediate_response,'reference_urls',q.reference_urls,'reviewed_at',q.reviewed_at); end if;
 return jsonb_build_object('id',d.id,'scheduled_date',d.scheduled_date,'question',content,'answered_at',d.answered_at,'selected_answer',d.selected_answer,'is_correct',d.is_correct);
end $$;

create or replace function public.answer_daily_delivery(p_id uuid,p_ids text[]) returns jsonb language plpgsql security definer set search_path=public as $$
declare d public.daily_question_deliveries; q public.questions; chosen text[]; correct text[];
begin
 select * into d from public.daily_question_deliveries where id=p_id and user_id=auth.uid() for update;
 if not found then raise exception 'Assigned question unavailable'; end if;
 if d.scheduled_date < (now() at time zone d.timezone)::date then raise exception 'This daily question has closed'; end if;
 if d.answered_at is not null then return public.get_daily_delivery(p_id); end if;
 select * into q from public.questions where id=d.question_id and status='published';
 if not found then raise exception 'Assigned question unavailable'; end if;
 if p_ids is null or cardinality(p_ids)=0 or cardinality(p_ids)>100 or exists(select 1 from unnest(p_ids) v where v is null or not exists(select 1 from jsonb_array_elements(q.choices) c where c->>'id'=v)) then raise exception 'Select valid answer options'; end if;
 select array_agg(distinct v order by v) into chosen from unnest(p_ids) v;
 if q.question_type='mcq' and cardinality(chosen)<>1 then raise exception 'Select one answer'; end if;
 select array_agg(distinct v order by v) into correct from jsonb_array_elements_text(q.correct_answer->'ids') v;
 update public.daily_question_deliveries set selected_answer=jsonb_build_object('ids',chosen),is_correct=chosen=correct,answered_at=now(),updated_at=now(),status=case when status='sent' then 'answered' else status end where id=p_id;
 return public.get_daily_delivery(p_id);
end $$;

-- The shared daily-question list no longer exposes which questions ran on earlier days.
drop policy if exists "daily_questions_read_subscribers" on public.daily_questions;
create policy "daily_questions_read_subscribers" on public.daily_questions
  for select to authenticated
  using (date = current_date and public.has_daily_question_access());
