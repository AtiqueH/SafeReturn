
-- =========================================
-- SAFERETURN DATABASE
-- Member 3: Database & Authentication
-- =========================================

create extension if not exists pgcrypto;

-- 1. Report number sequence
create sequence if not exists public.report_number_seq start 1001;

-- 2. User profiles
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text unique not null,
    full_name text,
    role text not null default 'User'
        check (role in ('User', 'Moderator', 'Admin')),
    is_active boolean not null default true,
    created_at timestamptz not null default now()
);

-- 3. Missing person reports
create table if not exists public.missing_reports (
    id uuid primary key default gen_random_uuid(),
    report_number text not null unique
        default ('SR-' || nextval('public.report_number_seq')),
    created_by uuid not null references public.profiles(id),
    missing_person_name text not null,
    age integer check (age is null or age between 0 and 120),
    gender text,
    last_seen_date date,
    last_seen_location text not null,
    description text not null,
    photo_url text,
    status text not null default 'Missing'
        check (status in ('Missing', 'Reunited', 'Closed')),
    is_public boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 4. Private contact information
create table if not exists public.report_private_contacts (
    id uuid primary key default gen_random_uuid(),
    report_id uuid not null unique
        references public.missing_reports(id) on delete cascade,
    contact_name text not null,
    phone text not null,
    gd_reference text,
    created_at timestamptz not null default now()
);

-- 5. Audit logs
create table if not exists public.audit_logs (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid references public.profiles(id),
    action text not null,
    details jsonb default '{}'::jsonb,
    created_at timestamptz not null default now()
);

-- =========================================
-- AUTHENTICATION TRIGGER
-- Automatically creates a User profile
-- after registration.
-- =========================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, email, full_name)
    values (
        new.id,
        new.email,
        new.raw_user_meta_data ->> 'full_name'
    );

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- =========================================
-- ROLE AND ACCESS FUNCTIONS
-- =========================================

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select role
    from public.profiles
    where id = (select auth.uid())
      and is_active = true
    limit 1;
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
          and is_active = true
    );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(
        public.current_app_role() in ('Admin', 'Moderator'),
        false
    );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(public.current_app_role() = 'Admin', false);
$$;

-- =========================================
-- ENABLE ROW LEVEL SECURITY
-- =========================================

alter table public.profiles enable row level security;
alter table public.missing_reports enable row level security;
alter table public.report_private_contacts enable row level security;
alter table public.audit_logs enable row level security;

-- =========================================
-- PROFILE POLICIES
-- Users can read their own profile.
-- Admins can read all profiles.
-- =========================================

drop policy if exists "Read own profile or admin" on public.profiles;

create policy "Read own profile or admin"
on public.profiles
for select
to authenticated
using (
    id = (select auth.uid())
    or (select public.is_admin())
);

-- =========================================
-- REPORT POLICIES
-- Public can read published reports.
-- Logged-in active users can submit reports.
-- Staff can read hidden reports too.
-- =========================================

drop policy if exists "Read public reports" on public.missing_reports;

create policy "Read public reports"
on public.missing_reports
for select
to anon, authenticated
using (
    is_public = true
    or (
        (select public.is_active_user())
        and created_by = (select auth.uid())
    )
    or (select public.is_staff())
);

drop policy if exists "Users submit reports" on public.missing_reports;

create policy "Users submit reports"
on public.missing_reports
for insert
to authenticated
with check (
    created_by = (select auth.uid())
    and (select public.is_active_user())
);

-- =========================================
-- PRIVATE CONTACT POLICIES
-- Only report owner and staff can read.
-- =========================================

drop policy if exists "Private contact read" on public.report_private_contacts;

create policy "Private contact read"
on public.report_private_contacts
for select
to authenticated
using (
    exists (
        select 1
        from public.missing_reports r
        where r.id = report_id
          and (
              r.created_by = (select auth.uid())
              or (select public.is_staff())
          )
    )
);

drop policy if exists "Owner inserts private contact" on public.report_private_contacts;

