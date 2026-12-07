-- Expand profiles.faculty constraint to include all Varaždin faculties
-- (FOI, Sveučilište Sjever, Geotehnički fakultet GFV, Tekstilno-tehnološki fakultet TTF, Ostalo)

alter table public.profiles
  drop constraint if exists profiles_faculty_check;

alter table public.profiles
  add constraint profiles_faculty_check
  check (faculty is null or faculty in ('foi', 'sjever', 'gfv', 'ttf', 'other'));
