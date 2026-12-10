---
version: 1
slug: "src-app-agent-page-tsx"
primary_target: "src/app/agent/page.tsx"
related_targets: ["src/app/agent"]
---

# Surface: agent (apps/web/src/app/agent)

Mode: Operate. Audience: the supervisor, at a laptop or monitor, keyboard first; sometimes a tablet. Task: ask the ops agent what is stuck, read its evidence, and approve or reject each proposal it makes. Success: no proposal waits unseen; a decision is one key; the agent never changes anything by itself. Inherits the app shell (header, one sign band, status bar) and the queue frame of Orders, Pick and Labels.

## Direction contract

THESIS: The supervisor's job here is deciding, not chatting. The open proposals are a work queue in the Orders frame, and the agent conversation is the evidence column beside it. Refuses the chatbot page with proposals tucked into chat bubbles.

OWN-WORLD: Terminal Yellow as recorded in DESIGN.md. Ruled queue table, 2px ink head rule, mono order codes and times; selected row solid ink, its detail row on Well grey holding the agent's reason, Approve (ink primary, key A) and Reject (secondary, key R). The conversation is plain ruled text, no bubbles: the question in Hind 600 after an ink rule, the answer in Hind with bold and mono codes, each tool call as one mono line.

STORY: The band names the oldest open proposal and the keys that decide it. Arrows walk the queue; A approves at once; R asks in the band, R again rejects, Esc keeps. A refused decision re-signs as an alert with the server's reason. / focuses the question field; a proposal the agent makes appears in the queue as it streams.

FIRST VIEWPORT: Shell header with Agent current; sign band (pictogram, message, figure = open proposals). Below, two columns from lg: the queue table left (Order, Proposal, Customer, Order now, Proposed), selected row expanded; the conversation right, question field at its foot. Below lg the queue comes first.

FORM: Queue table plus conversation column, the user's choice "Queue leads" with "A acts, R asks" and "Bold + mono codes". seed: none (pinned) "All a".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
