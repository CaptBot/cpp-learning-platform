// Local verification without Postgres: exercises judgeCode directly.
import { judgeCode } from './judge';
async function main() {
  const hello = `#include <iostream>\nint main(){ std::cout << "Hello, World!"; return 0; }\n`;
  const r1 = await judgeCode(hello, [{ stdin: '', expected_stdout: 'Hello, World!' }]);
  console.log('hello:', r1.verdict, JSON.stringify(r1.results[0]));
  const wrong = `#include <iostream>\nint main(){ std::cout << "Hi"; return 0; }\n`;
  const r2 = await judgeCode(wrong, [{ stdin: '', expected_stdout: 'Hello, World!' }]);
  console.log('wrong-answer:', r2.verdict);
  const ce = `int main(){ return ; }\n`;
  const r3 = await judgeCode(ce, [{ stdin: '', expected_stdout: '' }]);
  console.log('compile-error:', r3.verdict, r3.compile_stderr.split('\n')[0]);
  const tle = `#include <iostream>\nint main(){ while(true){} return 0; }\n`;
  const r4 = await judgeCode(tle, [{ stdin: '', expected_stdout: '' }]);
  console.log('timeout:', r4.verdict, 'ms=', r4.results[0]?.time_ms);
  const ok = r1.verdict === 'AC' && r2.verdict === 'WA' && r3.verdict === 'CE' && r4.verdict === 'TLE';
  console.log(ok ? 'ALL JUDGE TESTS PASSED' : 'JUDGE TESTS FAILED');
  process.exit(ok ? 0 : 1);
}
main();
