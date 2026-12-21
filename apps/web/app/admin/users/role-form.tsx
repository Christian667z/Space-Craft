"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RoleForm() {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("moderator");
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  const submit = async () => {
    if (!email.trim()) return;
    const response = await fetch("/api/admin/roles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, role }),
    });
    setMessage(
      response.ok
        ? `Role "${role}" set for ${email}.`
        : "Could not update the role.",
    );
    if (response.ok) router.refresh();
  };

  return (
    <div className="admin-form">
      <label>
        Email
        <input
          type="email"
          value={email}
          placeholder="user@example.com"
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label>
        Admin role
        <select value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="super_admin">Super Admin</option>
          <option value="moderator">Moderator</option>
          <option value="support">Support</option>
          <option value="none">Remove admin role</option>
        </select>
      </label>
      <button type="button" className="btn btn-primary btn-sm" onClick={submit}>
        Apply role
      </button>
      {message && <p className="admin-form-message">{message}</p>}
    </div>
  );
}
