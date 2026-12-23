import { getAdminRole } from "./admin";
import { getDb } from "./db";
import { StudioError } from "./studio-database";

/**
 * Support : tickets créés par les utilisateurs, réponses du staff.
 * Accès : le propriétaire du ticket, ou un admin avec le rôle support /
 * moderator / super_admin.
 */

export type SupportReply = {
  id: string;
  ticketId: string;
  author: string;
  body: string;
  isStaff: boolean;
  createdAt: string;
};

export type SupportTicket = {
  id: string;
  owner: string;
  subject: string;
  message: string;
  status: "open" | "closed";
  priority: "low" | "normal" | "high";
  createdAt: string;
  updatedAt: string;
  replies: SupportReply[];
};

type TicketRow = {
  id: string;
  owner: string;
  subject: string;
  message: string;
  status: "open" | "closed";
  priority: "low" | "normal" | "high";
  created_at: string;
  updated_at: string;
};

type MessageRow = {
  id: string;
  ticket_id: string;
  author: string;
  body: string;
  is_staff: number;
  created_at: string;
};

const STAFF_ROLES = ["support", "moderator", "super_admin"];
const PRIORITIES = ["low", "normal", "high"] as const;

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function rowToReply(row: MessageRow): SupportReply {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    author: row.author,
    body: row.body,
    isStaff: Boolean(row.is_staff),
    createdAt: row.created_at,
  };
}

/** Un membre du staff support (rôle admin support/moderator/super_admin). */
export async function isSupportStaff(
  owner: string | null | undefined,
): Promise<boolean> {
  if (!owner) return false;
  const role = await getAdminRole(owner);
  return role !== null && STAFF_ROLES.includes(role);
}

async function loadReplies(ticketId: string): Promise<SupportReply[]> {
  const db = await getDb();
  const rows = await db.all<MessageRow>(
    "SELECT * FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC, id ASC",
    [ticketId],
  );
  return rows.map(rowToReply);
}

async function rowToTicket(row: TicketRow): Promise<SupportTicket> {
  return {
    id: row.id,
    owner: row.owner,
    subject: row.subject,
    message: row.message,
    status: row.status,
    priority: row.priority,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    replies: await loadReplies(row.id),
  };
}

export async function createTicket(
  owner: string,
  input: {
    subject: string;
    message: string;
    priority?: "low" | "normal" | "high";
  },
): Promise<SupportTicket> {
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (subject.length < 3 || subject.length > 120) {
    throw new StudioError("Subject must be 3-120 characters", "invalid");
  }
  if (message.length < 5 || message.length > 5000) {
    throw new StudioError("Message must be 5-5000 characters", "invalid");
  }
  const priority = PRIORITIES.includes(input.priority ?? "normal")
    ? (input.priority ?? "normal")
    : "normal";
  const now = new Date().toISOString();
  const id = newId("tkt");
  const db = await getDb();
  await db.run(
    `INSERT INTO support_tickets (id, owner, subject, message, status, priority, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'open', ?, ?, ?)`,
    [id, owner, subject, message, priority, now, now],
  );
  return getTicket(owner, id);
}

async function requireTicket(actor: string, ticketId: string): Promise<SupportTicket> {
  const db = await getDb();
  const row = await db.get<TicketRow>(
    "SELECT * FROM support_tickets WHERE id = ?",
    [ticketId],
  );
  if (!row) throw new StudioError("Ticket not found", "not_found");
  // Un non-staff ne voit que ses propres tickets (pas d'énumération).
  if (row.owner !== actor && !(await isSupportStaff(actor))) {
    throw new StudioError("Ticket not found", "not_found");
  }
  return rowToTicket(row);
}

export async function getTicket(
  actor: string,
  ticketId: string,
): Promise<SupportTicket> {
  return requireTicket(actor, ticketId);
}

export async function listMyTickets(owner: string): Promise<SupportTicket[]> {
  const db = await getDb();
  const rows = await db.all<TicketRow>(
    "SELECT * FROM support_tickets WHERE owner = ? ORDER BY updated_at DESC",
    [owner],
  );
  const tickets: SupportTicket[] = [];
  for (const row of rows) tickets.push(await rowToTicket(row));
  return tickets;
}

/** File du staff : tous les tickets (filtrable par statut). */
export async function listAllTickets(
  actor: string,
  status?: "open" | "closed",
): Promise<SupportTicket[]> {
  if (!(await isSupportStaff(actor))) {
    throw new StudioError("Support access required", "forbidden");
  }
  const db = await getDb();
  const rows = status
    ? await db.all<TicketRow>(
        "SELECT * FROM support_tickets WHERE status = ? ORDER BY updated_at DESC LIMIT 200",
        [status],
      )
    : await db.all<TicketRow>(
        "SELECT * FROM support_tickets ORDER BY updated_at DESC LIMIT 200",
      );
  const tickets: SupportTicket[] = [];
  for (const row of rows) tickets.push(await rowToTicket(row));
  return tickets;
}

export async function replyToTicket(
  actor: string,
  ticketId: string,
  body: string,
): Promise<SupportTicket> {
  await requireTicket(actor, ticketId);
  const clean = body.trim();
  if (clean.length < 1 || clean.length > 5000) {
    throw new StudioError("Reply must be 1-5000 characters", "invalid");
  }
  const isStaff = await isSupportStaff(actor);
  const now = new Date().toISOString();
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.run(
      "INSERT INTO support_messages (id, ticket_id, author, body, is_staff, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [newId("msg"), ticketId, actor, clean, isStaff ? 1 : 0, now],
    );
    await tx.run("UPDATE support_tickets SET updated_at = ? WHERE id = ?", [
      now,
      ticketId,
    ]);
  });
  return requireTicket(actor, ticketId);
}

export async function setTicketStatus(
  actor: string,
  ticketId: string,
  status: "open" | "closed",
): Promise<SupportTicket> {
  const ticket = await requireTicket(actor, ticketId);
  const isStaff = await isSupportStaff(actor);
  // Le propriétaire peut fermer son ticket ; seul le staff peut le rouvrir.
  if (ticket.owner === actor && status === "open" && ticket.status === "closed" && !isStaff) {
    throw new StudioError("Only support can reopen a ticket", "forbidden");
  }
  const db = await getDb();
  await db.run(
    "UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?",
    [status, new Date().toISOString(), ticketId],
  );
  return requireTicket(actor, ticketId);
}
