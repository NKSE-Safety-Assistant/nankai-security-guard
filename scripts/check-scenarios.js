const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const rootDir = path.resolve(__dirname, "..");
const scriptsPath = path.join(rootDir, "assets", "js", "scenario-scripts.js");
const enginePath = path.join(rootDir, "assets", "js", "scenario-engine.js");
const cssPath = path.join(rootDir, "assets", "css", "scenario-studio.css");
const htmlPath = path.join(rootDir, "scenarios.html");
const casesPath = path.join(rootDir, "data", "safety-cases.json");

// 1. JS syntax check & asset existence check
for (const file of [scriptsPath, enginePath, cssPath, htmlPath]) {
  assert.ok(fs.existsSync(file), `Missing expected file: ${file}`);
}
execFileSync(process.execPath, ["--check", scriptsPath], { stdio: "inherit" });
execFileSync(process.execPath, ["--check", enginePath], { stdio: "inherit" });

// 2. HTML references check (?v=20261204-natural)
const htmlText = fs.readFileSync(htmlPath, "utf8");
for (const ref of [
  "assets/css/scenario-studio.css?v=20261204-natural",
  "assets/js/scenario-scripts.js?v=20261204-natural",
  "assets/js/scenario-engine.js?v=20261204-natural"
]) {
  assert.ok(htmlText.includes(ref), `scenarios.html missing reference: ${ref}`);
}

// 3. Reject stale AI jargon/buzzwords in scenarios UI & scripts
const engineText = fs.readFileSync(enginePath, "utf8");
const scriptsText = fs.readFileSync(scriptsPath, "utf8");
const forbiddenTerms = ["红旗信号", "闭环整治", "源头拒诈", "THREE-ROLE", "红旗", "闭环", "SIMULATION PAUSED"];
for (const [name, content] of [
  ["scenarios.html", htmlText],
  ["scenario-engine.js", engineText],
  ["scenario-scripts.js", scriptsText]
]) {
  for (const term of forbiddenTerms) {
    assert.ok(!content.includes(term), `${name} contains forbidden AI jargon: "${term}"`);
  }
}

// 4. Load scenario scripts API & safety-cases.json
const NKScenarioScripts = require(scriptsPath);
const { RICH_SCRIPTS, getScriptForCase } = NKScenarioScripts;
const casesData = JSON.parse(fs.readFileSync(casesPath, "utf8"));
const approvedCases = (casesData.cases || casesData || []).filter((c) => c.status === "approved");

const richKeys = Object.keys(RICH_SCRIPTS);
assert.ok(richKeys.length >= 10, `Expected at least 10 RICH_SCRIPTS entries, got ${richKeys.length}`);

function assertNarrativeRole(label, roleDef) {
  assert.ok(roleDef && roleDef.start, `${label}: missing start node`);
  assert.ok(roleDef.nodes && roleDef.nodes[roleDef.start], `${label}: start node not found in nodes`);
  const endingKeys = Object.keys(roleDef.endings || {});
  assert.ok(endingKeys.length >= 3, `${label}: expected >=3 endings, got ${endingKeys.length}`);
  assert.ok(
    endingKeys.some((k) => roleDef.endings[k].grade === "S"),
    `${label}: must include at least 1 S-grade ending`
  );

  // BFS reachability from start
  const visited = new Set();
  const reachedEndings = new Set();
  let clueCheckCount = 0;
  let threeCardClueCount = 0;
  const queue = [roleDef.start];

  while (queue.length) {
    const id = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);

    const node = roleDef.nodes[id];
    assert.ok(node, `${label}: broken node reference "${id}"`);

    if (node.type === "clue_check") {
      clueCheckCount += 1;
      assert.ok(Array.isArray(node.clues) && node.clues.length >= 3, `${label}:${id}: clue_check should have >=3 clues`);
      if (node.clues.length === 3) threeCardClueCount += 1;
      assert.ok(node.next, `${label}:${id}: clue_check missing next`);
      if (roleDef.endings[node.next]) {
        reachedEndings.add(node.next);
      } else {
        assert.ok(roleDef.nodes[node.next], `${label}:${id}: broken next "${node.next}"`);
        queue.push(node.next);
      }
    } else if (node.type === "decision") {
      assert.ok(Array.isArray(node.choices) && node.choices.length === 3, `${label}:${id}: decision must have 3 choices`);
      for (const ch of node.choices) {
        assert.ok(ch.text && ch.text.trim().length >= 6, `${label}:${id}: choice text too short`);
        assert.ok(ch.next, `${label}:${id}: choice missing next`);
        if (roleDef.endings[ch.next]) {
          reachedEndings.add(ch.next);
        } else {
          assert.ok(roleDef.nodes[ch.next], `${label}:${id}: broken choice next "${ch.next}"`);
          queue.push(ch.next);
        }
      }
    } else {
      assert.fail(`${label}:${id}: unexpected node type "${node.type}"`);
    }
  }

  assert.ok(clueCheckCount >= 1 && threeCardClueCount >= 1, `${label}: must pass through >=1 three-card clue_check`);
  for (const ek of endingKeys) {
    assert.ok(reachedEndings.has(ek), `${label}: ending "${ek}" is unreachable from start`);
  }
}

