const FASTAPI_URL = process.env.FASTAPI_URL ?? "http://127.0.0.1:8000";

export async function GET() {
  const res = await fetch(`${FASTAPI_URL}/counter`, { cache: "no-store" });
  return Response.json(await res.json(), { status: res.status });
}

export async function POST(req: Request) {
  const { action } = await req.json();

  if (action !== "increment" && action !== "decrement") {
    return Response.json({ error: "Action invalide" }, { status: 400 });
  }

  const res = await fetch(`${FASTAPI_URL}/counter/${action}`, {
    method: "POST",
  });
  return Response.json(await res.json(), { status: res.status });
}