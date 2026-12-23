"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Tab = "dashboard" | "users" | "offers" | "scoring" | "audit";

type Stats = {
  users: Record<string, number>;
  offers: number;
  open_offers: number;
  total_applications: number;
  applications: Record<string, number>;
  cv_status: Record<string, number>;
  pending_actions: number;
  evaluations: number;
};
type UserRow = {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: string | null;
  is_active: boolean;
  is_superuser: boolean;
};
type Offer = {
  id: number;
  title: string;
  description: string;
  required_skills: string[];
  status: string;
};
type Weights = { required: number; nice: number; experience: number; education: number };
type AuditRow = {
  id: number;
  created_at: string;
  user: string | null;
  action: string;
  target: string;
  details: Record<string, unknown>;
};

const TABS: [Tab, string][] = [
  ["dashboard", "Tableau de bord"],
  ["users", "Utilisateurs"],
  ["offers", "Offres"],
  ["scoring", "Grille de score"],
  ["audit", "Journal d'audit"],
];
const ROLE_LABEL: Record<string, string> = {
  candidate: "Candidat",
  recruiter: "Recruteur",
  admin: "Administrateur",
};
const STATUS_LABEL: Record<string, string> = {
  received: "Reçues",
  under_review: "En cours d'étude",
  shortlisted: "Présélectionnées",
  interview_scheduled: "Entretien planifié",
  rejected: "Refusées",
  accepted: "Acceptées",
};
const WEIGHT_LABEL: [keyof Weights, string][] = [
  ["required", "Compétences obligatoires"],
  ["nice", "Compétences souhaitées"],
  ["experience", "Expérience et projets"],
  ["education", "Formation et langue"],
];