create policy "Owner inserts private contact"
on public.report_private_contacts
for insert
to authenticated
with check (
    exists (
        select 1
        from public.missing_reports r
        where r.id = report_id
          and r.created_by = (select auth.uid())
          and (select public.is_active_user())
    )
);

-- =========================================
-- AUDIT LOG POLICIES
-- Staff can read audit records.
-- Clients cannot insert arbitrary audit logs.
-- =========================================

drop policy if exists "Staff reads audit logs" on public.audit_logs;

create policy "Staff reads audit logs"
on public.audit_logs
for select
to authenticated
using ((select public.is_staff()));

-- =========================================
-- MODERATOR FUNCTION
-- Moderators/Admins can change report status
-- and visibility through this function.
-- =========================================

create or replace function public.moderate_report(
    p_report_id uuid,
    p_status text,
    p_is_public boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.is_staff() then
        raise exception 'Permission denied';
    end if;

    if p_status not in ('Missing', 'Reunited', 'Closed') then
        raise exception 'Invalid report status';
    end if;

    update public.missing_reports
    set status = p_status,
        is_public = p_is_public,
        updated_at = now()
    where id = p_report_id;

    if not found then
        raise exception 'Report not found';
    end if;

    insert into public.audit_logs(actor_id, action, details)
    values (
        auth.uid(),
        'REPORT_MODERATED',
        jsonb_build_object(
            'report_id', p_report_id,
            'status', p_status,
            'is_public', p_is_public
        )
    );
end;
$$;

-- =========================================
-- ADMIN FUNCTION
-- Admins can change roles and account status.
-- Prevents self-modification and last-admin
-- lockout.
-- =========================================

create or replace function public.admin_set_user_access(
    p_user_id uuid,
    p_new_role text,
    p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    target_role text;
    active_admin_count integer;
begin
    if not public.is_admin() then
        raise exception 'Admin permission required';
    end if;

    if p_user_id = auth.uid() then
        raise exception 'You cannot change your own role or access';
    end if;

    if p_new_role not in ('User', 'Moderator', 'Admin') then
        raise exception 'Invalid role';
    end if;

    select role into target_role
    from public.profiles
    where id = p_user_id
    for update;

    if not found then
        raise exception 'User not found';
    end if;

    if target_role = 'Admin'
       and (p_new_role <> 'Admin' or not p_is_active) then

        select count(*) into active_admin_count
        from public.profiles
        where role = 'Admin' and is_active = true;

        if active_admin_count <= 1 then
            raise exception 'Cannot disable or demote the last active Admin';
        end if;
    end if;

    update public.profiles
    set role = p_new_role,
        is_active = p_is_active
    where id = p_user_id;

    insert into public.audit_logs(actor_id, action, details)
    values (
        auth.uid(),
        'USER_ACCESS_CHANGED',
        jsonb_build_object(
            'target_user_id', p_user_id,
            'new_role', p_new_role,
            'is_active', p_is_active
        )
    );
end;
$$;

-- =========================================
-- PERMISSIONS
-- =========================================

revoke all on public.profiles from anon, authenticated;
revoke all on public.missing_reports from anon, authenticated;
revoke all on public.report_private_contacts from anon, authenticated;
revoke all on public.audit_logs from anon, authenticated;

grant select on public.profiles to authenticated;

grant select on public.missing_reports to anon, authenticated;
grant insert (
    created_by,
    missing_person_name,
    age,
    gender,
    last_seen_date,
    last_seen_location,
    description,
    photo_url
) on public.missing_reports to authenticated;

grant select, insert on public.report_private_contacts to authenticated;
grant select on public.audit_logs to authenticated;

revoke all on function public.moderate_report(uuid, text, boolean) from public;
revoke all on function public.admin_set_user_access(uuid, text, boolean) from public;

grant execute on function public.moderate_report(uuid, text, boolean) to authenticated;
grant execute on function public.admin_set_user_access(uuid, text, boolean) to authenticated;

grant usage, select on sequence public.report_number_seq to authenticated;

-- =========================================
-- END OF SAFERETURN DATABASE SCHEMA
-- =========================================
