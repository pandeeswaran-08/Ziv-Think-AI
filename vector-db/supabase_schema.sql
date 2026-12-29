-- Ziv Think Vector Database Schema (Supabase Postgres + pgvector)
-- Run once in your Supabase Project -> SQL Editor:
--   https://supabase.com/dashboard -> SQL Editor -> New Query

create extension if not exists vector;

create table if not exists public.ziv_documents (
    document_id text primary key,
    title text not null,
    source_type text not null default 'upload',
    source_url text,
    content_hash text not null,
    chunk_count integer not null default 0,
    preview text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_ziv_documents_content_hash
    on public.ziv_documents (content_hash);

create index if not exists idx_ziv_documents_updated_at
    on public.ziv_documents (updated_at desc);

create table if not exists public.ziv_chunks (
    id bigint generated always as identity primary key,
    document_id text not null references public.ziv_documents(document_id) on delete cascade,
    chunk_id text not null unique,
    filename text not null,
    content text not null,
    page_number integer not null default 1,
    source_type text not null default 'upload',
    source_url text,
    metadata jsonb not null default '{}'::jsonb,
    embedding vector(384) not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_ziv_chunks_document_id
    on public.ziv_chunks (document_id);

create index if not exists idx_ziv_chunks_embedding_hnsw
    on public.ziv_chunks using hnsw (embedding vector_cosine_ops);

-- Cloud workspace notes synced by Ziv Think clients
create table if not exists public.ziv_workspace_items (
    id text primary key,
    owner_email text not null default 'guest@zivthink.local',
    title text not null,
    content text not null default '',
    category text not null default 'note',
    updated_at timestamptz not null default now()
);

create index if not exists idx_ziv_workspace_items_owner
    on public.ziv_workspace_items (owner_email, updated_at desc);

-- Similarity search RPC (supports cosine similarity, negative inner product, and L2 Euclidean distance)
create or replace function public.match_ziv_chunks(
    query_embedding vector(384),
    match_count integer default 5,
    metric text default 'cosine',
    filter_source_type text default null,
    filter_document_id text default null
)
returns table (
    document_id text,
    chunk_id text,
    filename text,
    content text,
    page_number integer,
    source_type text,
    source_url text,
    metadata jsonb,
    created_at timestamptz,
    score double precision
)
language sql
stable
as $$
    select
        c.document_id,
        c.chunk_id,
        c.filename,
        c.content,
        c.page_number,
        c.source_type,
        c.source_url,
        c.metadata,
        c.created_at,
        case
            when metric = 'l2' then (c.embedding <-> query_embedding)::double precision
            when metric = 'ip' then (-(c.embedding <#> query_embedding))::double precision
            else (1.0 - (c.embedding <=> query_embedding))::double precision
        end as score
    from public.ziv_chunks c
    where (filter_source_type is null or c.source_type = filter_source_type)
      and (filter_document_id is null or c.document_id = filter_document_id)
    order by
        case when metric = 'l2' then (c.embedding <-> query_embedding) end asc nulls last,
        case when metric = 'ip' then (c.embedding <#> query_embedding) end asc nulls last,
        case when metric not in ('l2', 'ip') then (c.embedding <=> query_embedding) end asc nulls last
    limit greatest(1, least(coalesce(match_count, 5), 50));
$$;

alter table public.ziv_documents enable row level security;
alter table public.ziv_chunks enable row level security;
alter table public.ziv_workspace_items enable row level security;

-- Note: vector-db server uses SUPABASE_SERVICE_ROLE_KEY (bypasses RLS automatically).
-- Read-only public catalog access on indexed document summaries & workspace items for publishable client key:
drop policy if exists "ziv_documents_public_read" on public.ziv_documents;
create policy "ziv_documents_public_read"
    on public.ziv_documents for select
    to anon, authenticated
    using (true);

drop policy if exists "ziv_workspace_items_client_rw" on public.ziv_workspace_items;
create policy "ziv_workspace_items_client_rw"
    on public.ziv_workspace_items for all
    to anon, authenticated
    using (true)
    with check (true);
