"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";

type Question = {
  type: "technical" | "experience" | "scenario";
  question: string;
  criterion: string;
  expected_points: string[];
  cv_evidence: string;
  evidence_verified: boolean;
  source_title?: string;
  source_url?: string;
};

type Source = { n: number; title: string; url: string };
type InterviewRecord = { id: number; application: number; questions: Question[] };

const TYPE_LABEL = {
  technical: "Technique",
  experience: "Expérience",
  scenario: "Mise en situation",
};

// N'afficher que des liens http(s) : les adresses viennent du web, donc non fiables
const isSafeUrl = (url?: string) => !!url && /^https?:\/\//i.test(url);

export default function InterviewPage() {
  const params = useParams<{ id: string }>();
  const applicationId = Number(params.id);

  const [authorized, setAuthorized] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [interviewId, setInterviewId] = useState<number | null>(null);
  const [counts, setCounts] = useState({ n_technical: 2, n_experience: 2, n_scenario: 2 });
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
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

      const res = await fetch("/api/django/interviews");
      if (res.ok) {
        const list: InterviewRecord[] = await res.json();
        const latest = list
          .filter((i) => i.application === applicationId)
          .sort((a, b) => b.id - a.id)[0];
        if (latest) {
          setInterviewId(latest.id);
          setQuestions(latest.questions ?? []);
        }
      }
    })();
  }, [applicationId]);

  async function generate() {
    if (questions.length && !window.confirm("Remplacer les questions actuelles ?")) return;
    setBusy(true);
    setWarning("");
    setMessage("Recherche web puis rédaction des questions (10 à 30 secondes)...");
    const res = await fetch(`/api/django/applications/${applicationId}/generate-questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(counts),
    });
    const data = await res.json();
    if (res.ok) {
      setQuestions(data.questions);
      setSources(data.sources ?? []);
      setWarning(data.web_error ?? "");
      setMessage(
        `${data.questions.length} question(s) proposée(s)` +
          (data.dropped ? `, ${data.dropped} écartée(s) (contenu non professionnel)` : "") +
          ". Relis, modifie, puis enregistre.",
      );
    } else {
      setMessage(JSON.stringify(data));
    }
    setBusy(false);
  }

  async function save() {
    const url = interviewId
      ? `/api/django/interviews/${interviewId}`
      : "/api/django/interviews";
    const res = await fetch(url, {
      method: interviewId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        interviewId ? { questions } : { application: applicationId, questions },
      ),
    });
    const data = await res.json();
    if (res.ok) {
      setInterviewId(data.id);
      setMessage("Questions enregistrées.");
    } else {
      setMessage(JSON.stringify(data));
    }
  }

  function updateText(index: number, text: string) {
    setQuestions(questions.map((q, i) => (i === index ? { ...q, question: text } : q)));
  }

  function remove(index: number) {
    setQuestions(questions.filter((_, i) => i !== index));
  }

  function addManual() {
    setQuestions([
      ...questions,
      {
        type: "technical",
        question: "",
        criterion: "",
        expected_points: [],
        cv_evidence: "",
        evidence_verified: true,
      },
    ]);
  }

  if (!authorized) return <p>{message || "Chargement..."}</p>;

  const numberField = (key: keyof typeof counts, label: string) => (
    <label className="text-sm">
      {label}
      <input
        type="number"
        min={0}
        max={5}
        className="ml-2 w-16 rounded-md border p-1"
        value={counts[key]}
        onChange={(e) => setCounts({ ...counts, [key]: Number(e.target.value) })}
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <a href="/ranking" className="text-sm underline">← Retour au classement</a>
      <h2 className="text-2xl font-bold">Questions d&apos;entretien (candidature n°{applicationId})</h2>
      <p className="text-sm text-gray-600">
        Réservé au recruteur : ces questions et les réponses attendues ne sont jamais montrées au candidat.
        Elles s&apos;appuient sur une recherche web : vérifie leur pertinence avant l&apos;entretien.
      </p>

      <div className="flex flex-wrap items-center gap-4 rounded-lg border p-3">
        {numberField("n_technical", "Techniques")}
        {numberField("n_experience", "Sur l'expérience")}
        {numberField("n_scenario", "Mises en situation")}
        <Button onClick={generate} disabled={busy}>Rechercher et générer</Button>
      </div>
      {message && <p className="text-sm">{message}</p>}
      {warning && <p className="text-sm text-amber-700">{warning}</p>}

      {sources.length > 0 && (
        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">
            Sources web consultées ({sources.length})
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {sources.map((s) => (
              <li key={s.n}>
                {isSafeUrl(s.url) ? (
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                    {s.title || s.url}
                  </a>
                ) : (
                  s.title
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <ul className="space-y-3">
        {questions.map((q, i) => (
          <li key={i} className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between text-xs text-gray-600">
              <span>
                <strong>{TYPE_LABEL[q.type]}</strong>
                {q.criterion && ` · critère : ${q.criterion}`}
              </span>
              <Button size="sm" variant="outline" onClick={() => remove(i)}>Supprimer</Button>
            </div>
            <textarea
              className="w-full rounded-md border p-2 text-sm"
              rows={2}
              value={q.question}
              onChange={(e) => updateText(i, e.target.value)}
            />
            {q.cv_evidence && (
              <p className="text-sm leading-7">Passage du CV : <span className="evidence">« {q.cv_evidence} »</span></p>
            )}
            {!q.evidence_verified && (
              <p className="text-xs text-amber-700">
                Aucun passage du CV vérifiable pour cette question : vérifie qu&apos;elle correspond bien au CV.
              </p>
            )}
            {isSafeUrl(q.source_url) && (
              <p className="text-xs text-gray-600">
                Inspirée de :{" "}
                <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="underline">
                  {q.source_title || q.source_url}
                </a>
              </p>
            )}
            {q.expected_points.length > 0 && (
              <div className="text-xs text-gray-600">
                Éléments attendus :
                <ul className="list-disc pl-5">
                  {q.expected_points.map((p, j) => <li key={j}>{p}</li>)}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <Button variant="outline" onClick={addManual}>Ajouter une question</Button>
        <Button onClick={save} disabled={questions.length === 0}>Enregistrer les questions</Button>
      </div>
    </div>
  );
}