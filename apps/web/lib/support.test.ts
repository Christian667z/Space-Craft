import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-support-")),
  "test.db",
);

const { setAdminRole } = await import("./admin");
const {
  createTicket,
  getTicket,
  isSupportStaff,
  listAllTickets,
  listMyTickets,
  replyToTicket,
  setTicketStatus,
} = await import("./support");

describe("support tickets", () => {
  it("handles the full lifecycle with owner and staff permissions", async () => {
    const owner = "client@test.dev";
    const staff = "agent@test.dev";
    await setAdminRole(staff, "support");
    expect(await isSupportStaff(staff)).toBe(true);
    expect(await isSupportStaff(owner)).toBe(false);

    const ticket = await createTicket(owner, {
      subject: "Payment issue",
      message: "My card was declined twice.",
      priority: "high",
    });
    expect(ticket.status).toBe("open");
    expect(ticket.priority).toBe("high");
    expect((await listMyTickets(owner))[0].id).toBe(ticket.id);

    // Un étranger ne voit pas le ticket ; la file staff lui est refusée.
    await expect(
      getTicket("stranger@test.dev", ticket.id),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(listAllTickets(owner)).rejects.toMatchObject({
      code: "forbidden",
    });

    // Le staff voit tout et répond (marqué staff).
    expect((await listAllTickets(staff))[0].id).toBe(ticket.id);
    const replied = await replyToTicket(
      staff,
      ticket.id,
      "We refunded your order.",
    );
    expect(
      replied.replies.find((reply) => reply.author === staff)?.isStaff,
    ).toBe(true);

    // Le propriétaire répond aussi (non staff).
    const ownerReply = await replyToTicket(owner, ticket.id, "Thanks, I see it.");
    expect(
      ownerReply.replies.find((reply) => reply.author === owner)?.isStaff,
    ).toBe(false);

    // Fermeture, réouverture réservée au staff.
    expect((await setTicketStatus(staff, ticket.id, "closed")).status).toBe(
      "closed",
    );
    await expect(
      setTicketStatus(owner, ticket.id, "open"),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect((await setTicketStatus(staff, ticket.id, "open")).status).toBe("open");

    // Validation.
    await expect(
      createTicket(owner, { subject: "x", message: "valid message" }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createTicket(owner, { subject: "Valid subject", message: "" }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});
