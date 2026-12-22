"use client";

import { useState } from "react";
import type { AppRole, AppUser } from "@/lib/studio-auth";

/**
 * Authentication Builder : identités propres à l'application, rôles par
 * application et endpoints intégrés /auth/*.
 */
export default function AuthBuilder({
  projectId,
  initialUsers,
  initialRoles,
}: {
  projectId: string;
  initialUsers: AppUser[];
  initialRoles: AppRole[];
}) {
  const [users, setUsers] = useState(initialUsers);
  const [roles, setRoles] = useState(initialRoles);
  const [roleName, setRoleName] = useState("");
  const [editingRoles, setEditingRoles] = useState<string | null>(null);
  const [roleSelection, setRoleSelection] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [createRoleIds, setCreateRoleIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const call = async <T,>(
    url: string,
    init: RequestInit,
    key: string,
  ): Promise<T> => {
    const response = await fetch(url, {
      headers: { "content-type": "application/json" },
      ...init,
    });
    const data = (await response.json().catch(() => null)) as
      | (Record<string, unknown> & { message?: string })
      | null;
    if (!response.ok || !data) {
      throw new Error(data?.message ?? "Request failed");
    }
    return data[key] as T;
  };

  const addRole = async () => {
    if (busy || !roleName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const role = await call<AppRole>(
        `/api/studio/backend/${projectId}/auth/roles`,
        { method: "POST", body: JSON.stringify({ name: roleName }) },
        "role",
      );
      setRoles((list) => [...list, role]);
      setRoleName("");
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const removeRole = async (role: AppRole) => {
    if (!window.confirm(`Delete role "${role.name}"?`)) return;
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/auth/roles/${role.id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("Could not delete role");
      setRoles((list) => list.filter((item) => item.id !== role.id));
      setUsers((list) =>
        list.map((user) => ({
          ...user,
          roles: user.roles.filter((roleNameValue) => roleNameValue !== role.name),
        })),
      );
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : "Failed");
    }
  };

  const createUser = async () => {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const user = await call<AppUser>(
        `/api/studio/backend/${projectId}/auth/users`,
        {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            name,
            roleIds: createRoleIds,
          }),
        },
        "user",
      );
      setUsers((list) => [...list, user]);
      setEmail("");
      setPassword("");
      setName("");
      setCreateRoleIds([]);
      setNotice(`User ${user.email} created.`);
    } catch (userError) {
      setError(userError instanceof Error ? userError.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const saveRoles = async (userId: string) => {
    setBusy(true);
    setError(null);
    try {
      const user = await call<AppUser>(
        `/api/studio/backend/${projectId}/auth/users/${userId}`,
        { method: "PATCH", body: JSON.stringify({ roleIds: roleSelection }) },
        "user",
      );
      setUsers((list) => list.map((item) => (item.id === user.id ? user : item)));
      setEditingRoles(null);
    } catch (userError) {
      setError(userError instanceof Error ? userError.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  const removeUser = async (user: AppUser) => {
    if (!window.confirm(`Delete app user ${user.email}?`)) return;
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/auth/users/${user.id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("Could not delete user");
      setUsers((list) => list.filter((item) => item.id !== user.id));
    } catch (userError) {
      setError(userError instanceof Error ? userError.message : "Failed");
    }
  };

  const revokeSessions = async (user: AppUser) => {
    if (!window.confirm(`Revoke all sessions for ${user.email}?`)) return;
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/auth/users/${user.id}/sessions`,
        { method: "DELETE" },
      );
      const data = (await response.json().catch(() => null)) as {
        revoked?: number;
        message?: string;
      } | null;
      if (!response.ok) {
        throw new Error(data?.message ?? "Could not revoke sessions");
      }
      setNotice(
        `${data?.revoked ?? 0} session(s) revoked for ${user.email}.`,
      );
    } catch (userError) {
      setError(userError instanceof Error ? userError.message : "Failed");
    }
  };

  const roleCheckboxes = (
    selectedIds: string[],
    toggle: (id: string) => void,
  ) =>
    roles.map((role) => (
      <label className="db-check" key={role.id}>
        <input
          type="checkbox"
          checked={selectedIds.includes(role.id)}
          onChange={() => toggle(role.id)}
        />
        {role.name}
      </label>
    ));

  return (
    <div className="bk-advanced-main bk-auth">
      {error && <p className="db-error">{error}</p>}
      {notice && <p className="db-notice">{notice}</p>}

      <section>
        <p className="db-section-label">Built-in auth endpoints</p>
        <p className="db-erd-hint">
          Available at <code>/api/app/{projectId}/auth/…</code> · sessions par
          jeton porteur (Authorization: Bearer).
        </p>
        <ul className="bk-endpoint-list">
          <li>
            <span className="db-type">POST</span> /auth/signup · email, password
            (8+), name · honeypot `website`
          </li>
          <li>
            <span className="db-type">POST</span> /auth/login · returns {"{ token, user }"}
          </li>
          <li>
            <span className="db-type">POST</span> /auth/logout · /auth/logout-all
          </li>
          <li>
            <span className="db-type">GET</span> /auth/me
          </li>
          <li>
            <span className="db-type">POST</span> /auth/verify-email · token
          </li>
          <li>
            <span className="db-type">POST</span> /auth/resend-verification · email
          </li>
          <li>
            <span className="db-type">POST</span> /auth/forgot-password · email
          </li>
          <li>
            <span className="db-type">POST</span> /auth/reset-password · token,
            password (revokes all sessions)
          </li>
        </ul>
        <p className="db-erd-hint">
          Un utilisateur créé ici est marqué vérifié ; une inscription libre doit
          confirmer son email avant d&apos;utiliser les endpoints
          « authenticated ». L&apos;envoi d&apos;emails utilise APP_URL (variable
          d&apos;environnement du projet) ; sinon le jeton n&apos;est renvoyé
          qu&apos;en développement.
        </p>
      </section>

      <section>
        <p className="db-section-label">Roles</p>
        <div className="bk-inline-form">
          <input
            className="db-input"
            placeholder="editor"
            value={roleName}
            onChange={(event) => setRoleName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void addRole();
            }}
          />
          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={() => void addRole()}
            disabled={busy || !roleName.trim()}
          >
            Add role
          </button>
        </div>
        <div className="bk-chips">
          {roles.map((role) => (
            <span className="bk-chip" key={role.id}>
              {role.name}
              <button
                type="button"
                className="db-icon-btn"
                title="Delete role"
                onClick={() => void removeRole(role)}
              >
                ✕
              </button>
            </span>
          ))}
          {!roles.length && <span className="db-empty">No role yet.</span>}
        </div>
      </section>

      <section>
        <p className="db-section-label">Create an app user</p>
        <div className="bk-inline-form">
          <input
            className="db-input"
            placeholder="user@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <input
            className="db-input"
            type="password"
            placeholder="password (8+)"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <input
            className="db-input"
            placeholder="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          {roleCheckboxes(createRoleIds, (id) =>
            setCreateRoleIds((current) =>
              current.includes(id)
                ? current.filter((item) => item !== id)
                : [...current, id],
            ),
          )}
          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={() => void createUser()}
            disabled={busy || !email.trim() || !password}
          >
            Create user
          </button>
        </div>
      </section>

      <section>
        <p className="db-section-label">App users ({users.length})</p>
        {users.length ? (
          <table className="db-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th>
                <th>Verified</th>
                <th>Roles</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}</td>
                  <td>{user.name ?? "—"}</td>
                  <td>
                    <span className={`db-flag${user.emailVerified ? "" : " db-flag-warn"}`}>
                      {user.emailVerified ? "verified" : "unverified"}
                    </span>
                  </td>
                  <td>
                    {editingRoles === user.id ? (
                      <span className="bk-inline-form">
                        {roleCheckboxes(roleSelection, (id) =>
                          setRoleSelection((current) =>
                            current.includes(id)
                              ? current.filter((item) => item !== id)
                              : [...current, id],
                          ),
                        )}
                        <button
                          type="button"
                          className="db-btn db-btn-primary"
                          onClick={() => void saveRoles(user.id)}
                          disabled={busy}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="db-btn"
                          onClick={() => setEditingRoles(null)}
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="bk-chip"
                        title="Edit roles"
                        onClick={() => {
                          setEditingRoles(user.id);
                          setRoleSelection(
                            roles
                              .filter((role) => user.roles.includes(role.name))
                              .map((role) => role.id),
                          );
                        }}
                      >
                        {user.roles.length ? user.roles.join(", ") : "no role"} ✎
                      </button>
                    )}
                  </td>
                  <td className="db-cell-actions">
                    <button
                      type="button"
                      className="db-icon-btn"
                      title="Revoke all sessions"
                      onClick={() => void revokeSessions(user)}
                    >
                      ⏻
                    </button>
                    <button
                      type="button"
                      className="db-icon-btn db-icon-danger"
                      onClick={() => void removeUser(user)}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="db-empty">No app user yet.</p>
        )}
      </section>
    </div>
  );
}
