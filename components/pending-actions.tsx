"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { errorText } from "@/components/kit";

type Pending = {
  id: number;
  action_type: string;
  summary: string;
  payload?: { email_body?: string };
};

export function PendingActions() {
  const [items, setItems] = useState<Pending[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  async function load() {
    const res = await fetch("/api/django/pending-actions?status=pending");
    setItems(res.ok ? await res.json() : []);
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  async function act(item: Pending, verb: "confirm" | "cancel") {
    const emailBody =
      item.action_type === "reject"
        ? drafts[item.id] ?? item.payload?.email_body ?? ""
        : undefined;

    if (verb === "confirm" && item.action_type === "reject") {
      const text = emailBody
        ? "Confirmer le refus ET l'envoi de l'e-mail au candidat ?"
        : "Confirmer le refus de cette candidature (sans e-mail) ?";
      if (!window.confirm(text)) return;
    }

    setBusy(item.id);
    const useBody = verb === "confirm" && emailBody !== undefined;
    const res = await fetch(`/api/django/pending-actions/${item.id}/${verb}`, {
      method: "POST",
      headers: useBody ? { "Content-Type": "application/json" } : undefined,
      body: useBody ? JSON.stringify({ email_body: emailBody }) : undefined,
    });
    const data = await res.json();
    setMessage(
      res.ok
        ? verb === "confirm" ? data.result || "Action exécutée." : "Action annulée."
        : errorText(data),
    );
    setBusy(null);
    load();
  }

  if (items.length === 0 && !message) return null;

  return (
    <section
      aria-label="Validations en attente"
      className="fixed bottom-4 left-1/2 z-50 max-h-[70vh] w-[32rem] max-w-[92vw] -translate-x-1/2 overflow-auto rounded-md border bg-card shadow-xl"
    >
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <h2 className="text-sm font-semibold">Validations en attente ({items.length})</h2>
        {message && (
          <button className="text-xs underline underline-offset-4" onClick={() => setMessage("")}>
            Masquer le message
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="border-b bg-muted px-4 py-2 text-sm">
          {message}
        </p>
      )}

      <div className="divide-y">
        {items.map((item) => (
          <div key={item.id} className="space-y-3 border-l-4 border-l-[var(--warn)] px-4 py-3 text-sm">
            <p>{item.summary}</p>

            {item.payload?.email_body !== undefined && (
              <details open>
                <summary className="cursor-pointer font-medium">
                  E-mail de refus : relis et modifie avant de confirmer
                </summary>
                <textarea
                  className="mt-2 w-full border p-2 text-sm"
                  rows={7}
                  maxLength={1500}
                  value={drafts[item.id] ?? item.payload.email_body}
                  onChange={(e) => setDrafts({ ...drafts, [item.id]: e.target.value })}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Vide le texte pour refuser sans envoyer d&apos;e-mail.
                </p>
              </details>
            )}

            <div className="flex gap-2">
              <Button size="sm" disabled={busy === item.id} onClick={() => act(item, "confirm")}>
                Confirmer
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === item.id}
                onClick={() => act(item, "cancel")}
              >
                Annuler
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}