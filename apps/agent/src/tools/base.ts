import { ToolDefinition, ToolResult } from '@taskloom/shared';

// ============================================================
// Tool Base Interface
// All agent tools must implement this
// ============================================================

export abstract class BaseTool {
  abstract readonly name: string;
  abstract readonly definition: ToolDefinition;

  /**
   * Execute the tool with given input parameters.
   * Must never throw — instead return ToolResult with success=false.
   */
  abstract execute(input: Record<string, unknown>): Promise<ToolResult>;
}

export function formatToolsForPrompt(tools: BaseTool[]): string {
  return tools.map(t => {
    const params = t.definition.parameters.properties;
    const paramDesc = Object.entries(params)
      .map(([k, v]) => `  - ${k} (${v.type}): ${v.description}`)
      .join('\n');
    return `Tool: ${t.name}\nDescription: ${t.definition.description}\nParameters:\n${paramDesc}`;
  }).join('\n\n');
}
