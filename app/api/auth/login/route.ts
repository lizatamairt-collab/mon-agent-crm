import { cookies } from "next/headers";

const DJANGO_URL = process.env.DJANGO_URL ?? "http://127.0.0.1:8001";

export async function POST(req: Request) {
  const { username, password } = await req.json();

  const res = await fetch(`${DJANGO_URL}/api/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    return Response.json({ error: "Identifiants invalides" }, { status: 401 });
  }

  const { access, refresh } = await res.json();
  const store = await cookies();
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
  store.set("access", access, options);
  store.set("refresh", refresh, options);

  return Response.json({ ok: true });
}