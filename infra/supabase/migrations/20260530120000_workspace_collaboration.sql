create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  role text not null check (role in ('admin', 'user')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  inviter_user_id uuid not null references auth.users(id) on delete cascade,
  invitee_email text not null,
  role text not null check (role in ('admin', 'user')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  email_sent boolean not null default false,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint workspace_invitations_email_normalized check (invitee_email = lower(trim(invitee_email)))
);

create index if not exists workspace_members_user_idx
  on public.workspace_members (user_id);
create index if not exists workspace_members_workspace_idx
  on public.workspace_members (workspace_id);
create index if not exists workspace_invitations_invitee_idx
  on public.workspace_invitations (invitee_email, status, created_at desc);
create unique index if not exists workspace_invitations_pending_unique_idx
  on public.workspace_invitations (workspace_id, invitee_email)
  where status = 'pending';

alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;

drop policy if exists "Users can access their workspaces" on public.workspaces;
drop policy if exists "Users can access exchange nodes in their workspaces" on public.exchange_nodes;

create policy "Workspace owners and members can read workspaces"
  on public.workspaces
  for select
  using (
    auth.uid() = user_id
    or exists (
      select 1
      from public.workspace_members
      where workspace_members.workspace_id = workspaces.id
        and workspace_members.user_id = auth.uid()
    )
  );

create policy "Workspace owners can create workspaces"
  on public.workspaces
  for insert
  with check (auth.uid() = user_id);

create policy "Workspace owners and admins can update workspaces"
  on public.workspaces
  for update
  using (
    auth.uid() = user_id
    or exists (
      select 1
      from public.workspace_members
      where workspace_members.workspace_id = workspaces.id
        and workspace_members.user_id = auth.uid()
        and workspace_members.role = 'admin'
    )
  )
  with check (
    auth.uid() = user_id
    or exists (
      select 1
      from public.workspace_members
      where workspace_members.workspace_id = workspaces.id
        and workspace_members.user_id = auth.uid()
        and workspace_members.role = 'admin'
    )
  );

create policy "Workspace owners can delete workspaces"
  on public.workspaces
  for delete
  using (auth.uid() = user_id);

create policy "Workspace owners and members can read exchange nodes"
  on public.exchange_nodes
  for select
  using (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = exchange_nodes.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
          )
        )
    )
  );

create policy "Workspace owners and members can create exchange nodes"
  on public.exchange_nodes
  for insert
  with check (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = exchange_nodes.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
          )
        )
    )
  );

create policy "Workspace owners and members can move exchange nodes"
  on public.exchange_nodes
  for update
  using (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = exchange_nodes.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
          )
        )
    )
  )
  with check (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = exchange_nodes.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
          )
        )
    )
  );

create policy "Workspace owners and admins can delete exchange nodes"
  on public.exchange_nodes
  for delete
  using (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = exchange_nodes.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
              and workspace_members.role = 'admin'
          )
        )
    )
  );

create policy "Workspace owners can manage members"
  on public.workspace_members
  for all
  using (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = workspace_members.workspace_id
        and workspaces.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = workspace_members.workspace_id
        and workspaces.user_id = auth.uid()
    )
  );

create policy "Invited users can read their pending invitations"
  on public.workspace_invitations
  for select
  using (
    invitee_email = lower(auth.jwt() ->> 'email')
    or exists (
      select 1
      from public.workspaces
      where workspaces.id = workspace_invitations.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
              and workspace_members.role = 'admin'
          )
        )
    )
  );

create policy "Workspace owners and admins can write invitations"
  on public.workspace_invitations
  for all
  using (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = workspace_invitations.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
              and workspace_members.role = 'admin'
          )
        )
    )
  )
  with check (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = workspace_invitations.workspace_id
        and (
          workspaces.user_id = auth.uid()
          or exists (
            select 1
            from public.workspace_members
            where workspace_members.workspace_id = workspaces.id
              and workspace_members.user_id = auth.uid()
              and workspace_members.role = 'admin'
          )
        )
    )
  );
