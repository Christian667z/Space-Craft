"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CreateOrganizationForm() {
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  const create = async () => {
    if (!name.trim()) return;
    const response = await fetch("/api/organizations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (response.ok) {
      setName("");
      setMessage(null);
      router.refresh();
    } else {
      setMessage("Could not create the workspace.");
    }
  };

  return (
    <div className="team-create">
      <input
        className="team-input"
        value={name}
        maxLength={60}
        placeholder="New workspace name (agency, studio…)"
        onChange={(event) => setName(event.target.value)}
      />
      <button type="button" className="btn btn-primary btn-sm" onClick={create}>
        Create workspace
      </button>
      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}

export function MemberAdd({ orgId }: { orgId: string }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  const add = async () => {
    if (!email.trim()) return;
    const response = await fetch(`/api/organizations/${orgId}/members`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, role }),
    });
    const data = (await response.json()) as { error?: string };
    if (response.ok) {
      setEmail("");
      setMessage(null);
      router.refresh();
    } else {
      setMessage(data.error ?? "Could not add the member.");
    }
  };

  return (
    <div className="team-add">
      <input
        className="team-input"
        type="email"
        value={email}
        placeholder="collaborator@email.com"
        onChange={(event) => setEmail(event.target.value)}
      />
      <select
        className="team-input"
        value={role}
        onChange={(event) => setRole(event.target.value as "member" | "admin")}
      >
        <option value="member">Member</option>
        <option value="admin">Admin</option>
      </select>
      <button type="button" className="btn btn-dark btn-sm" onClick={add}>
        Add member
      </button>
      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}

export function MemberRemove({
  orgId,
  email,
}: {
  orgId: string;
  email: string;
}) {
  const router = useRouter();
  const remove = async () => {
    if (!window.confirm(`Remove ${email} from this workspace?`)) return;
    await fetch(`/api/organizations/${orgId}/members`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    router.refresh();
  };
  return (
    <button type="button" className="team-remove" onClick={remove}>
      Remove
    </button>
  );
}
