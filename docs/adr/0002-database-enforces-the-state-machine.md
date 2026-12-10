# 2. The database enforces the order state machine

Status: accepted, 2026-12-09

## Context

An order moves received → listed → reserved → picked → packed → shipped → delivered. Any state can go to
exception, and an exception can only go back to where it came from. Three kinds of client change orders: the
API, the AI agent (through the API) and a person with `psql`. A rule kept only in application code is skipped
by the third, and by any bug in the first two.

## Decision

The legal steps live in a table, `order_transitions`, and a trigger refuses every other change with SQLSTATE
`23514` (`supabase/migrations/20261209120100_order_state_machine.sql`). The TypeScript copy in
`lib/order-state.ts` exists so screens show only legal actions and the API can answer 409 without a round trip.
A database test keeps the two copies equal.

## Consequences

- No client can skip a step or invent one, including the agent.
- The API maps `23514` to 409 Conflict without parsing error text.
- A new state needs a migration and a code change, checked together by the sync test.
