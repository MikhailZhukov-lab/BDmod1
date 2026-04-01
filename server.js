const http = require("node:http");
const path = require("node:path");
const fs = require("node:fs");
const { URL } = require("node:url");
const Database = require("better-sqlite3");

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 8000);
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DB_PATH = path.join(DATA_DIR, "logistics-state.sqlite");

const seedState = {
  alternatives: [
    {
      id: 1,
      name: "Транс-Логістик",
      description: "Надійний міжнародний перевізник",
      createdAt: "2026-03-19 10:00",
    },
    {
      id: 2,
      name: "Швидка Доставка",
      description: "Експрес-доставка невеликих вантажів",
      createdAt: "2026-03-19 10:05",
    },
    {
      id: 3,
      name: "Еко-Транс",
      description: "Бюджетний регіональний перевізник",
      createdAt: "2026-03-19 10:10",
    },
  ],
  criteria: [
    {
      id: 1,
      name: "Вартість",
      type: "minimize",
      weight: 0.4,
      description: "Загальна вартість перевезення",
    },
    {
      id: 2,
      name: "Надійність",
      type: "maximize",
      weight: 0.35,
      description: "Стабільність і якість виконання доставки",
    },
    {
      id: 3,
      name: "Терміни",
      type: "minimize",
      weight: 0.25,
      description: "Час доставки у днях",
    },
  ],
  evaluations: [
    { alternativeId: 1, criterionId: 1, value: 4500 },
    { alternativeId: 1, criterionId: 2, value: 98 },
    { alternativeId: 1, criterionId: 3, value: 5 },
    { alternativeId: 2, criterionId: 1, value: 6200 },
    { alternativeId: 2, criterionId: 2, value: 99 },
    { alternativeId: 2, criterionId: 3, value: 2 },
    { alternativeId: 3, criterionId: 1, value: 3100 },
    { alternativeId: 3, criterionId: 2, value: 85 },
    { alternativeId: 3, criterionId: 3, value: 8 },
  ],
  analyticsStrategy: "additive",
};

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(DB_PATH);
initializeDatabase();
ensureSeeded();

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://${request.headers.host || `${HOST}:${PORT}`}`);

    if (url.pathname === "/api/state") {
      await handleStateApi(request, response);
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      sendJson(response, 405, { error: "Method not allowed" });
      return;
    }

    await serveStaticFile(url.pathname, response, request.method === "HEAD");
  } catch (error) {
    console.error(error);
    sendJson(response, 500, { error: "Internal server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`SQLite server running at http://${HOST}:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
});

function initializeDatabase() {
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = MEMORY");
  db.pragma("temp_store = MEMORY");
  db.exec(`
    CREATE TABLE IF NOT EXISTS alternatives (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS criteria (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('maximize', 'minimize')),
      weight REAL NOT NULL CHECK (weight >= 0 AND weight <= 1),
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS evaluations (
      alternative_id INTEGER NOT NULL,
      criterion_id INTEGER NOT NULL,
      value REAL NOT NULL,
      PRIMARY KEY (alternative_id, criterion_id),
      FOREIGN KEY (alternative_id) REFERENCES alternatives(id) ON DELETE CASCADE,
      FOREIGN KEY (criterion_id) REFERENCES criteria(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

function ensureSeeded() {
  const row = db.prepare("SELECT COUNT(*) AS count FROM alternatives").get();
  if (Number(row.count) > 0) {
    return;
  }

  writeState(seedState);
}

async function handleStateApi(request, response) {
  if (request.method === "GET") {
    sendJson(response, 200, readState());
    return;
  }

  if (request.method === "PUT") {
    const body = await readJsonBody(request);
    const nextState = sanitizeState(body);
    writeState(nextState);
    sendJson(response, 200, readState());
    return;
  }

  sendJson(response, 405, { error: "Method not allowed" });
}

function readState() {
  const alternatives = db
    .prepare(
      `
        SELECT id, name, description, created_at AS createdAt
        FROM alternatives
        ORDER BY id
      `,
    )
    .all();

  const criteria = db
    .prepare(
      `
        SELECT id, name, type, weight, description
        FROM criteria
        ORDER BY id
      `,
    )
    .all();

  const evaluations = db
    .prepare(
      `
        SELECT alternative_id AS alternativeId, criterion_id AS criterionId, value
        FROM evaluations
        ORDER BY alternative_id, criterion_id
      `,
    )
    .all();

  const strategyRow = db
    .prepare("SELECT value FROM app_meta WHERE key = 'analyticsStrategy'")
    .get();

  return {
    alternatives,
    criteria,
    evaluations,
    analyticsStrategy: strategyRow?.value || "additive",
  };
}

function writeState(nextState) {
  const replaceAll = db.transaction((state) => {
    db.prepare("DELETE FROM evaluations").run();
    db.prepare("DELETE FROM criteria").run();
    db.prepare("DELETE FROM alternatives").run();

    const insertAlternative = db.prepare(
      `
        INSERT INTO alternatives (id, name, description, created_at)
        VALUES (?, ?, ?, ?)
      `,
    );
    const insertCriterion = db.prepare(
      `
        INSERT INTO criteria (id, name, type, weight, description)
        VALUES (?, ?, ?, ?, ?)
      `,
    );
    const insertEvaluation = db.prepare(
      `
        INSERT INTO evaluations (alternative_id, criterion_id, value)
        VALUES (?, ?, ?)
      `,
    );
    const setStrategy = db.prepare(
      `
        INSERT INTO app_meta (key, value)
        VALUES ('analyticsStrategy', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `,
    );

    for (const alternative of state.alternatives) {
      insertAlternative.run(
        alternative.id,
        alternative.name,
        alternative.description,
        alternative.createdAt,
      );
    }

    for (const criterion of state.criteria) {
      insertCriterion.run(
        criterion.id,
        criterion.name,
        criterion.type,
        criterion.weight,
        criterion.description,
      );
    }

    for (const evaluation of state.evaluations) {
      insertEvaluation.run(
        evaluation.alternativeId,
        evaluation.criterionId,
        evaluation.value,
      );
    }

    setStrategy.run(state.analyticsStrategy);
  });

  replaceAll(nextState);
}

function sanitizeState(payload) {
  const alternatives = Array.isArray(payload?.alternatives)
    ? payload.alternatives
        .map((item) => ({
          id: Number(item.id),
          name: String(item.name || "").trim(),
          description: String(item.description || "").trim(),
          createdAt: String(item.createdAt || "").trim(),
        }))
        .filter((item) => item.id > 0 && item.name)
    : [];

  const criteria = Array.isArray(payload?.criteria)
    ? payload.criteria
        .map((item) => ({
          id: Number(item.id),
          name: String(item.name || "").trim(),
          type: item.type === "maximize" ? "maximize" : "minimize",
          weight: clampWeight(item.weight),
          description: String(item.description || "").trim(),
        }))
        .filter((item) => item.id > 0 && item.name)
    : [];

  const alternativeIds = new Set(alternatives.map((item) => item.id));
  const criterionIds = new Set(criteria.map((item) => item.id));

  const evaluations = Array.isArray(payload?.evaluations)
    ? payload.evaluations
        .map((item) => ({
          alternativeId: Number(item.alternativeId),
          criterionId: Number(item.criterionId),
          value: Number(item.value),
        }))
        .filter(
          (item) =>
            alternativeIds.has(item.alternativeId) &&
            criterionIds.has(item.criterionId) &&
            Number.isFinite(item.value),
        )
    : [];

  return {
    alternatives: dedupeById(alternatives),
    criteria: dedupeById(criteria),
    evaluations: dedupeEvaluations(evaluations),
    analyticsStrategy: sanitizeStrategy(payload?.analyticsStrategy),
  };
}

function dedupeById(items) {
  const seen = new Set();
  const deduped = [];

  for (const item of items) {
    if (seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    deduped.push(item);
  }

  return deduped;
}

function dedupeEvaluations(items) {
  const map = new Map();

  for (const item of items) {
    map.set(`${item.alternativeId}:${item.criterionId}`, item);
  }

  return Array.from(map.values()).sort((left, right) => {
    if (left.alternativeId !== right.alternativeId) {
      return left.alternativeId - right.alternativeId;
    }
    return left.criterionId - right.criterionId;
  });
}

function clampWeight(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.max(0, Math.min(1, numeric));
}

function sanitizeStrategy(value) {
  return ["additive", "multiplicative", "cautious"].includes(value)
    ? value
    : "additive";
}

async function serveStaticFile(urlPathname, response, isHeadRequest) {
  const relativePath = urlPathname === "/" ? "index.html" : decodeURIComponent(urlPathname.slice(1));
  const filePath = path.resolve(ROOT_DIR, relativePath);
  const rootPrefix = `${ROOT_DIR}${path.sep}`;

  if (filePath !== ROOT_DIR && !filePath.startsWith(rootPrefix)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  let stats;
  try {
    stats = fs.statSync(filePath);
  } catch {
    sendJson(response, 404, { error: "Not found" });
    return;
  }

  if (stats.isDirectory()) {
    await serveStaticFile(path.posix.join(urlPathname, "index.html"), response, isHeadRequest);
    return;
  }

  const extension = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[extension] || "application/octet-stream";

  response.writeHead(200, {
    "Content-Length": stats.size,
    "Content-Type": contentType,
  });

  if (isHeadRequest) {
    response.end();
    return;
  }

  fs.createReadStream(filePath).pipe(response);
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    request.on("data", (chunk) => {
      chunks.push(chunk);
    });

    request.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(error);
      }
    });

    request.on("error", reject);
  });
}

function sendJson(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  response.end(body);
}
