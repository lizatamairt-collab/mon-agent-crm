import { cookies } from "next/headers";

const DJANGO_URL = process.env.DJANGO_URL ?? "http://127.0.0.1:8001";

async function handler(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path } = await ctx.params;
  const token = (await cookies()).get("access")?.value;
  const search = new URL(req.url).search;
  const contentType = req.headers.get("content-type");

  const res = await fetch(`${DJANGO_URL}/api/${path.join("/")}/${search}`, {
    method: req.method,
    headers: {
      ...(contentType ? { "Content-Type": contentType } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: ["GET", "HEAD"].includes(req.method)
      ? undefined
      : await req.arrayBuffer(),
    cache: "no-store",
  });

  if (res.status === 204) return new Response(null, { status: 204 });

  const headers = new Headers();
  headers.set("Content-Type", res.headers.get("content-type") ?? "application/json");
  const disposition = res.headers.get("content-disposition");
  if (disposition) headers.set("Content-Disposition", disposition);

  return new Response(await res.arrayBuffer(), { status: res.status, headers });
}

export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
};