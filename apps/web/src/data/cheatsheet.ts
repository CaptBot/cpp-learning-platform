// 课堂右栏「C++ 速查」：按课时主题变化。
// 精确匹配 lesson slug；匹配不到按标题关键词 / 课程 level 兜底基础版。
export interface CheatItem { code: string; desc: string }
export interface Cheatsheet { topic: string; items: CheatItem[] }

const S = (topic: string, rows: [string, string][]): Cheatsheet => ({
  topic,
  items: rows.map(([code, desc]) => ({ code, desc })),
});

export const CHEATSHEETS: Record<string, Cheatsheet> = {
  // ---- Lv.0 编程零基础 ----
  'hello-world': S('Hello World', [
    ['#include <iostream>', '输入输出库，几乎每个程序都要'],
    ['int main() { ... }', '程序入口，从这里开始执行'],
    ['std::cout << "Hello";', '把内容输出到屏幕'],
    ['<< std::endl;', '换行并刷新输出'],
    ['return 0;', '正常结束，0 表示没出错'],
    ['// 这是注释', '写给人看的说明，编译器忽略'],
  ]),
  'what-is-code': S('认识代码', [
    [';', '每条语句以分号结尾，漏了就报错'],
    ['{ }', '大括号圈出一段代码块'],
    ['std::cout << 1 + 2;', '先算表达式，再输出结果'],
    ['"abc"', '双引号里是字符串（文字）'],
    ["'a'", '单引号里是单个字符'],
    ['// TODO', '注释标记待办，不影响运行'],
  ]),
  'io': S('输入与输出', [
    ['std::cin >> x;', '从键盘读一个值给 x'],
    ['std::cin >> a >> b;', '连着读多个，空格/换行分隔'],
    ['std::cout << x << " " << y;', '输出多个值，中间自己加空格'],
    ['std::cout << std::endl;', '换行'],
    ['std::getline(std::cin, s);', '读一整行（可含空格）'],
    ['printf("%d\\n", x);', 'C 风格格式化输出'],
  ]),
  'variables': S('变量', [
    ['int x = 5;', '声明整数变量并赋初值'],
    ['double pi = 3.14;', '小数用 double'],
    ['x = x + 1;', '把右边算完再存回 x'],
    ['x += 1;  x++;', '自增 1 的两种写法'],
    ['int a = 1, b = 2;', '一行声明多个变量'],
    ['std::swap(a, b);', '交换两个变量的值'],
  ]),
  'comments': S('注释与规范', [
    ['// 单行注释', '到行尾都是注释'],
    ['/* 多行 */', '跨行注释，调试时临时关代码'],
    ['int studentScore;', '变量名用小驼峰、见名知意'],
    ['const int MAX_N = 100;', '常量用大写+下划线'],
    ['4 空格缩进', '大括号内统一缩进一层'],
    ['一行一条语句', '别挤成一团，方便定位报错行'],
  ]),
  'first-program': S('完整程序', [
    ['#include <iostream>', '① 先包含需要的库'],
    ['int main() {', '② 入口函数'],
    ['int a, b; std::cin >> a >> b;', '③ 读入数据'],
    ['std::cout << a + b;', '④ 处理并输出'],
    ['return 0;', '⑤ 正常结束'],
    ['先想输入输出格式', '再动手写，少返工'],
  ]),
  // ---- Lv.1 C++ 入门 ----
  'operators': S('运算符', [
    ['+ - * /', '加减乘除，整数除法丢小数'],
    ['a % b', '取余，如 7 % 2 = 1'],
    ['== != < > <= >=', '比较，结果是 true/false'],
    ['&&  ||  !', '与 / 或 / 非'],
    ['x += 3;  x *= 2;', '复合赋值，等于 x = x + 3'],
    ['(double)a / b', '先转 double 再除，保留小数'],
    ['a % 2 == 0', '判断偶数的常用写法'],
  ]),
  'if-else': S('条件判断', [
    ['if (x > 0) { }', '条件成立才执行'],
    ['else if (x == 0) { }', '多个分支依次判断'],
    ['else { }', '都不成立时走这里'],
    ['x > 0 && x < 10', '两个条件同时成立'],
    ['x == 0 || y == 0', '任一成立即可'],
    ['a > b ? a : b', '三目运算符，取较大者'],
    ['== 才是比较', '单个 = 是赋值，别写错'],
  ]),
  'for-loop': S('for 循环', [
    ['for (int i = 0; i < n; i++)', '循环 n 次，i 从 0 到 n-1'],
    ['for (int i = 1; i <= n; i++)', 'i 从 1 到 n'],
    ['sum += i;', '循环里累加'],
    ['break;', '提前跳出循环'],
    ['continue;', '跳过本次，进入下一轮'],
    ['for (int x : a)', '范围 for，遍历容器每个元素'],
  ]),
  'while-loop': S('while 循环', [
    ['while (条件) { }', '条件成立就一直循环'],
    ['do { } while (条件);', '先执行一次再判断'],
    ['while (std::cin >> x)', '读到文件尾自动停'],
    ['n /= 10;', '逐位处理数字时缩小 n'],
    ['循环里改条件变量', '忘了改就死循环'],
    ['break;', '满足条件时主动退出'],
  ]),
  'types': S('数据类型', [
    ['int', '整数，约 ±21 亿'],
    ['long long', '大整数，乘法易溢出时用'],
    ['double', '小数，输出控制位数'],
    ['char c = \'A\';', '单个字符'],
    ['bool ok = true;', '真 / 假'],
    ['std::string s;', '字符串'],
    ['std::fixed << setprecision(2)', '保留 2 位小数（需 <iomanip>）'],
  ]),
  'const-type': S('常量与 const', [
    ['const double PI = 3.14159;', '常量声明后不能改'],
    ['const int MAX_N = 1005;', '数组大小常用常量定'],
    ['constexpr int N = 10;', '编译期常量'],
    ['const std::string& s', '传参只读引用，不拷贝'],
    ['改 const 会编译报错', '帮你挡住误改'],
  ]),
  // ---- Lv.2 初阶 ----
  'lv2-array-basic': S('一维数组', [
    ['int a[100];', '声明 100 个 int 的数组'],
    ['a[0]', '第一个元素，下标从 0 开始'],
    ['a[n - 1]', '最后一个元素'],
    ['int a[] = {1, 2, 3};', '声明时直接初始化'],
    ['for (int i = 0; i < n; i++) cin >> a[i];', '循环读入 n 个数'],
    ['下标别越界', 'a[n] 是未定义行为'],
  ]),
  'lv2-array-stats': S('数组统计', [
    ['sum += a[i];', '遍历累加求和'],
    ['if (a[i] > mx) mx = a[i];', '打擂台求最大值'],
    ['double avg = (double)sum / n;', '平均分先转 double'],
    ['if (a[i] >= 60) cnt++;', '计数：满足条件就 +1'],
    ['std::sort(a, a + n);', '数组排序（<algorithm>）'],
    ['std::reverse(a, a + n);', '数组逆序'],
  ]),
  'lv2-string-basic': S('string 基础', [
    ['std::string s = "hello";', '声明并初始化字符串'],
    ['s.size()', '长度（字符个数）'],
    ['s[0]  s[s.size()-1]', '首字符 / 尾字符'],
    ['s + " world"', '用 + 拼接字符串'],
    ['s == t', '直接比较两个字符串'],
    ['std::getline(cin, s);', '读含空格的一整行'],
  ]),
  'lv2-string-process': S('字符串处理', [
    ['s.substr(pos, len)', '截取子串'],
    ['s.find("ab")', '查找位置，找不到返回 npos'],
    ['s.push_back(c);', '末尾追加一个字符'],
    ['for (char c : s)', '逐个字符遍历'],
    ['std::isdigit(c)', '判断数字字符（<cctype>）'],
    ['c - \'0\'', '数字字符转数值'],
    ['std::reverse(s.begin(), s.end());', '字符串逆序（判回文）'],
  ]),
  'lv2-function-basic': S('函数', [
    ['int add(int a, int b) { return a + b; }', '定义：返回类型 名字(参数)'],
    ['int r = add(2, 3);', '调用并接收返回值'],
    ['void print() { }', '无返回值用 void'],
    ['先声明后使用', '或把定义写在 main 前面'],
    ['return;', 'void 函数提前结束'],
  ]),
  'lv2-function-params': S('参数与返回值', [
    ['void f(int x)', '传值：改的是副本'],
    ['void f(int& x)', '传引用：能改外面的变量'],
    ['void swap(int& a, int& b)', '交换必须传引用'],
    ['const std::string& s', '大对象传 const 引用省拷贝'],
    ['return a > b ? a : b;', '返回值就是表达式结果'],
    ['int f(int x = 10)', '默认参数，调用可省略'],
  ]),
  // ---- Lv.3 中等 ----
  'lv3-struct': S('结构体', [
    ['struct Student { string name; int score; };', '把相关数据打包成一个类型'],
    ['Student s{"Tom", 90};', '声明并初始化'],
    ['s.name  s.score', '用点号访问成员'],
    ['std::vector<Student> v;', '结构体数组存一班学生'],
    ['sort(v.begin(), v.end(), cmp);', '按分数排序要自定义比较'],
  ]),
  'lv3-class': S('类与对象', [
    ['class Rect { public: int w, h; };', '类 = 数据 + 操作'],
    ['Rect r; r.w = 3;', '创建对象、访问成员'],
    ['private:', '私有成员外面不能直接改'],
    ['Rect(int w_, int h_) : w(w_), h(h_) {}', '构造函数初始化'],
    ['int area() { return w * h; }', '成员函数'],
    ['this->w', 'this 指向当前对象'],
  ]),
  'lv3-vector': S('vector', [
    ['std::vector<int> v;', '动态数组，大小可变'],
    ['v.push_back(x);', '尾部追加元素'],
    ['v.size()', '当前元素个数'],
    ['v[i]  v.back()', '下标访问 / 最后一个'],
    ['for (int x : v)', '范围 for 遍历'],
    ['std::sort(v.begin(), v.end());', '排序'],
    ['v.pop_back();', '删掉最后一个'],
  ]),
  'lv3-map-set': S('map 与 set', [
    ['std::map<std::string,int> cnt;', '键 -> 值的有序映射'],
    ['cnt[word]++;', '计数：不存在自动建 0 再 +1'],
    ['cnt.count(key)', '判断键是否存在'],
    ['std::set<int> s; s.insert(x);', '集合自动去重+排序'],
    ['s.count(x)', '查元素在不在集合里'],
    ['for (auto& [k, v] : cnt)', '遍历 map 的键值对'],
  ]),
  'lv3-recursion': S('递归', [
    ['if (n <= 1) return 1;', '基准情形：先写停止条件'],
    ['return n * fact(n - 1);', '把大问题拆成小一号的同类问题'],
    ['fib(n) = fib(n-1) + fib(n-2)', '斐波那契递推'],
    ['没有基准 = 无限递归', '栈溢出崩溃'],
    ['重复子问题用记忆化', '数组存算过的结果'],
  ]),
  'lv3-sort-search': S('排序与二分', [
    ['std::sort(v.begin(), v.end());', '升序排序 O(n log n)'],
    ['sort(..., greater<int>());', '降序排序'],
    ['std::lower_bound(v.begin(), v.end(), x)', '第一个 >= x 的位置'],
    ['int mid = lo + (hi - lo) / 2;', '二分中点，防溢出写法'],
    ['二分前提：已排序', '没排序不能二分'],
    ['stable_sort', '相等元素保持原顺序'],
  ]),
  // ---- Lv.4 进阶 ----
  'lv4-pointer': S('指针与引用', [
    ['int* p = &x;', 'p 存 x 的地址'],
    ['*p', '解引用：取地址处的值'],
    ['*p = 10;', '通过指针改 x'],
    ['int& r = x;', '引用是 x 的别名'],
    ['nullptr', '空指针，解引用前先判空'],
    ['p++', '指针移动到下一个元素'],
  ]),
  'lv4-memory': S('动态内存', [
    ['int* a = new int[n];', '运行时决定大小'],
    ['delete[] a;', 'new[] 必须配 delete[]'],
    ['std::unique_ptr<int> p;', '独占智能指针，自动释放'],
    ['std::make_unique<int>(5)', '推荐的创建方式'],
    ['std::shared_ptr<T>', '共享所有权，引用计数'],
    ['优先用 vector', '能不用裸 new 就不用'],
  ]),
  'lv4-inherit': S('继承与多态', [
    ['class Dog : public Animal { };', '派生类继承基类'],
    ['virtual void speak();', '虚函数：运行时决定调谁'],
    ['void speak() override;', '重写基类虚函数'],
    ['Animal* p = new Dog();', '基类指针指向派生对象'],
    ['virtual ~Animal() {}', '基类析构要 virtual'],
  ]),
  'lv4-overload-template': S('重载与模板', [
    ['Vec operator+(const Vec& o) const', '运算符重载'],
    ['bool operator<(const T& o) const', '让 sort 能比自定义类型'],
    ['template <typename T>', '模板：类型当参数'],
    ['T maxv(T a, T b)', '一份代码适配多种类型'],
    ['std::cout << v;', '重载 << 自定义输出'],
  ]),
  'lv4-prefix-two-pointer': S('前缀和与双指针', [
    ['pre[i] = pre[i-1] + a[i];', '前缀和：累积到 i'],
    ['sum(l..r) = pre[r] - pre[l-1]', '区间和 O(1) 查询'],
    ['int l = 0, r = n - 1;', '双指针从两端往中间'],
    ['while (l < r)', '指针相遇就停'],
    ['有序数组两数之和', '和太小 l++，太大 r--'],
  ]),
  'lv4-greedy-dp': S('贪心与 DP', [
    ['按结束时间排序', '活动选择：贪心经典'],
    ['dp[i] = dp[i-1] + dp[i-2];', '爬楼梯状态转移'],
    ['先定义 dp[i] 含义', '再写转移方程'],
    ['dp[0] = 0;', '初始状态别漏'],
    ['从小到大填表', '保证用到的都算过了'],
    ['贪心要证明最优', '没把握就用 DP'],
  ]),
  // ---- Lv.5 实战 ----
  'lv5-score-design': S('成绩系统设计', [
    ['struct Student { string name; int score; };', '先定数据结构'],
    ['std::vector<Student> cls;', '用 vector 存全班'],
    ['读入 -> 处理 -> 输出', '主流程拆三段'],
    ['sort + lambda 按分数排', '排名核心一步'],
    ['边界：0 人 / 并列名次', '设计时先想清楚'],
  ]),
  'lv5-score-stats': S('成绩统计', [
    ['sort(v.begin(), v.end(), [](auto& a, auto& b){ return a.score > b.score; });', 'lambda 自定义降序'],
    ['double avg = (double)sum / n;', '平均分保留小数'],
    ['if (s >= 90) a++; else if...', '等级分布分段计数'],
    ['mx = max(mx, score);', '顺手维护最高/最低分'],
    ['并列时按名字排序', '次序规则要确定'],
  ]),
  'lv5-contacts': S('通讯录/图书', [
    ['std::map<std::string, std::string> book;', '名字 -> 电话，查询 O(log n)'],
    ['auto it = book.find(name);', '查找联系人'],
    ['if (it != book.end())', '找到再用 it->second'],
    ['book[name] = phone;', '新增或更新'],
    ['book.erase(name);', '删除条目'],
    ['struct Book { string title; bool borrowed; };', '图书状态用结构体'],
  ]),
  'lv5-file': S('文件与持久化', [
    ['std::ofstream out("data.txt");', '打开文件写入（<fstream>）'],
    ['out << name << "," << score << "\\n";', '一行一条，逗号分隔 CSV'],
    ['std::ifstream in("data.txt");', '打开文件读入'],
    ['std::getline(in, line)', '逐行读，再拆字段'],
    ['line.find(\',\')', '找分隔符位置拆 CSV'],
    ['先序列化再落盘', '内存结构 <-> 文本互转'],
  ]),
  'lv5-exam': S('综合模拟题', [
    ['先读题圈输入输出格式', '样例对一遍再写'],
    ['struct + vector + sort', '综合题三件套'],
    ['long long 防溢出', '乘法/求和先想范围'],
    ['边界样例自测', 'n=1、全相同、最大值'],
    ['分段写分段测', '别一口气写完才运行'],
  ]),
  'lv5-debug': S('规范与调试', [
    ['std::cout << "x=" << x << endl;', '打印中间值定位问题'],
    ['二分注释法', '注释一半代码缩小范围'],
    ['-Wall 编译警告', '未初始化/符号比较早发现'],
    ['变量先初始化', 'int sum = 0; 别忘'],
    ['数组下标查边界', '越界是最常见崩溃'],
    ['命名见名知意', 'cnt/sum/mx 比 a1/a2 强'],
  ]),
};

