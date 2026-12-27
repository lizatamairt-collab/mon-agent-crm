"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Check,
  ClipboardList,
  Compass,
  FileSearch,
  FileText,
  ListOrdered,
  MessageSquare,
  Scale,
  ScrollText,
  Search,
  ShieldCheck,
  Smile,
  Sparkles,
  Upload,
  User,
  UserCheck,
  Brain,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorText } from "@/components/kit";

type Settings = { name: string; persona: string; tone: string; language: string };
type Group = "candidate" | "staff" | "guest";
type Stat = { label: string; value: string | number };

const PERSONAS: { id: string; group: "candidate" | "staff"; title: string; sub: string; icon: LucideIcon }[] = [
  { id: "analyste", group: "staff", title: "Analyste de profils", sub: "Preuves et points à vérifier", icon: FileSearch },
  { id: "charge", group: "staff", title: "Chargé de recrutement", sub: "Classement et décisions", icon: ListOrdered },
  { id: "coordinateur", group: "staff", title: "Coordinateur d'entretiens", sub: "Planning et questions", icon: CalendarCheck },
  { id: "conseiller", group: "staff", title: "Conseiller RH", sub: "Équité et conformité", icon: Scale },
  { id: "coach", group: "candidate", title: "Coach CV", sub: "Profil et compétences", icon: FileText },
  { id: "suivi", group: "candidate", title: "Suivi de candidatures", sub: "Statuts et prochaines étapes", icon: ClipboardList },
  { id: "guide", group: "candidate", title: "Guide de la plateforme", sub: "Comment tout fonctionne", icon: Compass },
];

const TONES: { id: string; title: string; sub: string; icon: LucideIcon }[] = [
  { id: "professionnel", title: "Professionnel", sub: "Clair et concis", icon: MessageSquare },
  { id: "chaleureux", title: "Chaleureux", sub: "Bienveillant et encourageant", icon: Smile },
  { id: "formel", title: "Formel", sub: "Soigné et protocolaire", icon: ScrollText },
];

const TONE_SAMPLE: Record<string, Record<string, string>> = {
  fr: {
    professionnel: "Voici les trois candidats les mieux classés, avec leurs preuves.",
    chaleureux: "Avec plaisir ! Voici les trois candidats qui se démarquent, avec leurs preuves.",
    formel: "Je vous prie de bien vouloir trouver ci-dessous les trois candidats les mieux classés.",
  },
  en: {
    professionnel: "Here are the three top-ranked candidates, with their evidence.",
    chaleureux: "Happy to help! Here are the three candidates who stand out, with their evidence.",
    formel: "Please find below the three highest-ranked candidates.",
  },
};

const CAPABILITIES: Record<Group, [string, LucideIcon][]> = {
  candidate: [
    ["Déposer ou remplacer mon CV", Upload],
    ["Suivre mes candidatures", ClipboardList],
    ["Mettre à jour mon profil", User],
  ],
  staff: [
    ["Classer les candidats", ListOrdered],
    ["Rechercher dans les CV", Search],
    ["Expliquer un score", FileSearch],
    ["Préparer un entretien", CalendarCheck],
    ["Proposer une action à valider", ShieldCheck],
    ["Mémoriser vos préférences", Brain],
  ],
  guest: [
    ["Comprendre un classement", FileSearch],
    ["Retrouver des preuves dans les CV", Search],
    ["Valider chaque décision sensible", ShieldCheck],
  ],
};

const EXAMPLES: Record<Group, string[]> = {
  candidate: [
    "Où en sont mes candidatures ?",
    "Ajoute Power BI à mes compétences",
    "Mets mon profil à jour à partir de mon CV",
  ],
  staff: [
    "Quels candidats correspondent au poste Développeur Django junior ?",
    "Qui a déjà travaillé avec Django ?",
    "Prépare 8 questions pour interviewer Sara",
  ],
  guest: [
    "Pourquoi ce candidat est-il classé premier ?",
    "Qui a déjà travaillé avec Django ?",
    "Planifie un entretien avec Sara mardi à 10 h",
  ],
};

