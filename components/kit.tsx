import type { ReactNode } from "react";

export const APPLICATION_STATUS: Record<string, string> = {
  received: "Reçue",
  under_review: "En cours d'étude",
  shortlisted: "Présélectionnée",
  interview_scheduled: "Entretien planifié",
  rejected: "Refusée",
  accepted: "Acceptée",
};

/** Transforme une réponse d'erreur Django en phrase lisible. */
export function errorText(data: unknown): string {
  if (Array.isArray(data)) return data.join(" ");
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    if (typeof d.detail === "string") return d.detail;
    return Object.entries(d)
      .map(([k, v]) => `${k} : ${Array.isArray(v) ? v.join(" ") : String(v)}`)
      .join(" ");
  }
  return String(data);
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 max-w-2xl">
      <h1 className="text-[1.9rem] font-semibold leading-tight tracking-tight">{title}</h1>
      {children && <p className="mt-1 text-muted-foreground">{children}</p>}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`glass rounded-2xl ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

/** Score : un chiffre et une jauge lumineuse. */
export function ScoreGauge({ score }: { score: number | null }) {
  if (score === null) return <span className="text-muted-foreground">Non évalué</span>;
  const tone = score >= 75 ? "var(--ok)" : score >= 50 ? "var(--warn)" : "var(--bad)";
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`Score : ${score} sur 100`}>
      <span className="w-9 text-right text-lg font-semibold tabular-nums">{score}</span>
      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
        <span
          className="block h-full rounded-full"
          style={{ width: `${score}%`, background: tone, boxShadow: `0 0 10px ${tone}` }}
        />
      </span>
    </div>
  );
}

const MARK_LABEL = {
  present: "Preuve concrète",
  partial: "Preuve partielle",
  missing: "Aucune preuve",
};

/** Carré plein, à moitié plein ou vide : lisible sans la couleur. */
export function StatusMark({ status }: { status: "present" | "partial" | "missing" }) {
  const fill =
    status === "present"
      ? "var(--foreground)"
      : status === "partial"
        ? "linear-gradient(90deg, var(--foreground) 50%, transparent 50%)"
        : "transparent";
  return (
    <span
      role="img"
      aria-label={MARK_LABEL[status]}
      title={MARK_LABEL[status]}
      className="mt-1 inline-block h-3 w-3 shrink-0 rounded-[3px] border-[1.5px] border-foreground"
      style={{ background: fill }}
    />
  );
}

export function MarkLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
      <span className="flex items-center gap-2"><StatusMark status="present" /> Preuve concrète</span>
      <span className="flex items-center gap-2"><StatusMark status="partial" /> Preuve partielle</span>
      <span className="flex items-center gap-2"><StatusMark status="missing" /> Aucune preuve</span>
    </p>
  );
}

/** Passage du CV surligné. */
export function Evidence({ children, quoted = true }: { children: ReactNode; quoted?: boolean }) {
  return (
    <span className="evidence">
      {quoted && "« "}
      {children}
      {quoted && " »"}
    </span>
  );
}