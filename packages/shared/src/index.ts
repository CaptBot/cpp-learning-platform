export type ProblemType = 'fill' | 'fix' | 'code';
export type SubmissionStatus = 'queued' | 'running' | 'done' | 'error';
export type Verdict = 'AC' | 'WA' | 'CE' | 'RE' | 'TLE' | null;
export interface Course { id: string; slug: string; title: string; level: number; description: string; sort_order: number }
export interface Chapter { id: string; course_id: string; title: string; sort_order: number }
export interface Lesson { id: string; chapter_id: string; title: string; slug: string; body_md: string; starter_code: string; sort_order: number }
export interface TestCase { id: string; problem_id: string; stdin: string; expected_stdout: string; sort_order: number }
export interface Problem { id: string; slug: string; title: string; type: ProblemType; difficulty: number; lesson_id: string | null; statement_md: string; starter_code: string; solution_code?: string }
export interface Submission { id: string; user_id: string; problem_id: string | null; lesson_id: string | null; code: string; mode: 'run' | 'judge'; status: SubmissionStatus; verdict: Verdict; created_at: string }
export interface JudgeResult { id: string; submission_id: string; test_case_id: string | null; passed: boolean; stdout: string; stderr: string; exit_code: number | null; time_ms: number | null }
export interface UserPublic { id: string; email: string; nickname: string; role: string; xp: number; level: number }
