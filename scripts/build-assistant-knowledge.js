const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const outputPath = path.join(root, 'data', 'assistant-knowledge-chunks.json');
const targetSize = 420;
const overlapSize = 70;

function clean(value) {
  return String(value || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function idFor(source, title, index, text) {
  return crypto.createHash('sha1').update([source, title, index, text].join('|')).digest('hex').slice(0, 16);
}

function splitText(text) {
  const normalized = clean(text);
  if (normalized.length <= targetSize) return normalized ? [normalized] : [];
  const sentences = normalized.split(/(?<=[。！？；\n])/).map(clean).filter(Boolean);
  const chunks = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > targetSize) {
      chunks.push(current);
      const tail = current.slice(-overlapSize);
      current = clean(tail + sentence);
    } else current = clean(current + sentence);
  }
  if (current) chunks.push(current);
  return chunks;
}

function markdownRecords(filePath, sourceType) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  return raw.split(/^##\s+/m).slice(1).map(section => {
    const lines = section.split('\n');
    const title = clean(lines.shift());
    const body = clean(lines.join('\n'));
    const field = label => clean((body.match(new RegExp(`^${label}:\\s*(.+)$`, 'm')) || [])[1]);
    return {
      sourceType,
      title,
      category: field('栏目') || (sourceType === 'curated' ? '人工核验服务' : '校园政策'),
      publishedAt: field('发布日期'),
      sourceUrl: field('来源链接'),
      text: body.replace(/^栏目:.+$/gm, '').replace(/^发布日期:.+$/gm, '').replace(/^来源链接:.+$/gm, '').replace(/^正文摘要\/全文:\s*/gm, '').replace(/^附件链接:[\s\S]*$/gm, '').trim()
    };
  }).filter(item => item.title && item.text);
}

const records = [];
const topicsPath = path.join(root, 'data', 'student-topics.json');
if (fs.existsSync(topicsPath)) {
  const topics = JSON.parse(fs.readFileSync(topicsPath, 'utf8'));
  for (const topic of topics) records.push({
    sourceType: 'topic',
    title: clean(topic.title),
    category: clean(topic.category),
    publishedAt: '',
    sourceUrl: '',
    text: clean(`${topic.summary} ${topic.action}`),
    summary: clean(topic.summary),
    action: clean(topic.action)
  });
}

records.push(...markdownRecords(path.join(root, 'data', 'guard_policy_sync', 'coze_knowledge.md'), 'official'));
records.push(...markdownRecords(path.join(root, 'data', 'curated_service_knowledge.md'), 'curated'));

const chunks = [];
for (const record of records) {
  splitText(record.text).forEach((text, index) => chunks.push({
    id: idFor(record.sourceType, record.title, index, text),
    sourceType: record.sourceType,
    title: record.title,
    category: record.category,
    publishedAt: record.publishedAt,
    sourceUrl: record.sourceUrl,
    chunkIndex: index,
    text,
    summary: record.summary || '',
    action: record.action || ''
  }));
}

fs.writeFileSync(outputPath, JSON.stringify({
  schemaVersion: 'assistant-knowledge-chunks-v1',
  chunkSize: targetSize,
  overlap: overlapSize,
  sourceCount: records.length,
  chunkCount: chunks.length,
  chunks
}, null, 2) + '\n');

console.log(`已生成 ${chunks.length} 个知识块，来源 ${records.length} 条：${outputPath}`);
