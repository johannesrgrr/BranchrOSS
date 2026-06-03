create extension if not exists pgcrypto;

drop table if exists public.branch_context_messages;
drop table if exists public.messages;
drop table if exists public.branches;
drop table if exists public.exchange_nodes;
drop table if exists public.workspaces;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.exchange_nodes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  parent_node_id uuid references public.exchange_nodes(id) on delete cascade,
  user_prompt text not null check (char_length(user_prompt) > 0),
  assistant_response text not null check (char_length(assistant_response) > 0),
  model text not null,
  position_x double precision not null default 0,
  position_y double precision not null default 0,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint exchange_nodes_no_self_parent check (
    parent_node_id is null or parent_node_id <> id
  )
);

create index workspaces_user_updated_idx on public.workspaces (user_id, updated_at desc);
create index exchange_nodes_workspace_order_idx
  on public.exchange_nodes (workspace_id, sort_order, created_at);
create index exchange_nodes_parent_idx on public.exchange_nodes (parent_node_id);

alter table public.workspaces enable row level security;
alter table public.exchange_nodes enable row level security;

create policy "Users can access their workspaces"
  on public.workspaces
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can access exchange nodes in their workspaces"
  on public.exchange_nodes
  for all
  using (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = exchange_nodes.workspace_id
        and workspaces.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.workspaces
      where workspaces.id = exchange_nodes.workspace_id
        and workspaces.user_id = auth.uid()
    )
  );
