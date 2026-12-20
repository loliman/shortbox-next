import { timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { env } from "@/src/lib/env";
import { requireApiAdminSession } from "@/src/lib/server/guards";
import { createMcpServer } from "@/src/services/mcp/server";

function hasValidBearerToken(req: Request): boolean {
  const configuredKey = env.MCP_API_KEY?.trim();
  if (!configuredKey) return false;

  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return false;

  const token = authHeader.slice(7).trim();
  const left = Buffer.from(token);
  const right = Buffer.from(configuredKey);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Thin Next.js route handler for the Shortbox MCP server.
 * All business logic lives in src/services/mcp/.
 * All DB access lives in src/lib/read/mcp-read.ts.
 */
async function handleRequest(req: Request): Promise<Response> {
  if (!hasValidBearerToken(req)) {
    const auth = await requireApiAdminSession();
    if (auth.response) return auth.response;
  }

  const server = createMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless — each request is independent
  });
  await server.connect(transport);
  return transport.handleRequest(req);
}

export { handleRequest as GET, handleRequest as POST, handleRequest as DELETE };
