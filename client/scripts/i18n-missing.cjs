/**
 * i18n-missing.cjs — Liệt kê chuỗi tiếng Việt chưa có trong src/i18n/enDictionary.ts (chạy: node scripts/i18n-missing.cjs).
 * Đầu vào : mã nguồn trong src (giao diện, bài học plugins, bộ giải engines, dữ liệu data), đọc bằng TypeScript AST.
 * Đầu ra  : mỗi dòng "tệp<TAB>chuỗi" ra stdout, tổng số ra stderr.
 * Cách đọc: thực thể JSX (&amp;, &lt;…) được giải mã và chuỗi nối bằng dấu + được ghép lại, để khớp đúng chữ hiện trên màn hình;
 *           chỗ chèn ${…} thành {0}, {1}… như khóa của từ điển.
 * Số nền   : xem BASELINE — số chuỗi còn lại, đều là loại không cần dịch; số mới không nên lớn hơn.
 */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
/**
 * Số chuỗi còn lại ngày 27/12/2026, đều không cần đưa vào từ điển: 3 đoạn câu lệnh gửi cho AI, 1 mã shader,
 * 1 chuỗi dò phông chữ, 5 chữ canvas (đã dịch trong core/canvasI18n.ts), 2 tên ngôn ngữ, 2 thẻ tìm kiếm của bài học,
 * và hậu tố "(mã từ bản cũ…)" của máy quét QR (dịch bằng mẫu cả câu).
 */
const BASELINE = 15;
/** Thư mục không quét: kiểm thử và chính từ điển */
const SKIP_DIRS = new Set(['__tests__']);
const SKIP_FILES = new Set(['enDictionary.ts']);
const VI = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '–', mdash: '—', hellip: '…', times: '×', middot: '·', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', deg: '°', rarr: '→', larr: '←' };

/** Giải mã thực thể HTML trong chữ JSX (TypeScript giữ nguyên dạng &amp; trong AST) */
function decodeEntities(s) {
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z][a-z0-9]*));/gi, (raw, hex, dec, name) => {
    if (hex) return String.fromCodePoint(parseInt(hex, 16));
    if (dec) return String.fromCodePoint(Number(dec));
    return Object.prototype.hasOwnProperty.call(ENTITIES, name) ? ENTITIES[name] : raw;
  });
}

const normalize = (s) => s.replace(/\s+/g, ' ').trim();
const isPlus = (n) => ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken;
const unwrap = (n) => (ts.isParenthesizedExpression(n) ? unwrap(n.expression) : n);

/** Các mảnh của một biểu thức chuỗi: chữ cố định (string) hoặc chỗ chèn (null); undefined nếu không phải biểu thức chuỗi */
function pieces(n) {
  n = unwrap(n);
  if (ts.isStringLiteralLike(n)) return [n.text];
  if (ts.isTemplateExpression(n)) return [n.head.text, ...n.templateSpans.flatMap((s) => [null, s.literal.text])];
  if (isPlus(n)) {
    const a = pieces(n.left);
    const b = pieces(n.right);
    return a || b ? [...(a ?? [null]), ...(b ?? [null])] : undefined;
  }
  return undefined;
}

/** Mọi chuỗi có chữ tiếng Việt trong một tệp (đã chuẩn hóa khoảng trắng) */
function extractStrings(code, fileName) {
  const sf = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const add = (text) => {
    const t = normalize(text);
    if (t && VI.test(t)) out.push(t);
  };
  const visit = (n) => {
    if (ts.isImportDeclaration(n)) return;
    if (ts.isJsxAttribute(n)) {
      if (/className/.test(n.name.getText(sf))) return;
      if (n.initializer && ts.isStringLiteral(n.initializer)) {
        add(decodeEntities(n.initializer.text));
        return;
      }
    }
    if (ts.isJsxText(n)) add(decodeEntities(n.text));
    const parts = ts.isExpression(n) && !ts.isParenthesizedExpression(n) ? pieces(n) : undefined;
    if (parts) {
      let i = 0;
      add(parts.map((p) => (p === null ? `{${i++}}` : p)).join(''));
      visitHoles(n);
      return;
    }
    ts.forEachChild(n, visit);
  };
  /** Trong một biểu thức chuỗi đã ghép: chỉ duyệt tiếp các chỗ chèn (có thể chứa chuỗi khác) */
  const visitHoles = (n) => {
    n = unwrap(n);
    if (ts.isStringLiteralLike(n)) return;
    if (ts.isTemplateExpression(n)) n.templateSpans.forEach((s) => visit(s.expression));
    else if (isPlus(n)) [n.left, n.right].forEach((x) => visitHoles(x));
    else visit(n);
  };
  visit(sf);
  return out;
}

/** Tệp nguồn .ts/.tsx trong src, kể cả thư mục con */
function sourceFiles(dir = SRC) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !SKIP_FILES.has(e.name) ? [p] : [];
  });
}

/** Khóa đã có trong từ điển */
function dictionaryKeys() {
  const src = fs.readFileSync(path.join(SRC, 'i18n', 'enDictionary.ts'), 'utf8');
  return new Set([...src.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map((m) => normalize(JSON.parse(m[1]))));
}

/** Map chuỗi chưa dịch → tệp đầu tiên chứa nó */
function findMissing() {
  const have = dictionaryKeys();
  const out = new Map();
  for (const file of sourceFiles()) {
    const rel = path.relative(SRC, file).replace(/\\/g, '/');
    for (const t of extractStrings(fs.readFileSync(file, 'utf8'), file)) if (!have.has(t) && !out.has(t)) out.set(t, rel);
  }
  return out;
}

module.exports = { BASELINE, decodeEntities, extractStrings, findMissing, sourceFiles };

if (require.main === module) {
  const missing = findMissing();
  for (const [text, file] of missing) console.log(`${file}\t${text}`);
  console.error(`Chưa dịch: ${missing.size} chuỗi (số nền ${BASELINE})`);
}
