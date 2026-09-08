import axios from 'axios';
import { ToolDefinition, ToolResult } from '@taskloom/shared';
import { BaseTool } from './base';

// ============================================================
// Web Search Tool — Uses Serper.dev API (Google Search)
// Fallback: Tavily AI search API
// ============================================================

interface SerperResult {
  organic?: Array<{
    title: string;
    link: string;
    snippet: string;
  }>;
  answerBox?: {
    answer?: string;
    snippet?: string;
  };
  knowledgeGraph?: {
    description?: string;
  };
}

export class WebSearchTool extends BaseTool {
  readonly name = 'web_search';

  readonly definition: ToolDefinition = {
    name: 'web_search',
    description: 'Search the web for current information, facts, documentation, or any topic. Returns a list of results with titles, URLs, and snippets. Use this when you need real-world data that you might not have in your training.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The search query. Be specific and focused.',
        },
        num_results: {
          type: 'number',
          description: 'Number of results to return (default 5, max 10)',
        },
      },
      required: ['query'],
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const startTime = Date.now();
    const query = String(input.query ?? '');
    const numResults = Math.min(Number(input.num_results ?? 5), 10);

    if (!query.trim()) {
      return { success: false, output: '', error: 'Query cannot be empty', duration_ms: 0 };
    }

    // Try Serper first
    const serperKey = process.env.SERPER_API_KEY;
    if (serperKey) {
      try {
        const response = await axios.post<SerperResult>(
          'https://google.serper.dev/search',
          { q: query, num: numResults },
          {
            headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
            timeout: 8000,
          }
        );

        const data = response.data;
        const results: string[] = [];

        // Include answer box if available
        if (data.answerBox?.answer || data.answerBox?.snippet) {
          results.push(`Answer: ${data.answerBox.answer ?? data.answerBox.snippet}`);
        }

        // Include knowledge graph description
        if (data.knowledgeGraph?.description) {
          results.push(`Summary: ${data.knowledgeGraph.description}`);
        }

        // Organic results
        (data.organic ?? []).slice(0, numResults).forEach((item, i) => {
          results.push(`[${i + 1}] ${item.title}\nURL: ${item.link}\n${item.snippet}`);
        });

        return {
          success: true,
          output: results.join('\n\n') || 'No results found.',
          duration_ms: Date.now() - startTime,
        };
      } catch (err) {
        console.warn('[WebSearchTool] Serper failed, trying Tavily:', err instanceof Error ? err.message : err);
      }
    }

    // Fallback: Tavily
    const tavilyKey = process.env.TAVILY_API_KEY;
    if (tavilyKey) {
      try {
        interface TavilyResponse {
          results: Array<{ title: string; url: string; content: string; score: number }>;
          answer?: string;
        }
        const response = await axios.post<TavilyResponse>(
          'https://api.tavily.com/search',
          {
            api_key: tavilyKey,
            query,
            search_depth: 'basic',
            max_results: numResults,
          },
          { timeout: 8000 }
        );

        const data = response.data;
        const results: string[] = [];

        if (data.answer) results.push(`Answer: ${data.answer}`);

        data.results.slice(0, numResults).forEach((item, i) => {
          results.push(`[${i + 1}] ${item.title}\nURL: ${item.url}\n${item.content.slice(0, 300)}`);
        });

        return {
          success: true,
          output: results.join('\n\n') || 'No results found.',
          duration_ms: Date.now() - startTime,
        };
      } catch (err) {
        return {
          success: false,
          output: '',
          error: `Web search failed: ${err instanceof Error ? err.message : String(err)}`,
          duration_ms: Date.now() - startTime,
        };
      }
    }

    return {
      success: false,
      output: '',
      error: 'No search API key configured. Set SERPER_API_KEY or TAVILY_API_KEY.',
      duration_ms: Date.now() - startTime,
    };
  }
}
