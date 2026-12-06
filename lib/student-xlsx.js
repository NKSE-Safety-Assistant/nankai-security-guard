// Offline, bounded reader for the first worksheet of ordinary .xlsx student rosters.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { DOMParser, onWarningStopParsing } = require('../vendor/xmldom/lib');
const MAX_XML = 20 * 1024 * 1024;
const MAX_ROWS = 20000;
function zipReader(buf) {
  const fail = () => { throw new Error('Excel 文件压缩结构损坏或不受支持'); };
  if (!Buffer.isBuffer(buf) || buf.length < 22) fail();
  let end = -1;
  for (let p = buf.length - 22; p >= Math.max(0, buf.length - 65557); p--) {
    if (buf.readUInt32LE(p) === 0x06054b50 && p + 22 + buf.readUInt16LE(p+20) === buf.length) { end = p; break; }
  }
  if (end < 0 || buf.readUInt16LE(end+4) || buf.readUInt16LE(end+6)) fail();
  const count = buf.readUInt16LE(end+10), size = buf.readUInt32LE(end+12), offset = buf.readUInt32LE(end+16);
  if (count > 10000 || offset + size > end || buf.readUInt16LE(end+8) !== count) fail();
  const files = new Map(); let p = offset;
  for (let i=0;i<count;i++) {
    if (p+46>offset+size || buf.readUInt32LE(p)!==0x02014b50) fail();
    const flags=buf.readUInt16LE(p+8), method=buf.readUInt16LE(p+10), compressed=buf.readUInt32LE(p+20), expanded=buf.readUInt32LE(p+24);
    const n=buf.readUInt16LE(p+28), extra=buf.readUInt16LE(p+30), comment=buf.readUInt16LE(p+32), local=buf.readUInt32LE(p+42);
    const next=p+46+n+extra+comment; if(next>offset+size) fail();
    const name=buf.toString('utf8',p+46,p+46+n); if(files.has(name)) fail();
    files.set(name,{flags,method,compressed,expanded,local}); p=next;
  }
  return function read(name, optional=false) {
    const f=files.get(name); if(!f) { if(optional) return null; throw new Error('Excel 文件缺少必要内容：'+name); }
    if(f.expanded>MAX_XML || f.flags&1 || ![0,8].includes(f.method) || f.local+30>offset || buf.readUInt32LE(f.local)!==0x04034b50) fail();
    const start=f.local+30+buf.readUInt16LE(f.local+26)+buf.readUInt16LE(f.local+28);
    if(start+f.compressed>offset) fail();
    const data=buf.subarray(start,start+f.compressed);
    const out=f.method===0?data:zlib.inflateRawSync(data,{maxOutputLength:MAX_XML});
    if(out.length!==f.expanded) fail();
    return out.toString('utf8');
  };
}
function xml(text) {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text)) throw new Error('Excel 文件包含不支持的 XML 声明');
  return new DOMParser({onError:onWarningStopParsing}).parseFromString(text,'application/xml');
}
const nodes=(root,tag)=>Array.from(root.getElementsByTagNameNS('*',tag));
const children=(root,tag)=>Array.from(root.childNodes).filter(n=>n.nodeType===1&&n.localName===tag);
const richText=root=>nodes(root,'t').filter(n=>n.parentNode.localName!=='rPh').map(n=>n.textContent).join('');
function part(base,target){
  if(!target||target.includes('\\')||/^[a-z][\w+.-]*:/i.test(target)) throw new Error('Excel 工作表路径无效');
  const result=target.startsWith('/')?path.posix.normalize(target.slice(1)):path.posix.normalize(path.posix.join(base,target));
  if(result.startsWith('../')||result==='..') throw new Error('Excel 工作表路径无效'); return result;
}
function readStudentRows(buffer) {
  const read=zipReader(buffer);
  const workbook=xml(read('xl/workbook.xml'));
  const sheet=nodes(workbook,'sheet')[0]; if(!sheet) throw new Error('Excel 文件中没有工作表');
  const rid=sheet.getAttribute('r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sheet.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships','id');
  const rels=nodes(xml(read('xl/_rels/workbook.xml.rels')),'Relationship');
  const rel=rels.find(n=>n.getAttribute('Id')===rid && /\/worksheet$/.test(n.getAttribute('Type')) && n.getAttribute('TargetMode')!=='External');
  if(!rel) throw new Error('Excel 第一张工作表无法读取');
  const stringsRel=rels.find(n=>/\/sharedStrings$/.test(n.getAttribute('Type'))&&n.getAttribute('TargetMode')!=='External');
  const shared=read(stringsRel?part('xl',stringsRel.getAttribute('Target')):'xl/sharedStrings.xml',true);
  const strings=shared===null?[]:nodes(xml(shared),'si').map(richText);
  const rows=nodes(xml(read(part('xl',rel.getAttribute('Target')))),'row');
  if(rows.length>MAX_ROWS) throw new Error('学生信息一次最多支持 20000 行');
  const result=[];
  for(const row of rows){
    const values=[]; let next=0;
    for(const cell of children(row,'c')){
      const ref=cell.getAttribute('r'); const match=/^([A-Z]+)\d+$/.exec(ref); let col=next;
      if(match){col=0;for(const ch of match[1]) col=col*26+ch.charCodeAt(0)-64;col--;}
      next=col+1; if(col<0||col>=256) continue;
      const type=cell.getAttribute('t'), raw=children(cell,'v')[0]?.textContent||'';
      let val=raw;
      if(type==='s'){if(!/^\d+$/.test(raw)||Number(raw)>=strings.length) throw new Error('Excel 共享文本索引无效');val=strings[Number(raw)];}
      else if(type==='inlineStr') val=richText(cell);
      else if(type==='e') throw new Error('Excel 包含错误值，请先修正');
      if(children(cell,'f').length) throw new Error('学生信息中不支持公式，请粘贴为纯数值或文本后重新上传');
      values[col]=String(val||'').trim();
    }
    if(values.some(Boolean)) result.push(Array.from(values,v=>v||''));
  }
  return result;
}
function studentTemplate(){return fs.readFileSync(path.join(__dirname,'student-import-template.xlsx'));}
module.exports={readStudentRows,studentTemplate};
