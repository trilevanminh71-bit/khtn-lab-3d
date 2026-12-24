// i18n-missing.cjs — Liệt kê chuỗi giao diện tiếng Việt chưa có trong src/i18n/enDictionary.ts (chạy: node scripts/i18n-missing.cjs)
// Trích chuỗi tiếng Việt bằng TypeScript AST (chính xác hơn regex), in các chuỗi chưa có trong từ điển
const ts=require('typescript');
const fs=require('fs'),path=require('path');
const SRC=path.join(__dirname,'..','src');
const vi=/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const UI=['components','components/teacher','.','store','utils','core','config','offline','core/xr','types','services','i18n'];
const dictSrc=fs.readFileSync(SRC+'/i18n/enDictionary.ts','utf8');
const have=new Set([...dictSrc.matchAll(/^  ("(?:[^"\\]|\\.)*"):/gm)].map(m=>JSON.parse(m[1])));
const norm=s=>s.replace(/\s+/g,' ').trim();
const out=new Map();
function add(t,f){t=norm(t);if(!t||!vi.test(t)||t.length>300)return;if(have.has(t))return;if(!out.has(t))out.set(t,f)}
function visit(sf,f){const v=n=>{
 if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)){
   // bỏ chuỗi trong import và className
   const p=n.parent; if(p&&ts.isJsxAttribute(p)&&/className/.test(p.name.getText(sf)))return; add(n.text,f)}
 else if(ts.isTemplateExpression(n)){let s=n.head.text;n.templateSpans.forEach((sp,i)=>{s+='{'+i+'}'+sp.literal.text});add(s,f)}
 else if(ts.isJsxText(n)){add(n.text,f)}
 ts.forEachChild(n,v)};v(sf)}
for(const d of UI){const dir=path.join(SRC,d);for(const f of fs.readdirSync(dir)){if(!/\.tsx?$/.test(f)||f==='enDictionary.ts')continue;const p=path.join(dir,f);const sf=ts.createSourceFile(p,fs.readFileSync(p,'utf8'),ts.ScriptTarget.Latest,true,f.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);visit(sf,d+'/'+f)}}
const arr=[...out];for(const [t,f] of arr)console.log(f+'\t'+t);
console.error('Chưa dịch:',arr.length,'chuỗi');
