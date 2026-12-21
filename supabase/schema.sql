create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer', 'staff', 'admin')),
  display_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  price_inr integer not null check (price_inr >= 0),
  default_duration_minutes integer not null check (default_duration_minutes between 15 and 480),
  active boolean not null default true,
  sort_order integer not null default 0
);

create table if not exists public.staff_availability (
  staff_id uuid not null references public.profiles(user_id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  enabled boolean not null default true,
  opens_at time not null default time '08:00',
  closes_at time not null default time '01:00',
  primary key (staff_id, weekday),
  check (opens_at <> closes_at)
);

create table if not exists public.staff_service_durations (
  staff_id uuid not null references public.profiles(user_id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  duration_minutes integer not null check (duration_minutes between 15 and 480),
  active boolean not null default true,
  primary key (staff_id, service_id)
);

create table if not exists public.daily_queue_counters (
  business_date date primary key,
  last_number integer not null default 0 check (last_number >= 0)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  booking_code text not null unique,
  business_date date not null,
  queue_number integer not null check (queue_number > 0),
  service_id uuid not null references public.services(id),
  staff_id uuid not null references public.profiles(user_id),
  customer_name text not null,
  customer_phone text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 15 and 480),
  status text not null default 'booked'
    check (status in ('booked', 'arrived', 'in_service', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (business_date, queue_number),
  check (ends_at > starts_at)
);

create index if not exists appointments_staff_time_idx
  on public.appointments (staff_id, starts_at, ends_at)
  where status <> 'cancelled';
create index if not exists appointments_business_date_idx
  on public.appointments (business_date, starts_at)
  where status <> 'cancelled';

insert into public.services (slug, name, price_inr, default_duration_minutes, sort_order)
values
  ('signature-cut', 'Signature Cut', 1200, 45, 1),
  ('colour-considered', 'Colour, Considered', 3500, 90, 2),
  ('reset-treatment', 'The Reset Treatment', 2000, 60, 3)
on conflict (slug) do nothing;

create or replace function public.seed_service_for_existing_staff()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.active then
    insert into public.staff_service_durations (staff_id, service_id, duration_minutes)
    select p.user_id, new.id, new.default_duration_minutes
    from public.profiles p
    where p.role in ('staff', 'admin') and p.active
    on conflict (staff_id, service_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists services_seed_existing_staff on public.services;
create trigger services_seed_existing_staff
after insert on public.services
for each row execute function public.seed_service_for_existing_staff();

create or replace function public.seed_staff_defaults()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role in ('staff', 'admin') and new.active then
    insert into public.staff_availability (staff_id, weekday, enabled, opens_at, closes_at)
    select new.user_id, days.weekday, true, time '08:00', time '01:00'
    from generate_series(0, 6) as days(weekday)
    on conflict (staff_id, weekday) do nothing;

    insert into public.staff_service_durations (staff_id, service_id, duration_minutes)
    select new.user_id, id, default_duration_minutes
    from public.services
    where active
    on conflict (staff_id, service_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_seed_staff_defaults on public.profiles;
create trigger profiles_seed_staff_defaults
after insert or update of role, active on public.profiles
for each row execute function public.seed_staff_defaults();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  v_name := nullif(trim(new.raw_user_meta_data ->> 'full_name'), '');
  if v_name is null then
    v_name := split_part(coalesce(new.email, 'Salon guest'), '@', 1);
  end if;

  insert into public.profiles (user_id, role, display_name)
  values (new.id, 'customer', v_name)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists salon_after_auth_user_created on auth.users;
create trigger salon_after_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.staff_availability enable row level security;
alter table public.staff_service_durations enable row level security;
alter table public.daily_queue_counters enable row level security;
alter table public.appointments enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.services from anon, authenticated;
revoke all on table public.staff_availability from anon, authenticated;
revoke all on table public.staff_service_durations from anon, authenticated;
revoke all on table public.daily_queue_counters from anon, authenticated;
revoke all on table public.appointments from anon, authenticated;

create or replace function public.is_active_salon_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where user_id = auth.uid()
      and role in ('staff', 'admin')
      and active
  );
$$;

create or replace function public.get_booking_catalog()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'services',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'price_inr', s.price_inr,
          'default_duration_minutes', s.default_duration_minutes
        ) order by s.sort_order
      )
      from public.services s
      where s.active
    ), '[]'::jsonb),
    'staff',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.user_id,
          'name', p.display_name,
          'services', (
            select coalesce(jsonb_agg(
              jsonb_build_object(
                'service_id', d.service_id,
                'duration_minutes', d.duration_minutes
              ) order by s.sort_order
            ), '[]'::jsonb)
            from public.staff_service_durations d
            join public.services s on s.id = d.service_id and s.active
            where d.staff_id = p.user_id and d.active
          )
        ) order by p.display_name
      )
      from public.profiles p
      where p.role in ('staff', 'admin')
        and p.active
        and exists (
          select 1 from public.staff_availability a
          where a.staff_id = p.user_id and a.enabled
        )
    ), '[]'::jsonb)
  );
