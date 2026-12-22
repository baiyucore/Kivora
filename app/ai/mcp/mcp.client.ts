import { Logger } from "@nestjs/common";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import { createInterface } from "readline";
import type { McpServerConfig, McpToolDescriptor } from "./mcp.types";

type RpcMessage = {
  jsonrpc?: string;
  id?: number;
  result?: unknown;
  error?: { code?: number; message?: string };
};

export class McpClient {
  private readonly logger = new Logger(McpClient.name);
  private process?: ChildProcessWithoutNullStreams;
  private nextId = 0;
  private sessionId?: string;
  private protocolVersion = "2025-03-26";
  private initialized = false;
  private readonly pending = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
      timer: NodeJS.Timeout;
    }
  >();
  private readonly requests = new Set<AbortController>();
  private closed = false;

  constructor(private readonly config: McpServerConfig) {}

  async connect(): Promise<void> {
    if (!!this.config.command === !!this.config.url)
      throw new Error(
        `MCP server ${this.config.name} must specify exactly one of command or url`,
      );
    try {
      if (this.config.command) {
        this.process = spawn(this.config.command, this.config.args ?? [], {
          cwd: this.config.cwd,
          env: { ...process.env, ...this.config.env },
          stdio: "pipe",
        });
        createInterface({ input: this.process.stdout }).on("line", (line) => {
          try {
            this.receive(JSON.parse(line) as RpcMessage);
          } catch {
            this.logger.warn(`Invalid JSON from MCP server ${this.config.name}`);
          }
        });
        this.process.stderr.on("data", (chunk) =>
          this.logger.warn(`[${this.config.name}] ${String(chunk).trimEnd()}`),
        );
        this.process.on("error", (error) => this.failPending(error));
        this.process.on("exit", (code, signal) =>
          this.failPending(
            new Error(
              `MCP server ${this.config.name} exited (${signal ?? code})`,
            ),
          ),
        );
        const result = (await this.request("initialize", {
          protocolVersion: this.protocolVersion,
          capabilities: {},
          clientInfo: { name: "kivora", version: "1.0.0" },
        })) as { protocolVersion?: string };
        if (result?.protocolVersion)
          this.protocolVersion = result.protocolVersion;
        this.initialized = true;
        await this.notify("notifications/initialized");
      }
      if (this.config.url) {
        const result = (await this.request("initialize", {
          protocolVersion: this.protocolVersion,
          capabilities: {},
          clientInfo: { name: "kivora", version: "1.0.0" },
        })) as { protocolVersion?: string };
        if (result?.protocolVersion)
          this.protocolVersion = result.protocolVersion;
        this.initialized = true;
        await this.notify("notifications/initialized");
      }
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  async listTools(): Promise<McpToolDescriptor[]> {
    const tools: McpToolDescriptor[] = [];
    let cursor: string | undefined;
    do {
      const result = (await this.request(
        "tools/list",
        cursor ? { cursor } : {},
      )) as { tools: McpToolDescriptor[]; nextCursor?: string };
      if (!Array.isArray(result?.tools))
        throw new Error(`Invalid tools/list response from ${this.config.name}`);
      tools.push(...result.tools);
      cursor = result.nextCursor;
    } while (cursor);
    return tools;
  }

  callTool(name: string, input: unknown): Promise<unknown> {
    return this.request("tools/call", { name, arguments: input ?? {} });
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const request of this.requests) request.abort();
    this.failPending(new Error(`MCP client ${this.config.name} closed`));
    if (this.process) {
      this.process.stdin.end();
      this.process.kill();
      this.process = undefined;
    }
  }

  private receive(message: RpcMessage): void {
    if (typeof message.id !== "number") return;
    const pending = this.pending.get(message.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pending.delete(message.id);
    if (message.error)
      pending.reject(
        new Error(
          `MCP error ${message.error.code ?? ""}: ${message.error.message ?? "Unknown error"}`,
        ),
      );
    else pending.resolve(message.result);
  }

  private failPending(error: Error): void {
    for (const item of this.pending.values()) {
      clearTimeout(item.timer);
      item.reject(error);
    }
    this.pending.clear();
  }

  private async request(method: string, params: unknown): Promise<unknown> {
    if (this.closed)
      throw new Error(`MCP client ${this.config.name} is closed`);
    const id = ++this.nextId;
    const message = { jsonrpc: "2.0", id, method, params };
    if (this.config.url) {
      const response = await this.post(message, id);
      if (!response || response.id !== id)
        throw new Error(`Invalid MCP response for ${method}`);
      if (response.error)
        throw new Error(
          `MCP error ${response.error.code ?? ""}: ${response.error.message ?? "Unknown error"}`,
        );
      return response.result;
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP request timed out: ${method}`));
      }, this.config.timeoutMs ?? 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.process!.stdin.write(`${JSON.stringify(message)}\n`, (error) => {
        if (error) {
          clearTimeout(timer);
          this.pending.delete(id);
          reject(error);
        }
      });
    });
  }

  private async notify(method: string): Promise<void> {
    const message = { jsonrpc: "2.0", method };
    if (this.config.url) {
      await this.post(message);
      return;
    }
    await new Promise<void>((resolve, reject) =>
      this.process!.stdin.write(`${JSON.stringify(message)}\n`, (error) =>
        error ? reject(error) : resolve(),
      ),
    );
  }

  private async post(
    message: object,
    id?: number,
  ): Promise<RpcMessage | undefined> {
    const abort = new AbortController();
    this.requests.add(abort);
    const timer = setTimeout(
      () => abort.abort(),
      this.config.timeoutMs ?? 30000,
    );
    try {
      const headers: Record<string, string> = {
        ...this.config.headers,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      };
      if (this.sessionId) headers["Mcp-Session-Id"] = this.sessionId;
      if (this.initialized)
        headers["MCP-Protocol-Version"] = this.protocolVersion;
      const response = await fetch(this.config.url!, {
        method: "POST",
        headers,
        body: JSON.stringify(message),
        signal: abort.signal,
      });
      if (!response.ok)
        throw new Error(`MCP HTTP ${response.status} from ${this.config.name}`);
      const session = response.headers.get("mcp-session-id");
      if (session) this.sessionId = session;
      if (id === undefined || response.status === 202) return undefined;
      if (!response.headers.get("content-type")?.includes("text/event-stream"))
        return (await response.json()) as RpcMessage;
      if (!response.body) throw new Error("Empty MCP event stream");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        while (true) {
          const { value, done } = await reader.read();
          buffer = (buffer + decoder.decode(value, { stream: !done })).replace(
            /\r\n/g,
            "\n",
          );
          let end: number;
          while ((end = buffer.indexOf("\n\n")) >= 0) {
            const event = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const data = event
              .split("\n")
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).replace(/^ /, ""))
              .join("\n");
            if (data) {
              const parsed = JSON.parse(data) as RpcMessage;
              if (parsed.id === id) return parsed;
            }
          }
          if (done) break;
        }
      } finally {
        await reader.cancel();
      }
      throw new Error(`MCP event stream ended without response for ${id}`);
    } finally {
      clearTimeout(timer);
      this.requests.delete(abort);
    }
  }
}