const FALLBACK: Cheatsheet = S('基础语法', [
  ['#include <iostream>', '输入输出库'],
  ['std::cout << x;', '输出到屏幕'],
  ['std::cin >> x;', '从键盘读入'],
  ['int main() { }', '程序入口'],
  ['if (条件) { } else { }', '分支判断'],
  ['for (int i = 0; i < n; i++) { }', '循环 n 次'],
]);

// 关键词兜底：新课时 slug 未收录时，按标题主题给对应速查。
const KEYWORD_FALLBACKS: [RegExp, string][] = [
  [/数组|array/i, 'lv2-array-basic'],
  [/字符串|string/i, 'lv2-string-basic'],
  [/函数/, 'lv2-function-basic'],
  [/结构体|struct/i, 'lv3-struct'],
  [/vector/i, 'lv3-vector'],
  [/map|set/i, 'lv3-map-set'],
  [/递归/, 'lv3-recursion'],
  [/排序|二分/, 'lv3-sort-search'],
  [/指针|引用/, 'lv4-pointer'],
  [/内存|智能指针/, 'lv4-memory'],
  [/继承|多态/, 'lv4-inherit'],
  [/模板|重载/, 'lv4-overload-template'],
  [/前缀和|双指针/, 'lv4-prefix-two-pointer'],
  [/贪心|动态规划|DP/i, 'lv4-greedy-dp'],
  [/成绩/, 'lv5-score-stats'],
  [/文件|持久化/, 'lv5-file'],
  [/循环/, 'for-loop'],
  [/判断|分支|if/i, 'if-else'],
];

export function getCheatsheet(slug?: string, title?: string): Cheatsheet {
  if (slug && CHEATSHEETS[slug]) return CHEATSHEETS[slug];
  const text = `${slug || ''} ${title || ''}`;
  for (const [re, key] of KEYWORD_FALLBACKS) {
    if (re.test(text)) return CHEATSHEETS[key];
  }
  return FALLBACK;
}
