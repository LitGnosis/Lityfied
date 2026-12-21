-- Apply only in a dedicated disposable QA database. No customer data.
create table studio_qa (
 id uuid primary key default gen_random_uuid(),
 access_key text unique not null default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),
 expires_at timestamptz not null default now()+interval '24 hours',
 plan text not null, terms text not null, partner text,
 session_id text unique,event_id text unique,paid integer,balance integer,credit integer,
 stage text not null default 'quote' check(stage in ('quote','script','storyboard','render','delivered')),
 revision text,
 check ((plan in ('skit','anime','franchise') and terms in ('deposit','full'))
 or (plan in ('signal','orbit','continuum') and terms='monthly'))
);
