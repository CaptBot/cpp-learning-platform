// Client-side mirror of the API import validation, for preview before upload.
// The backend validates again on POST /admin/import/problems.
export interface ImportPreview {
  problems: any[];
  errors: { slug: string; error: string }[];
  fatal?: string;
}

export function parseImportText(text: string): ImportPreview {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    return { problems: [], errors: [], fatal: 'JSON 解析失败，请检查文件格式' };
  }
  const list = Array.isArray(data) ? data : data?.problems;
  if (!Array.isArray(list)) return { problems: [], errors: [], fatal: '格式错误：需要题目数组，或 { "problems": [...] }' };
  if (list.length === 0) return { problems: [], errors: [], fatal: '没有可导入的题目（数组为空）' };
  if (list.length > 200) return { problems: [], errors: [], fatal: `题目数量 ${list.length} 超过上限 200` };

  const problems: any[] = [];
  const errors: { slug: string; error: string }[] = [];
  const seen = new Set<string>();
  list.forEach((raw: any, i: number) => {
    const slugForError = typeof raw?.slug === 'string' && raw.slug ? raw.slug : `#${i + 1}`;
    const fail = (error: string) => errors.push({ slug: slugForError, error });
    if (!raw || typeof raw !== 'object') return fail('不是对象');
    if (typeof raw.slug !== 'string' || !/^[a-z0-9][a-z0-9-_]*$/i.test(raw.slug)) return fail('slug 缺失或不合法（字母/数字开头，可含 - _）');
    if (seen.has(raw.slug)) return fail('slug 在文件内重复');
    seen.add(raw.slug);
    if (typeof raw.title !== 'string' || !raw.title.trim()) return fail('title 缺失');
    if (!['fill', 'fix', 'code'].includes(raw.type)) return fail('type 必须是 fill / fix / code');
    const difficulty = raw.difficulty === undefined ? 1 : raw.difficulty;
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) return fail('difficulty 必须是 1-5 的整数');
    if (typeof raw.statement_md !== 'string' || !raw.statement_md.trim()) return fail('statement_md 缺失');
    // 与后端 validateImportProblems 对齐：可选字段给了就必须是字符串。
    for (const k of ['starter_code', 'solution_code']) {
      if (raw[k] !== undefined && typeof raw[k] !== 'string') return fail(`${k} 必须是字符串`);
    }
    if (raw.lesson_slug !== undefined && raw.lesson_slug !== null && typeof raw.lesson_slug !== 'string')
      return fail('lesson_slug 必须是字符串');
    let testCases: { stdin: string; expected_stdout: string }[] | undefined;
    if (raw.test_cases !== undefined) {
      if (!Array.isArray(raw.test_cases)) return fail('test_cases 必须是数组');
      if (raw.test_cases.length > 50) return fail('test_cases 超过 50 组');
      testCases = [];
      for (const tc of raw.test_cases) {
        if (!tc || typeof tc.expected_stdout !== 'string') return fail('test_cases 每项需要字符串 expected_stdout');
        if (tc.stdin !== undefined && typeof tc.stdin !== 'string') return fail('test_cases.stdin 必须是字符串');
        testCases.push({ stdin: tc.stdin || '', expected_stdout: tc.expected_stdout });
      }
    }
    // 归一化后与后端入库形态一致（title 去空白、缺省字段补默认值）。
    problems.push({
      slug: raw.slug,
      title: raw.title.trim(),
      type: raw.type,
      difficulty,
      statement_md: raw.statement_md,
      starter_code: raw.starter_code || '',
      solution_code: raw.solution_code || '',
      lesson_slug: raw.lesson_slug || null,
      ...(testCases !== undefined ? { test_cases: testCases } : {}),
    });
  });
  return { problems, errors };
}

export const IMPORT_SAMPLE = `[
  {
    "slug": "hello-cpp",
    "title": "输出 Hello",
    "type": "code",
    "difficulty": 1,
    "lesson_slug": "hello-world",
    "statement_md": "输出一行 Hello, C++!",
    "starter_code": "#include <iostream>\\nint main() {\\n  return 0;\\n}",
    "test_cases": [{ "stdin": "", "expected_stdout": "Hello, C++!\\n" }]
  }
]`;
