"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "", username: "", email: "", password: "",
  });
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    const res = await fetch("/api/django/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) router.push("/login");
    else setError(JSON.stringify(await res.json()));
  }

  const fields = [
    ["full_name", "Nom complet", "text"],
    ["username", "Nom d'utilisateur", "text"],
    ["email", "E-mail", "email"],
    ["password", "Mot de passe", "password"],
  ] as const;

  return (
    <Card className="mx-auto max-w-sm">
      <CardHeader>
        <CardTitle>Créer un compte candidat</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {fields.map(([key, label, type]) => (
          <div key={key} className="space-y-2">
            <Label htmlFor={key}>{label}</Label>
            <Input
              id={key}
              type={type}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </div>
        ))}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button className="w-full" onClick={submit}>S&apos;inscrire</Button>
      </CardContent>
    </Card>
  );
}