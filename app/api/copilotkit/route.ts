import {
  CopilotRuntime,
  ExperimentalEmptyAdapter,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";
import { HttpAgent } from "@ag-ui/client";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";

const DJANGO_URL = process.env.DJANGO_URL ?? "http://127.0.0.1:8001";

export const POST = async (req: NextRequest) => {
  const token = (await cookies()).get("access")?.value;
  if (!token) {
    return Response.json({ error: "Non connecté" }, { status: 401 });
  }

  const runtime = new CopilotRuntime({
    agents: {
      default: new HttpAgent({
        url: `${DJANGO_URL}/api/agent/`,
        headers: { Authorization: `Bearer ${token}` },
      }),
    },
  });

  const { handleRequest } = copilotRuntimeNextJSAppRouterEndpoint({
    runtime,
    serviceAdapter: new ExperimentalEmptyAdapter(),
    endpoint: "/api/copilotkit",
  });
  return handleRequest(req);
};