$$;

create or replace function public.find_next_booking_slot(
  p_date date,
  p_service_id uuid,
  p_staff_id uuid default null
)
returns table (
  staff_id uuid,
  staff_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  duration_minutes integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_staff record;
  v_shift record;
  v_candidate timestamp;
  v_open timestamp;
  v_close timestamp;
  v_now_local timestamp := timezone('Asia/Kolkata', now());
  v_best_start timestamp;
  v_best_staff_id uuid;
  v_best_staff_name text;
  v_best_duration integer;
  v_start timestamptz;
  v_end timestamptz;
begin
  for v_staff in
    select p.user_id, p.display_name, d.duration_minutes
    from public.profiles p
    join public.staff_service_durations d
      on d.staff_id = p.user_id and d.service_id = p_service_id and d.active
    where p.role in ('staff', 'admin')
      and p.active
      and (p_staff_id is null or p.user_id = p_staff_id)
    order by p.display_name, p.user_id
  loop
    for v_shift in
      select a.opens_at, a.closes_at
      from public.staff_availability a
      where a.staff_id = v_staff.user_id
        and a.weekday = extract(dow from p_date)::integer
        and a.enabled
    loop
      v_open := p_date + v_shift.opens_at;
      v_close := p_date + v_shift.closes_at;
      if v_close <= v_open then
        v_close := v_close + interval '1 day';
      end if;
      v_open := greatest(v_open, p_date + time '08:00');
      v_close := least(v_close, p_date + interval '1 day 01:00');

      for v_candidate in
        select slots.slot_time
        from generate_series(
          v_open,
          v_close - make_interval(mins => v_staff.duration_minutes),
          interval '15 minutes'
        ) as slots(slot_time)
      loop
        if p_date = v_now_local::date and v_candidate < v_now_local then
          continue;
        end if;

        v_start := v_candidate at time zone 'Asia/Kolkata';
        v_end := (v_candidate + make_interval(mins => v_staff.duration_minutes))
          at time zone 'Asia/Kolkata';

        if not exists (
          select 1
          from public.appointments a
          where a.staff_id = v_staff.user_id
            and a.status <> 'cancelled'
            and a.starts_at < v_end
            and a.ends_at > v_start
        ) and (
          v_best_start is null
          or v_candidate < v_best_start
          or (v_candidate = v_best_start and v_staff.user_id < v_best_staff_id)
        ) then
          v_best_start := v_candidate;
          v_best_staff_id := v_staff.user_id;
          v_best_staff_name := v_staff.display_name;
          v_best_duration := v_staff.duration_minutes;
        end if;
      end loop;
    end loop;
  end loop;

  if v_best_start is not null then
    return query
      select v_best_staff_id,
        v_best_staff_name,
        v_best_start at time zone 'Asia/Kolkata',
        (v_best_start + make_interval(mins => v_best_duration)) at time zone 'Asia/Kolkata',
        v_best_duration;
  end if;
end;
$$;

create or replace function public.get_next_available_slot(
  p_date date,
  p_service_id uuid,
  p_staff_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slot record;
begin
  if p_date < timezone('Asia/Kolkata', now())::date
     or p_date > timezone('Asia/Kolkata', now())::date + 60 then
    raise exception 'Choose a date within the next 60 days.';
  end if;

  select * into v_slot
  from public.find_next_booking_slot(p_date, p_service_id, p_staff_id)
  limit 1;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'staff_id', v_slot.staff_id,
    'staff_name', v_slot.staff_name,
    'starts_at', v_slot.starts_at,
    'duration_minutes', v_slot.duration_minutes
  );
end;
$$;

create or replace function public.create_booking(
  p_request_id uuid,
  p_date date,
  p_service_id uuid,
  p_staff_id uuid,
  p_customer_name text,
  p_customer_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing record;
  v_slot record;
  v_service_name text;
  v_token integer;
  v_code text;
  v_start timestamptz;
  v_end timestamptz;
  v_today date := timezone('Asia/Kolkata', now())::date;
begin
  if p_request_id is null then
    raise exception 'A booking request id is required.';
  end if;

  perform pg_advisory_xact_lock(hashtext('salon-request-' || p_request_id::text));

  select a.id, a.booking_code, a.business_date, a.queue_number,
         a.starts_at, a.duration_minutes, a.status,
         s.name as service_name, p.display_name as staff_name
  into v_existing
  from public.appointments a
  join public.services s on s.id = a.service_id
  join public.profiles p on p.user_id = a.staff_id
  where a.request_id = p_request_id;

  if found then
    return jsonb_build_object(
      'booking_code', v_existing.booking_code,
      'business_date', v_existing.business_date,
      'arrival_date', (v_existing.starts_at at time zone 'Asia/Kolkata')::date,
      'token', v_existing.queue_number,
      'starts_at', v_existing.starts_at,
      'duration_minutes', v_existing.duration_minutes,
      'status', v_existing.status,
      'service_name', v_existing.service_name,
      'staff_name', v_existing.staff_name
    );
  end if;

  if p_date < v_today or p_date > v_today + 60 then
    raise exception 'Choose a date within the next 60 days.';
  end if;
  if length(trim(coalesce(p_customer_name, ''))) not between 2 and 80 then
    raise exception 'Enter a name between 2 and 80 characters.';
  end if;
  if length(regexp_replace(coalesce(p_customer_phone, ''), '[^0-9]', '', 'g')) not between 8 and 15 then
    raise exception 'Enter a valid phone number.';
  end if;
  if not exists (select 1 from public.services where id = p_service_id and active) then
    raise exception 'This service is not available.';
  end if;

  perform pg_advisory_xact_lock(hashtext('salon-booking-' || p_date::text));

  select * into v_slot
  from public.find_next_booking_slot(p_date, p_service_id, p_staff_id)
  limit 1;

  if not found then
    raise exception 'No appointment is available for that date and stylist.';
  end if;

  select name into v_service_name
  from public.services
  where id = p_service_id and active;

  v_start := v_slot.starts_at;
  v_end := v_start + make_interval(mins => v_slot.duration_minutes);

  insert into public.daily_queue_counters (business_date, last_number)
  values (p_date, 0)
  on conflict (business_date) do nothing;

  update public.daily_queue_counters
  set last_number = last_number + 1
  where business_date = p_date
  returning last_number into v_token;

  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  insert into public.appointments (
    request_id, booking_code, business_date, queue_number,
    service_id, staff_id, customer_name, customer_phone,
    starts_at, ends_at, duration_minutes
  )
  values (
    p_request_id, v_code, p_date, v_token,
    p_service_id, v_slot.staff_id, trim(p_customer_name),
    trim(p_customer_phone), v_start, v_end, v_slot.duration_minutes
  );

  return jsonb_build_object(
    'booking_code', v_code,
    'business_date', p_date,
    'arrival_date', (v_start at time zone 'Asia/Kolkata')::date,
    'token', v_token,
    'starts_at', v_start,
    'duration_minutes', v_slot.duration_minutes,
    'status', 'booked',
    'service_name', v_service_name,
    'staff_name', v_slot.staff_name
  );
end;
$$;

create or replace function public.get_public_queue(p_date date)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'business_date', p_date,
    'booked_count', count(a.id),
    'next_token', coalesce((
      select c.last_number + 1
      from public.daily_queue_counters c
      where c.business_date = p_date
    ), 1),
    'appointments', coalesce(jsonb_agg(
      jsonb_build_object(
        'token', a.queue_number,
        'time', case
          when (a.starts_at at time zone 'Asia/Kolkata')::date = p_date
            then to_char(a.starts_at at time zone 'Asia/Kolkata', 'HH12:MI AM')
          else to_char(a.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM')
        end,
        'arrival_date', (a.starts_at at time zone 'Asia/Kolkata')::date,
        'staff_name', p.display_name,
        'status', a.status
      ) order by a.starts_at, a.queue_number
    ) filter (where a.id is not null), '[]'::jsonb)
  )
  from public.appointments a
  join public.profiles p on p.user_id = a.staff_id
  where a.business_date = p_date
    and a.status <> 'cancelled';
$$;

create or replace function public.get_staff_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := timezone('Asia/Kolkata', now())::date;
  v_result jsonb;
begin
  if not public.is_active_salon_staff() then
    raise exception 'A staff account is required.';
  end if;

  select jsonb_build_object(
    'staff', jsonb_build_object('id', p.user_id, 'name', p.display_name),
    'availability', coalesce((
      select jsonb_agg(jsonb_build_object(
        'weekday', a.weekday,
        'enabled', a.enabled,
        'opens_at', to_char(a.opens_at, 'HH24:MI'),
        'closes_at', to_char(a.closes_at, 'HH24:MI')
      ) order by a.weekday)
      from public.staff_availability a
      where a.staff_id = v_user_id
    ), '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'duration_minutes', d.duration_minutes,
        'active', d.active
      ) order by s.sort_order)
      from public.staff_service_durations d
      join public.services s on s.id = d.service_id
      where d.staff_id = v_user_id and s.active
    ), '[]'::jsonb),
    'appointments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'token', a.queue_number,
        'booking_code', a.booking_code,
        'business_date', a.business_date,
        'arrival_date', (a.starts_at at time zone 'Asia/Kolkata')::date,
        'time', to_char(a.starts_at at time zone 'Asia/Kolkata', 'HH12:MI AM'),
        'customer_name', a.customer_name,
        'customer_phone', a.customer_phone,
        'service_name', s.name,
        'duration_minutes', a.duration_minutes,
        'status', a.status
      ) order by a.starts_at)
      from public.appointments a
      join public.services s on s.id = a.service_id
      where a.staff_id = v_user_id
        and a.business_date between v_today - 1 and v_today + 14
        and a.status <> 'cancelled'
    ), '[]'::jsonb)
  )
  into v_result
  from public.profiles p
  where p.user_id = v_user_id;

  return v_result;
