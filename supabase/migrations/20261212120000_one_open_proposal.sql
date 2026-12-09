-- At most one open agent proposal per order, so the agent asking twice (or two chats at once) cannot queue
-- duplicates for a supervisor to approve twice. Read-tool log rows are 'executed', so they are not affected.
create unique index agent_audit_one_open_proposal on agent_audit ((input ->> 'order_id')) where status = 'proposed';
