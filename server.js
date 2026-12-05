const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const ExcelJS = require("exceljs");

require("./lib/env").loadProjectEnv();
const dbAdapter = require("./db-adapter");
const studentCenter = require("./student-center")({ dbAdapter, requireApiRole, readRequestBody, sendJson, eligibleQuizTasks });

const port = Number(process.env.PORT || 8021);
const host = process.env.HOST || "0.0.0.0";
const root = __dirname;
const dataDir = path.join(root, "data");
const seedPath = path.join(dataDir, "safety-cases.json");
const dbPath = path.join(dataDir, "safety-case-db.json");
const quizBankPath = path.join(dataDir, "quiz-questions.json");
const quizUploadDir = path.join(dataDir, "quiz-uploads");
const adminAccountsPath = path.join(dataDir, "admin-accounts.json");

const loginDestinations = { editor: "/editor.html", reviewer: "/reviewer.html", admin: "/admin.html", student: "/index.html" };
const protectedPages = Object.fromEntries(Object.entries(loginDestinations).map(([role, page]) => [page, role]));
for (const page of ["knowledge", "tasks", "quiz", "scenarios", "activity", "assistant", "exam", "map", "mistakes", "news", "notifications", "profile", "report-history", "reports", "topics"]) {
  protectedPages[`/${page}.html`] = "student";
}
const publicFiles = new Set([
  "/index.html", "/admin-login.html", "/help.html", "/help_new.html", "/help/index.html",
  "/app.js", "/admin-tasks.js", "/case-workspace.js", "/staff-workspace.js", "/static-auth-guard.js",
  "/styles.css", "/preview-unify.css", "/help-center.css", "/staff-login.css", "/admin-tasks.css",
  "/case-workspace.css", "/deck-admin.css", "/deck-cases.css", "/deck-shell.css", "/deck-tokens.css",
  "/staff-readable.css", "/staff-workspace.css",
  "/data/safety-cases.json", "/data/quiz-questions.json", "/data/demo-learning-tasks.json", "/data/student-topics.json"
]);
// Old bookmarked asset URLs redirect to the single maintained copy in assets/.
const legacyAssets = Object.fromEntries([
  "app.js", "admin-tasks.js", "case-workspace.js", "staff-workspace.js", "static-auth-guard.js",
  "styles.css", "admin-tasks.css", "case-workspace.css", "deck-admin.css", "deck-cases.css",
  "deck-shell.css", "deck-tokens.css", "help-center.css", "preview-unify.css", "staff-login.css",
  "staff-readable.css", "staff-workspace.css"
].map(name => ["/" + name, "/assets/" + (name.endsWith(".js") ? "js/" : "css/") + name]));
const oauthLifetime = 300;
const oauthStates = new Map();
const temporarySessionKey = crypto.randomBytes(32);
const notificationDedupes = new Map();

function publicBaseUrl() {
  return (process.env.PUBLIC_BASE_URL || ("http://localhost:" + port)).replace(/\/$/, "");
}

function feishuAuthRequired() {
  return String(process.env.FEISHU_AUTH_REQUIRED || "true").toLowerCase() !== "false";
}

function feishuAuthConfig() {
  const baseUrl = publicBaseUrl();
  return {
    appId: process.env.FEISHU_APP_ID || "",
    appSecret: process.env.FEISHU_APP_SECRET || "",
    tenantKey: process.env.FEISHU_TENANT_KEY?.trim() || "",
    redirectUri: process.env.FEISHU_REDIRECT_URI || (baseUrl + "/api/auth/callback"),
    scope: process.env.FEISHU_SCOPE || "",
    sessionSecret: process.env.SESSION_SECRET?.length >= 32 && process.env.SESSION_SECRET !== "change-this-random-session-secret"
      ? process.env.SESSION_SECRET : temporarySessionKey
  };
}

function parseCookies(request) {
  const header = request.headers.cookie || "";
  const result = Object.create(null);
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    try {
      result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      // Ignore malformed cookie values from the browser.
    }
  }
  return result;
}

function base64Url(value) { return Buffer.from(value).toString("base64url"); }
function signPayload(payload) {
  const { sessionSecret, appId, tenantKey } = feishuAuthConfig();
  return crypto.createHmac("sha256", sessionSecret).update(JSON.stringify([appId, tenantKey, payload])).digest("base64url");
}

function authCookie(name, value, maxAge, cookiePath = "/") {
  const secure = [publicBaseUrl(), feishuAuthConfig().redirectUri].some((url) => url.startsWith("https://"));
  return `${name}=${encodeURIComponent(value)}; Path=${cookiePath}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

function makeSessionCookie(user) {
  const roles = Array.isArray(user.roles) && user.roles.length ? user.roles : String(user.role || "").split(",").map((item) => item.trim()).filter(Boolean);
  const payload = base64Url(JSON.stringify({ feishuUserId: user.feishuUserId, username: user.username || "", authType: user.authType || "feishu", name: user.name, role: user.role, roles, exp: Date.now() + 12 * 60 * 60 * 1000 }));
  return payload + "." + signPayload(payload);
}

function readSession(request) {
  const token = parseCookies(request).nsg_session;
  if (!token && !feishuAuthRequired()) {
    return {
      feishuUserId: "local-preview-student",
      name: "本地预览学生",
      role: "student",
      roles: ["student"],
      authType: "feishu"
    };
  }
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  const payload = parts[0];
  const signature = parts[1];
  const expected = Buffer.from(signPayload(payload));
  const actual = Buffer.from(signature);
  if (parts.length !== 2 || expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return null;
  }
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session.exp || session.exp < Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

function sessionRoles(session) {
  if (!session) return [];
  if (session.authType === "password") {
    const account = dbAdapter.mysqlEnabled() ? dbAdapter.findMysqlAdminAccountByUsername(session.username) : readJsonAdminAccount(session.username);
    return account?.status === "active" ? [account.role] : [];
  }
  const account = dbAdapter.mysqlEnabled() && dbAdapter.findMysqlUserByFeishuId(session.feishuUserId);
  return account?.status === "active" ? String(account.role || "").split(",").map((role) => role.trim()).filter(Boolean) : [];
}

function roleAllowed(session, requiredRole) {
  if (!session) return false;
  if (session.role === "student" || requiredRole === "student") {
    return requiredRole === "student" && session.role === "student" && session.authType === "feishu" && Boolean(session.feishuUserId);
  }
  const roles = sessionRoles(session);
  if (requiredRole === "any") return roles.length > 0;
  return roles.includes(requiredRole);
}

function redirect(response, location, cookies = []) {
  response.writeHead(302, { Location: location, "Set-Cookie": cookies, "Cache-Control": "no-store" });
  response.end();
}

function sendAuthError(response, status, title, message) {
  const escapeHtml = (value) => String(value).replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]);
  response.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><link rel="stylesheet" href="/staff-login.css"></head><body><main class="admin-login-shell"><section class="admin-login-card"><div class="admin-login-panel admin-login-heading"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><a class="admin-login-back" href="/">返回学生入口</a> · <a class="admin-login-back" href="/admin-login.html">返回工作人员入口</a></div></section></main></body></html>`;
  response.end(html);
}

function startFeishuLogin(response, role, next) {
  const config = feishuAuthConfig();
  if (!config.appId || !config.appSecret) {
    sendAuthError(response, 503, "飞书登录未配置", "请配置 FEISHU_APP_ID、FEISHU_APP_SECRET，并在飞书开放平台登记回调地址 " + config.redirectUri);
    return;
  }
  const now = Date.now();
  for (const [key, pending] of oauthStates) {
    if (pending.expiresAt > now) break;
    oauthStates.delete(key);
  }
  if (oauthStates.size >= 5000) {
    sendAuthError(response, 503, "登录请求过多", "请稍后重新发起飞书登录。");
    return;
  }
  const state = crypto.randomBytes(18).toString("hex");
  const verifier = crypto.randomBytes(32).toString("base64url");
  const destination = Object.hasOwn(protectedPages, next) && protectedPages[next] === role ? next : loginDestinations[role];
  oauthStates.set(state, { role, destination, verifier, expiresAt: now + oauthLifetime * 1000 });
  const url = new URL("https://accounts.feishu.cn/open-apis/authen/v1/authorize");
  url.searchParams.set("client_id", config.appId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", crypto.createHash("sha256").update(verifier).digest("base64url"));
  url.searchParams.set("code_challenge_method", "S256");
  if (config.scope) url.searchParams.set("scope", config.scope);
  redirect(response, url.href, [authCookie("nsg_oauth", state, oauthLifetime, "/api/auth/callback")]);
}

async function exchangeFeishuCode(code, verifier) {
  const config = feishuAuthConfig();
  const tokenResponse = await fetch("https://open.feishu.cn/open-apis/authen/v2/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ grant_type: "authorization_code", client_id: config.appId, client_secret: config.appSecret, code, redirect_uri: config.redirectUri, code_verifier: verifier })
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || tokenData.code !== 0 || typeof tokenData.access_token !== "string" || !tokenData.access_token) throw new Error("Feishu token exchange failed");
  const userResponse = await fetch("https://open.feishu.cn/open-apis/authen/v1/user_info", {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: "Bearer " + tokenData.access_token }
  });
  const userData = await userResponse.json();
  if (!userResponse.ok || userData.code !== 0 || !userData.data) throw new Error("Feishu user info failed");
  return userData.data;
}

function feishuUserToLocalUser(feishuUser, requestedRole) {
  const feishuUserId = feishuUser.open_id;
  const name = feishuUser.name || feishuUser.en_name || "Feishu user";
  const matched = dbAdapter.mysqlEnabled() && dbAdapter.findMysqlUserByFeishuId(feishuUserId);
  if (matched?.status !== "active" || !String(matched.role).split(",").map((role) => role.trim()).includes(requestedRole)) return null;
  return dbAdapter.markMysqlUserLogin(feishuUserId, name);
}

function requireApiRole(request, response, role) {
  const session = readSession(request);
  if (roleAllowed(session, role)) return session;
  if (role === "student") {
    sendJson(response, 401, { error: "请使用飞书登录学生学习平台。" });
    return null;
  }
  sendJson(response, session ? 403 : 401, { error: session ? "权限不足：当前账号没有 " + role + " 权限，请重新登录或检查 admin_users 表。" : "未登录" });
  return null;
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml"
};

const sampleDraftCases = [
  {
    id: "draft-fraud-scholarship-001",
    reviewStatus: "draft",
    safetyType: "反诈骗",
    campusScene: "奖学金申报",
    title: "假冒奖学金申报入口的信息收集",
    subtitle: "补录材料，逾期视为放弃？",
    sceneClass: "scene-task",
    sourceName: "南开保卫处与公安机关公开反诈提醒综合改编",
    sourceUrl: "https://guard.nankai.edu.cn/",
    sourceDate: "2026-07-19",
    desensitization: "待完善：需确认是否已经去除真实学院、姓名、账号、链接和联系方式。",
    actor: "小林",
    peer: "同学",
    authority: "辅导员、学院官网或保卫处",
    hook: "班级群里有人转发奖学金补录链接，要求填写身份证、银行卡和验证码。",
    firstLure: "页面写着名额即将关闭，填完即可优先审核。",
    escalation: "对方继续索要验证码，并提醒不要重复提交以免影响资格。",
    pressure: "限时、资格取消、补录名额等话术制造紧迫感。",
    riskyChoice: "直接填写个人信息和验证码。",
    safeChoice: "关闭链接，通过学院官网或辅导员核实。",
    helperAction: "提醒先核验官方入口，协助保存链接截图并上报。",
    wrongHelp: "只转发给更多同学提醒大家赶紧填。",
    warningSigns: ["非官方链接", "索要银行卡", "索要验证码", "限时资格威胁"],
    safeActions: ["从官网入口办理", "验证码不外泄", "向学院或保卫处核实", "保存证据"]
  },
  {
    id: "draft-security-lost-item-001",
    reviewStatus: "draft",
    safetyType: "治安安全",
    campusScene: "物品遗失",
    title: "图书馆座位上的无人看管物品",
    subtitle: "只是离开十分钟？",
    sceneClass: "scene-security",
    sourceName: "南开保卫处校园治安安全提醒综合改编",
    sourceUrl: "https://guard.nankai.edu.cn/",
    sourceDate: "2026-07-19",
    desensitization: "待完善：需确认不包含真实馆区、座位号、失主身份和监控信息。",
    actor: "小文",
    peer: "朋友",
    authority: "图书馆服务台或保卫处",
    hook: "同学在图书馆用电脑和证件占座，离开很久没有返回。",
    firstLure: "大家都这样做，短时间离开似乎没问题。",
    escalation: "贵重物品长时间无人看管，周围人员流动频繁。",
    pressure: "当事人觉得带走电脑麻烦，也担心座位被占。",
    riskyChoice: "继续把物品留在原位。",
    safeChoice: "随身带走贵重物品，必要时请服务台协助。",
    helperAction: "提醒朋友收好贵重物品，并告知遗失后应及时联系服务台和保卫处。",
    wrongHelp: "帮朋友继续看包但自己也离开。",
    warningSigns: ["贵重物品无人看管", "人员流动大", "证件暴露", "长时间离开"],
    safeActions: ["贵重物品随身带走", "不使用证件占座", "发现遗失及时上报", "联系服务台"]
  }
];


const duplicateThreshold = 0.55;
const collectionScheduleText = "每天 00:00 自动采集，编辑员可手动立即采集；每天 09:00 自动发送待办提醒";

function chinaDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
}

function chinaDateKey(date = new Date()) {
  const parts = chinaDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function chinaDateTimeLabel(date = new Date()) {
  const parts = chinaDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function nextChinaMidnightDate(fromDate = new Date()) {
  const parts = chinaDateParts(fromDate);
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + 1, 0, 0, 0) - 8 * 60 * 60 * 1000);
}

function nextChinaNineDate(fromDate = new Date()) {
  const parts = chinaDateParts(fromDate);
  let nextRun = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), 9, 0, 0) - 8 * 60 * 60 * 1000);
  if (nextRun.getTime() <= fromDate.getTime()) {
    nextRun = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + 1, 9, 0, 0) - 8 * 60 * 60 * 1000);
  }
  return nextRun;
}

function caseComparableText(item) {
  return [
    item.title,
    item.title,
    item.subtitle,
    item.safetyType,
    item.campusScene,
    item.campusScene,
    item.hook,
    item.hook,
    item.firstLure,
    item.escalation,
    item.escalation,
    ...(item.warningSigns || []),
    ...(item.safeActions || [])
  ].filter(Boolean).join(" ");
}

function normalizeText(value) {
  return String(value || "").toLowerCase().replace(/https?:\/\/\S+/g, "").replace(/[\s\p{P}\p{S}]+/gu, "");
}