end;
$$;

create or replace function public.set_staff_availability(
  p_weekday integer,
  p_enabled boolean,
  p_opens_at time,
  p_closes_at time
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_active_salon_staff() then
    raise exception 'A staff account is required.';
  end if;
  if p_weekday not between 0 and 6 then
    raise exception 'Choose a valid weekday.';
  end if;
  if p_enabled and (p_opens_at is null or p_closes_at is null or p_opens_at = p_closes_at) then
    raise exception 'Enter valid opening and closing times.';
  end if;

  insert into public.staff_availability (staff_id, weekday, enabled, opens_at, closes_at)
  values (auth.uid(), p_weekday, p_enabled, coalesce(p_opens_at, time '08:00'), coalesce(p_closes_at, time '01:00'))
  on conflict (staff_id, weekday) do update set
    enabled = excluded.enabled,
    opens_at = excluded.opens_at,
    closes_at = excluded.closes_at;
end;
$$;

create or replace function public.set_staff_service_duration(
  p_service_id uuid,
  p_duration_minutes integer,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_active_salon_staff() then
    raise exception 'A staff account is required.';
  end if;
  if p_duration_minutes not between 15 and 480 then
    raise exception 'Duration must be between 15 and 480 minutes.';
  end if;
  if not exists (select 1 from public.services where id = p_service_id and active) then
    raise exception 'This service is not available.';
  end if;

  insert into public.staff_service_durations (staff_id, service_id, duration_minutes, active)
  values (auth.uid(), p_service_id, p_duration_minutes, p_active)
  on conflict (staff_id, service_id) do update set
    duration_minutes = excluded.duration_minutes,
    active = excluded.active;
end;
$$;

create or replace function public.update_my_booking_status(
  p_appointment_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_active_salon_staff() then
    raise exception 'A staff account is required.';
  end if;
  if p_status not in ('arrived', 'in_service', 'completed', 'cancelled') then
    raise exception 'Choose a valid appointment status.';
  end if;

  update public.appointments
  set status = p_status
  where id = p_appointment_id
    and staff_id = auth.uid()
    and status <> 'cancelled';

  if not found then
    raise exception 'Appointment not found or not assigned to your account.';
  end if;
end;
$$;

revoke all on function public.seed_staff_defaults() from public, anon, authenticated;
revoke all on function public.seed_service_for_existing_staff() from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.is_active_salon_staff() from public, anon, authenticated;
revoke all on function public.find_next_booking_slot(date, uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_booking_catalog() from public, anon, authenticated;
revoke all on function public.get_next_available_slot(date, uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_booking(uuid, date, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.get_public_queue(date) from public, anon, authenticated;
revoke all on function public.get_staff_dashboard() from public, anon, authenticated;
revoke all on function public.set_staff_availability(integer, boolean, time, time) from public, anon, authenticated;
revoke all on function public.set_staff_service_duration(uuid, integer, boolean) from public, anon, authenticated;
revoke all on function public.update_my_booking_status(uuid, text) from public, anon, authenticated;

grant execute on function public.get_booking_catalog() to anon, authenticated;
grant execute on function public.get_next_available_slot(date, uuid, uuid) to anon, authenticated;
grant execute on function public.create_booking(uuid, date, uuid, uuid, text, text) to anon, authenticated;
grant execute on function public.get_public_queue(date) to anon, authenticated;
grant execute on function public.get_staff_dashboard() to authenticated;
grant execute on function public.set_staff_availability(integer, boolean, time, time) to authenticated;
grant execute on function public.set_staff_service_duration(uuid, integer, boolean) to authenticated;
grant execute on function public.update_my_booking_status(uuid, text) to authenticated;
