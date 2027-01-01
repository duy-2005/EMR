-- EMR-HUP Migration 002: Allow lecturer/admin to manage patients, clinical_frames, and exercises

drop policy if exists "patients_manage_staff" on public.patients;
create policy "patients_manage_staff" on public.patients
  for all using (public.current_user_role() in ('lecturer', 'admin'))
  with check (public.current_user_role() in ('lecturer', 'admin'));

drop policy if exists "frames_manage_staff" on public.clinical_frames;
create policy "frames_manage_staff" on public.clinical_frames
  for all using (public.current_user_role() in ('lecturer', 'admin'))
  with check (public.current_user_role() in ('lecturer', 'admin'));

drop policy if exists "exercises_manage_staff" on public.exercises;
create policy "exercises_manage_staff" on public.exercises
  for all using (public.current_user_role() in ('lecturer', 'admin'))
  with check (public.current_user_role() in ('lecturer', 'admin'));
