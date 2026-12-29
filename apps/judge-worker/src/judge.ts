import { spawn } from 'child_process';
import { mkdtemp, writeFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

export interface CaseInput { stdin: string; expected_stdout: string; id?: string }
export interface CaseResult { passed: boolean; stdout: string; stderr: string; exit_code: number | null; time_ms: number }
// OK = run mode ran cleanly (no expected output to compare); AC = judge mode
// all cases passed; ERR = cannot judge at all (e.g. zero test cases).
export interface JudgeOutcome { verdict: 'AC' | 'OK' | 'WA' | 'CE' | 'RE' | 'TLE' | 'ERR'; results: CaseResult[]; compile_stderr: string }

const TIMEOUT_MS = 2000; // per test case
const COMPILE_TIMEOUT_MS = 10000;
const MEM_KB = 256 * 1024; // 256 MB via ulimit -v
const OUTPUT_CAP = 65536;

/**
 * Whitelist environment for compiler and student programs. The worker's own
 * env holds DATABASE_URL etc.; student code must never inherit it (a program
 * printing getenv("DATABASE_URL") would leak the DB credentials).
 */
function cleanEnv(workDir: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    TMPDIR: workDir,
    LANG: process.env.LANG || 'C.UTF-8',
    LC_ALL: process.env.LC_ALL || process.env.LANG || 'C.UTF-8',
  };
}

interface RunResult { stdout: string; stderr: string; code: number | null; timedOut: boolean; ms: number }

function run(cmd: string, args: string[], input: string, timeoutMs: number, workDir: string): Promise<RunResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    // detached: child leads its own process group, so on timeout we can kill
    // the whole group (student code may fork; killing only the leader would
    // leave orphaned grandchildren running).
    const child = spawn(cmd, args, { env: cleanEnv(workDir), cwd: workDir, detached: true });
    let stdout = '', stderr = '', timedOut = false, settled = false;
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, code, timedOut, ms: Date.now() - start });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { /* group already gone */ }
      }
      try { child.kill('SIGKILL'); } catch { /* already exited */ }
    }, timeoutMs);
    child.stdout.on('data', (d) => { if (stdout.length < OUTPUT_CAP) stdout = (stdout + d).slice(0, OUTPUT_CAP); });
    child.stderr.on('data', (d) => { if (stderr.length < OUTPUT_CAP) stderr = (stderr + d).slice(0, OUTPUT_CAP); });
    child.on('error', () => finish(-1));
    child.on('close', (code) => finish(code));
    // A fast-exiting program (e.g. Hello World) may close stdin before we
    // finish writing: without this handler Node throws an unhandled EPIPE
    // 'error' event and the whole worker dies (seen live 2026-11-30).
    child.stdin.on('error', () => { /* child already exited; ignore */ });
    child.stdin.end(input);
  });
}

export async function judgeCode(
  code: string,
  cases: CaseInput[],
  mode: 'run' | 'judge' = 'judge',
): Promise<JudgeOutcome> {
  // Zero cases must never be AC (vacuous truth): nothing was verified.
  if (!cases.length) return { verdict: 'ERR', compile_stderr: '没有可用的测试用例，无法判题', results: [] };
  const dir = await mkdtemp(join(tmpdir(), 'cpp-judge-'));
  const src = join(dir, 'main.cpp'), bin = join(dir, 'main');
  try {
    await writeFile(src, code);
    // Compile: g++ -std=c++17 -O2, cleaned env, group-kill on timeout.
    const compile = await run('g++', ['-std=c++17', '-O2', '-o', bin, src], '', COMPILE_TIMEOUT_MS, dir);
    if (compile.timedOut || compile.code !== 0) {
      const stderr = compile.timedOut ? '编译超时' : compile.stderr;
      return { verdict: 'CE', compile_stderr: stderr, results: cases.map(() => ({ passed: false, stdout: '', stderr, exit_code: 1, time_ms: 0 })) };
    }
    const results: CaseResult[] = [];
    for (const c of cases) {
      // ulimit -v limits address space to 256MB; timeout kills at 2s.
      const r = await run('bash', ['-c', `ulimit -v ${MEM_KB}; exec "$@"`, 'bash', bin], c.stdin, TIMEOUT_MS, dir);
      // Run mode has no expected output: "passed" means it ran cleanly.
      const passed = !r.timedOut && r.code === 0 && (mode === 'run' || r.stdout.trim() === c.expected_stdout.trim());
      results.push({ passed, stdout: r.stdout, stderr: r.stderr, exit_code: r.code, time_ms: r.ms });
      if (r.timedOut) return { verdict: 'TLE', compile_stderr: '', results };
      if (r.code !== 0) return { verdict: 'RE', compile_stderr: '', results };
      if (!passed) return { verdict: 'WA', compile_stderr: '', results };
    }
    return { verdict: mode === 'run' ? 'OK' : 'AC', compile_stderr: '', results };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
