"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupportReply, SupportTicket } from "@/lib/support";
import "./support.css";

/**
 * Boîte de support partagée : côté utilisateur (mes tickets) et côté staff
 * (file complète, réponses marquées staff, fermeture/réouverture).
 */
export default function SupportCenter({ staff = false }: { staff?: boolean }) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");
  const [reply, setReply] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let response: Response;
      try {
        response = await fetch(`/api/support${staff ? "?scope=all" : ""}`);
      } catch {
        throw new Error("Could not reach the server. Try again.");
      }
      const data = (await response.json().catch(() => null)) as {
        tickets?: SupportTicket[];
        message?: string;
      } | null;
      if (!response.ok || !data?.tickets) {
        throw new Error(data?.message ?? `Could not load tickets (HTTP ${response.status})`);
      }
      setTickets(data.tickets);
      setSelectedId((current) => current ?? data.tickets?.[0]?.id ?? null);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, [staff]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = tickets.find((ticket) => ticket.id === selectedId) ?? null;

  const replaceTicket = (ticket: SupportTicket) => {
    setTickets((list) =>
      list.map((item) => (item.id === ticket.id ? ticket : item)),
    );
  };

  const create = async () => {
    if (busy || !subject.trim() || !message.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subject, message, priority }),
      });
      const data = (await response.json().catch(() => null)) as {
        ticket?: SupportTicket;
        message?: string;
      } | null;
      if (!response.ok || !data?.ticket) {
        throw new Error(data?.message ?? "Could not create the ticket");
      }
      setSubject("");
      setMessage("");
      setPriority("normal");
      setSelectedId(data.ticket.id);
      await load();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async () => {
    if (busy || !selected || !reply.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/support/${selected.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: reply }),
      });
      const data = (await response.json().catch(() => null)) as {
        ticket?: SupportTicket;
        message?: string;
      } | null;
      if (!response.ok || !data?.ticket) {
        throw new Error(data?.message ?? "Could not send the reply");
      }
      replaceTicket(data.ticket);
      setReply("");
    } catch (replyError) {
      setError(replyError instanceof Error ? replyError.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async () => {
    if (busy || !selected) return;
    setBusy(true);
    setError(null);
    try {
      const next = selected.status === "open" ? "closed" : "open";
      const response = await fetch(`/api/support/${selected.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = (await response.json().catch(() => null)) as {
        ticket?: SupportTicket;
        message?: string;
      } | null;
      if (!response.ok || !data?.ticket) {
        throw new Error(data?.message ?? "Could not update the ticket");
      }
      replaceTicket(data.ticket);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sc">
      {error && (
        <p className="db-error" role="alert">
          {error}
          <button type="button" className="db-icon-btn" onClick={() => setError(null)}>
            ✕
          </button>
        </p>
      )}

      {!staff && (
        <form
          className="sc-new"
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <input
            className="sc-input"
            placeholder="Subject (e.g. Payment issue on my order)"
            maxLength={120}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
          <textarea
            className="sc-input"
            rows={3}
            maxLength={5000}
            placeholder="Describe the problem, with as much detail as possible…"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <div className="sc-new-actions">
            <select
              className="sc-input sc-priority"
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as "low" | "normal" | "high")
              }
            >
              <option value="low">Low priority</option>
              <option value="normal">Normal priority</option>
              <option value="high">High priority</option>
            </select>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={busy || !subject.trim() || !message.trim()}
            >
              {busy ? "Sending…" : "Open a ticket"}
            </button>
          </div>
        </form>
      )}

      <div className="sc-layout">
        <aside className="sc-list-wrap">
          <div className="sc-list-head">
            <span>{staff ? "All tickets" : "My tickets"}</span>
            <button type="button" className="sc-refresh" onClick={() => void load()}>
              ↻
            </button>
          </div>
          {loading ? (
            <p className="dash-empty">Loading…</p>
          ) : tickets.length ? (
            <ul className="sc-list">
              {tickets.map((ticket) => (
                <li key={ticket.id}>
                  <button
                    type="button"
                    className={`sc-item${ticket.id === selectedId ? " sc-item-active" : ""}`}
                    onClick={() => setSelectedId(ticket.id)}
                  >
                    <span className="sc-item-subject">{ticket.subject}</span>
                    <span className="sc-item-meta">
                      <span className={`sc-pill sc-pill-${ticket.status}`}>
                        {ticket.status}
                      </span>
                      {ticket.priority !== "normal" && (
                        <span className={`sc-pill sc-pill-${ticket.priority}`}>
                          {ticket.priority}
                        </span>
                      )}
                      <em>{ticket.replies.length} reply(ies)</em>
                    </span>
                    {staff && <span className="sc-item-owner">{ticket.owner}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dash-empty">
              {staff ? "No ticket in the queue." : "No ticket yet."}
            </p>
          )}
        </aside>

        <section className="sc-detail">
          {selected ? (
            <>
              <div className="sc-detail-head">
                <div>
                  <h2>{selected.subject}</h2>
                  <p>
                    Opened by {selected.owner} ·{" "}
                    {new Date(selected.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="sc-detail-actions">
                  <span className={`sc-pill sc-pill-${selected.status}`}>
                    {selected.status}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void toggleStatus()}
                    disabled={busy}
                  >
                    {selected.status === "open" ? "Close" : "Reopen"}
                  </button>
                </div>
              </div>

              <div className="sc-thread">
                <article className="sc-message sc-message-owner">
                  <header>
                    <strong>{selected.owner}</strong>
                    <span>{new Date(selected.createdAt).toLocaleString()}</span>
                  </header>
                  <p>{selected.message}</p>
                </article>
                {selected.replies.map((entry: SupportReply) => (
                  <article
                    key={entry.id}
                    className={`sc-message${entry.isStaff ? " sc-message-staff" : " sc-message-owner"}`}
                  >
                    <header>
                      <strong>{entry.author}</strong>
                      {entry.isStaff && <span className="sc-staff-badge">staff</span>}
                      <span>{new Date(entry.createdAt).toLocaleString()}</span>
                    </header>
                    <p>{entry.body}</p>
                  </article>
                ))}
              </div>

              <div className="sc-reply">
                <textarea
                  className="sc-input"
                  rows={3}
                  maxLength={5000}
                  placeholder={staff ? "Reply as support…" : "Add details…"}
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void sendReply()}
                  disabled={busy || !reply.trim()}
                >
                  {busy ? "Sending…" : "Send reply"}
                </button>
              </div>
            </>
          ) : (
            <p className="dash-empty">
              Select a ticket on the left to read the conversation.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
