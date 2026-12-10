// The agent's paper trail in agent_audit: every tool call it makes, and the proposals a supervisor decides.
// The agent never changes an order itself. It can only add a proposal; approving one runs the normal
// state-machine step in the same transaction that closes the proposal.
import type { PoolClient } from "pg";
import { ApiError } from "@/lib/api/http";
import type { Proposal } from "@/lib/api/schemas";
import { db, tx, type Queryable } from "@/lib/db";
import { canTransition, type OrderStatus } from "@/lib/order-state";
import { applyTransition } from "@/lib/orders";
import { proposals } from "@/lib/metrics";

export type ProposalAction = Proposal["action"];

const TOOL: Record<ProposalAction, string> = {
  exception: "propose_exception",
  requeue: "propose_requeue",
};

const PROPOSAL_SELECT = `
  select a.id,
    case a.tool when 'propose_exception' then 'exception' else 'requeue' end as action,
    (a.input ->> 'order_id')::bigint as order_id, a.input ->> 'to' as "to", a.input ->> 'reason' as reason,
    a.status, a.created_at, a.updated_at, o.status as order_status, o.customer_name
  from agent_audit a join orders o on o.id = (a.input ->> 'order_id')::bigint
  where a.tool in ('propose_exception', 'propose_requeue')`;

const getProposal = async (id: number, q: Queryable = db()) =>
  (await q.query<Proposal>(`${PROPOSAL_SELECT} and a.id = $1`, [id])).rows[0];

/** Proposals in one status, newest first. */
export async function listProposals(
  status: Proposal["status"],
  limit = 100,
): Promise<Proposal[]> {
  const { rows } = await db().query<Proposal>(
    `${PROPOSAL_SELECT} and a.status = $1 order by a.created_at desc, a.id desc limit $2`,
    [status, limit],
  );
  return rows;
}

/**
 * Adds a proposal for a supervisor. Checked now, so the agent hears at once when it makes no sense,
 * and checked again on approval, because the order may move in between.
 */
export async function propose(
  action: ProposalAction,
  orderId: number,
  reason: string,
): Promise<Proposal> {
  const proposal = await tx(async (c) => {
    const { rows } = await c.query<{
      status: OrderStatus;
      previous_status: OrderStatus | null;
    }>("select status, previous_status from orders where id = $1", [orderId]);
    if (!rows[0])
      throw new ApiError(404, "Order not found", {
        detail: `there is no order ${orderId}`,
      });
    const { status, previous_status } = rows[0];
    const to = action === "exception" ? "exception" : previous_status;
    if (
      !to ||
      !canTransition({ status, previousStatus: previous_status }, to)
    ) {
      throw new ApiError(409, "Not possible now", {
        detail:
          action === "exception"
            ? `order ${orderId} is already in exception`
            : `order ${orderId} is ${status}; only an order in exception can be requeued`,
      });
    }
    const inserted = await c.query<{ id: number }>(
      `insert into agent_audit (actor, tool, input, status) values ('agent', $1, $2, 'proposed')
       on conflict ((input ->> 'order_id')) where status = 'proposed' do nothing
       returning id`,
      [TOOL[action], { order_id: orderId, to, reason }],
    );
    if (!inserted.rows[0])
      throw new ApiError(409, "Already proposed", {
        detail: `order ${orderId} already has an open proposal waiting for the supervisor`,
      });
    return (await getProposal(inserted.rows[0].id, c))!;
  });
  proposals.inc({ action, decision: "proposed" }); // after commit, so a rolled-back proposal is never counted
  return proposal;
}

/**
 * A supervisor's decision. Approving runs the order's state-machine step and closes the proposal in one
 * transaction: if the step is no longer legal, nothing changes and the proposal stays open.
 * Approve and execute are one act here, so the 'approved' status is never used.
 */
export async function decide(
  id: number,
  decision: "approve" | "reject",
): Promise<Proposal> {
  const decided = await tx(async (c: PoolClient) => {
    const { rows } = await c.query<{
      status: Proposal["status"];
      input: { order_id: number; to: OrderStatus };
    }>(
      "select status, input from agent_audit where id = $1 and tool = any($2) for update",
      [id, Object.values(TOOL)],
    );
    if (!rows[0]) throw new ApiError(404, "Proposal not found");
    if (rows[0].status !== "proposed")
      throw new ApiError(409, "Already decided", {
        detail: `proposal ${id} is already ${rows[0].status}`,
      });

    let output: Record<string, unknown> = { decided_by: "supervisor" }; // shortcut: no login yet (docs/adr/0001-no-login-localhost-only.md)
    if (decision === "approve") {
      const { order_id, to } = rows[0].input;
      const order = await applyTransition(c, order_id, to);
      output = { ...output, order_status: order.status };
    }
    await c.query(
      "update agent_audit set status = $2, output = $3 where id = $1",
      [id, decision === "approve" ? "executed" : "rejected", output],
    );
    return (await getProposal(id, c))!;
  });
  proposals.inc({
    action: decided.action,
    decision: decision === "approve" ? "approved" : "rejected",
  });
  return decided;
}

/** Logs one read-tool call, so the trail shows what the agent looked at before it proposed anything. */
export async function logToolCall(
  tool: string,
  input: unknown,
  output: unknown,
): Promise<void> {
  await db().query(
    "insert into agent_audit (actor, tool, input, output, status) values ('agent', $1, $2, $3, 'executed')",
    [tool, JSON.stringify(input ?? {}), JSON.stringify(output)], // stringified: pg would turn a JS array into a Postgres array
  );
}
