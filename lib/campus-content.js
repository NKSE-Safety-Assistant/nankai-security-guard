// Public official campus content, separate from the reviewed safety-case database.
const fs = require('node:fs');
const path = require('node:path');
const seedPath = path.join(__dirname, '..', 'data', 'campus-safety-content.json');
const readSeed = () => JSON.parse(fs.readFileSync(seedPath, 'utf8'));
const sql = value => value == null ? 'NULL' : value === '' ? "''" : `CONVERT(0x${Buffer.from(String(value), 'utf8').toString('hex')} USING utf8mb4)`;
const schema = `CREATE TABLE IF NOT EXISTS campus_safety_content (
  id VARCHAR(64) PRIMARY KEY,
  kind ENUM('news','activity') NOT NULL,
  title VARCHAR(512) NOT NULL,
  category VARCHAR(64) NOT NULL,
  record_type VARCHAR(64) NOT NULL,
  published_at DATE NOT NULL,
  event_date DATE NULL,
  campus VARCHAR(128) NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  source_name VARCHAR(128) NOT NULL,
  source_url VARCHAR(512) NOT NULL,
  status VARCHAR(32) NOT NULL,
  verified_at DATE NOT NULL,
  UNIQUE KEY uq_campus_source_url (source_url),
  KEY idx_campus_kind_date (kind,published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;
function seedSql(data = readSeed()) {
  const rows = data.items.map(x => '(' + [x.id,x.kind,x.title,x.category,x.recordType,x.publishedAt,x.eventDate,x.campus,x.summary,x.sourceName,x.sourceUrl,x.status,data.verifiedAt].map(sql).join(',') + ')');
  const migration = data.items.map(x=>`UPDATE campus_safety_content SET category=${sql(x.category)} WHERE source_url=${sql(x.sourceUrl)} AND category<>${sql(x.category)};`).join('\n');
  return schema + '\n' + (rows.length ? `INSERT IGNORE INTO campus_safety_content (id,kind,title,category,record_type,published_at,event_date,campus,summary,source_name,source_url,status,verified_at) VALUES\n${rows.join(',\n')};\n` : '') + migration + '\n';
}
function initialize(dbAdapter) {
  if (dbAdapter.mysqlEnabled()) dbAdapter.mysqlExec(seedSql());
}
function read(dbAdapter) {
  if (!dbAdapter.mysqlEnabled()) return {...readSeed(), mode:'json'};
  const output = dbAdapter.mysqlExec(`SELECT JSON_OBJECT('id',id,'kind',kind,'title',title,'category',category,'recordType',record_type,'publishedAt',DATE_FORMAT(published_at,'%Y-%m-%d'),'eventDate',DATE_FORMAT(event_date,'%Y-%m-%d'),'campus',campus,'summary',summary,'sourceName',source_name,'sourceUrl',source_url,'status',status,'verifiedAt',DATE_FORMAT(verified_at,'%Y-%m-%d')) FROM campus_safety_content ORDER BY published_at DESC,id DESC;`);
  const items = output.trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  const seedCategories=new Map(readSeed().items.map(x=>[x.sourceUrl,x.category]));
  const legacy={'消防安全':'消防','交通安全':'交通','网络安全':'政保','校园治安':'治安','反诈安全':'治安','实验室安全':'治安','综合安全':'治安','食品安全':'治安','智慧安全':'治安'};
  for(const x of items) x.category=seedCategories.get(x.sourceUrl)||legacy[x.category]||(['治安','政保','交通','消防'].includes(x.category)?x.category:'治安');
  return {schemaVersion:1, verifiedAt:items.map(x=>x.verifiedAt).sort().pop() || null, items, mode:'mysql'};
}
module.exports = {readSeed,seedSql,initialize,read};