async function call<T = unknown>(path: string, method = "GET", body?: unknown) {
  const res = await fetch(`/api/django/${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { ok: res.ok, data: data as T };
}

const errText = (data: unknown) => JSON.stringify(data);

export default function AdministrationPage() {
  const [authorized, setAuthorized] = useState(false);
  const [me, setMe] = useState("");
  const [tab, setTab] = useState<Tab>("dashboard");
  const [message, setMessage] = useState("");

  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [weights, setWeights] = useState<Weights | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [auditAction, setAuditAction] = useState("");
  const [auditUser, setAuditUser] = useState("");

  const [newUser, setNewUser] = useState({
    username: "", email: "", password: "", full_name: "", role: "recruiter",
  });
  const [newOffer, setNewOffer] = useState({
    title: "", description: "", required: "", nice: "", months: "0", language: "",
  });

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/django/me");
      if (res.status === 401) return setMessage("Non connecté : va sur /login");
      const data = await res.json();
      if (data.role !== "admin") return setMessage("Page réservée aux administrateurs.");
      setMe(data.username);
      setAuthorized(true);
    })();
  }, []);

  async function refresh(which: Tab = tab) {
    if (which === "dashboard") {
      const r = await call<Stats>("admin/stats");
      if (r.ok) setStats(r.data);
    } else if (which === "users") {
      const r = await call<UserRow[]>("admin/users");
      if (r.ok) setUsers(r.data);
    } else if (which === "offers") {
      const r = await call<Offer[]>("offers");
      if (r.ok) setOffers(r.data);
    } else if (which === "scoring") {
      const r = await call<Weights>("admin/scoring");
      if (r.ok) setWeights(r.data);
    } else {
      const query = new URLSearchParams({ limit: "100" });
      if (auditAction) query.set("action", auditAction);
      if (auditUser) query.set("user", auditUser);
      const r = await call<AuditRow[]>(`admin/audit?${query}`);
      if (r.ok) setAudit(r.data);
    }
  }

  useEffect(() => {
    if (authorized) refresh(tab);
  }, [authorized, tab]);

  // ----- Utilisateurs -----
  async function createUser() {
    const r = await call("admin/users", "POST", newUser);
    setMessage(r.ok ? "Utilisateur créé." : errText(r.data));
    if (r.ok) setNewUser({ ...newUser, username: "", email: "", password: "", full_name: "" });
    refresh("users");
  }

  async function patchUser(id: number, body: Record<string, unknown>, ok: string) {
    const r = await call(`admin/users/${id}`, "PATCH", body);
    setMessage(r.ok ? ok : errText(r.data));
    refresh("users");
  }

  async function deleteUser(u: UserRow) {
    if (!window.confirm(`Supprimer définitivement ${u.username} et toutes ses données (CV, candidatures) ?`)) return;
    const r = await call(`admin/users/${u.id}`, "DELETE");
    setMessage(r.ok ? "Utilisateur supprimé." : errText(r.data));
    refresh("users");
  }

  // ----- Offres -----
  async function createOffer() {
    const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
    const r = await call("offers", "POST", {
      title: newOffer.title,
      description: newOffer.description,
      required_skills: split(newOffer.required),
      nice_to_have_skills: split(newOffer.nice),
      min_experience_months: Number(newOffer.months) || 0,
      language_required: newOffer.language,
    });
    setMessage(r.ok ? "Offre créée." : errText(r.data));
    if (r.ok) setNewOffer({ title: "", description: "", required: "", nice: "", months: "0", language: "" });
    refresh("offers");
  }

  async function toggleOffer(o: Offer) {
    const status = o.status === "open" ? "closed" : "open";
    const r = await call(`offers/${o.id}`, "PATCH", { status });
    setMessage(r.ok ? "Offre mise à jour." : errText(r.data));
    refresh("offers");
  }

  async function deleteOffer(o: Offer) {
    if (!window.confirm(`Supprimer l'offre « ${o.title} » et ses candidatures ?`)) return;
    const r = await call(`offers/${o.id}`, "DELETE");
    setMessage(r.ok ? "Offre supprimée." : errText(r.data));
    refresh("offers");
  }

  // ----- Grille de score -----
  const total = weights ? weights.required + weights.nice + weights.experience + weights.education : 0;

  async function saveWeights() {
    const r = await call("admin/scoring", "PUT", weights);
    setMessage(r.ok ? "Grille enregistrée. Lance le recalcul pour l'appliquer aux scores existants." : errText(r.data));
    refresh("scoring");
  }

  async function recompute() {
    const r = await call<{ recomputed: number }>("admin/scoring/recompute", "POST");
    setMessage(r.ok ? `${r.data.recomputed} score(s) recalculé(s) sans appel au LLM.` : errText(r.data));
  }

  if (!authorized) return <p>{message || "Chargement..."}</p>;

  const box = "space-y-3 rounded-lg border p-4";
  const input = "rounded-md border p-2 text-sm";

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Administration</h2>

      <div className="flex flex-wrap gap-2">
        {TABS.map(([key, label]) => (
          <Button key={key} variant={tab === key ? "default" : "outline"} size="sm" onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>
      {message && <p className="text-sm">{message}</p>}

      {tab === "dashboard" && stats && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className={box}>
            <h3 className="font-semibold">Comptes actifs</h3>
            <ul className="text-sm">
              {Object.entries(stats.users).map(([role, n]) => (
                <li key={role}>{ROLE_LABEL[role] ?? "Sans rôle"} : {n}</li>
              ))}
            </ul>
          </div>
          <div className={box}>
            <h3 className="font-semibold">Offres</h3>
            <p className="text-sm">{stats.offers} au total, {stats.open_offers} ouverte(s)</p>
            <p className="text-sm">{stats.evaluations} évaluation(s) enregistrée(s)</p>
            <p className="text-sm">{stats.pending_actions} action(s) en attente de validation</p>
          </div>
          <div className={box}>
            <h3 className="font-semibold">Candidatures ({stats.total_applications})</h3>
            <ul className="text-sm">
              {Object.entries(stats.applications).map(([status, n]) => (
                <li key={status}>{STATUS_LABEL[status] ?? status} : {n}</li>
              ))}
            </ul>
          </div>
          <div className={box}>
            <h3 className="font-semibold">Analyse des CV</h3>
            <ul className="text-sm">
              {Object.entries(stats.cv_status).map(([status, n]) => (
                <li key={status}>{status} : {n}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="space-y-4">
          <div className={box}>
            <h3 className="font-semibold">Créer un compte</h3>
            <div className="flex flex-wrap gap-2">
              <input className={input} placeholder="Nom d'utilisateur" value={newUser.username}
                onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
              <input className={input} placeholder="Nom complet" value={newUser.full_name}
                onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })} />
              <input className={input} placeholder="E-mail" value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
              <input className={input} type="password" placeholder="Mot de passe" value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
              <select className={input} value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <Button onClick={createUser} disabled={!newUser.username || !newUser.password}>Créer</Button>
            </div>
          </div>

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="p-2">Utilisateur</th>
                <th className="p-2">Rôle</th>
                <th className="p-2">Statut</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const locked = u.is_superuser || u.username === me;
                return (
                  <tr key={u.id} className="border-b">
                    <td className="p-2">
                      {u.username}
                      {u.full_name && <span className="text-gray-500"> ({u.full_name})</span>}
                      {u.is_superuser && <span className="text-xs text-gray-500"> · super-utilisateur</span>}
                    </td>
                    <td className="p-2">
                      <select className={input} value={u.role ?? ""} disabled={locked}
                        onChange={(e) => patchUser(u.id, { role: e.target.value }, "Rôle modifié.")}>
                        {!u.role && <option value="">Aucun</option>}
                        {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </td>
                    <td className="p-2">{u.is_active ? "Actif" : "Désactivé"}</td>
                    <td className="space-x-2 p-2">
                      <Button size="sm" variant="outline" disabled={locked}
                        onClick={() => patchUser(u.id, { is_active: !u.is_active }, u.is_active ? "Compte désactivé." : "Compte réactivé.")}>
                        {u.is_active ? "Désactiver" : "Réactiver"}
                      </Button>
                      <Button size="sm" variant="outline" disabled={locked} onClick={() => deleteUser(u)}>
                        Supprimer
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === "offers" && (
        <div className="space-y-4">
          <div className={box}>
            <h3 className="font-semibold">Créer une offre</h3>
            <div className="flex flex-wrap gap-2">
              <input className={input} placeholder="Titre" value={newOffer.title}
                onChange={(e) => setNewOffer({ ...newOffer, title: e.target.value })} />
              <input className={input} placeholder="Compétences obligatoires (virgules)" value={newOffer.required}
                onChange={(e) => setNewOffer({ ...newOffer, required: e.target.value })} />
              <input className={input} placeholder="Compétences souhaitées (virgules)" value={newOffer.nice}
                onChange={(e) => setNewOffer({ ...newOffer, nice: e.target.value })} />
              <input className={`${input} w-28`} type="number" min={0} placeholder="Mois exp." value={newOffer.months}
                onChange={(e) => setNewOffer({ ...newOffer, months: e.target.value })} />
              <input className={`${input} w-32`} placeholder="Langue" value={newOffer.language}
                onChange={(e) => setNewOffer({ ...newOffer, language: e.target.value })} />
            </div>
            <textarea className={`${input} w-full`} rows={2} placeholder="Description du poste" value={newOffer.description}
              onChange={(e) => setNewOffer({ ...newOffer, description: e.target.value })} />
            <Button onClick={createOffer} disabled={!newOffer.title || !newOffer.description}>Créer l&apos;offre</Button>
          </div>

          <ul className="space-y-2">
            {offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <span>
                  <strong>{o.title}</strong> · {o.status === "open" ? "ouverte" : "fermée"} ·{" "}
                  {o.required_skills.join(", ")}
                </span>
                <span className="space-x-2">
                  <Button size="sm" variant="outline" onClick={() => toggleOffer(o)}>
                    {o.status === "open" ? "Fermer" : "Rouvrir"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => deleteOffer(o)}>Supprimer</Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "scoring" && weights && (
        <div className={box}>
          <p className="text-sm text-gray-600">
            Ces pondérations s&apos;appliquent de la même façon à tous les candidats. Elles doivent être
            validées avec le responsable RH. Le total doit faire 100.
          </p>
          {WEIGHT_LABEL.map(([key, label]) => (
            <label key={key} className="flex items-center justify-between text-sm">
              {label}
              <input type="number" min={0} max={100} className={`${input} w-24`} value={weights[key]}
                onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })} />
            </label>
          ))}
          <p className={`text-sm ${total === 100 ? "text-green-700" : "text-red-600"}`}>Total : {total} / 100</p>
          <div className="flex gap-2">
            <Button onClick={saveWeights} disabled={total !== 100}>Enregistrer la grille</Button>
            <Button variant="outline" onClick={recompute}>Recalculer les scores existants</Button>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className={input} placeholder="Action (ex. user, pending, cv)" value={auditAction}
              onChange={(e) => setAuditAction(e.target.value)} />
            <input className={input} placeholder="Utilisateur" value={auditUser}
              onChange={(e) => setAuditUser(e.target.value)} />
            <Button variant="outline" onClick={() => refresh("audit")}>Filtrer</Button>
          </div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b">
                <th className="p-2">Date</th>
                <th className="p-2">Utilisateur</th>
                <th className="p-2">Action</th>
                <th className="p-2">Cible</th>
                <th className="p-2">Détails</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((row) => (
                <tr key={row.id} className="border-b align-top">
                  <td className="p-2">{new Date(row.created_at).toLocaleString("fr-FR")}</td>
                  <td className="p-2">{row.user ?? "—"}</td>
                  <td className="p-2">{row.action}</td>
                  <td className="p-2">{row.target}</td>
                  <td className="p-2 text-gray-600">{JSON.stringify(row.details).slice(0, 120)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}