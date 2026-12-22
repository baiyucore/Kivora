import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { ServiceInvokeToolFactory } from "./builtin/service-invoke.tool";
import { RetrieverService } from "../rag/retriever.service";
import type { ToolDefinition } from "./tool.interface";

@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private readonly logger = new Logger(ToolRegistryService.name);
  private readonly tools = new Map<string, ToolDefinition>();
  private readonly builtinTools: ToolDefinition[];

  constructor(
    moduleRef: ModuleRef,
    private readonly retriever: RetrieverService,
  ) {
    this.builtinTools = [
      ServiceInvokeToolFactory({ moduleRef }),
      {
        name: "retrieve",
        description:
          "Search indexed documents and return relevant passages with sources.",
        source: "builtin",
        inputSchema: {
          type: "object",
          properties: {
            query: { type: "string" },
            topK: { type: "integer", minimum: 1 },
          },
          required: ["query"],
          additionalProperties: false,
        },
        execute: async (input: unknown) => {
          const args = input as { query?: unknown; topK?: unknown } | null;
          if (
            !args ||
            typeof args.query !== "string" ||
            (args.topK !== undefined && typeof args.topK !== "number")
          )
            throw new Error("Invalid retrieve input");
          return this.retriever.retrieve(
            args.query,
            args.topK as number | undefined,
          );
        },
      },
    ];
  }

  onModuleInit(): void {
    for (const tool of this.builtinTools) this.register(tool);
    this.logger.log(
      `Registered tools: ${Array.from(this.tools.keys()).join(", ") || "(none)"}`,
    );
  }

  register(tool: ToolDefinition): void {
    if (
      !tool ||
      typeof tool.name !== "string" ||
      !tool.name.trim() ||
      typeof tool.description !== "string" ||
      !tool.inputSchema ||
      typeof tool.inputSchema !== "object" ||
      Array.isArray(tool.inputSchema) ||
      typeof tool.execute !== "function"
    )
      throw new Error("Invalid tool definition");
    if (this.tools.has(tool.name))
      throw new Error(`Duplicate tool: ${tool.name}`);
    this.tools.set(tool.name, tool);
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  list(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }
}
