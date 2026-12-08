-- A retried POST /items (the reply was lost, the operator pressed Enter again) returns the first copy
-- instead of shelving a duplicate. Same scheme as orders.idempotency_key; null for rows created without a key.
alter table items add column idempotency_key text unique;