function bigrams(value) {
  const text = normalizeText(value);
  if (!text) return new Set();
  if (text.length === 1) return new Set([text]);
  const result = new Set();
  for (let index = 0; index < text.length - 1; index += 1) result.add(text.slice(index, index + 2));
  return result;
}

function similarityScore(a, b) {
  const left = bigrams(caseComparableText(a));
  const right = bigrams(caseComparableText(b));
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  for (const item of left) if (right.has(item)) intersection += 1;
  const union = new Set([...left, ...right]).size;
  return Number((intersection / union).toFixed(4));
}

function findDuplicateCase(candidate, cases) {
  const sameUrl = cases.find((item) => candidate.sourceUrl && item.sourceUrl === candidate.sourceUrl);
  if (sameUrl) return { score: 1, case: sameUrl, reason: "same-source-url" };
  const scopedCases = cases.filter((item) => {
    const sameType = candidate.safetyType && item.safetyType === candidate.safetyType;
    const sameScene = candidate.campusScene && item.campusScene === candidate.campusScene;
    return sameType || sameScene;
  });
  const pool = scopedCases.length ? scopedCases : cases;
  let best = { score: 0, case: null, reason: "text-similarity" };
  for (const item of pool) {
    const score = similarityScore(candidate, item);
    if (score > best.score) best = { score, case: item, reason: "text-similarity" };
  }
  return best;
}

function slugifyCaseId(item) {
  const seed = [item.safetyType, item.campusScene, item.title, item.sourceUrl, Date.now(), Math.random()].filter(Boolean).join("-");
  const hash = require("crypto").createHash("sha1").update(seed).digest("hex").slice(0, 12);
  return `case-${Date.now().toString(36)}-${hash}`;
}

function inferSafetyType(text) {
  const value = String(text || "");
  if (/诈骗|反诈|刷单|中奖|银行卡|转账|冒充|钓鱼/.test(value)) return "反诈骗";
  if (/消防|火灾|宿舍用电|违规电器|逃生|通道/.test(value)) return "消防安全";
  if (/交通|电动车|骑行|充电|校门|车辆/.test(value)) return "交通安全";
  if (/治安|夜间|尾随|遗失|盗窃|陌生人/.test(value)) return "治安安全";
  if (/实验室|化学品|废液|仪器|试剂/.test(value)) return "实验室安全";
  if (/网络|密码|验证码|邮件|账号|信息安全/.test(value)) return "网络安全";
  return "";
}

function inferCampusScene(text) {
  const value = String(text || "");
  const scenes = ["兼职刷单", "冒充老师", "奖学金申报", "二手交易", "账号盗用借钱", "宿舍用电", "实验室操作", "逃生通道", "违规电器", "校园骑行", "电动车充电", "校门口通行", "夜间出行", "陌生人尾随", "物品遗失", "化学品使用", "仪器操作", "废液处理", "钓鱼链接", "账号密码", "验证码泄露"];
  return scenes.find((scene) => value.includes(scene)) || "待分类情景";
}

