"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Item = { id: number; content: string; updated_at: string };

export default function MemoryPage() {
  const [allowed, setAllowed] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState("");
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/django/memories");
    if (res.ok) setItems(await res.json());
  }

  useEffect(() => {
    (async () => {
      const me = await fetch("/api/django/me");
      if (me.status === 401) return setMessage("Non connecté : va sur /login");
      const { role } = await me.json();
      if (role !== "recruiter" && role !== "admin") {
        return setMessage("Page réservée aux recruteurs et administrateurs.");
      }
      setAllowed(true);
      load();
    })();
  }, []);

  async function add() {
    const res = await fetch("/api/django/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: draft }),
    });
    if (res.ok) {
      setDraft("");
      setMessage("Préférence ajoutée.");
    } else {
      setMessage(JSON.stringify(await res.json()));
    }
    load();
  }

  async function save(id: number) {
    const res = await fetch(`/api/django/memories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: edits[id] }),
    });
    if (res.ok) {
      setEdits((e) => {
        const copy = { ...e };
        delete copy[id];
        return copy;
      });
      setMessage("Préférence modifiée.");
    } else {
      setMessage(JSON.stringify(await res.json()));
    }
    load();
  }

  async function remove(id: number) {
    if (!window.confirm("Supprimer cette préférence ?")) return;
    const res = await fetch(`/api/django/memories/${id}`, { method: "DELETE" });
    setMessage(res.ok ? "Préférence supprimée." : JSON.stringify(await res.json()));
    load();
  }

  if (!allowed) return <p>{message || "Chargement..."}</p>;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Mémoire de l&apos;assistant</h2>
      <p className="text-sm text-gray-600">
        Ces préférences sont lues par l&apos;assistant à chaque nouvelle conversation. Elles ne sont visibles
        que par toi. N&apos;y mets aucune donnée personnelle sur un candidat.
      </p>

      <div className="flex gap-2">
        <input
          className="flex-1 rounded-md border p-2 text-sm"
          maxLength={300}
          placeholder="Ex. : pour les postes backend junior, Python est obligatoire"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button onClick={add} disabled={!draft.trim()}>Ajouter</Button>
      </div>
      {message && <p className="text-sm">{message}</p>}

      <ul className="space-y-2">
        {items.length === 0 && <li className="text-sm text-gray-500">Aucune préférence mémorisée.</li>}
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2 rounded-lg border p-2">
            <input
              className="flex-1 rounded-md border p-1 text-sm"
              maxLength={300}
              value={edits[item.id] ?? item.content}
              onChange={(e) => setEdits({ ...edits, [item.id]: e.target.value })}
            />
            {edits[item.id] !== undefined && edits[item.id] !== item.content && (
              <Button size="sm" onClick={() => save(item.id)}>Enregistrer</Button>
            )}
            <Button size="sm" variant="outline" onClick={() => remove(item.id)}>Supprimer</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}