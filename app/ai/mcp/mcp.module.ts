import { Module, OnModuleInit } from "@nestjs/common";
import { ToolModule } from "../tool/tool.module";
import { ToolRegistryService } from "../tool/tool-registry.service";
import { McpLoader } from "./mcp.loader";
import { McpRegistryService } from "./mcp-registry.service";

@Module({
  imports: [ToolModule],
  providers: [McpLoader, McpRegistryService],
  exports: [McpRegistryService],
})
export class McpModule implements OnModuleInit {
  constructor(
    private readonly mcp: McpRegistryService,
    private readonly tools: ToolRegistryService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.mcp.registerAll(this.tools);
  }
}