function stripTags(value) {
  return String(value || "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function articleTextFromHtml(html) {
  const blocks = [
    /<article\b[^>]*>([\s\S]*?)<\/article>/i,
    /<div\b[^>]*(?:id|class)=["'][^"']*(?:content|article|detail|news)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
    /<main\b[^>]*>([\s\S]*?)<\/main>/i
  ];
  for (const pattern of blocks) {
    const match = String(html || "").match(pattern);
    const text = decodeHtmlEntities(stripTags(match?.[1] || ""));
    if (text.length >= 40) return text;
  }
  return decodeHtmlEntities(stripTags(html));
}

function articleTitleFromHtml(html, fallback = "") {
  const ogMatch = String(html || "").match(/<meta\b[^>]*(?:property|name)=["'](?:og:title|title)["'][^>]*content=["']([^"']+)["'][^>]*>/i);
  const titleMatch = String(html || "").match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeHtmlEntities(stripTags(ogMatch?.[1] || titleMatch?.[1] || fallback));
  return title.replace(/[_\-|｜]\s*(?:南开大学|南开大学党委网信办|首页).*$/i, "").trim() || fallback;
}

function articleDateFromText(text, fallback) {
  const match = String(text || "").match(/20\d{2}[年\/-]\d{1,2}[月\/-]\d{1,2}日?/);
  if (!match) return fallback;
  const values = match[0].match(/\d+/g);
  if (!values || values.length < 3) return fallback;
  return `${values[0]}-${String(values[1]).padStart(2, "0")}-${String(values[2]).padStart(2, "0")}`;
}

function absoluteUrl(href, baseUrl) {
  try {
    return new URL(href, baseUrl).href;
  } catch (error) {
    return "";
  }
}

function isArticleDetailUrl(value, sourceUrl = "") {
  try {
    const url = new URL(value);
    const source = sourceUrl ? new URL(sourceUrl) : null;
    const pathName = decodeURIComponent(url.pathname || "/").replace(/\/+$/, "") || "/";
    if (source && url.hostname !== source.hostname) return false;
    if (!pathName || pathName === "/") return false;
    if (/\/(?:list|listm|index|default|more)(?:\.[a-z0-9]+)?$/i.test(pathName)) return false;
    if (/(?:^|\/)(?:list|index|channel|category)(?:\/|$)/i.test(pathName)) return false;
    return /(?:info|content|article|detail|show|news|page|xxgk|c\d+a\d+|\/20\d{2}\/\d{2,}|\.s?html?$)/i.test(pathName);
  } catch (error) {
    return false;
  }
}

function extractCandidateLinks(html, source) {
  const candidates = [];
  const seenUrls = new Set();
  const linkPattern = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = linkPattern.exec(html))) {
    const url = absoluteUrl(match[1], source.url);
    const title = stripTags(match[2]);
    const combined = `${title} ${url}`;
    const safetyType = inferSafetyType(combined);
    if (!url || !title || !safetyType || !isArticleDetailUrl(url, source.url) || seenUrls.has(url)) continue;
    seenUrls.add(url);
    candidates.push({
      sourceName: source.name,
      sourceUrl: url,
      sourceIndexUrl: source.url,
      sourceDate: new Date().toISOString().slice(0, 10),
      safetyType,
      campusScene: inferCampusScene(combined),
      title,
      subtitle: "官方来源自动采集",
      hook: `官方来源提到“${title}”，需由编辑员整理为校园安全情景。`,
      escalation: "待编辑员补充风险升级过程。",
      warningSigns: [],
      safeActions: []
    });
  }
  return candidates.slice(0, 12);
}

async function enrichCandidateFromArticle(candidate) {
  try {
    const response = await fetchWithTimeout(candidate.sourceUrl, 8000);
    if (!response.ok) throw new Error(`详情页返回 ${response.status}`);
    const html = await response.text();
    const articleText = articleTextFromHtml(html);
    const originalTitle = articleTitleFromHtml(html, candidate.title);
    return {
      ...candidate,
      title: originalTitle,
      sourceOriginalTitle: originalTitle,
      sourceExcerpt: articleText,
      sourceDate: articleDateFromText(articleText, candidate.sourceDate)
    };
  } catch (error) {
    return {
      ...candidate,
      sourceOriginalTitle: candidate.title,
      sourceExcerpt: "详情页正文暂未获取，请通过原文核验链接打开对应页面核对。",
      sourceFetchError: error.message
    };
  }
}

async function intakeCandidate(database, candidate) {
  const today = new Date().toISOString().slice(0, 10);
  const item = {
    id: candidate.id || slugifyCaseId(candidate),
    reviewStatus: "draft",
    sourceType: candidate.sourceType || "official",
    sourceAuthority: candidate.sourceAuthority || (/nankai\.edu\.cn/.test(candidate.sourceUrl || "") ? "nankai" : "public-authority"),
    sourceName: candidate.sourceName || "",
    sourceUrl: candidate.sourceUrl || "",
    sourceIndexUrl: candidate.sourceIndexUrl || "",
    sourceOriginalTitle: candidate.sourceOriginalTitle || candidate.title || "",
    sourceExcerpt: candidate.sourceExcerpt || "",
    sourceFetchError: candidate.sourceFetchError || "",
    sourceDate: candidate.sourceDate || today,
    collectedAt: today,
    safetyType: candidate.safetyType || "",
    campusScene: candidate.campusScene || "待分类情景",
    title: candidate.title || "待整理案例",
    subtitle: candidate.subtitle || "",
    sceneClass: candidate.sceneClass || "scene-task",
    desensitization: candidate.desensitization || "待完善：需由编辑员完成信息脱敏说明。",
    sanitizedSourceText: candidate.sanitizedSourceText || "",
    actor: candidate.actor || "同学",
    peer: candidate.peer || "同学",
    authority: candidate.authority || "学校相关部门",
    hook: candidate.hook || "",
    firstLure: candidate.firstLure || "",
    escalation: candidate.escalation || "",
    pressure: candidate.pressure || "",
    riskyChoice: candidate.riskyChoice || "",
    safeChoice: candidate.safeChoice || "",
    helperAction: candidate.helperAction || "",
    wrongHelp: candidate.wrongHelp || "",
    warningSigns: Array.isArray(candidate.warningSigns) ? candidate.warningSigns : [],
    safeActions: Array.isArray(candidate.safeActions) ? candidate.safeActions : []
  };
  const duplicate = findDuplicateCase(item, database.cases || []);
  item.duplicateCheck = {
    status: duplicate.score >= duplicateThreshold ? "duplicate" : "unique",
    score: duplicate.score,
    matchedCaseId: duplicate.case ? duplicate.case.id : "",
    reason: duplicate.reason || "text-similarity",
    checkedAt: today
  };
  const requiredReady = Boolean(item.sourceName && item.sourceUrl && item.title && item.hook && item.safetyType && item.campusScene);
  if (item.duplicateCheck.status === "duplicate") {
    if (duplicate.reason === "same-source-url" && duplicate.case) {
      const existing = duplicate.case;
      // Refresh traceability metadata without overwriting an editor's case narrative.
      existing.sourceIndexUrl = item.sourceIndexUrl || existing.sourceIndexUrl || "";
      existing.sourceOriginalTitle = item.sourceOriginalTitle || existing.sourceOriginalTitle || "";
      existing.sourceExcerpt = item.sourceExcerpt || existing.sourceExcerpt || "";
      existing.sourceFetchError = item.sourceFetchError || "";
      existing.sourceDate = item.sourceDate || existing.sourceDate;
      existing.updatedAt = new Date().toISOString();
    }
    return { status: "duplicate", case: item };
  }
  if (!requiredReady) return { status: "invalid", case: item };
  database.cases.push(item);
  return { status: "created", case: item };
}

async function fetchWithTimeout(url, ms = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function collectionState(lastRun = null) {
  const nextRunAt = nextChinaMidnightDate();
  return {
    lastRun,
    schedule: collectionScheduleText,
    timezone: "Asia/Shanghai",
    nextRunAt: nextRunAt.toISOString(),
    nextRunAtText: chinaDateTimeLabel(nextRunAt)
  };
}

function cn(values) {
  return values.map((code) => String.fromCharCode(code)).join("");
}

const notifyText = {
  editorTodoTitle: cn([12304,21335,24320,23433,20840,21355,22763,12305,24453,32534,36753,25552,37266]),
  reviewerTodoTitle: cn([12304,21335,24320,23433,20840,21355,22763,12305,24453,23457,26680,25552,37266]),
  editorTodoLabel: cn([24453,32534,36753]),
  reviewerTodoLabel: cn([24453,23457,26680]),
  itemUnit: cn([26465]),
  editorAction: cn([35831,32534,36753,21592,36827,20837,31995,32479,22788,29702,12290]),
  reviewerAction: cn([35831,23457,26680,21592,36827,20837,31995,32479,22788,29702,12290]),
  linkLabel: cn([38142,25509])
};

function feishuNotificationWebhookUrl(role) {
  if (role === "reviewer") return process.env.FEISHU_REVIEWER_WEBHOOK_URL || process.env.FEISHU_EDITOR_WEBHOOK_URL || "";
  return process.env.FEISHU_EDITOR_WEBHOOK_URL || "";
}

function feishuNotificationSecret(role) {
  if (role === "reviewer") return process.env.FEISHU_REVIEWER_WEBHOOK_SECRET || process.env.FEISHU_EDITOR_WEBHOOK_SECRET || process.env.FEISHU_WEBHOOK_SECRET || "";
  return process.env.FEISHU_EDITOR_WEBHOOK_SECRET || process.env.FEISHU_WEBHOOK_SECRET || "";
}

function feishuWebhookPayload(role, title, message) {
  const payload = { msg_type: "text", content: { text: title + "\n" + message } };
  const secret = feishuNotificationSecret(role);
  if (!secret) return payload;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  payload.timestamp = timestamp;
  payload.sign = crypto.createHmac("sha256", timestamp + "\n" + secret).digest("base64");
  return payload;
}

async function sendFeishuRoleNotification(targetRole, title, message) {
  const webhookUrl = feishuNotificationWebhookUrl(targetRole);
  if (!webhookUrl) return { webhookStatus: "not_configured", webhookResponse: "" };
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(feishuWebhookPayload(targetRole, title, message))
    });
    const text = await response.text();
    let feishuOk = response.ok;
    try {
      const data = JSON.parse(text);
      if (typeof data.code === "number" && data.code !== 0) feishuOk = false;
    } catch (error) {}
    return { webhookStatus: feishuOk ? "sent" : "failed", webhookResponse: text.slice(0, 500), sentAt: feishuOk ? chinaDateTimeLabel(new Date()) : "" };
  } catch (error) {
    return { webhookStatus: "failed", webhookResponse: error.message };
  }
}

async function createNotificationLog(targetRole, title, message, triggerType, relatedStateKey) {
  const dedupeKey = [targetRole, triggerType || "system", relatedStateKey || "", title].join("|");
  const now = Date.now();
  const lastSentAt = notificationDedupes.get(dedupeKey) || 0;
  if (now - lastSentAt < 10 * 60 * 1000) {
    return { targetRole, title, message, triggerType: triggerType || "system", relatedStateKey: relatedStateKey || "", status: "skipped_duplicate", webhookStatus: "skipped_duplicate", webhookResponse: "duplicate notification suppressed", createdAt: chinaDateTimeLabel(new Date()), sentAt: "" };
  }
  notificationDedupes.set(dedupeKey, now);
  const webhookResult = await sendFeishuRoleNotification(targetRole, title, message);
  const log = {
    targetRole,
    title,
    message,
    triggerType: triggerType || "system",
    relatedStateKey: relatedStateKey || "",
    status: "unread",
    webhookStatus: webhookResult.webhookStatus,
    webhookResponse: webhookResult.webhookResponse,
    createdAt: chinaDateTimeLabel(new Date()),
    sentAt: webhookResult.sentAt || ""
  };
  if (dbAdapter.mysqlEnabled()) dbAdapter.insertMysqlNotificationLog(log);
  return log;
}

function roleTodoCounts() {
  const database = readDatabase();
  const cases = database.cases || [];
  return {
    editor: cases.filter((item) => ["draft", "revision"].includes(normalizeStatus(item.reviewStatus))).length,
    reviewer: cases.filter((item) => normalizeStatus(item.reviewStatus) === "review").length
  };
}

function roleTodoUrl(targetRole) {
  return publicBaseUrl() + (targetRole === "reviewer" ? "/reviewer.html" : "/editor.html");
}

async function createRoleTodoNotification(targetRole, triggerType, relatedStateKey) {
  const counts = roleTodoCounts();
  const count = counts[targetRole] || 0;
  if (count <= 0) return null;
  const isReviewer = targetRole === "reviewer";
  const title = isReviewer ? notifyText.reviewerTodoTitle : notifyText.editorTodoTitle;
  const label = isReviewer ? notifyText.reviewerTodoLabel : notifyText.editorTodoLabel;
  const action = isReviewer ? notifyText.reviewerAction : notifyText.editorAction;
  const message = label + ": " + count + " " + notifyText.itemUnit + "\n" + action + "\n" + notifyText.linkLabel + ": " + roleTodoUrl(targetRole);
  return createNotificationLog(targetRole, title, message, triggerType, relatedStateKey);
}

async function createCollectionNotification(run) {
  const shouldNotify = (run.created || 0) > 0 || (run.errors || []).length > 0;
  if (!shouldNotify) return null;
  return createRoleTodoNotification("editor", run.trigger || "collection", "collection");
}

async function createWorkflowNotification(targetStatus, item) {
  if (targetStatus === "review") {
    return createRoleTodoNotification("reviewer", "submit_review", item.id);
  }
  if (targetStatus === "revision") {
    return createRoleTodoNotification("editor", "return_revision", item.id);
  }
  return null;
}

async function createDailyTodoNotifications() {
  const results = [];
  const counts = roleTodoCounts();
  if (counts.editor > 0) results.push(await createRoleTodoNotification("editor", "daily_todo", chinaDateKey()));
  if (counts.reviewer > 0) results.push(await createRoleTodoNotification("reviewer", "daily_todo", chinaDateKey()));
  return results;
}
async function runAutoCollection(trigger = "manual") {
  const database = readDatabase();
  const today = chinaDateKey();
  const started = new Date();
  const run = {
    date: today,
    trigger,
    startedAt: started.toISOString(),
    startedAtText: chinaDateTimeLabel(started),
    scanned: 0,
    created: 0,
    duplicate: 0,
    invalid: 0,
    sourceCount: 0,
    sources: [],
    errors: []
  };
  const sources = database.sourcePool || [];
  for (const source of sources) {
    const sourceRun = { name: source.name, url: source.url, scanned: 0, created: 0, duplicate: 0, invalid: 0, error: "" };
    try {
      const response = await fetchWithTimeout(source.url);
      const html = await response.text();
      const candidates = extractCandidateLinks(html, source);
      sourceRun.scanned = candidates.length;
      run.scanned += candidates.length;
      for (const rawCandidate of candidates) {
        const candidate = await enrichCandidateFromArticle(rawCandidate);
        const result = await intakeCandidate(database, candidate);
        if (result.status === "created") { run.created += 1; sourceRun.created += 1; }
        if (result.status === "duplicate") { run.duplicate += 1; sourceRun.duplicate += 1; }
        if (result.status === "invalid") { run.invalid += 1; sourceRun.invalid += 1; }
      }
    } catch (error) {
      sourceRun.error = error.message;
      run.errors.push({ source: source.name, url: source.url, message: error.message });
    }
    run.sources.push(sourceRun);
  }
  run.sourceCount = sources.length;
  const finished = new Date();
  run.finishedAt = finished.toISOString();
  run.finishedAtText = chinaDateTimeLabel(finished);
  database.updatedAt = today;
  database.collection = collectionState(run);
  persistDatabase(database);
  run.notification = await createCollectionNotification(run);
  return run;
}

async function runDailyCollectionIfNeeded(trigger = "startup") {
  const database = readDatabase();
  const today = chinaDateKey();
  if (database.collection?.lastRun?.date === today) {
    database.collection = collectionState(database.collection.lastRun);
    persistDatabase(database);
    return database.collection.lastRun;
  }
  return runAutoCollection(trigger);
}

function scheduleMidnightCollection() {
  const nextRunAt = nextChinaMidnightDate();
  const delay = Math.max(1000, nextRunAt.getTime() - Date.now());
  setTimeout(async () => {
    try {
      await runAutoCollection("scheduled-midnight");
    } catch (error) {
      console.error("自动采集失败", error);
    } finally {
      scheduleMidnightCollection();
    }
  }, delay);
  return nextRunAt;
}

function scheduleNineTodoNotifications() {
  const nextRunAt = nextChinaNineDate();
  const delay = Math.max(1000, nextRunAt.getTime() - Date.now());
  setTimeout(async () => {
    try {
      await createDailyTodoNotifications();
    } catch (error) {
      console.error("每日待办提醒失败", error);
    } finally {
      scheduleNineTodoNotifications();
    }
  }, delay);
  return nextRunAt;
}
function normalizeStatus(status) {
  return { pending: "review", returned: "revision" }[status] || status || "draft";
}

function recordCaseWorkflowAction(item, action, session) {
  const at = new Date().toISOString();
  const actorName = String(session?.name || session?.username || "后台工作人员").trim();
  const actorId = String(session?.feishuUserId || session?.username || "").trim();
  const fieldPrefix = { submit: "submitted", return: "returned", discard: "discarded", restore: "restored", approve: "approved" }[action];
  if (fieldPrefix) {
    item[`${fieldPrefix}ByName`] = actorName;
    item[`${fieldPrefix}ById`] = actorId;
    item[`${fieldPrefix}At`] = at;
  }
  if (!Array.isArray(item.workflowHistory)) item.workflowHistory = [];
  item.workflowHistory.push({ action, actorName, actorId, at });
}

function caseSubmissionFailures(item) {
  const isCleanDesensitization = Boolean(item.desensitization && !/(待审核|待完善|需由编辑员|真实姓名|手机号|身份证|银行卡号|学号\d+)/.test(item.desensitization));
  const isUsefulList = (items) => Array.isArray(items) && items.length >= 3 && !items.some((value) => /需进一步|需完成|补充|待完善/.test(String(value || "")));
  const isSubstantiveNarrative = (value) => {
    const text = String(value || "").trim();
    return Boolean(text) && !/(待补充|待完善|官方来源提到|需由编辑员|暂无)/.test(text);
  };
  const sanitizedText = String(item.sanitizedSourceText || "").trim();
  const containsObviousSensitiveData = /(?:1[3-9]\d{9}|\b\d{17}[\dXx]\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i.test(sanitizedText);
  const failures = [];
  if (!/^https:\/\//.test(item.sourceUrl || "")) failures.push("需要填写原文详情页的 https 来源链接");
  else if (!isArticleDetailUrl(item.sourceUrl)) failures.push("来源链接不能是官网首页或栏目页，请补充对应原文详情页");
  if (!isCleanDesensitization) failures.push("需要填写明确的脱敏说明");
  if (!sanitizedText) failures.push("请填写脱敏后案例材料，作为情景改写依据");
  if (containsObviousSensitiveData) failures.push("脱敏后案例材料仍含手机号、身份证号或邮箱，请删除或泛化处理");
  if (!item.safetyType || !item.campusScene || item.campusScene === "待分类情景") failures.push("需要选择安全类型和具体校园情景");
  if (!isSubstantiveNarrative(item.hook)) failures.push("情景开端需写清人物、校园场景和首个风险信号");
  if (!isSubstantiveNarrative(item.escalation)) failures.push("风险升级需写清继续操作后的具体后果");
  if (!isUsefulList(item.warningSigns)) failures.push("风险信号至少 3 条，且不能是模板句");
  if (!isUsefulList(item.safeActions)) failures.push("安全动作至少 3 条，且需要可执行");
  return failures;
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    return fallback;
  }
}

function readQuizBank() {
  const quizBank = readJson(quizBankPath, { questions: [] });
  return Array.isArray(quizBank.questions) ? quizBank.questions.filter((item) =>
    item && item.id && item.category && item.question && Array.isArray(item.options) && [2, 4].includes(item.options.length) &&
    (Array.isArray(item.answer) ? item.answer.length > 0 && item.answer.every((answer) => Number.isInteger(answer) && answer >= 0 && answer < item.options.length) : Number.isInteger(item.answer) && item.answer >= 0 && item.answer < item.options.length) && item.explain
  ) : [];
}

function readQuizBankDocument() {
  const quizBank = readJson(quizBankPath, { version: "", questions: [] });
  return {
    version: String(quizBank.version || "").trim() || new Date().toISOString().slice(0, 10),
    questions: readQuizBank()
  };
}

function normalizeUploadedQuizBank(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || !Array.isArray(payload.questions)) {
    throw new Error("题库文件必须是包含 questions 数组的 JSON 对象");
  }
  if (!payload.questions.length) throw new Error("题库至少需要包含 1 道题");
  if (payload.questions.length > 5000) throw new Error("单次上传最多支持 5000 道题");
  const ids = new Set();
  const questions = payload.questions.map((raw, index) => {
    const number = index + 1;
    const item = raw && typeof raw === "object" ? raw : {};
    const id = String(item.id || "").trim();
    const category = String(item.category || "").trim();
    const question = String(item.question || "").trim();
    const explain = String(item.explain || "").trim();
    const options = Array.isArray(item.options) ? item.options.map((value) => String(value || "").trim()) : [];
    const answer = Array.isArray(item.answer) ? item.answer.map(Number) : Number(item.answer);
    if (!id) throw new Error(`第 ${number} 题缺少 id`);
    if (ids.has(id)) throw new Error(`题目 id 重复：${id}`);
    if (!category) throw new Error(`第 ${number} 题缺少 category`);
    if (!question) throw new Error(`第 ${number} 题缺少 question`);
    if (![2, 4].includes(options.length) || options.some((value) => !value)) throw new Error(`第 ${number} 题需要 2 或 4 个非空选项`);
    const answers = Array.isArray(answer) ? answer : [answer];
    if (!answers.length || answers.some((value) => !Number.isInteger(value) || value < 0 || value >= options.length)) throw new Error(`第 ${number} 题答案无效`);
    if (!explain) throw new Error(`第 ${number} 题缺少 explain`);
    ids.add(id);
    return {
      id,
      category,
      scene: String(item.scene || "未分类场景").trim(),
      difficulty: String(item.difficulty || "基础").trim(),
      sourceType: String(item.sourceType || "管理员上传").trim(),
      question,
      options,
      answer,
      type: Array.isArray(answer) ? "multiple" : options.length === 2 ? "boolean" : "single",
      explain,
      reviewStatus: "approved"
    };
  });
  return {
    version: String(payload.version || "").trim() || new Date().toISOString().slice(0, 10),
    questions
  };
}

function decodeXmlText(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'");
}

function extractDocxText(buffer) {
  let end = -1;
  for (let index = buffer.length - 22; index >= Math.max(0, buffer.length - 65557); index -= 1) {
    if (buffer.readUInt32LE(index) === 0x06054b50) { end = index; break; }
  }
  if (end < 0) throw new Error("无法识别 Word 文档格式，请上传 .docx 文件");
  const directoryOffset = buffer.readUInt32LE(end + 16);
  const entries = buffer.readUInt16LE(end + 10);
  let cursor = directoryOffset;
  for (let index = 0; index < entries; index += 1) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Word 文档目录损坏");
    const compression = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.slice(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    if (name === "word/document.xml") {
      if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("Word 文档内容损坏");
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const source = buffer.slice(start, start + compressedSize);
      const xml = compression === 0 ? source.toString("utf8") : compression === 8 ? zlib.inflateRawSync(source).toString("utf8") : "";
      if (!xml) throw new Error("该 Word 文档使用了不支持的压缩方式");
      return decodeXmlText(xml.replace(/<w:tab[^>]*\/>/g, "\t").replace(/<w:br[^>]*\/>/g, "\n").replace(/<w:p[^>]*>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g, (_, text) => text).replace(/<[^>]+>/g, ""));
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error("Word 文档中未找到正文内容");
}

function inferQuizCategory(text) {
  const value = String(text || "");
  if (/政治安全|国家安全|境外势力|保密/.test(value)) return "政治安全";
  if (/诈骗|刷单|转账|验证码|冒充|退款|贷款/.test(value)) return "反诈骗";
  if (/网络|密码|钓鱼|链接|账号|WiFi|数据泄露/.test(value)) return "网络安全";
  if (/消防|火灾|灭火|疏散|充电|电器|燃气/.test(value)) return "消防安全";
  if (/交通|电动车|骑行|车辆|斑马线/.test(value)) return "交通安全";
  if (/实验室|化学品|试剂|仪器|废液/.test(value)) return "实验室安全";
  if (/治安|夜间|尾随|财物|失物|陌生人/.test(value)) return "治安安全";
  return "综合安全";
}

function parseQuizText(sourceText, fileName) {
  // Expand compact Markdown questions before using the line-based parser.
  sourceText = String(sourceText || "").replace(/\*\*/g, "").split(/\r?\n/).map((line) => {
    const compact = line.match(/^\s*(SG\d+-\d+)｜([^｜]+)｜([^｜]+)｜([^｜\s]+)\s+(.+)$/);
    if (!compact) return line;
    const [, , category, , , content] = compact;
    return category + "\n问题：" + content
      .replace(/\s+([A-D])[.．、]\s*/g, "\n$1. ")
      .replace(/(?:正确答案|答案)\s*[:：]\s*([A-D])[。.]?\s*/g, "\n答案：$1\n")
      .replace(/(?:解析|解释)\s*[:：]\s*/g, "\n解析：");
  }).join("\n");
  const lines = String(sourceText || "").replace(/\\([.．_])/g, "$1").replace(/\r/g, "").split("\n").map((line) => line.replace(/[*`]/g, "").replace(/^\s*[-+]\s+/, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const blocks = [];
  let currentCategory = "综合安全";
  let current = null;
  let metadata = {};
  const finish = () => { if (current) blocks.push(current); current = null; };
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (/^#{1,6}\s*(?:参考|资料|来源|依据|入库备注)/.test(line)) { finish(); break; }
    if (/^#{1,6}\s*(?:[一二三四五六七八九十]+[、.．]\s*)?(?:系统接入建议|正式发布前审核重点)/.test(line)) { finish(); break; }
    if (/^#{1,6}\s*\d+[.．、]/.test(line)) {
      let hasQuestionField = false;
      for (let next = lineIndex + 1; next < lines.length && !/^#{1,6}\s/.test(lines[next]); next++) {
        if (/^问题\s*[:：]/.test(lines[next])) { hasQuestionField = true; break; }
      }
      if (hasQuestionField) { finish(); metadata = {}; continue; }
    }
    const field = line.match(/^(题目ID|类别|题目类型|细分场景|难度|来源口径)\s*[:：]\s*(.+)$/);
    if (field) { metadata[field[1]] = field[2]; continue; }
    const heading = line.replace(/^#{1,6}\s*/, "").replace(/^[一二三四五六七八九十]+[、.．]\s*/, "");
    if (/^(政治安全|反诈骗|网络安全|消防安全|交通安全|治安安全|实验室安全|综合安全)(?:题库|知识|部分|模块)?$/.test(heading)) { currentCategory = heading.replace(/(?:题库|知识|部分|模块)$/, ""); continue; }
    const start = line.match(/^(?:#{1,6}\s*)?(?:第?\s*\d+\s*[、.．]|Q(?:uestion)?\s*\d*\s*[:：]|问题\s*[:：])\s*(.+)$/i);
    if (start) { finish(); current = { category: metadata['类别'] || metadata['题目类型'] || currentCategory, question: start[1], metadata, lines: [] }; metadata = {}; continue; }
    if (!current && /[？?]$/.test(line)) { current = { category: currentCategory, question: line, lines: [] }; continue; }
    if (current) current.lines.push(line);
  }
  finish();
  if (!blocks.length) throw new Error("未识别到题目。每道题请以“1. 题干”或“问题：题干”开头");
  const questions = blocks.map((block, index) => {
    const options = ["", "", "", ""];
    let answer = -1;
    const explain = [];
    let explanationMode = false;
    let lastOption = -1;
    for (const line of block.lines) {
      const option = line.match(/^([A-D])[.、．:：]\s*(.+)$/i);
      const answerMatch = line.match(/^(?:正确答案|答案)\s*[:：]?\s*([A-D]+)(?:\s|[。.]|$)(.*)$/i);
      const explainMatch = line.match(/^(?:解释|解析|答案解析|原因)\s*[:：]\s*(.*)$/i);
      if (option && !explanationMode) { lastOption = option[1].toUpperCase().charCodeAt(0) - 65; options[lastOption] = option[2].trim(); continue; }
      if (answerMatch) { const values = [...answerMatch[1].toUpperCase()].map((letter) => letter.charCodeAt(0) - 65); answer = values.length > 1 ? values : values[0]; if (answerMatch[2]) { explanationMode = true; explain.push(answerMatch[2]); } continue; }
      if (explainMatch) { explanationMode = true; if (explainMatch[1]) explain.push(explainMatch[1]); continue; }
      if (explanationMode) explain.push(line);
      else if (options.every((option) => !option)) block.question += line;
      else if (lastOption >= 0) options[lastOption] += line;
    }
    const number = index + 1;
    const validOptions = options[0] && options[1] && ((!options[2] && !options[3]) || (options[2] && options[3]));
    if (!block.question || !validOptions || (!Array.isArray(answer) && answer < 0) || !explain.join(" ").trim()) {
      throw new Error(`第 ${number} 题格式不完整：每题需要题干、完整选项（判断题2项，选择题4项）、正确答案和解释`);
    }
    const category = block.category === "综合安全" ? inferQuizCategory(block.question + " " + explain.join(" ")) : block.category;
    const finalOptions = options.filter(Boolean);
    const type = Array.isArray(answer) ? "multiple" : finalOptions.length === 2 ? "boolean" : "single";
    if ((Array.isArray(answer) ? answer : [answer]).some((value) => value >= finalOptions.length)) throw new Error(`第 ${number} 题答案超出选项范围`);
    return { id: block.metadata?.['题目ID'] || `UPLOAD-${Date.now()}-${String(number).padStart(4, "0")}`, category, scene: block.metadata?.['细分场景'] || "综合知识", difficulty: block.metadata?.['难度'] || "基础", sourceType: block.metadata?.['来源口径'] || `管理员上传：${fileName}`, question: block.question, options: finalOptions, answer, type, explain: explain.join(" ").trim(), reviewStatus: "approved" };
  });
  return { version: new Date().toISOString().slice(0, 10), questions };
}

function quizDocumentFromUpload(fileName, mimeType, buffer) {
  const extension = path.extname(fileName || "").toLowerCase();
  if (extension === ".docx" || /wordprocessingml/.test(mimeType || "")) return parseQuizText(extractDocxText(buffer), fileName);
  if (extension === ".md" || extension === ".markdown" || extension === ".txt" || /text\//.test(mimeType || "")) return parseQuizText(buffer.toString("utf8"), fileName);
  throw new Error("仅支持 Word .docx 或 Markdown .md 文件");
}

function quizBankSummary(document) {
  const categories = {};
  for (const item of document.questions) categories[item.category] = (categories[item.category] || 0) + 1;
  let updatedAt = "";
  try { updatedAt = fs.statSync(quizBankPath).mtime.toISOString(); } catch (error) { /* file may not exist yet */ }
  return { version: document.version, questionCount: document.questions.length, categories, updatedAt };
}

function archiveQuizBankUpload(upload, session, questionCount) {
  if (!dbAdapter.mysqlEnabled()) return null;
  const extension = path.extname(upload.fileName || "").toLowerCase();
  const id = "quiz-version-" + crypto.randomBytes(10).toString("hex");
  const storedFileName = id + extension;
  fs.mkdirSync(quizUploadDir, { recursive: true });
  fs.writeFileSync(path.join(quizUploadDir, storedFileName), upload.buffer);
  dbAdapter.insertMysqlQuizBankVersion({
    id,
    uploadedById: session.feishuUserId,
    uploadedByName: session.name || "管理员",
    originalFileName: path.basename(upload.fileName || "题库文件"),
    storedFileName,
    questionCount
  });
  return id;
}

function mergeQuizBank(existing, incoming) {
  const questions = [...existing.questions];
  const key = (item) => String(item.question || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const seen = new Set(questions.map(key));
  const ids = new Set(questions.map((item) => item.id));
  let addedCount = 0;
  for (const question of incoming.questions) {
    if (seen.has(key(question))) continue;
    const item = { ...question };
    if (ids.has(item.id)) item.id = 'UPLOAD-' + crypto.randomBytes(12).toString('hex');
    questions.push(item);
    seen.add(key(item));
    ids.add(item.id);
    addedCount++;
  }
  return { document: { ...existing, version: incoming.version, questions }, addedCount, skippedCount: incoming.questions.length - addedCount };
}

function quizTextSimilarity(left, right) {
  const pairs = (text) => {
    const value = String(text).normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
    return new Set(Array.from({ length: Math.max(0, value.length - 1) }, (_, index) => value.slice(index, index + 2)));
  };
  const a = pairs(left), b = pairs(right);
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const pair of a) if (b.has(pair)) overlap++;
  return 2 * overlap / (a.size + b.size);
}

function checkRepeatedQuizUpload(existing, incoming) {
  let matches = 0;
  for (const question of incoming.questions) {
    if (existing.questions.some((old) => old.category === question.category && quizTextSimilarity(old.question, question.question) >= 0.72)) matches++;
  }
  // Block highly overlapping batches for review; do not silently discard reworded questions.
  if (incoming.questions.length >= 5 && matches / incoming.questions.length >= 0.5) {
    const error = new Error(`上传文件中 ${matches}/${incoming.questions.length} 道题与现有题库相同或高度相似，已停止导入，题库未改变。请核对后仅上传新增题目。`);
    error.statusCode = 409;
    throw error;
  }
}

function persistQuizBank(document) {
  const backupDir = path.join(path.dirname(quizBankPath), "quiz-backups");
  if (fs.existsSync(quizBankPath)) {
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.copyFileSync(quizBankPath, path.join(backupDir, `quiz-questions-${stamp}.json`));
  }
  if (dbAdapter.mysqlEnabled()) dbAdapter.replaceMysqlQuizQuestions(document.questions);
  const tempPath = quizBankPath + ".uploading";
  writeJson(tempPath, document);
  fs.renameSync(tempPath, quizBankPath);
}

function profileMatchesTask(profile, task) {
  if (!task || profile.status !== "active") return false;
  const scopes = String(task.targetScope || "").split("、").map((value) => value.replace(/\s/g, "")).filter(Boolean);
  if (!scopes.length) return true;
  if (!profile.studyStage || !profile.grade) return false;
  return scopes.includes(`${profile.studyStage}${profile.grade}级`.replace(/\s/g, ""));
}

function countActiveStudentsForTaskScope(targetScope) {
  const task = { targetScope: String(targetScope || "").trim() };
  return dbAdapter.readMysqlStudentProfiles().filter((profile) => profileMatchesTask(profile, task)).length;
}

function validateExpectedStudentCount(expectedCountValue, targetScope) {
  const expectedCount = Number(expectedCountValue);
  const eligibleCount = countActiveStudentsForTaskScope(targetScope);
  const fail = (message) => { const error = new Error(message); error.statusCode = 422; throw error; };
  if (!Number.isInteger(expectedCount) || expectedCount < 1) fail("应完成人数须为大于 0 的整数。");
  if (eligibleCount < 1) fail("所选培养层级和年级当前没有在籍学生，无法发布学习任务。请先在学生管理中导入或启用学生档案。");
  if (expectedCount > eligibleCount) fail(`应完成人数不能超过所选范围内的在籍学生总数 ${eligibleCount} 人。`);
  return { expectedCount, eligibleCount };
}

function buildQuizReport(task = null) {
  const taskId = task?.id || "";
  const questions = dbAdapter.readMysqlQuizQuestions();
  const questionById = new Map(questions.map((item) => [item.id, item]));
  const attempts = dbAdapter.readMysqlQuizAttempts(taskId);
  const answers = dbAdapter.readMysqlQuizAttemptAnswers(taskId);
  const participants = new Set(attempts.map((item) => item.studentFeishuUserId));
  const totalScore = attempts.reduce((sum, item) => sum + item.score, 0);
  const categoryStats = {};
  const wrongQuestions = {};
  for (const answer of answers) {
    const category = answer.category || "未分类";
    if (!categoryStats[category]) categoryStats[category] = { category, total: 0, correct: 0 };
    categoryStats[category].total += 1;
    if (answer.isCorrect) categoryStats[category].correct += 1;
    if (!wrongQuestions[answer.questionId]) wrongQuestions[answer.questionId] = { questionId: answer.questionId, question: questionById.get(answer.questionId)?.question || answer.questionId, category, wrongCount: 0, answerCount: 0 };
    wrongQuestions[answer.questionId].answerCount += 1;
    if (!answer.isCorrect) wrongQuestions[answer.questionId].wrongCount += 1;
  }
  const eligibleStudents = task ? dbAdapter.readMysqlStudentProfiles().filter((profile) => profileMatchesTask(profile, task)) : [];
  const attemptsByStudent = new Map();
  for (const attempt of attempts) { if (!attemptsByStudent.has(attempt.studentFeishuUserId)) attemptsByStudent.set(attempt.studentFeishuUserId, []); attemptsByStudent.get(attempt.studentFeishuUserId).push(attempt); }
  const studentRows = eligibleStudents.map((profile) => { const studentAttempts = attemptsByStudent.get(profile.feishuUserId) || []; const latest = studentAttempts[0] || null; const bestScore = studentAttempts.length ? Math.max(...studentAttempts.map((item) => item.score)) : null; const completed = Boolean(latest); const passed = completed && bestScore >= Number(task.passScore || 0); return { feishuUserId: profile.feishuUserId, college: profile.college || "未填写", major: profile.major || "未填写", grade: profile.grade || "未填写", studentNumber: profile.studentNumber || "未填写", name: profile.name || latest?.studentName || "未填写", completed, passed, bestScore, latestScore: latest?.score ?? null, completedAt: latest?.completedAt || "" }; });
  const completedCount = studentRows.filter((item) => item.completed).length;
  const passedCount = studentRows.filter((item) => item.passed).length;
  return {
    attempts: attempts.length,
    participants: participants.size,
    eligibleCount: eligibleStudents.length,
    completedCount,
    passedCount,
    completionRate: eligibleStudents.length ? Math.round(completedCount * 100 / eligibleStudents.length) : 0,
    passRate: eligibleStudents.length ? Math.round(passedCount * 100 / eligibleStudents.length) : 0,
    studentRows,
    averageScore: attempts.length ? Math.round(totalScore / attempts.length) : 0,
    categoryStats: Object.values(categoryStats).map((item) => ({ ...item, accuracy: item.total ? Math.round(item.correct * 100 / item.total) : 0 })).sort((a, b) => a.accuracy - b.accuracy),
    wrongQuestions: Object.values(wrongQuestions).filter((item) => item.wrongCount > 0).map((item) => ({ ...item, wrongRate: item.answerCount ? Math.round(item.wrongCount * 100 / item.answerCount) : 0 })).sort((a, b) => b.wrongRate - a.wrongRate || b.wrongCount - a.wrongCount),
    recentAttempts: attempts.slice(0, 30)
  };
}

function validatedQuizTaskInput(body) {
  const categories = Array.isArray(body.categories) ? body.categories.map((item) => String(item).trim()).filter(Boolean) : [];
  const title = String(body.title || "").trim();
  const targetScopes = Array.isArray(body.targetScopes) ? body.targetScopes.map((item) => String(item).trim()).filter(Boolean) : [];
  const targetScope = targetScopes.length ? targetScopes.join("、") : String(body.targetScope || "").trim();
  const questionCount = Number(body.questionCount), passScore = Number(body.passScore);
  const startsAt = body.startsAt ? String(body.startsAt).replace("T", " ") : "", endsAt = body.endsAt ? String(body.endsAt).replace("T", " ") : "";
  const fail = (message) => { const error = new Error(message); error.statusCode = 422; throw error; };
  if (!title || !targetScope || !categories.length) fail("任务名称、适用范围和安全类别不能为空");
  if (!Number.isInteger(questionCount) || questionCount < 5 || questionCount > 30) fail("题目数量须为 5 至 30 题之间的整数。");
  if (!Number.isInteger(passScore) || passScore < 0 || passScore > 100) fail("合格分数须为 0 至 100 之间的整数。");
  const timeValue = (value) => value ? Date.parse(value.replace(" ", "T") + "+08:00") : null; const startTime = timeValue(startsAt), endTime = timeValue(endsAt);
  if ((startsAt && !Number.isFinite(startTime)) || (endsAt && !Number.isFinite(endTime))) fail("开始时间或截止时间格式不正确。");
  if (startTime !== null && endTime !== null && startTime >= endTime) fail("截止时间必须晚于开始时间。");
  const availableCount = dbAdapter.readMysqlQuizQuestions().filter((item) => categories.includes(item.category)).length;
  if (availableCount < questionCount) fail(`所选学习主题当前仅有 ${availableCount} 道可用题目，少于任务要求的 ${questionCount} 道。`);
  const { expectedCount } = validateExpectedStudentCount(body.expectedCount, targetScope);
  return { title, targetScope, expectedCount, categories, questionCount, passScore, startsAt, endsAt };
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function seedDatabaseFromJson() {
  const existing = readJson(dbPath, null);
  if (existing && Array.isArray(existing.cases)) return existing;
  const seed = readJson(seedPath, { sourcePool: [], cases: [] });
  const ids = new Set((seed.cases || []).map((item) => item.id));
  const cases = [
    ...(seed.cases || []).map((item) => ({ ...item, reviewStatus: normalizeStatus(item.reviewStatus) })),
    ...sampleDraftCases.filter((item) => !ids.has(item.id))
  ];
  return {
    schemaVersion: "2026-07-campus-safety-db-v1",
    updatedAt: new Date().toISOString().slice(0, 10),
    sourcePool: seed.sourcePool || [],
    cases
  };
}

function ensureDatabase() {
  const seed = seedDatabaseFromJson();
  if (dbAdapter.mysqlEnabled()) {
    dbAdapter.ensureMysqlSeed(seed);
    dbAdapter.ensureMysqlQuizQuestions(readQuizBank());
    return;
  }
  if (!fs.existsSync(dbPath)) writeJson(dbPath, seed);
  ensureJsonAdminAccounts();
}

function ensureJsonAdminAccounts() {
  if (fs.existsSync(adminAccountsPath)) return;
  const username = process.env.ADMIN_USERNAME || "admin";
  const password = process.env.ADMIN_PASSWORD || "admin123456";
  const name = process.env.ADMIN_NAME || "系统管理员";
  writeJson(adminAccountsPath, {
    updatedAt: new Date().toISOString(),
    accounts: [{
      id: "admin-local-001",
      username,
      passwordHash: dbAdapter.hashPassword(password),
      name,
      role: "admin",
      status: "active",
      lastLoginAt: ""
    }]
  });
}

function readJsonAdminAccount(username) {
  ensureJsonAdminAccounts();
  const document = readJson(adminAccountsPath, { accounts: [] });
  return (document.accounts || []).find((account) => account.username === username) || null;
}

function markJsonAdminAccountLogin(username) {
  const document = readJson(adminAccountsPath, { accounts: [] });
  const account = (document.accounts || []).find((item) => item.username === username);
  if (!account) return null;
  account.lastLoginAt = new Date().toISOString().slice(0, 19).replace("T", " ");
  document.updatedAt = new Date().toISOString();
  writeJson(adminAccountsPath, document);
  return account;
}

function findAdminAccountByUsername(username) {
  ensureDatabase();
  if (dbAdapter.mysqlEnabled()) return dbAdapter.findMysqlAdminAccountByUsername(username);
  return readJsonAdminAccount(username);
}

function markAdminAccountLogin(username) {
  if (dbAdapter.mysqlEnabled()) return dbAdapter.markMysqlAdminAccountLogin(username);
  return markJsonAdminAccountLogin(username);
}

function normalizeDatabase(database) {
  const generatedWarningPlaceholders = new Set(["官方来源提示风险", "需进一步提炼风险信号", "需完成信息脱敏"]);
  const generatedActionPlaceholders = new Set(["查看官方来源", "完成信息脱敏", "补充处置建议"]);
  database.cases = (database.cases || []).map((item) => ({
    ...item,
    reviewStatus: normalizeStatus(item.reviewStatus),
    warningSigns: (Array.isArray(item.warningSigns) ? item.warningSigns : []).filter((value) => !generatedWarningPlaceholders.has(String(value).trim())),
    safeActions: (Array.isArray(item.safeActions) ? item.safeActions : []).filter((value) => !generatedActionPlaceholders.has(String(value).trim()))
  }));
  database.sourcePool = database.sourcePool || [];
  return database;
}

function readDatabase() {
  ensureDatabase();
  if (dbAdapter.mysqlEnabled()) return normalizeDatabase(dbAdapter.readMysqlDatabase(seedDatabaseFromJson()));
  return normalizeDatabase(readJson(dbPath, { sourcePool: [], cases: [] }));
}

function persistDatabase(database) {
  if (dbAdapter.mysqlEnabled()) dbAdapter.writeMysqlDatabase(database);
  else writeJson(dbPath, database);
}

function sendJson(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(data));
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let tooLarge = false;
    request.on("data", (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (body.length > 5 * 1024 * 1024) {
        tooLarge = true;
        const error = new Error("上传文件不能超过 5 MB");
        error.statusCode = 413;
        reject(error);
      }
    });
    request.on("end", () => {
      if (tooLarge) return;
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (parseError) {
        const error = new Error("请求内容不是有效的 JSON");
        error.statusCode = 400;
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function readRawRequestBody(request, maxSize = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxSize) {
        const error = new Error("上传文件不能超过 12 MB");
        error.statusCode = 413;
        reject(error);
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", reject);
  });
}

function parseMultipartUpload(buffer, contentType) {
  const match = String(contentType || "").match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!match) throw new Error("上传请求缺少文件边界");
  const boundary = Buffer.from("--" + (match[1] || match[2]));
  let offset = 0;
  while (offset < buffer.length) {
    const start = buffer.indexOf(boundary, offset);
    if (start < 0) break;
    const headerStart = start + boundary.length + 2;
    const headerEnd = buffer.indexOf(Buffer.from("\r\n\r\n"), headerStart);
    if (headerEnd < 0) break;
    const headers = buffer.slice(headerStart, headerEnd).toString("utf8");
    const next = buffer.indexOf(boundary, headerEnd + 4);
    if (next < 0) break;
    const contentEnd = next >= 2 ? next - 2 : next;
    const disposition = (headers.match(/content-disposition:\s*form-data;([^\r\n]*)/i) || [])[1] || "";
    const fieldName = (disposition.match(/(?:^|;)\s*name="([^"]*)"/i) || [])[1];
    const fileName = (disposition.match(/(?:^|;)\s*filename="([^"]*)"/i) || [])[1];
    if (fieldName === "file" && fileName) {
      const type = (headers.match(/content-type:\s*([^\r\n]+)/i) || [])[1] || "";
      return { fileName: path.basename(fileName), mimeType: type.trim(), buffer: buffer.slice(headerEnd + 4, contentEnd) };
    }
    offset = next + boundary.length;
  }
  throw new Error("未找到要上传的文件");
}

function parseCsvRows(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  const source = String(text || "").replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted && char === '"' && source[index + 1] === '"') { cell += '"'; index++; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (!quoted && char === ',') { row.push(cell.trim()); cell = ""; continue; }
    if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && source[index + 1] === '\n') index++;
      row.push(cell.trim()); cell = "";
      if (row.some(Boolean)) rows.push(row); row = []; continue;
    }
    cell += char;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}

function studentProfilesFromRows(rows) {
  if (rows.length < 2) throw new Error("文件中没有学生数据");
  const aliases = { grade: ["年级"], college: ["学院"], major: ["专业"], studentNumber: ["学号"], name: ["姓名"], feishuUserId: ["飞书号", "飞书用户ID", "飞书用户 ID"], studyStage: ["培养层次", "学生类型", "学历层次"] };
  const headers = rows[0].map((value) => value.replace(/\s/g, ""));
  const index = {}; for (const [key, names] of Object.entries(aliases)) index[key] = headers.findIndex((header) => names.map((name) => name.replace(/\s/g, "")).includes(header));
  const requiredKeys = ["studyStage", "grade", "college", "major", "studentNumber", "name", "feishuUserId"];
  for (const key of requiredKeys) if (index[key] < 0) throw new Error(`文件缺少“${aliases[key][0]}”列，整份文件未导入`);
  const profiles = []; const errors = []; const studentNumbers = new Set(); const feishuIds = new Set();
  rows.slice(1).forEach((columns, rowIndex) => {
    const value = (key) => String(columns[index[key]] || "").trim();
    const profile = { grade: value("grade").replace(/级$/, ""), college: value("college"), major: value("major"), studentNumber: value("studentNumber"), name: value("name"), feishuUserId: value("feishuUserId"), studyStage: value("studyStage"), status: "active" };
    const missing = requiredKeys.filter((key) => !value(key)).map((key) => aliases[key][0]);
    if (missing.length) errors.push(`第 ${rowIndex + 2} 行缺少：${missing.join("、")}`);
    if (profile.grade && !/^20\d{2}$/.test(profile.grade)) errors.push(`第 ${rowIndex + 2} 行年级须为四位年份，例如 2026`);
    if (profile.studyStage && !["本科生", "研究生"].includes(profile.studyStage)) errors.push(`第 ${rowIndex + 2} 行培养层次须填写本科生或研究生`);
    if (profile.studentNumber && studentNumbers.has(profile.studentNumber)) errors.push(`第 ${rowIndex + 2} 行学号与文件内其他学生重复`);
    if (profile.feishuUserId && feishuIds.has(profile.feishuUserId)) errors.push(`第 ${rowIndex + 2} 行飞书号与文件内其他学生重复`);
    studentNumbers.add(profile.studentNumber); feishuIds.add(profile.feishuUserId); profiles.push(profile);
  });
  if (!profiles.length) throw new Error("文件中没有学生数据");
  if (errors.length) throw new Error(`校验失败，整份文件未导入：${errors.slice(0, 8).join("；")}${errors.length > 8 ? `；另有 ${errors.length - 8} 项错误` : ""}`);
  return profiles;
}

function studentProfilesFromCsv(buffer) { return studentProfilesFromRows(parseCsvRows(buffer.toString("utf8"))); }

async function studentProfilesFromExcel(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("Excel 文件中没有工作表");
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => rows.push(row.values.slice(1).map((value) => String(value?.text || value || "").trim())));
  return studentProfilesFromRows(rows);
}

function eligibleQuizTasks(session, profile) {
  if (!dbAdapter.mysqlEnabled() || !session.feishuUserId) return [];
  if (profile === undefined) profile = dbAdapter.findMysqlStudentProfileByFeishuId(session.feishuUserId);
  if (!profile || profile.status !== 'active' || !profile.grade || !profile.studyStage) return [];
  const now = Date.now();
  const taskTime = (value) => {
    if (!value) return null;
    const normalized = String(value).trim().replace(" ", "T");
    const withSeconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized) ? normalized + ":00" : normalized;
    const timestamp = Date.parse(withSeconds + (/[zZ]|[+-]\d{2}:?\d{2}$/.test(withSeconds) ? "" : "+08:00"));
    return Number.isFinite(timestamp) ? timestamp : null;
  };
  const taskPriority = (task) => {
    if (task.categories.includes('消防安全')) return 0;
    if (task.categories.includes('网络安全')) return 1;
    if (task.categories.includes('反诈骗')) return 2;
    return 3;
  };
  const activeTasks = dbAdapter.readMysqlQuizTasks().filter((task) =>
    task.status === 'active' &&
    (!task.startsAt || (taskTime(task.startsAt) !== null && taskTime(task.startsAt) <= now)) &&
    (!task.endsAt || (taskTime(task.endsAt) !== null && taskTime(task.endsAt) >= now))
  ).sort((left, right) => taskPriority(left) - taskPriority(right) || String(right.createdAt).localeCompare(String(left.createdAt)));
  const scope = (profile.studyStage + profile.grade + '级').replace(/\s/g, '');
  return activeTasks.filter((task) => task.targetScope.split('、').some((value) => value.replace(/\s/g, '') === scope));
}

async function handleApi(request, response, url) {
  if (await studentCenter.handle(request, response, url)) return true;
  if (url.pathname === "/api/health" && request.method === "GET") {
    sendJson(response, 200, {
      service: "nankai-security-guard",
      status: "ok",
      databaseMode: dbAdapter.mysqlEnabled() ? "mysql" : "json",
      authenticationRequired: true,
      studentAuthenticationRequired: true,
      studentLoginConfigured: Boolean(feishuAuthConfig().appId && feishuAuthConfig().appSecret)
    });
    return true;
  }

  if (url.pathname === "/api/quiz-task/active" && request.method === "GET") {
    const session = requireApiRole(request, response, "student");
    if (!session) return true;
    const profile = dbAdapter.findMysqlStudentProfileByFeishuId(session.feishuUserId);
    const tasks = eligibleQuizTasks(session, profile).map((task) => {
      const latest = dbAdapter.readMysqlQuizAttempts(task.id).find((attempt) => attempt.studentFeishuUserId === session.feishuUserId);
      return { ...task, completion: latest ? { score: latest.score, completedAt: latest.completedAt, passed: latest.score >= task.passScore } : null };
    });
    response.setHeader("Cache-Control", "no-store");
    sendJson(response, 200, { task: tasks[0] || null, tasks, needsProfile: !profile?.grade || !profile?.studyStage });
    return true;
  }

  if (url.pathname === "/api/student/learning-profile" && request.method === "POST") {
    const session = requireApiRole(request, response, "student");
    if (!session) return true;
    const { studyStage, grade } = await readRequestBody(request);
    if (!["本科生", "研究生"].includes(studyStage) || typeof grade !== "string" || !/^20\d{2}$/.test(grade)) {
      sendJson(response, 422, { error: "请选择学段，并填写四位入学年份。" });
      return true;
    }
    const profile = dbAdapter.findMysqlStudentProfileByFeishuId(session.feishuUserId);
    if (profile?.studyStage && profile?.grade) {
      sendJson(response, 409, { error: "学习资料已填写。需要更正时，请联系工作人员。" });
      return true;
    }
    dbAdapter.upsertMysqlStudentProfile({ feishuUserId: session.feishuUserId, name: session.name, studyStage: profile?.studyStage || studyStage, grade: profile?.grade || grade });
    sendJson(response, 200, { ok: true });
    return true;
  }

  if (url.pathname === "/api/quiz-attempts" && request.method === "POST") {
    const session = requireApiRole(request, response, "student");
    if (!session) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "Quiz reporting requires MySQL" }); return true; }
    const body = await readRequestBody(request);
    const submitted = Array.isArray(body.answers) ? body.answers : [];
    const questions = dbAdapter.readMysqlQuizQuestions();
    const questionById = new Map(questions.map((item) => [item.id, item]));
    const answers = submitted.map((item) => {
      const question = questionById.get(String(item.questionId || ""));
      const selectedAnswer = Array.isArray(item.selectedAnswer) ? item.selectedAnswer : [item.selectedAnswer];
      if (!question || !selectedAnswer.length || new Set(selectedAnswer).size !== selectedAnswer.length || selectedAnswer.some((value) => !Number.isInteger(value) || value < 0 || value >= question.options.length)) return null;
      const correctAnswer = Array.isArray(question.answer) ? question.answer : [question.answer];
      const isCorrect = JSON.stringify([...selectedAnswer].sort()) === JSON.stringify([...correctAnswer].sort());
      return { questionId: question.id, category: question.category, selectedAnswer, correctAnswer, isCorrect };
    }).filter(Boolean);
    if (!answers.length) { sendJson(response, 422, { error: "No valid quiz answers" }); return true; }
    const requestedTaskId = String(body.taskId || '');
    const activeTask = requestedTaskId ? eligibleQuizTasks(session).find((task) => task.id === requestedTaskId) : null;
    if (requestedTaskId && !activeTask) { sendJson(response, 422, { error: '该任务不在你的适用范围内，或已暂停、结束，请刷新页面。' }); return true; }
    if (new Set(answers.map((answer) => answer.questionId)).size !== answers.length || answers.length !== submitted.length) { sendJson(response, 422, { error: '答题记录包含重复或无效题目。' }); return true; }
    if (activeTask && (answers.length !== activeTask.questionCount || answers.some((answer) => !activeTask.categories.includes(answer.category)))) { sendJson(response, 422, { error: '请按任务要求完成全部题目后提交。' }); return true; }
    const taskId = activeTask?.id || '';
    const correctCount = answers.filter((item) => item.isCorrect).length;
    const attempt = { id: "attempt-" + crypto.randomBytes(10).toString("hex"), taskId, studentFeishuUserId: session.feishuUserId, studentName: session.name || "Feishu user", score: Math.round(correctCount * 100 / answers.length), totalQuestions: answers.length, correctCount };
    dbAdapter.insertMysqlQuizAttempt(attempt, answers);
    sendJson(response, 201, { attempt: { ...attempt, taskId }, pass: activeTask ? attempt.score >= activeTask.passScore : null });
    return true;
  }

  if (url.pathname === "/api/admin/quiz-bank" && request.method === "GET") {
    if (!requireApiRole(request, response, "admin")) return true;
    sendJson(response, 200, quizBankSummary(readQuizBankDocument()));
    return true;
  }

  if (url.pathname === "/api/admin/users" && request.method === "GET") {
    if (!requireApiRole(request, response, "admin")) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "角色管理需要 MySQL 数据库。" }); return true; }
    sendJson(response, 200, { users: dbAdapter.readMysqlDatabase(seedDatabaseFromJson()).users || [] });
    return true;
  }

  const passwordUserMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)\/password$/);
  if (passwordUserMatch && request.method === "POST") {
    if (!requireApiRole(request, response, "admin")) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "修改密码需要数据库服务。" }); return true; }
    const body = await readRequestBody(request);
    try {
      dbAdapter.updateMysqlAdminPassword(Number(passwordUserMatch[1]), body.password);
      sendJson(response, 200, { ok: true });
    } catch (error) {
      sendJson(response, error.statusCode || 500, { error: error.statusCode ? error.message : "密码保存失败，请稍后重试。" });
    }
    return true;
  }

  const deleteUserMatch = url.pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (deleteUserMatch && request.method === "DELETE") {
    if (!requireApiRole(request, response, "admin")) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "删除账号需要数据库服务。" }); return true; }
    const userId = Number(deleteUserMatch[1]);
    const target = dbAdapter.readMysqlUsers().find((item) => item.id === userId);
    const session = readSession(request);
    if (target && ((session.username && target.username === session.username) || (session.feishuUserId && target.feishuUserId === session.feishuUserId))) {
      sendJson(response, 422, { error: "不能删除当前正在登录的账号。" });
      return true;
    }
    try {
      dbAdapter.deleteMysqlAdminUser(userId);
      sendJson(response, 200, { ok: true, users: dbAdapter.readMysqlUsers() });
    } catch (error) {
      sendJson(response, error.statusCode || 500, { error: error.statusCode ? error.message : "账号删除失败，请稍后重试。" });
    }
    return true;
  }

  if (url.pathname === "/api/admin/users" && request.method === "POST") {
    if (!requireApiRole(request, response, "admin")) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "角色管理需要 MySQL 数据库。" }); return true; }
    const body = await readRequestBody(request);
    const username = String(body.username || "").trim();
    const feishuUserId = String(body.feishuUserId || "").trim();
    const password = String(body.password || "");
    const currentAdminPassword = String(body.currentAdminPassword || "");
    const role = String(body.role || "").trim();
    const name = String(body.name || "").trim();
    if (!["admin", "reviewer", "editor", "editor,reviewer,admin"].includes(role)) { sendJson(response, 422, { error: "请选择管理员、审核员、编辑员或全权限角色。" }); return true; }
    if (!name) { sendJson(response, 422, { error: "请输入显示名称。" }); return true; }
    if (!username && !feishuUserId) { sendJson(response, 422, { error: "账号和飞书用户 ID 至少填写一个。" }); return true; }
    if (username && !body.id && !password) { sendJson(response, 422, { error: "新增账号密码登录用户时需要设置初始密码。" }); return true; }
    if (password) {
      const session = readSession(request);
      if (!session?.username || session.authType !== "password") { sendJson(response, 403, { error: "修改密码需要使用管理员账号密码登录后操作。" }); return true; }
      const currentAdmin = dbAdapter.findMysqlAdminAccountByUsername(session.username);
      if (!currentAdmin || currentAdmin.status !== "active" || !dbAdapter.verifyPassword(currentAdminPassword, currentAdmin.passwordHash)) {
        sendJson(response, 401, { error: "当前管理员密码不正确，未修改任何密码。" });
        return true;
      }
    }
    try {
      const user = dbAdapter.upsertMysqlAdminUser({
        id: body.id,
        username,
        password,
        feishuUserId,
        name,
        role,
        status: body.status === "paused" ? "paused" : "active"
      });
      sendJson(response, 200, { user, users: dbAdapter.readMysqlDatabase(seedDatabaseFromJson()).users || [] });
    } catch (error) {
      const duplicate = /1062|Duplicate entry/i.test(error.message || "");
      sendJson(response, duplicate ? 409 : 422, { error: error.publicMessage || (duplicate ? "账号或飞书用户 ID 已被使用，请更换后重试。" : "用户保存失败，请检查填写内容或稍后重试。") });
    }
    return true;
  }

  if (url.pathname === "/api/admin/quiz-bank/versions" && request.method === "GET") {
    if (!requireApiRole(request, response, "admin")) return true;
    const versions = dbAdapter.mysqlEnabled() ? dbAdapter.readMysqlQuizBankVersions() : [];
    sendJson(response, 200, { versions });
    return true;
  }

  const quizVersionDownload = url.pathname.match(/^\/api\/admin\/quiz-bank\/versions\/([^/]+)\/download$/);
  if (quizVersionDownload && request.method === "GET") {
    if (!requireApiRole(request, response, "admin")) return true;
    const version = dbAdapter.mysqlEnabled() ? dbAdapter.findMysqlQuizBankVersion(decodeURIComponent(quizVersionDownload[1])) : null;
    if (!version) { sendJson(response, 404, { error: "题库历史记录不存在" }); return true; }
    const filePath = path.resolve(quizUploadDir, version.storedFileName);
    if (!filePath.startsWith(path.resolve(quizUploadDir) + path.sep) || !fs.existsSync(filePath)) { sendJson(response, 404, { error: "历史题库文件不存在" }); return true; }
    const contentType = path.extname(version.originalFileName).toLowerCase() === ".docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "text/markdown; charset=utf-8";
    response.writeHead(200, { "Content-Type": contentType, "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(version.originalFileName) });
    fs.createReadStream(filePath).pipe(response);
    return true;
  }

  if (url.pathname === "/api/admin/quiz-bank/import" && request.method === "POST") {
    const session = requireApiRole(request, response, "admin");
    if (!session) return true;
    try {
      const raw = await readRawRequestBody(request);
      const upload = parseMultipartUpload(raw, request.headers["content-type"]);
      const incoming = quizDocumentFromUpload(upload.fileName, upload.mimeType, upload.buffer);
      const existing = readQuizBankDocument();
      if (dbAdapter.mysqlEnabled()) existing.questions = dbAdapter.readMysqlQuizQuestions();
      if (request.headers["x-quiz-import-mode"] !== "replace") checkRepeatedQuizUpload(existing, incoming);
      const { document, addedCount, skippedCount } = request.headers["x-quiz-import-mode"] === "replace"
        ? { document: incoming, addedCount: incoming.questions.length, skippedCount: 0 }
        : mergeQuizBank(existing, incoming);
      persistQuizBank(document);
      const versionId = archiveQuizBankUpload(upload, session, incoming.questions.length);
      sendJson(response, 200, { ok: true, fileName: upload.fileName, versionId, addedCount, skippedCount, ...quizBankSummary(document) });
    } catch (error) {
      sendJson(response, error.statusCode || 422, { error: error.message || "题库文件解析失败" });
    }
    return true;
  }

  if (url.pathname === "/api/admin/quiz-bank" && request.method === "PUT") {
    if (!requireApiRole(request, response, "admin")) return true;
    const body = await readRequestBody(request);
    let document;
    try {
      document = normalizeUploadedQuizBank(body);
    } catch (error) {
      sendJson(response, 422, { error: error.message || "题库格式不正确" });
      return true;
    }
    persistQuizBank(document);
    sendJson(response, 200, { ok: true, ...quizBankSummary(document) });
    return true;
  }

  if (url.pathname === "/api/admin/students/template" && request.method === "GET") {
    if (!requireApiRole(request, response, "admin")) return true;
    const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet("学生信息");
    sheet.columns = [{ header: "培养层次", key: "studyStage", width: 14 }, { header: "年级", key: "grade", width: 12 }, { header: "学院", key: "college", width: 22 }, { header: "专业", key: "major", width: 24 }, { header: "学号", key: "studentNumber", width: 18 }, { header: "姓名", key: "name", width: 14 }, { header: "飞书号", key: "feishuUserId", width: 28 }];
    sheet.addRow({ studyStage: "本科生", grade: "2026", college: "计算机学院", major: "计算机科学与技术", studentNumber: "26100001", name: "张三", feishuUserId: "ou_xxxxxxxxxxxxxxxx" });
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } }; sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0B6E" } }; sheet.views = [{ state: "frozen", ySplit: 1 }]; sheet.autoFilter = "A1:G1";
    for (let row = 2; row <= 1000; row++) {
      sheet.getCell(`A${row}`).dataValidation = { type: "list", allowBlank: false, formulae: ['"本科生,研究生"'], showErrorMessage: true, errorTitle: "必填项", error: "请选择本科生或研究生" };
      sheet.getCell(`B${row}`).dataValidation = { type: "whole", operator: "between", allowBlank: false, formulae: [2000, 2100], showErrorMessage: true, errorTitle: "年级格式不正确", error: "请输入四位年级，例如 2026" };
      for (const column of ["C", "D", "E", "F", "G"]) sheet.getCell(`${column}${row}`).dataValidation = { type: "custom", allowBlank: false, formulae: [`LEN(TRIM(${column}${row}))>0`], showErrorMessage: true, errorTitle: "必填项", error: "该单元格不能为空" };
    }
    const guide = workbook.addWorksheet("填写说明"); guide.columns = [{ width: 18 }, { width: 72 }]; guide.addRows([["填写要求", "说明"], ["必填字段", "培养层次、年级、学院、专业、学号、姓名和飞书号全部必填。"], ["培养层次", "只能填写“本科生”或“研究生”。"], ["年级", "填写四位年份，例如 2026，不要填写“2026级”。"], ["飞书号", "填写学生实际的飞书用户 ID，通常以 ou_ 开头，用于关联登录身份和答题记录。"], ["上传规则", "任意一行信息不全或格式错误，整份文件都不会导入。"]]); guide.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } }; guide.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0B6E" } };
    const content = await workbook.xlsx.writeBuffer();
    response.writeHead(200, { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent("学生信息导入模板.xlsx") });
    response.end(Buffer.from(content)); return true;
  }

  if (url.pathname === "/api/admin/students" && request.method === "GET") {
    if (!requireApiRole(request, response, "admin")) return true;
    sendJson(response, 200, { students: dbAdapter.readMysqlStudentProfiles() }); return true;
  }

  if (url.pathname === "/api/admin/students" && request.method === "POST") {
    if (!requireApiRole(request, response, "admin")) return true;
    try { const student = dbAdapter.saveMysqlStudentProfile(await readRequestBody(request)); sendJson(response, 200, { student, students: dbAdapter.readMysqlStudentProfiles() }); }
    catch (error) { sendJson(response, error.statusCode || 422, { error: error.message || "学生档案保存失败" }); }
    return true;
  }

  if (url.pathname === "/api/admin/students/import" && request.method === "POST") {
    if (!requireApiRole(request, response, "admin")) return true;
    try {
      const raw = await readRawRequestBody(request);
      const upload = parseMultipartUpload(raw, request.headers["content-type"]);
      if (!/\.(xlsx|csv)$/i.test(upload.fileName)) throw new Error("请上传 Excel .xlsx 或 CSV 文件");
      const profiles = /\.xlsx$/i.test(upload.fileName) ? await studentProfilesFromExcel(upload.buffer) : studentProfilesFromCsv(upload.buffer); const saved = [];
      for (const profile of profiles) saved.push(dbAdapter.saveMysqlStudentProfile(profile));
      sendJson(response, 200, { ok: true, importedCount: saved.length, students: dbAdapter.readMysqlStudentProfiles() });
    } catch (error) { sendJson(response, error.statusCode || 422, { error: error.message || "学生信息导入失败" }); }
    return true;
  }

  if (url.pathname === "/api/admin/students/batch" && request.method === "POST") {
    if (!requireApiRole(request, response, "admin")) return true;
    try {
      const body = await readRequestBody(request); const ids = Array.isArray(body.ids) ? body.ids : [];
      if (!ids.length) throw new Error("请至少选择一名学生");
      if (body.action === "delete") {
        const deletedCount = dbAdapter.deleteMysqlStudentProfiles(ids);
        sendJson(response, 200, { ok: true, deletedCount, students: dbAdapter.readMysqlStudentProfiles() }); return true;
      }
      const allowed = {}; for (const key of ["studyStage", "grade", "college", "major", "status"]) if (body.changes && Object.prototype.hasOwnProperty.call(body.changes, key)) allowed[key] = String(body.changes[key]).trim();
      if (!Object.keys(allowed).length) throw new Error("请选择至少一个要批量修改的字段");
      if (allowed.studyStage !== undefined && !["本科生", "研究生"].includes(allowed.studyStage)) throw new Error("培养层次须为本科生或研究生");
      if (allowed.grade !== undefined && !/^20\d{2}$/.test(allowed.grade.replace(/级$/, ""))) throw new Error("年级须为四位年份，例如 2026");
      if (["college", "major"].some((key) => allowed[key] !== undefined && !allowed[key])) throw new Error("学院或专业不能为空");
      const updatedCount = dbAdapter.updateMysqlStudentProfiles(ids, allowed);
      sendJson(response, 200, { ok: true, updatedCount, students: dbAdapter.readMysqlStudentProfiles() });
    } catch (error) { sendJson(response, error.statusCode || 422, { error: error.message || "批量操作失败" }); }
    return true;
  }

  const deleteStudentMatch = url.pathname.match(/^\/api\/admin\/students\/(\d+)$/);
  if (deleteStudentMatch && request.method === "DELETE") {
    if (!requireApiRole(request, response, "admin")) return true;
    const student = dbAdapter.deleteMysqlStudentProfile(Number(deleteStudentMatch[1]));
    sendJson(response, student ? 200 : 404, student ? { ok: true, students: dbAdapter.readMysqlStudentProfiles() } : { error: "学生档案不存在" }); return true;
  }

  if (url.pathname === "/api/admin/quiz-overview" && request.method === "GET") {
    if (!requireApiRole(request, response, "admin")) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "Quiz administration requires MySQL" }); return true; }
    const tasks = dbAdapter.readMysqlQuizTasks();
    const requestedTaskId = String(url.searchParams.get("taskId") || "");
    const task = tasks.find((item) => item.id === requestedTaskId) || tasks.find((item) => item.status === "active") || tasks[0] || null;
    const report = buildQuizReport(task);
    report.passCount = report.passedCount;
    const availableCategories = [...new Set(dbAdapter.readMysqlQuizQuestions().map((item) => item.category))].sort();
    sendJson(response, 200, { tasks, task, report, availableCategories });
    return true;
  }

  const remindTaskMatch = url.pathname.match(/^\/api\/admin\/quiz-tasks\/([^/]+)\/remind$/);
  if (remindTaskMatch && request.method === "POST") {
    if (!requireApiRole(request, response, "admin")) return true;
    const task = dbAdapter.readMysqlQuizTasks().find((item) => item.id === decodeURIComponent(remindTaskMatch[1]));
    if (!task) { sendJson(response, 404, { error: "学习任务不存在。" }); return true; }
    const report = buildQuizReport(task); const body = await readRequestBody(request); const target = body.target === "pending" ? "pending" : body.target === "not_passed" ? "not_passed" : "incomplete";
    const recipients = report.studentRows.filter((item) => target === "pending" ? (!item.completed || !item.passed) : target === "not_passed" ? !item.passed : !item.completed);
    const deadline = task.endsAt ? `截止时间：${task.endsAt}。` : "请尽快完成。";
    const notifications = recipients.map((item) => { const notCompleted = !item.completed; return { studentFeishuUserId: item.feishuUserId, taskId: task.id, title: notCompleted ? `请及时完成学习任务：${task.title}` : `请及时通过学习任务：${task.title}`, message: notCompleted ? `你尚未完成“${task.title}”，请进入学习任务按时完成。${deadline}` : `你已完成但尚未通过“${task.title}”，请重新学习并再次作答。${deadline}` }; });
    dbAdapter.insertMysqlStudentNotifications(notifications);
    sendJson(response, 200, { ok: true, remindedCount: recipients.length, incompleteCount: recipients.filter((item) => !item.completed).length, notPassedCount: recipients.filter((item) => item.completed && !item.passed).length, target }); return true;
  }

  if (url.pathname === "/api/student/notifications" && request.method === "GET") {
    const session = requireApiRole(request, response, "student"); if (!session) return true;
    sendJson(response, 200, { notifications: dbAdapter.readMysqlStudentNotifications(session.feishuUserId, 100) }); return true;
  }

  const updateTaskMatch = url.pathname.match(/^\/api\/admin\/quiz-tasks\/([^/]+)$/);
  if (updateTaskMatch && request.method === "PUT") {
    if (!requireApiRole(request, response, "admin")) return true;
    const id = decodeURIComponent(updateTaskMatch[1]);
    if (!dbAdapter.readMysqlQuizTasks().some((item) => item.id === id)) { sendJson(response, 404, { error: "学习任务不存在。" }); return true; }
    try { const task = dbAdapter.updateMysqlQuizTask(id, validatedQuizTaskInput(await readRequestBody(request))); sendJson(response, 200, { task }); }
    catch (error) { sendJson(response, error.statusCode || 500, { error: error.statusCode ? error.message : "任务修改失败，请稍后重试。" }); }
    return true;
  }

  if (url.pathname === "/api/admin/quiz-tasks" && request.method === "POST") {
    const session = requireApiRole(request, response, "admin");
    if (!session) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "Quiz administration requires MySQL" }); return true; }
    const body = await readRequestBody(request);
    const categories = Array.isArray(body.categories) ? body.categories.map((item) => String(item).trim()).filter(Boolean) : [];
    const title = String(body.title || "").trim();
    const targetScopes = Array.isArray(body.targetScopes) ? body.targetScopes.map((item) => String(item).trim()).filter(Boolean) : [];
    const targetScope = targetScopes.length ? targetScopes.join("、") : String(body.targetScope || "").trim();
    const requestedQuestionCount = Number(body.questionCount);
    const questionCount = Number.isInteger(requestedQuestionCount) ? requestedQuestionCount : 0;
    const requestedPassScore = body.passScore === "" || body.passScore === null || body.passScore === undefined ? 80 : Number(body.passScore);
    const passScore = Number.isInteger(requestedPassScore) ? requestedPassScore : -1;
    const startsAt = body.startsAt ? String(body.startsAt).replace("T", " ") : "";
    const endsAt = body.endsAt ? String(body.endsAt).replace("T", " ") : "";
    const parseSubmittedTaskTime = (value) => {
      if (!value) return null;
      const normalized = value.replace(" ", "T");
      const withSeconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized) ? normalized + ":00" : normalized;
      const timestamp = Date.parse(withSeconds + "+08:00");
      return Number.isFinite(timestamp) ? timestamp : NaN;
    };
    if (!title || !targetScope || !categories.length) { sendJson(response, 422, { error: "任务名称、适用范围和安全类别不能为空" }); return true; }
    if (questionCount < 5 || questionCount > 30) { sendJson(response, 422, { error: "题目数量须为 5 至 30 题之间的整数，无法发布当前学习任务。" }); return true; }
    if (passScore < 0 || passScore > 100) { sendJson(response, 422, { error: "合格分数须为 0 至 100 之间的整数。" }); return true; }
    const startsAtTime = parseSubmittedTaskTime(startsAt);
    const endsAtTime = parseSubmittedTaskTime(endsAt);
    if (Number.isNaN(startsAtTime) || Number.isNaN(endsAtTime)) { sendJson(response, 422, { error: "开始时间或截止时间格式不正确。" }); return true; }
    if (startsAtTime !== null && endsAtTime !== null && startsAtTime >= endsAtTime) { sendJson(response, 422, { error: "截止时间必须晚于开始时间。" }); return true; }
    const availableQuestions = dbAdapter.readMysqlQuizQuestions().filter((item) => categories.includes(item.category));
    if (availableQuestions.length < questionCount) {
      const shortage = questionCount - availableQuestions.length;
      sendJson(response, 422, { error: `所选学习主题当前仅有 ${availableQuestions.length} 道可用题目，少于任务要求的 ${questionCount} 道，还缺 ${shortage} 道，无法发布当前学习任务。` });
      return true;
    }
    let expectedCount;
    try {
      expectedCount = validateExpectedStudentCount(body.expectedCount, targetScope).expectedCount;
    } catch (error) {
      sendJson(response, error.statusCode || 422, { error: error.message });
      return true;
    }
    const task = dbAdapter.createMysqlQuizTask({
      id: "task-" + crypto.randomBytes(8).toString("hex"), title, targetScope, expectedCount, categories, questionCount, passScore,
      startsAt, endsAt, status: body.status === "paused" ? "paused" : "active", createdBy: session.feishuUserId
    });
    sendJson(response, 201, { task });
    return true;
  }

  const deleteTaskMatch = url.pathname.match(/^\/api\/admin\/quiz-tasks\/([^/]+)$/);
  if (deleteTaskMatch && request.method === 'DELETE') {
    if (!requireApiRole(request, response, 'admin')) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: '删除任务需要数据库服务。' }); return true; }
    try {
      const task = dbAdapter.deleteMysqlQuizTask(decodeURIComponent(deleteTaskMatch[1]));
      sendJson(response, task ? 200 : 404, task ? { ok: true } : { error: '任务不存在或已删除。' });
    } catch (error) { sendJson(response, error.statusCode || 500, { error: error.statusCode ? error.message : '删除失败，请稍后重试。' }); }
    return true;
  }

  const adminTaskStatusMatch = url.pathname.match(/^\/api\/admin\/quiz-tasks\/([^/]+)\/status$/);
  if (adminTaskStatusMatch && request.method === "PATCH") {
    if (!requireApiRole(request, response, "admin")) return true;
    if (!dbAdapter.mysqlEnabled()) { sendJson(response, 503, { error: "Quiz administration requires MySQL" }); return true; }
    const body = await readRequestBody(request);
    const status = ["active", "paused", "closed"].includes(body.status) ? body.status : "paused";
    const task = dbAdapter.updateMysqlQuizTaskStatus(decodeURIComponent(adminTaskStatusMatch[1]), status);
    if (!task) { sendJson(response, 404, { error: "Task not found" }); return true; }
    sendJson(response, 200, { task });
    return true;
  }

  if (url.pathname === "/api/quiz-questions" && request.method === "GET") {
    if (!requireApiRole(request, response, "student")) return true;
    const document = readQuizBankDocument();
    const questions = dbAdapter.mysqlEnabled() ? dbAdapter.readMysqlQuizQuestions() : document.questions;
    response.setHeader("Cache-Control", "no-store");
    sendJson(response, 200, { version: document.version, questions });
    return true;
  }

  if (url.pathname === "/api/auth/me" && request.method === "GET") {
    const session = readSession(request);
    const signedIn = roleAllowed(session, "student") || roleAllowed(session, "any");
    response.setHeader("Cache-Control", "no-store");
    sendJson(response, signedIn ? 200 : 401, signedIn ? { user: session } : { error: "未登录" });
    return true;
  }

  if (url.pathname === "/api/auth/logout" && request.method === "POST") {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Set-Cookie": authCookie("nsg_session", "", 0) });
    response.end(JSON.stringify({ ok: true }));
    return true;
  }

  if (url.pathname === "/api/auth/password-login" && request.method === "POST") {
    const body = await readRequestBody(request);
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    if (!username || !password) {
      sendJson(response, 422, { error: "请输入管理员账号和密码。" });
      return true;
    }
    const account = findAdminAccountByUsername(username);
    if (!account || account.status !== "active" || !dbAdapter.verifyPassword(password, account.passwordHash)) {
      sendJson(response, 401, { error: "账号或密码不正确，或账号已停用。" });
      return true;
    }
    const savedAccount = markAdminAccountLogin(username) || account;
    const localUser = {
      feishuUserId: "admin:" + username,
      username,
      authType: "password",
      name: savedAccount.name || username,
      role: savedAccount.role || "admin",
      roles: [savedAccount.role || "admin"]
    };
    const requiredRole = String(body.role || "").trim();
    if (requiredRole && !roleAllowed(localUser, requiredRole)) {
      sendJson(response, 403, { error: "当前账号没有访问该工作台的权限。" });
      return true;
    }
    const cookie = authCookie("nsg_session", makeSessionCookie(localUser), 43200);
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Set-Cookie": cookie, "Cache-Control": "no-store" });
    response.end(JSON.stringify({ ok: true, user: { name: localUser.name, role: localUser.role }, next: body.next || "/admin.html" }));
    return true;
  }

  if (url.pathname === "/api/auth/login" && request.method === "GET") {
    const role = url.searchParams.get("role") || "reviewer";
    if (!Object.hasOwn(loginDestinations, role)) {
      sendAuthError(response, 400, "登录身份无效", "请从本站登录入口重新选择身份。");
      return true;
    }
    startFeishuLogin(response, role, url.searchParams.get("next"));
    return true;
  }

  if (url.pathname === "/api/auth/callback" && request.method === "GET") {
    response.setHeader("Referrer-Policy", "no-referrer");
    const state = url.searchParams.get("state");
    const saved = state ? oauthStates.get(state) : null;
    if (!saved || saved.expiresAt <= Date.now() || parseCookies(request).nsg_oauth !== state) {
      sendAuthError(response, 400, "登录状态无效", "请在发起登录的浏览器中重新开始飞书登录。");
      return true;
    }
    oauthStates.delete(state);
    const clearState = authCookie("nsg_oauth", "", 0, "/api/auth/callback");
    response.setHeader("Set-Cookie", clearState);
    const code = url.searchParams.get("code");
    if (url.searchParams.has("error") || !code) {
      sendAuthError(response, 400, "飞书授权未完成", "请返回登录入口重新授权。");
      return true;
    }
    try {
      const feishuUser = await exchangeFeishuCode(code, saved.verifier);
      const { tenantKey } = feishuAuthConfig();
      if (tenantKey && feishuUser.tenant_key !== tenantKey) {
        sendAuthError(response, 403, "飞书组织验证失败", "请切换到南开大学组织账号后重新登录。");
        return true;
      }
      if (typeof feishuUser.open_id !== "string" || !feishuUser.open_id) {
        sendAuthError(response, 502, "飞书身份读取失败", "飞书未返回当前应用的用户标识，请联系管理员。");
        return true;
      }
      let localUser;
      if (saved.role === "student") {
        if (!dbAdapter.mysqlEnabled()) {
          sendAuthError(response, 503, "学生学习服务未配置", "请联系工作人员启用 MySQL 学习记录服务。");
          return true;
        }
        const name = feishuUser.name || feishuUser.en_name || "飞书用户";
        localUser = dbAdapter.upsertMysqlStudent(feishuUser.open_id, name);
        dbAdapter.upsertMysqlStudentProfile({ feishuUserId: feishuUser.open_id, name });
      } else {
        localUser = feishuUserToLocalUser(feishuUser, saved.role);
      }
      if (!localUser) {
        sendAuthError(response, 403, "无工作台权限", "请联系管理员为该应用的飞书用户 ID 配置对应角色。当前用户 ID 为 " + feishuUser.open_id + "。");
        return true;
      }
      const cookie = authCookie("nsg_session", makeSessionCookie(localUser), 43200);
      redirect(response, saved.destination, [clearState, cookie]);
      return true;
    } catch {
      sendAuthError(response, 502, "飞书登录暂时失败", "请重试。如果问题持续，请联系管理员检查飞书应用配置和后端服务。");
      return true;
    }
  }
  if (url.pathname === "/api/learning/progress" && request.method === "GET") {
    const session = requireApiRole(request, response, "student");
    if (!session) return true;
    const database = readDatabase();
    const records = (database.learningRecords || []).filter((item) => item.studentFeishuUserId === session.feishuUserId);
    sendJson(response, 200, { user: session, records });
    return true;
  }

  if (url.pathname === "/api/learning/complete" && request.method === "POST") {
    const session = requireApiRole(request, response, "student");
    if (!session) return true;
    const body = await readRequestBody(request);
    const caseId = String(body.caseId || "").trim();
    if (!caseId) {
      sendJson(response, 422, { error: "Missing case ID" });
      return true;
    }
    dbAdapter.insertMysqlLearningRecord({
      studentFeishuUserId: session.feishuUserId,
      caseId,
      scenarioTitle: body.scenarioTitle || "",
      role: body.role || "",
      endingKey: body.endingKey || "completed"
    });
    sendJson(response, 200, { ok: true });
    return true;
  }

  if (url.pathname === "/api/notifications" && request.method === "GET") {
    const targetRole = url.searchParams.get("role") || "editor";
    if (!["editor", "reviewer"].includes(targetRole)) {
      sendJson(response, 422, { error: "invalid role" });
      return true;
    }
    if (!requireApiRole(request, response, targetRole)) return true;
    if (!dbAdapter.mysqlEnabled()) {
      sendJson(response, 200, { notifications: [] });
      return true;
    }
    const notifications = dbAdapter.readMysqlNotificationLogs(50).filter((item) => item.targetRole === targetRole);
    sendJson(response, 200, { notifications });
    return true;
  }
  if (url.pathname === "/api/collection/status" && request.method === "GET") {
    if (!requireApiRole(request, response, "any")) return true;
    const database = readDatabase();
    sendJson(response, 200, database.collection || collectionState());
    return true;
  }

  if (url.pathname === "/api/collection/run" && request.method === "POST") {
    if (!requireApiRole(request, response, "editor")) return true;
    const run = await runAutoCollection("manual");
    sendJson(response, 200, { run });
    return true;
  }

  if (url.pathname === "/api/cases/intake" && request.method === "POST") {
    if (!requireApiRole(request, response, "editor")) return true;
    const database = readDatabase();
    const body = await readRequestBody(request);
    const result = await intakeCandidate(database, body);
    database.updatedAt = new Date().toISOString().slice(0, 10);
    if (result.status === "created") persistDatabase(database);
    if (result.status === "duplicate") {
      sendJson(response, 200, { duplicate: true, skipped: true, matchedCase: database.cases.find((item) => item.id === result.case.duplicateCheck.matchedCaseId), duplicateCheck: result.case.duplicateCheck });
      return true;
    }
    if (result.status === "invalid") {
      sendJson(response, 422, { duplicate: false, skipped: true, error: "采集字段不足", duplicateCheck: result.case.duplicateCheck });
      return true;
    }
    sendJson(response, 201, { duplicate: false, case: result.case, database });
    return true;
  }
  if (url.pathname === "/api/cases" && request.method === "GET") {
    const status = url.searchParams.get("status");
    if (status === "approved") {
      const cases = readDatabase().cases.filter((item) => normalizeStatus(item.reviewStatus) === "approved");
      sendJson(response, 200, { cases });
      return true;
    }
    if (!requireApiRole(request, response, "any")) return true;
    const database = readDatabase();
    const cases = status ? database.cases.filter((item) => normalizeStatus(item.reviewStatus) === status) : database.cases;
    sendJson(response, 200, { ...database, cases });
    return true;
  }


  const submitMatch = url.pathname.match(/^\/api\/cases\/([^/]+)\/submit$/);
  if (submitMatch && request.method === "POST") {
    const session = requireApiRole(request, response, "editor");
    if (!session) return true;
    const database = readDatabase();
    const body = await readRequestBody(request);
    const id = decodeURIComponent(submitMatch[1]);
    const item = database.cases.find((caseItem) => caseItem.id === id);
    if (!item) {
      sendJson(response, 404, { error: "案例不存在" });
      return true;
    }
    if (!["draft", "revision"].includes(normalizeStatus(item.reviewStatus))) {
      sendJson(response, 409, { error: "只有待完善或退回修改的案例可以提交审核。" });
      return true;
    }
    const editableFields = [
      "safetyType",
      "campusScene",
      "title",
      "subtitle",
      "sourceName",
      "sourceUrl",
      "sourceDate",
      "desensitization",
      "sanitizedSourceText",
      "hook",
      "escalation",
      "warningSigns",
      "safeActions"
    ];
    for (const field of editableFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) item[field] = body[field];
    }
    const failures = caseSubmissionFailures(item);
    if (failures.length) {
      item.updatedAt = new Date().toISOString().slice(0, 10);
      database.updatedAt = item.updatedAt;
      persistDatabase(database);
      sendJson(response, 422, { error: "整理要求未满足", failures, case: item, database });
      return true;
    }
    const previousStatus = normalizeStatus(item.reviewStatus);
    item.reviewStatus = "review";
    item.reviewNote = body.reviewNote || item.reviewNote || "";
    recordCaseWorkflowAction(item, "submit", session);
    item.updatedAt = new Date().toISOString().slice(0, 10);
    item.reviewedAt = item.updatedAt;
    database.updatedAt = item.updatedAt;
    persistDatabase(database);
    const notification = previousStatus === "review" ? null : await createWorkflowNotification(item.reviewStatus, item);
    sendJson(response, 200, { case: item, database, notification, statusChanged: previousStatus !== "review" });
    return true;
  }

  const updateMatch = url.pathname.match(/^\/api\/cases\/([^/]+)$/);
  if (updateMatch && request.method === "PATCH") {
    if (!requireApiRole(request, response, "editor")) return true;
    const database = readDatabase();
    const body = await readRequestBody(request);
    const id = decodeURIComponent(updateMatch[1]);
    const item = database.cases.find((caseItem) => caseItem.id === id);
    if (!item) {
      sendJson(response, 404, { error: "案例不存在" });
      return true;
    }
    if (!["draft", "revision"].includes(normalizeStatus(item.reviewStatus))) {
      sendJson(response, 409, { error: "案例已进入审核或发布流程，当前不可继续编辑。" });
      return true;
    }
    const editableFields = [
      "safetyType",
      "campusScene",
      "title",
      "subtitle",
      "sourceName",
      "sourceUrl",
      "sourceDate",
      "desensitization",
      "sanitizedSourceText",
      "hook",
      "escalation",
      "warningSigns",
      "safeActions"
    ];
    for (const field of editableFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) item[field] = body[field];
    }
    if (Object.prototype.hasOwnProperty.call(body, "reviewNote")) item.reviewNote = String(body.reviewNote || "").trim();
    item.updatedAt = new Date().toISOString().slice(0, 10);
    database.updatedAt = item.updatedAt;
    persistDatabase(database);
    sendJson(response, 200, { case: item, database });
    return true;
  }
  const statusMatch = url.pathname.match(/^\/api\/cases\/([^/]+)\/status$/);
  const discardMatch = url.pathname.match(/^\/api\/cases\/([^/]+)\/discard$/);
  const restoreMatch = url.pathname.match(/^\/api\/cases\/([^/]+)\/restore$/);
  if (discardMatch && request.method === "PATCH") {
    const session = requireApiRole(request, response, "editor");
    if (!session) return true;
    const database = readDatabase();
    const body = await readRequestBody(request);
    const id = decodeURIComponent(discardMatch[1]);
    const item = database.cases.find((caseItem) => caseItem.id === id);
    if (!item) {
      sendJson(response, 404, { error: "Case not found" });
      return true;
    }
    if (!["draft", "revision"].includes(normalizeStatus(item.reviewStatus))) {
      sendJson(response, 409, { error: "Only editable cases can be discarded" });
      return true;
    }
    const discardReason = String(body.discardReason || "").trim();
    if (!discardReason) {
      sendJson(response, 422, { error: "A discard reason is required" });
      return true;
    }
    item.reviewStatus = "discarded";
    item.discardReason = discardReason;
    item.reviewNote = discardReason;
    recordCaseWorkflowAction(item, "discard", session);
    item.updatedAt = new Date().toISOString().slice(0, 10);
    database.updatedAt = item.updatedAt;
    persistDatabase(database);
    sendJson(response, 200, { case: item, database });
    return true;
  }
  if (restoreMatch && request.method === "PATCH") {
    const session = requireApiRole(request, response, "editor");
    if (!session) return true;
    const database = readDatabase();
    const id = decodeURIComponent(restoreMatch[1]);
    const item = database.cases.find((caseItem) => caseItem.id === id);
    if (!item) {
      sendJson(response, 404, { error: "案例不存在" });
      return true;
    }
    if (normalizeStatus(item.reviewStatus) !== "discarded") {
      sendJson(response, 409, { error: "只有已弃用案例可以重新启用。" });
      return true;
    }
    item.reviewStatus = "draft";
    recordCaseWorkflowAction(item, "restore", session);
    item.updatedAt = new Date().toISOString().slice(0, 10);
    database.updatedAt = item.updatedAt;
    persistDatabase(database);
    sendJson(response, 200, { case: item, database });
    return true;
  }
  if (statusMatch && request.method === "PATCH") {
    const body = await readRequestBody(request);
    const targetStatus = normalizeStatus(body.reviewStatus);
    if (!["review", "revision", "approved"].includes(targetStatus)) {
      sendJson(response, 422, { error: "不支持的案例状态变更。" });
      return true;
    }
    const requiredRole = targetStatus === "review" ? "editor" : "reviewer";
    const session = requireApiRole(request, response, requiredRole);
    if (!session) return true;
    const database = readDatabase();
    const id = decodeURIComponent(statusMatch[1]);
    const item = database.cases.find((caseItem) => caseItem.id === id);
    if (!item) {
      sendJson(response, 404, { error: "案例不存在" });
      return true;
    }
    const previousStatus = normalizeStatus(item.reviewStatus);
    const allowedTransition =
      (targetStatus === "review" && ["draft", "revision"].includes(previousStatus)) ||
      (targetStatus === "approved" && previousStatus === "review") ||
      (targetStatus === "revision" && ["review", "approved"].includes(previousStatus));
    if (!allowedTransition) {
      sendJson(response, 409, { error: `案例不能从“${previousStatus}”直接变更为“${targetStatus}”。` });
      return true;
    }
    if (["review", "approved"].includes(targetStatus)) {
      const failures = caseSubmissionFailures(item);
      if (failures.length) {
        sendJson(response, 422, { error: "案例内容尚未达到提交或发布标准。", failures });
        return true;
      }
    }
    const reviewNote = String(body.reviewNote || "").trim();
    if (targetStatus === "revision" && !reviewNote) {
      sendJson(response, 422, { error: "退回案例时必须填写明确的修改原因。" });
      return true;
    }
    item.reviewStatus = targetStatus;
    item.reviewNote = reviewNote || item.reviewNote || "";
    if (targetStatus === "review") recordCaseWorkflowAction(item, "submit", session);
    if (targetStatus === "revision") recordCaseWorkflowAction(item, "return", session);
    if (targetStatus === "approved") recordCaseWorkflowAction(item, "approve", session);
    item.reviewedAt = new Date().toISOString().slice(0, 10);
    database.updatedAt = item.reviewedAt;
    persistDatabase(database);
    const notification = previousStatus === targetStatus ? null : await createWorkflowNotification(item.reviewStatus, item);
    sendJson(response, 200, { case: item, database, notification, statusChanged: previousStatus !== targetStatus });
    return true;
  }

  return false;
}

function sendFile(response, filePath) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("文件不存在");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const headers = { "Content-Type": types[ext] || "application/octet-stream" };
    if ([".html", ".js", ".css"].includes(ext)) headers["Cache-Control"] = "no-store";
    response.writeHead(200, headers);
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (requestUrl.pathname.startsWith("/api/")) {
      const handled = await handleApi(request, response, requestUrl);
      if (!handled) sendJson(response, 404, { error: "接口不存在" });
      return;
    }

    let requestedPath = decodeURIComponent(requestUrl.pathname);
    if (requestedPath === "/help/") requestedPath = "/help/index.html";
    if (requestedPath === "/") requestedPath = "/index.html";
    if (Object.hasOwn(legacyAssets, requestedPath)) {
      redirect(response, legacyAssets[requestedPath]);
      return;
    }
    if (Object.hasOwn(protectedPages, requestedPath)) {
      const role = protectedPages[requestedPath];
      if (!roleAllowed(readSession(request), role)) {
        const loginPath = (role === "student" ? "/api/auth/login?role=student" : "/admin-login.html?role=" + role) + "&next=" + encodeURIComponent(requestedPath);
        redirect(response, loginPath);
        return;
      }
    } else if (!publicFiles.has(requestedPath) && !/^\/assets\/(?:css\/[\w-]+\.css|js\/[\w-]+\.js|(?:[\w-]+\/)*[\w-]+\.(?:png|jpe?g|svg|webp))$/.test(requestedPath)) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("文件不存在");
      return;
    }
    sendFile(response, path.join(root, requestedPath));
  } catch (error) {
    if (!error.statusCode) console.error("请求处理失败", request.url?.split("?")[0], error.stack);
    sendJson(response, error.statusCode || 500, { error: error.statusCode ? error.message : "服务器处理失败" });
  }
});

ensureDatabase();
if (require.main === module) {
  runDailyCollectionIfNeeded("startup").catch((error) => console.error("启动补采失败", error));
  const nextScheduledRun = scheduleMidnightCollection();
  const nextTodoReminderRun = scheduleNineTodoNotifications();
  server.listen(port, host, () => {
    console.log(`南开安全卫士已启动：http://localhost:${port}`);
    console.log(`后端案例库接口：http://localhost:${port}/api/cases`);
    console.log(`下一次自动采集：${chinaDateTimeLabel(nextScheduledRun)}`);
    console.log(`下一次待办提醒：${chinaDateTimeLabel(nextTodoReminderRun)}`);
  });
}

module.exports = { runAutoCollection, readDatabase, persistDatabase, parseQuizText, quizDocumentFromUpload };
