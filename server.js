const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const PORT = process.env.PORT || 3000;
/** Корень статики (HTML/JS/CSS) — папка проекта */
const ROOT = __dirname;
/**
 * Куда писать data/events.json и uploads/ (на Render: Persistent Disk + этот путь).
 * Пример: STORAGE_ROOT=/var/data
 */
const STORAGE_ROOT = process.env.STORAGE_ROOT || ROOT;
const DATA_DIR = path.join(STORAGE_ROOT, "data");
const EVENTS_FILE = path.join(DATA_DIR, "events.json");
const UPLOADS_DIR = path.join(STORAGE_ROOT, "uploads");

/** Стабильные id, чтобы дефолтные точки совпадали между перезапусками */
const DEFAULT_EVENTS = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    title: "Наша первая встреча",
    date: "12.03.2021",
    description: "День, когда началась наша история.",
    noteSema: "",
    noteElya: "",
    photos: [
      "https://images.unsplash.com/photo-1529634899784-7e0f85f4f2b9?auto=format&fit=crop&w=600&q=80",
    ],
    x: 18,
    y: 65,
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    title: "Первое путешествие",
    date: "25.08.2022",
    description: "Невероятные выходные вместе и много счастливых моментов.",
    noteSema: "",
    noteElya: "",
    photos: [
      "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=600&q=80",
      "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=600&q=80",
    ],
    x: 43,
    y: 37,
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    title: "Наша 1-ая годовщина",
    date: "01.04.2026",
    description: "Празднуем еще один прекрасный год нашей жизни вместе.",
    noteSema: "",
    noteElya: "",
    photos: [
      "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=600&q=80",
    ],
    x: 74,
    y: 54,
  },
];

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readEvents() {
  try {
    const raw = fs.readFileSync(EVENTS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    /* нет файла или битый JSON */
  }
  return DEFAULT_EVENTS.map((e) => ({ ...e, photos: [...e.photos] }));
}

function writeEvents(events) {
  fs.writeFileSync(EVENTS_FILE, JSON.stringify(events, null, 2), "utf8");
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "") || ".jpg";
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\//.test(file.mimetype || "");
    cb(null, ok);
  },
});

ensureDirs();

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "50mb" }));

app.get("/api/events", (_req, res) => {
  res.json(readEvents());
});

app.put("/api/events", (req, res) => {
  const body = req.body;
  if (!Array.isArray(body)) {
    res.status(400).json({ error: "Ожидался массив событий" });
    return;
  }
  writeEvents(body);
  res.json({ ok: true });
});

app.post("/api/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "Файл не получен" });
    return;
  }
  res.json({ url: `/uploads/${req.file.filename}` });
});

app.use("/uploads", express.static(UPLOADS_DIR));
app.use(express.static(ROOT));

app.listen(PORT, () => {
  console.log(`Откройте в браузере: http://localhost:${PORT}`);
});
