import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "../src/services/mcp/server";

async function main() {
  const originalStdoutWrite = process.stdout.write.bind(process.stdout);

  const logToStderr = (...args: unknown[]) => {
    process.stderr.write(
      args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ") + "\n"
    );
  };
  console.log = logToStderr;
  console.info = logToStderr;
  console.warn = logToStderr;
  console.error = logToStderr;
  console.debug = logToStderr;

  // Intercept process.stdout.write to prevent random libraries from corrupting MCP JSON-RPC
  const patchedWrite = (
    chunk: string | Uint8Array,
    encodingOrCb?: BufferEncoding | ((err?: Error | null) => void),
    cb?: (err?: Error | null) => void
  ): boolean => {
    const text =
      typeof chunk === "string" ? chunk.trim() : Buffer.from(chunk).toString("utf8").trim();
    if (text.startsWith("{")) {
      return (originalStdoutWrite as typeof process.stdout.write)(
        chunk,
        encodingOrCb as BufferEncoding,
        cb
      );
    }
    return (process.stderr.write as typeof process.stdout.write)(
      chunk,
      encodingOrCb as BufferEncoding,
      cb
    );
  };
  process.stdout.write = patchedWrite as typeof process.stdout.write;

  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Shortbox MCP error:", err);
  process.exit(1);
});
