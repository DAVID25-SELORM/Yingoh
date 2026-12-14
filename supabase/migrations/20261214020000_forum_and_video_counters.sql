begin;
-- Members may not edit other people's threads or any video, so the app could not
-- save reply counts or view counts itself. The database now does the counting.

create function public.count_forum_reply() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    update public.forum_threads set reply_count=coalesce(reply_count,0)+1,last_reply_at=new.created_at where id=new.thread_id;
  else
    update public.forum_threads set reply_count=greatest(coalesce(reply_count,0)-1,0) where id=old.thread_id;
  end if;
  return null;
end $$;
revoke all on function public.count_forum_reply() from public,anon,authenticated;
create trigger forum_replies_count after insert or delete on public.forum_replies
  for each row execute function public.count_forum_reply();

create function public.record_video_view(p_video uuid) returns void
language sql security definer set search_path=public as $$
  update public.video_lessons set view_count=coalesce(view_count,0)+1
  where id=p_video and is_published and auth.uid() is not null;
$$;
revoke all on function public.record_video_view(uuid) from public,anon;
grant execute on function public.record_video_view(uuid) to authenticated;
commit;
