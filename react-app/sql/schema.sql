-- One table holds every collection (contacts, lists, users, settings, logins).
-- The server creates it automatically on first use; this file is for reference.
create table if not exists docs (
  col        text        not null,
  id         text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (col, id)
);
create index if not exists docs_col_updated on docs (col, updated_at);
