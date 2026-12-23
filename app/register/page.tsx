"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, errorText } from "@/components/kit";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: "", username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    setBusy(true);
    const res = await fetch("/api/django/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) router.push("/login");
    else setError(errorText(await res.json()));
    setBusy(false);
  }

  const fields = [
    ["full_name", "Nom complet", "text", "name"],
    ["username", "Nom d'utilisateur", "text", "username"],
    ["email", "Adresse e-mail", "email", "email"],
    ["password", "Mot de passe", "password", "new-password"],
  ] as const;

  return (
    <div className="max-w-sm">
      <PageHeader title="Créer un compte candidat">
        Vous pourrez déposer votre CV et suivre vos candidatures.
      </PageHeader>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {fields.map(([key, label, type, autoComplete]) => (
          <div key={key} className="space-y-2">
            <Label htmlFor={key}>{label}</Label>
            <Input
              id={key}
              type={type}
              autoComplete={autoComplete}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </div>
        ))}
        <p className="text-sm text-muted-foreground">
          Le mot de passe contient au moins 8 caractères et n&apos;est pas un mot de passe courant.
        </p>
        {error && <p role="alert" className="text-sm text-[var(--bad)]">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Création en cours..." : "Créer mon compte"}
        </Button>
      </form>

      <p className="mt-5 text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link href="/login" className="underline underline-offset-4">Se connecter</Link>
      </p>
    </div>
  );
}