"use client";

import { Fragment, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Criterion = {
  criterion: string;
  category: "required" | "nice" | "experience" | "education";
  status: "present" | "partial" | "missing";
  evidence: string;
  verified: boolean;
};

type Row = {
  application_id: number;
  candidate_name: string;
  status: string;
  cv_version: number;
  cv_extraction: string;
  score: number | null;
  summary: string;
  criteria: Criterion[];
  evaluated_cv_version: number | null;
};

type Offer = { id: number; title: string };

const STATUSES = [
  ["received", "Reçue"],
  ["under_review", "En cours d'étude"],
  ["shortlisted", "Présélectionnée"],
  ["interview_scheduled", "Entretien planifié"],
  ["rejected", "Refusée"],
  ["accepted", "Acceptée"],
];

const ICON = { present: "✔", partial: "◐", missing: "✘" };
const CATEGORY = {
  required: "Obligatoire",
  nice: "Souhaitée",
  experience: "Expérience",
  education: "Formation / langue",
};

function scoreColor(score: number) {
  if (score >= 75) return "bg-green-100 text-green-800";
  if (score >= 50) return "bg-amber-100 text-amber-800";
  return "bg-red-100 text-red-800";
}

export default function RankingPage() {
  const [authorized, setAuthorized] = useState(false);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [offerId, setOfferId] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const me = await fetch("/api/django/me");
      if (me.status === 401) return setMessage("Non connecté : va sur /login");
      const { role } = await me.json();
      if (role !== "recruiter" && role !== "admin") {
        return setMessage("Page réservée aux recruteurs et administrateurs.");
      }
      setAuthorized(true);
      const list: Offer[] = await (await fetch("/api/django/offers")).json();
      setOffers(list);
      if (list[0]) setOfferId(list[0].id);
    })();
  }, []);

  async function loadRows(id: number) {
    const res = await fetch(`/api/django/applications/ranking?offer=${id}`);
    if (res.ok) setRows(await res.json());
  }

  useEffect(() => {
    if (offerId !== null) loadRows(offerId);
  }, [offerId]);

  async function evaluate(applicationId: number) {
    const res = await fetch(`/api/django/applications/${applicationId}/evaluate`, {
      method: "POST",
    });
    if (!res.ok) throw new Error(JSON.stringify(await res.json()));
  }

  async function evaluateOne(applicationId: number) {
    setBusy(true);
    setMessage("Évaluation en cours...");
    try {
      await evaluate(applicationId);
      setMessage("Évaluation terminée.");
    } catch (e) {
      setMessage(String(e));
    }
    setBusy(false);
    if (offerId !== null) loadRows(offerId);
  }

  async function evaluateAll() {
    setBusy(true);
    const todo = rows.filter(
      (r) => r.score === null || r.evaluated_cv_version !== r.cv_version,
    );
    let failures = 0;
    for (let i = 0; i < todo.length; i++) {
      setMessage(`Évaluation ${i + 1}/${todo.length} : ${todo[i].candidate_name}...`);
      try {
        await evaluate(todo[i].application_id);
      } catch {
        failures++;
      }
      await new Promise((r) => setTimeout(r, 3000)); // ménage la limite du LLM
    }
    setMessage(
      failures
        ? `Terminé, ${failures} échec(s). Relance pour réessayer.`
        : "Toutes les évaluations sont terminées.",
    );
    setBusy(false);
    if (offerId !== null) loadRows(offerId);
  }

  async function changeStatus(applicationId: number, status: string) {
    if (status === "rejected" && !window.confirm("Confirmer le refus de cette candidature ?")) {
      return;
    }
    const res = await fetch(`/api/django/applications/${applicationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setMessage(res.ok ? "Statut mis à jour." : JSON.stringify(await res.json()));
    if (offerId !== null) loadRows(offerId);
  }

  if (!authorized) return <p>{message || "Chargement..."}</p>;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Classement des candidats par offre</h2>

      <div className="flex flex-wrap items-center gap-3">
        <select
          className="rounded-md border p-2"
          value={offerId ?? ""}
          onChange={(e) => setOfferId(Number(e.target.value))}
        >
          {offers.map((o) => (
            <option key={o.id} value={o.id}>{o.title}</option>
          ))}
        </select>
        <Button onClick={evaluateAll} disabled={busy || rows.length === 0}>
          Évaluer les candidatures à jour
        </Button>
      </div>
      {message && <p className="text-sm">{message}</p>}

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="p-2">#</th>
            <th className="p-2">Candidat</th>
            <th className="p-2">Score</th>
            <th className="p-2">CV</th>
            <th className="p-2">Statut</th>
            <th className="p-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => (
            <Fragment key={r.application_id}>
              <tr className="border-b align-top">
                <td className="p-2">{index + 1}</td>
                <td className="p-2">{r.candidate_name}</td>
                <td className="p-2">
                  {r.score === null ? (
                    <span className="text-gray-500">non évalué</span>
                  ) : (
                    <span className={`rounded px-2 py-1 font-semibold ${scoreColor(r.score)}`}>
                      {r.score}/100
                    </span>
                  )}
                  {r.score !== null && r.evaluated_cv_version !== r.cv_version && (
                    <div className="text-xs text-amber-700">CV modifié depuis l&apos;évaluation</div>
                  )}
                </td>
                <td className="p-2">v{r.cv_version}</td>
                <td className="p-2">
                  <select
                    className="rounded-md border p-1"
                    value={r.status}
                    onChange={(e) => changeStatus(r.application_id, e.target.value)}
                  >
                    {STATUSES.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </td>
                <td className="space-x-2 p-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => evaluateOne(r.application_id)}
                  >
                    {r.score === null ? "Évaluer" : "Réévaluer"}
                  </Button>
                  {r.score !== null && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setOpen(open === r.application_id ? null : r.application_id)}
                    >
                      {open === r.application_id ? "Masquer" : "Détails"}
                    </Button>
                  )}
                  <a href={`/interview/${r.application_id}`}>
                    <Button size="sm" variant="outline">Questions</Button>
                  </a>
                </td>
              </tr>

              {open === r.application_id && (
                <tr className="border-b bg-gray-50">
                  <td colSpan={6} className="space-y-2 p-3">
                    <ul className="space-y-1">
                      {r.criteria.map((c, i) => (
                        <li key={i}>
                          <strong>
                            {ICON[c.status]} {c.criterion}
                          </strong>{" "}
                          <span className="text-xs text-gray-500">({CATEGORY[c.category]})</span>
                          {c.evidence && <span> : « {c.evidence} »</span>}
                          {!c.verified && (
                            <span className="text-amber-700"> : preuve non vérifiable dans le CV</span>
                          )}
                        </li>
                      ))}
                    </ul>
                    <p className="whitespace-pre-line text-xs text-gray-600">{r.summary}</p>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}