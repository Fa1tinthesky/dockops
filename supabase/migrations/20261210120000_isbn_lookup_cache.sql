-- Open Library answers, cached per ISBN. Intake scans the same popular titles again and again, Open Library
-- throttles busy clients, and a cached answer keeps intake fast when Open Library is slow or down.

create table isbn_lookups (
  isbn text primary key check (isbn13_valid(isbn)),
  payload jsonb, -- Open Library's record as received (re-parsable later); null means "not known to Open Library"
  fetched_at timestamptz not null default now()
);
