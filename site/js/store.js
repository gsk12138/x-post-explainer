/**
 * 密钥、外观和历史都只放在 localStorage。
 * 这个静态站没有后端，也没有任何上传密钥的代码。
 */

const KEY = "tiexie.apiKey.v1";
const THEME = "tiexie.theme.v1";
const PREFS = "tiexie.prefs.v1";
const HISTORY = "tiexie.history.v1";
const LIMIT = 30;

function bucket() {
  try {
    if (typeof localStorage === "undefined") return null;
    const probe = "__tiexie__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

function readJson(name, fallback) {
  const db = bucket();
  if (!db) return fallback;
  try {
    const raw = db.getItem(name);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(name, value) {
  const db = bucket();
  if (!db) return false;
  db.setItem(name, JSON.stringify(value));
  return true;
}

export function getKey() {
  const db = bucket();
  if (!db) return "";
  return db.getItem(KEY) || "";
}

export function setKey(value) {
  const db = bucket();
  if (!db) return false;
  if (!value) db.removeItem(KEY);
  else db.setItem(KEY, value);
  return true;
}

export function getTheme() {
  const db = bucket();
  if (!db) return "";
  const theme = db.getItem(THEME);
  return theme === "light" || theme === "dark" ? theme : "";
}

export function setTheme(theme) {
  const db = bucket();
  if (!db) return;
  db.setItem(THEME, theme);
}

export function getPrefs() {
  const prefs = readJson(PREFS, {});
  return {
    model: typeof prefs.model === "string" && prefs.model.trim() ? prefs.model.trim() : "grok-4.7",
    effort: prefs.effort === "medium" || prefs.effort === "high" ? prefs.effort : "low",
    vocab: prefs.vocab !== false,
  };
}

export function setPrefs(next) {
  const prev = getPrefs();
  writeJson(PREFS, { ...prev, ...next });
}

export function getHistory() {
  const items = readJson(HISTORY, []);
  return Array.isArray(items) ? items : [];
}

export function remember(entry) {
  const items = getHistory().filter((item) => !entry.sampleId || item.sampleId !== entry.sampleId);
  items.unshift(entry);
  writeJson(HISTORY, items.slice(0, LIMIT));
}

export function removeHistory(id) {
  writeJson(
    HISTORY,
    getHistory().filter((item) => item.id !== id),
  );
}

export function clearHistory() {
  const db = bucket();
  if (!db) return;
  db.removeItem(HISTORY);
}
