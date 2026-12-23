"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  APPLICATION_STATUS,
  Evidence,
  MarkLegend,
  PageHeader,
  ScoreGauge,
  StatusMark,
  errorText,
} from "@/components/kit";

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

const CATEGORY = {
  required: "obligatoire",
  nice: "souhaitée",
  experience: "expérience",
  education: "formation ou langue",
};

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
    if (!res.ok) throw new Error(errorText(await res.json()));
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
      setMessage(`Évaluation ${i + 1} sur ${todo.length} : ${todo[i].candidate_name}...`);
      try {
        await evaluate(todo[i].application_id);
      } catch {
        failures++;
      }
      await new Promise((r) => setTimeout(r, 3000)); // ménage la limite du LLM
    }
    setMessage(
      failures
        ? `Terminé avec ${failures} échec(s). Relance pour réessayer.`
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
    setMessage(res.ok ? "Statut mis à jour." : errorText(await res.json()));
    if (offerId !== null) loadRows(offerId);
  }

  if (!authorized) return <p>{message || "Chargement..."}</p>;

  return (
    <div className="space-y-5">
      <PageHeader title="Classement des candidats">
        Choisissez une offre, puis ouvrez les preuves pour comprendre chaque score.
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Offre
          <select
            className="border p-2 text-sm"
            value={offerId ?? ""}
            onChange={(e) => setOfferId(Number(e.target.value))}
          >
            {offers.map((o) => (
              <option key={o.id} value={o.id}>{o.title}</option>
            ))}
          </select>
        </label>
        <Button onClick={evaluateAll} disabled={busy || rows.length === 0}>
          Évaluer les candidatures à jour
        </Button>
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
      <MarkLegend />

      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="px-4 py-3">Rang</th>
              <th className="px-4 py-3">Candidat</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">CV</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-muted-foreground">
                  Aucune candidature pour cette offre.
                </td>
              </tr>
            )}
            {rows.map((r, index) => (
              <Fragment key={r.application_id}>
                <tr className="border-b align-top">
                  <td className="px-4 py-3 tabular-nums">{index + 1}</td>
                  <td className="px-4 py-3 font-medium">{r.candidate_name}</td>
                  <td className="px-4 py-3">
                    <ScoreGauge score={r.score} />
                    {r.score !== null && r.evaluated_cv_version !== r.cv_version && (
                      <p className="mt-1 text-xs text-[var(--warn)]">CV modifié depuis l&apos;évaluation</p>
                    )}
                  </td>
                  <td className="px-4 py-3">Version {r.cv_version}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Statut de ${r.candidate_name}`}
                      className="border p-1.5 text-sm"
                      value={r.status}
                      onChange={(e) => changeStatus(r.application_id, e.target.value)}
                    >
                      {Object.entries(APPLICATION_STATUS).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="space-x-2 whitespace-nowrap px-4 py-3">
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
                        {open === r.application_id ? "Masquer les preuves" : "Voir les preuves"}
                      </Button>
                    )}
                    <Link href={`/interview/${r.application_id}`}>
                      <Button size="sm" variant="outline">Questions</Button>
                    </Link>
                  </td>
                </tr>

                {open === r.application_id && (
                  <tr className="border-b bg-muted/40">
                    <td colSpan={6} className="px-4 py-5">
                      <ul className="max-w-3xl space-y-3">
                        {r.criteria.map((c, i) => (
                          <li key={i} className="flex gap-3">
                            <StatusMark status={c.status} />
                            <div>
                              <p className="font-medium">
                                {c.criterion}{" "}
                                <span className="font-normal text-muted-foreground">({CATEGORY[c.category]})</span>
                              </p>
                              {c.evidence && (
                                <p className="mt-0.5 leading-7">
                                  <Evidence>{c.evidence}</Evidence>
                                </p>
                              )}
                              {!c.verified && (
                                <p className="text-sm text-[var(--warn)]">
                                  Preuve non retrouvée dans le CV : à vérifier.
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-4 max-w-3xl whitespace-pre-line text-sm text-muted-foreground">
                        {r.summary}
                      </p>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}