const DEFAULTS: Settings = { name: "Ava", persona: "", tone: "professionnel", language: "fr" };

function Option({
  icon: Icon,
  title,
  sub,
  selected,
  onClick,
  disabled,
}: {
  icon: LucideIcon;
  title: string;
  sub: string;
  selected: boolean;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 ${
        selected ? "glow-ring bg-[rgba(124,92,255,0.18)]" : "hover:bg-white/5"
      }`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/5">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
      {selected && (
        <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-[#7c5cff]">
          <Check className="h-3 w-3" />
        </span>
      )}
    </button>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="glass rounded-2xl p-4">
      <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

export default function HomePage() {
  const [role, setRole] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<Settings>(DEFAULTS);
  const [draft, setDraft] = useState<Settings>(DEFAULTS);
  const [stats, setStats] = useState<Stat[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const isStaff = role === "recruiter" || role === "admin";
  const group: Group = role === "candidate" ? "candidate" : isStaff ? "staff" : "guest";
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  const personas = PERSONAS.filter((p) => p.group === (role === "candidate" ? "candidate" : "staff"));
  const persona = personas.find((p) => p.id === draft.persona);
  const lang = draft.language === "en" ? "en" : "fr";

  async function getList<T>(path: string): Promise<T[]> {
    const res = await fetch(path);
    return res.ok ? await res.json() : [];
  }

  async function loadStats(current: string) {
    if (current === "candidate") {
      const [apps, cvs] = await Promise.all([
        getList<unknown>("/api/django/applications"),
        getList<{ is_active: boolean; version: number }>("/api/django/cv-versions"),
      ]);
      const active = cvs.find((c) => c.is_active);
      setStats([
        { label: "Candidatures", value: apps.length },
        { label: "CV actif", value: active ? `version ${active.version}` : "aucun" },
      ]);
    } else {
      const [offers, apps, pending] = await Promise.all([
        getList<{ status: string }>("/api/django/offers"),
        getList<unknown>("/api/django/applications"),
        getList<unknown>("/api/django/pending-actions?status=pending"),
      ]);
      setStats([
        { label: "Offres ouvertes", value: offers.filter((o) => o.status === "open").length },
        { label: "Candidatures", value: apps.length },
        { label: "Validations en attente", value: pending.length },
      ]);
    }
  }

  useEffect(() => {
    (async () => {
      const me = await fetch("/api/django/me");
      const current: string | null = me.ok ? (await me.json()).role : null;
      setRole(current);
      if (current) {
        const res = await fetch("/api/django/assistant-settings");
        if (res.ok) {
          const data = await res.json();
          const s = { name: data.name, persona: data.persona, tone: data.tone, language: data.language };
          setSaved(s);
          setDraft(s);
        }
        loadStats(current);
      }
      setReady(true);
    })();
  }, []);

  async function save() {
    setBusy(true);
    const res = await fetch("/api/django/assistant-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const data = await res.json();
    if (res.ok) {
      const s = { name: data.name, persona: data.persona, tone: data.tone, language: data.language };
      setSaved(s);
      setDraft(s);
      setMessage("Réglages enregistrés. L'assistant les applique dès son prochain message.");
      window.dispatchEvent(new Event("assistant-settings-changed"));
    } else {
      setMessage(errorText(data));
    }
    setBusy(false);
  }

  async function useExample(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* le presse-papiers peut être indisponible */
    }
    const find = () => document.querySelector<HTMLTextAreaElement>(".copilotKitInput textarea");
    let box = find();
    if (!box || box.offsetParent === null) {
      document.querySelector<HTMLElement>(".copilotKitButton")?.click();
      await new Promise((r) => setTimeout(r, 400));
      box = find();
    }
    if (box) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setter?.call(box, text);
      box.dispatchEvent(new Event("input", { bubbles: true }));
      box.focus();
      setMessage("Exemple placé dans le chat : appuie sur Entrée pour l'envoyer.");
    } else {
      setMessage("Exemple copié : colle-le dans le chat (bulle en bas à droite).");
    }
  }

  const start =
    role === "candidate"
      ? { href: "/profile", label: "Déposer mon CV" }
      : role === "admin"
        ? { href: "/administration", label: "Ouvrir l'administration" }
        : role === "recruiter"
          ? { href: "/ranking", label: "Voir le classement" }
          : null;

  const field = "w-full rounded-lg border bg-white/5 p-2 text-sm";

  return (
    <div className="space-y-8">
      <header className="max-w-2xl">
        <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight md:text-5xl">
          Votre assistant RH,
          <br />
          <span className="text-[#a99bff]">avec la preuve à chaque score.</span>
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Choisissez sa posture, son ton et son nom : il s&apos;adapte à votre façon de travailler.
        </p>
        {ready && (
          <div className="mt-5 flex flex-wrap gap-3">
            {start ? (
              <Link href={start.href}><Button>{start.label}</Button></Link>
            ) : (
              <>
                <Link href="/login"><Button>Se connecter</Button></Link>
                <Link href="/register"><Button variant="outline">Créer un compte candidat</Button></Link>
              </>
            )}
          </div>
        )}
      </header>

      {stats.length > 0 && (
        <ul aria-label="Activité" className="flex flex-wrap gap-3">
          {stats.map((s) => (
            <li key={s.label} className="glass min-w-40 rounded-2xl px-4 py-3">
              <span className="block text-2xl font-semibold tabular-nums">{s.value}</span>
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)_16rem]">
        {/* Gauche : persona et ton, réellement modifiables */}
        <div className="space-y-5">
          {role && (
            <>
              <Card title="Persona">
                <div className="space-y-1">
                  {personas.map((p) => (
                    <Option
                      key={p.id}
                      icon={p.icon}
                      title={p.title}
                      sub={p.sub}
                      selected={draft.persona === p.id}
                      disabled={busy}
                      onClick={() => setDraft({ ...draft, persona: p.id })}
                    />
                  ))}
                </div>
              </Card>
              <Card title="Ton de voix">
                <div className="space-y-1">
                  {TONES.map((t) => (
                    <Option
                      key={t.id}
                      icon={t.icon}
                      title={t.title}
                      sub={t.sub}
                      selected={draft.tone === t.id}
                      disabled={busy}
                      onClick={() => setDraft({ ...draft, tone: t.id })}
                    />
                  ))}
                </div>
              </Card>
            </>
          )}
        </div>

        {/* Centre : l'assistant, avec aperçu en direct */}
        <section className="glass relative order-first overflow-hidden rounded-3xl px-6 pb-7 pt-6 text-center lg:order-none">
          <span className="inline-flex items-center gap-2 rounded-xl border bg-white/5 px-3 py-1.5 text-sm font-medium">
            <Sparkles className="h-4 w-4 text-[#b9adff]" />
            {role ? draft.name || "Assistant" : "Assistant RH"}
          </span>

          <div aria-hidden className="relative mx-auto mt-6 h-64 w-64">
            <div className="absolute bottom-0 left-1/2 h-10 w-60 -translate-x-1/2 rounded-[50%] border border-[#7c5cff]/60 shadow-[0_0_40px_rgba(124,92,255,0.55)]" />
            <div className="absolute bottom-2 left-1/2 h-7 w-44 -translate-x-1/2 rounded-[50%] border border-[#6fa0ff]/70 bg-[rgba(91,140,255,0.15)] shadow-[0_0_30px_rgba(91,140,255,0.6)]" />
            <div className="absolute bottom-6 left-1/2 h-40 w-32 -translate-x-1/2 bg-gradient-to-t from-[rgba(124,92,255,0.35)] to-transparent [clip-path:polygon(15%_100%,85%_100%,100%_0,0_0)]" />
            <div className="orb absolute left-1/2 top-4 grid h-36 w-36 -translate-x-1/2 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#cfc6ff,#7c5cff_45%,#2b1d7a_80%)] shadow-[0_0_70px_rgba(124,92,255,0.7)]">
              <Sparkles className="h-12 w-12 text-white/90" />
            </div>
          </div>

          <div className="mx-auto mt-3 max-w-sm space-y-2 text-left text-sm">
            <div className="rounded-2xl border bg-white/5 px-4 py-3">
              <p>
                {lang === "en" ? "Hello! I'm " : "Bonjour ! Je suis "}
                <span className="text-[#a99bff]">{role ? draft.name || "…" : "votre assistant RH"}</span>
                {lang === "fr" && persona ? `, votre ${persona.title.toLowerCase()}` : ""}.
              </p>
              <p className="mt-1 text-muted-foreground">
                {TONE_SAMPLE[lang][draft.tone] ?? TONE_SAMPLE[lang].professionnel}
              </p>
            </div>
            <p className="px-1 text-xs text-muted-foreground">
              {role
                ? "Aperçu de votre réglage. Ouvrez le chat en bas à droite pour discuter."
                : "Connectez-vous pour discuter avec l'assistant."}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs font-medium">
            {[
              [FileSearch, "Preuves citées"],
              [ShieldCheck, "Droits vérifiés"],
              [UserCheck, "Validation humaine"],
            ].map(([Icon, label]) => {
              const I = Icon as LucideIcon;
              return (
                <span key={label as string} className="flex items-center gap-2 rounded-xl border bg-white/5 px-3 py-2">
                  <I className="h-3.5 w-3.5 text-[#b9adff]" />
                  {label as string}
                </span>
              );
            })}
          </div>
        </section>

        {/* Droite : capacités et exemples cliquables */}
        <div className="space-y-5">
          <Card title="Capacités">
            <ul className="space-y-3">
              {CAPABILITIES[group].map(([label, Icon]) => (
                <li key={label} className="flex items-center gap-3 text-sm">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5">
                    <Icon className="h-4 w-4 text-[#b9adff]" />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Exemples de demandes">
            <ul className="space-y-2">
              {EXAMPLES[group].map((example) => (
                <li key={example}>
                  <button
                    type="button"
                    onClick={() => useExample(example)}
                    disabled={!role}
                    className="w-full rounded-xl border bg-white/5 px-3 py-2 text-left text-sm enabled:hover:bg-white/10 disabled:opacity-70"
                  >
                    {example}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              {role ? "Un clic place l'exemple dans le chat." : "Connectez-vous pour utiliser les exemples."}
            </p>
          </Card>
        </div>
      </div>

      {/* Bandeau « Personnalisez votre assistant » */}
      {role && (
        <section className="glass rounded-2xl p-4">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Personnalisez votre assistant</h2>
          <div className="grid items-end gap-4 md:grid-cols-[1fr_1.4fr_1fr_auto]">
            <label className="text-xs text-muted-foreground">
              Nom
              <input
                className={`${field} mt-1 text-foreground`}
                maxLength={30}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Persona
              <select
                className={`${field} mt-1`}
                value={draft.persona}
                onChange={(e) => setDraft({ ...draft, persona: e.target.value })}
              >
                {personas.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Langue des réponses
              <select
                className={`${field} mt-1`}
                value={draft.language}
                onChange={(e) => setDraft({ ...draft, language: e.target.value })}
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </label>
            <Button onClick={save} disabled={!dirty || busy || !draft.name.trim()}>
              {busy ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
          {dirty && <p className="mt-2 text-xs text-[var(--warn)]">Modifications non enregistrées.</p>}
        </section>
      )}

      {message && (
        <p role="status" className="text-sm text-muted-foreground">{message}</p>
      )}
    </div>
  );
}