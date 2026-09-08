import axios, { Method } from 'axios';
import { ToolDefinition, ToolResult } from '@taskloom/shared';
import { BaseTool } from './base';

// ============================================================
// HTTP Call Tool — Make GET/POST requests to external APIs
// Restricted to safe operations (no localhost/internal IPs)
// ============================================================

const BLOCKED_HOSTS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fe80:/i,
];

function isBlockedHost(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return BLOCKED_HOSTS.some(pattern => pattern.test(hostname));
  } catch {
    return true; // Block invalid URLs
  }
}

export class HttpCallTool extends BaseTool {
  readonly name = 'http_request';

  readonly definition: ToolDefinition = {
    name: 'http_request',
    description: 'Make an HTTP request to an external public API or URL. Supports GET and POST. Returns response body as text. Cannot access internal/private networks.',
    parameters: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'The full URL to request (must be a public URL, not localhost).',
        },
        method: {
          type: 'string',
          description: 'HTTP method: GET or POST',
          enum: ['GET', 'POST'],
        },
        headers: {
          type: 'string',
          description: 'Optional JSON string of HTTP headers (e.g. {"Authorization": "Bearer token"})',
        },
        body: {
          type: 'string',
          description: 'Optional JSON body for POST requests',
        },
      },
      required: ['url', 'method'],
    },
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const startTime = Date.now();
    const url = String(input.url ?? '');
    const method = String(input.method ?? 'GET').toUpperCase() as Method;

    if (isBlockedHost(url)) {
      return {
        success: false,
        output: '',
        error: `Blocked: Cannot make requests to internal/private addresses (${url})`,
        duration_ms: 0,
      };
    }

    let headers: Record<string, string> = {};
    if (input.headers) {
      try {
        headers = JSON.parse(String(input.headers));
      } catch {
        return { success: false, output: '', error: 'Invalid headers JSON', duration_ms: 0 };
      }
    }

    let data: unknown = undefined;
    if (input.body && method === 'POST') {
      try {
        data = JSON.parse(String(input.body));
      } catch {
        data = input.body; // Send as raw string
      }
    }

    try {
      const response = await axios({
        method,
        url,
        headers,
        data,
        timeout: 10_000,
        maxRedirects: 5,
        // Limit response size to 100KB
        maxContentLength: 100 * 1024,
        validateStatus: () => true, // Don't throw on non-2xx
      });

      const responseText = typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data, null, 2);

      const truncated = responseText.slice(0, 5000);
      const output = `Status: ${response.status} ${response.statusText}\n\n${truncated}${responseText.length > 5000 ? '\n\n[Response truncated at 5000 chars]' : ''}`;

      return {
        success: response.status >= 200 && response.status < 400,
        output,
        error: response.status >= 400 ? `HTTP ${response.status}` : undefined,
        duration_ms: Date.now() - startTime,
      };
    } catch (err) {
      return {
        success: false,
        output: '',
        error: `Request failed: ${err instanceof Error ? err.message : String(err)}`,
        duration_ms: Date.now() - startTime,
      };
    }
  }
}
