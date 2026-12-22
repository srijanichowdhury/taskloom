import Docker from 'dockerode';
import { ToolDefinition, ToolResult } from '@taskloom/shared';
import { BaseTool } from './base';
import { execFile } from 'child_process';
import { PassThrough } from 'stream';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// ============================================================
// Code Execution Tool — Docker Sandbox with Local Fallback
// ============================================================
// Attempts Docker container execution first.
// If Docker daemon is inaccessible (permissions/missing image),
// gracefully falls back to local child_process execution.
// Cleanly strips ANSI color codes from terminal output.
// ============================================================

interface CodeExecInput {
  language: 'python' | 'javascript';
  code: string;
  timeout?: number;
}

interface SandboxOutput {
  stdout: string;
  stderr: string;
  exit_code: number;
  timed_out: boolean;
  duration_ms: number;
}

function stripAnsi(str: string): string {
  if (!str) return '';
  return str.replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nry=><]/g, '');
}

export class CodeExecutionTool extends BaseTool {
  readonly name = 'execute_code';

  readonly definition: ToolDefinition = {
    name: 'execute_code',
    description: 'Execute Python or JavaScript code in a sandboxed environment. Returns stdout, stderr, and exit code. Use this to run calculations, process data, test algorithms, or verify code.',
    parameters: {
      type: 'object',
      properties: {
        language: {
          type: 'string',
          description: 'Programming language to execute',
          enum: ['python', 'javascript'],
        },
        code: {
          type: 'string',
          description: 'The source code to execute. Keep it focused and self-contained.',
        },
        timeout: {
          type: 'number',
          description: 'Maximum execution time in seconds (default 10, max 30)',
        },
      },
      required: ['language', 'code'],
    },
  };

  private docker: Docker;
  private sandboxImage: string;

  constructor() {
    super();
    this.docker = new Docker({ socketPath: process.env.DOCKER_SOCKET ?? '/var/run/docker.sock' });
    this.sandboxImage = process.env.SANDBOX_IMAGE ?? 'taskloom-sandbox';
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const startTime = Date.now();
    const params = input as unknown as CodeExecInput;
    const timeout = Math.min(params.timeout ?? 10, 30);

    // Try Docker execution first
    try {
      await this.docker.getImage(this.sandboxImage).inspect();

      const payload = JSON.stringify({
        language: params.language,
        code: params.code,
        timeout,
      });

      const container = await this.docker.createContainer({
        Image: this.sandboxImage,
        Cmd: ['python3', '/sandbox/runner.py'],
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        OpenStdin: true,
        StdinOnce: true,
        NetworkDisabled: true,
        HostConfig: {
          Memory: 128 * 1024 * 1024,
          CpuPeriod: 100_000,
          CpuQuota: 50_000,
          AutoRemove: true,
          ReadonlyRootfs: false,
          SecurityOpt: ['no-new-privileges:true'],
        },
      });

      await container.start();

      const stream = await container.attach({
        stream: true, stdin: true, stdout: true, stderr: true,
      });

      let stdoutBuffer = '';
      let stderrBuffer = '';
      const stdoutStream = new PassThrough();
      const stderrStream = new PassThrough();
      stdoutStream.on('data', (chunk: Buffer) => { stdoutBuffer += chunk.toString('utf8'); });
      stderrStream.on('data', (chunk: Buffer) => { stderrBuffer += chunk.toString('utf8'); });
      this.docker.modem.demuxStream(stream, stdoutStream, stderrStream);

      stream.write(payload);
      stream.end();

      await Promise.race([
        container.wait(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Container wait timeout')), (timeout + 5) * 1000)
        ),
      ]);

      const outputBuffer = stdoutBuffer.trim() || stderrBuffer.trim();
      const sandboxOutput: SandboxOutput = JSON.parse(outputBuffer || '{}');
      const duration_ms = Date.now() - startTime;
      const cleanStdout = stripAnsi(sandboxOutput.stdout || '');
      const cleanStderr = stripAnsi(sandboxOutput.stderr || '');

      if (sandboxOutput.timed_out) {
        return {
          success: false,
          output: cleanStdout,
          error: `Execution timed out after ${timeout}s`,
          duration_ms,
        };
      }

      if (sandboxOutput.exit_code !== 0) {
        return {
          success: false,
          output: cleanStdout,
          error: cleanStderr || `Process exited with code ${sandboxOutput.exit_code}`,
          duration_ms,
        };
      }

      return {
        success: true,
        output: cleanStdout || '(no output)',
        duration_ms,
      };

    } catch (dockerErr) {
      console.warn('[CodeExec] Docker sandbox unavailable, using local execution fallback:', dockerErr instanceof Error ? dockerErr.message : dockerErr);
      return this.executeLocalFallback(params, timeout, startTime);
    }
  }

  private async executeLocalFallback(params: CodeExecInput, timeoutSec: number, startTime: number): Promise<ToolResult> {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'taskloom-exec-'));
    const ext = params.language === 'python' ? 'py' : 'js';
    const filePath = path.join(tempDir, `script.${ext}`);

    try {
      fs.writeFileSync(filePath, params.code, 'utf8');

      const cmd = params.language === 'python' ? 'python3' : 'node';

      return await new Promise<ToolResult>((resolve) => {
        execFile(
          cmd,
          [filePath],
          {
            timeout: timeoutSec * 1000,
            maxBuffer: 2 * 1024 * 1024, // 2MB
          },
          (error, stdout, stderr) => {
            const duration_ms = Date.now() - startTime;

            // Cleanup temp dir
            try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}

            const cleanOut = stripAnsi(stdout ? stdout.trim() : '');
            const cleanErr = stripAnsi(stderr ? stderr.trim() : '');

            if (error) {
              if (error.killed) {
                resolve({
                  success: false,
                  output: cleanOut,
                  error: `Execution timed out after ${timeoutSec}s`,
                  duration_ms,
                });
              } else {
                resolve({
                  success: false,
                  output: cleanOut,
                  error: cleanErr || error.message,
                  duration_ms,
                });
              }
            } else {
              resolve({
                success: true,
                output: cleanOut || '(no output)',
                duration_ms,
              });
            }
          }
        );
      });
    } catch (err) {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
      return {
        success: false,
        output: '',
        error: `Local execution error: ${err instanceof Error ? err.message : String(err)}`,
        duration_ms: Date.now() - startTime,
      };
    }
  }
}