function assertObserverRole(label, roleDef) {
  assert.ok(roleDef, `${label}: missing observer role`);
  const s1 = roleDef.stage1ClueHunt;
  const s2 = roleDef.stage2Intervention;
  const s3 = roleDef.stage3ReportCheck;

  assert.ok(s1 && Array.isArray(s1.logs) && s1.logs.length >= 5, `${label}: stage1ClueHunt.logs must have >=5 entries`);
  const redFlags = s1.logs.filter((l) => l.isRedFlag === true);
  assert.equal(redFlags.length, 3, `${label}: stage1ClueHunt must have exactly 3 isRedFlag:true logs`);

  assert.ok(s2 && Array.isArray(s2.nodes) && s2.nodes.length === 3, `${label}: stage2Intervention.nodes must have 3 items`);
  const bestNodes = s2.nodes.filter((n) => n.isBest === true);
  assert.equal(bestNodes.length, 1, `${label}: stage2Intervention must have exactly 1 isBest:true node`);

  assert.ok(s3 && Array.isArray(s3.options) && s3.options.length === 6, `${label}: stage3ReportCheck.options must have 6 items`);
  const requiredOpts = s3.options.filter((o) => o.required === true);
  assert.equal(requiredOpts.length, 4, `${label}: stage3ReportCheck must have exactly 4 required:true options`);

  const endingKeys = Object.keys(roleDef.endings || {});
  assert.ok(endingKeys.length >= 2, `${label}: observer must define >=2 endings`);
}

function assertFullScript(label, script, { requireDiskCover = false } = {}) {
  const roleKeys = Object.keys(script.roles || {});
  for (const r of ["experiencer", "helper", "observer"]) {
    assert.ok(roleKeys.includes(r), `${label}: missing role "${r}"`);
  }
  assertNarrativeRole(`${label}[experiencer]`, script.roles.experiencer);
  assertNarrativeRole(`${label}[helper]`, script.roles.helper);
  assertObserverRole(`${label}[observer]`, script.roles.observer);

  if (requireDiskCover) {
    assert.ok(script.coverUrl, `${label}: rich script must have resolved coverUrl`);
    const coverDiskPath = path.join(rootDir, script.coverUrl);
    assert.ok(fs.existsSync(coverDiskPath), `${label}: missing cover image on disk: ${coverDiskPath}`);
  }
}

// 5. Validate all 10 approved RICH_SCRIPTS cases
for (const caseId of richKeys) {
  const caseItem = approvedCases.find((c) => c.id === caseId) || { id: caseId, title: caseId };
  const script = getScriptForCase(caseItem);
  assertFullScript(`RICH(${caseId})`, script, { requireDiskCover: true });
}

// 6. Validate 6 buildSmartScript mock cases across all 6 safety types
const mockCases = [
  { id: "mock-fraud-901", safetyType: "反诈骗", campusScene: "冒充客服退款", title: "冒充校园卡中心退款" },
  { id: "mock-fire-902", safetyType: "消防安全", campusScene: "宿舍违规电器", title: "宿舍热得快跳闸冒烟" },
  { id: "mock-cyber-903", safetyType: "网络安全", campusScene: "钓鱼认证", title: "仿冒校园门户窃密" },
  { id: "mock-lab-904", safetyType: "实验室安全", campusScene: "试剂通风操作", title: "通风橱异常报警" },
  { id: "mock-traffic-905", safetyType: "交通安全", campusScene: "校内电动自行车", title: "雨夜骑行拐弯盲区" },
  { id: "mock-security-906", safetyType: "治安安全", campusScene: "校内夜间治安", title: "深夜尾随陌生搭讪" }
];

for (const mock of mockCases) {
  const script = getScriptForCase(mock);
  assertFullScript(`SMART(${mock.safetyType})`, script, { requireDiskCover: false });
}

console.log(
  `check-scenarios OK: ${richKeys.length} rich 3-role cases + ${mockCases.length} smart domain templates validated (100% ending reachability, natural copy & JS syntax verified).`
);
