"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Evidence, MarkLegend, PageHeader, StatusMark, errorText } from "@/components/kit";

type Passage = {
  text: string;
  similarity: number;
  relevance: "relevant" | "partial" | "unjudged";
  reason: string;
};
type Candidate = {
  candidate_id: number;
  name: string;
  relevance: "relevant" | "partial" | "unjudged";
  passages: Passage[];
  applications: { application_id: number; offer: string }[];
};
type Result = {
  question: string;
  method: string;
  judged: boolean;
  warning: string;
  insufficient: boolean;
  rounds: { queries: string[]; found: number; relevant: number }[];
  candidates: Candidate[];
};
type Offer = { id: number; title: string };

const EXAMPLES = [
  "Qui a déjà travaillé avec Django ?",
  "Qui a de l'expérience backend ?",
  "Qui sait analyser des données avec Python ?",
];

const LABEL = {
  relevant: "Preuve concrète",
  partial: "Preuve partielle",
  unjudged: "Pertinence non évaluée",
};

export default function SearchPage() {
  const [authorized, setAuthorized] = useState(false);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [offerId, setOfferId] = useState("");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<Result | null>(null);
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
      const res = await fetch("/api/django/offers");
      if (res.ok) setOffers(await res.json());
    })();
  }, []);

  async function search(text: string) {
    setBusy(true);
    setMessage("Recherche et jugement de pertinence en cours (quelques secondes)...");
    setResult(null);
    const res = await fetch("/api/django/rag/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: text, offer: offerId || null }),
    });
    const data = await res.json();
    if (res.ok) {
      setResult(data);
      setMessage("");
    } else {
      setMessage(errorText(data));
    }
    setBusy(false);
  }

  if (!authorized) return <p>{message || "Chargement..."}</p>;

  return (
    <div className="space-y-5">
      <PageHeader title="Recherche dans les CV">
        La similarité retrouve les passages qui ressemblent à la question. La pertinence juge s&apos;ils
        prouvent vraiment quelque chose.
      </PageHeader>

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          search(question);
        }}
      >
        <input
          className="min-w-72 flex-1 border bg-card p-2 text-sm"
          maxLength={300}
          placeholder="Ex. : Qui a déjà travaillé avec Django ?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <select aria-label="Offre" className="border p-2 text-sm" value={offerId} onChange={(e) => setOfferId(e.target.value)}>
          <option value="">Toutes les offres</option>
          {offers.map((o) => (
            <option key={o.id} value={o.id}>{o.title}</option>
          ))}
        </select>
        <Button type="submit" disabled={busy || question.trim().length < 3}>Rechercher</Button>
      </form>

      <p className="text-sm text-muted-foreground">
        Exemples :{" "}
        {EXAMPLES.map((example, i) => (
          <span key={example}>
            {i > 0 && " ; "}
            <button
              className="underline underline-offset-4"
              onClick={() => {
                setQuestion(example);
                search(example);
              }}
            >
              {example}
            </button>
          </span>
        ))}
      </p>

      {message && <p role="status" className="text-sm">{message}</p>}

      {result && (
        <div className="space-y-5">
          {result.warning && <p className="text-sm text-[var(--warn)]">{result.warning}</p>}

          {result.insufficient && (
            <p className="max-w-2xl rounded-md border border-l-4 border-l-[var(--warn)] bg-card p-4 text-sm">
              Aucune preuve concrète trouvée pour cette question. L&apos;absence de mention ne prouve pas
              l&apos;absence de compétence : tu peux poser la question au candidat en entretien.
            </p>
          )}

          <MarkLegend />

          <ul className="space-y-4">
            {result.candidates.map((c) => (
              <li key={c.candidate_id} className="rounded-md border bg-card p-4">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <h2 className="text-lg font-semibold">{c.name}</h2>
                  <span className="flex items-center gap-2 text-sm">
                    <StatusMark status={c.relevance === "relevant" ? "present" : "partial"} />
                    {LABEL[c.relevance]}
                  </span>
                </div>
                {c.applications.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Candidature à : {c.applications.map((a) => a.offer).join(", ")}
                  </p>
                )}
                <ul className="mt-3 space-y-3">
                  {c.passages.map((p, i) => (
                    <li key={i} className="max-w-3xl">
                      <p className="leading-7"><Evidence>{p.text}</Evidence></p>
                      <p className="text-sm text-muted-foreground">
                        Similarité : {p.similarity.toFixed(2)}.{" "}
                        {p.reason ? `Pertinence : ${p.reason}` : "Pertinence non évaluée."}
                      </p>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>

          <details className="text-sm">
            <summary className="cursor-pointer font-medium">
              Détail de la recherche (méthode {result.method}, {result.rounds.length} essai
              {result.rounds.length > 1 ? "s" : ""})
            </summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
              {result.rounds.map((r, i) => (
                <li key={i}>
                  Requêtes : {r.queries.join(" ; ")}. {r.found} passage(s) retrouvé(s), {r.relevant} preuve(s)
                  concrète(s).
                </li>
              ))}
            </ol>
          </details>
        </div>
      )}
    </div>
  );
}