// store.ts - yerel kayit: thread + olay (SQLite)
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Block } from "@sakai/protocol";

export type ThreadSatir = {
  id: string;
  title: string;
  project: string;
  summary: string;
  createdAt: number;
  updatedAt: number;
  count: number;
  archivedAt: number | null;
};

export type OlaySatir = {
  id: string;
  seq: number;
  role: string;
  kind: string;
  content: Block[];
  meta?: Record<string, unknown>;
  createdAt: number;
};

export type ThreadDetay = { thread: ThreadSatir; events: OlaySatir[] };

export type ProfilSatir = { id: string; ad: string; not: string; updatedAt: number };

type HamOlay = {
  id: string;
  seq: number;
  role: string;
  kind: string;
  content: string;
  meta: string | null;
  createdAt: number;
};

const SEMA = `
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  project TEXT NOT NULL DEFAULT 'default',
  summary TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  archived_at INTEGER
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  role TEXT NOT NULL,
  kind TEXT NOT NULL,
  content TEXT NOT NULL,
  meta TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  ad TEXT NOT NULL,
  notlar TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_events_thread ON events (thread_id, seq);
`;

const THREAD_KOLON = `
  t.id, t.title, t.project, t.summary,
  t.created_at AS createdAt, t.updated_at AS updatedAt,
  t.archived_at AS archivedAt,
  (SELECT COUNT(*) FROM events e WHERE e.thread_id = t.id) AS count
`;

function metinOf(content: Block[]): string {
  return content
    .filter((b) => b.type === "text")
    .map((b) => (b.type === "text" ? b.text : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function baslikYap(ham: string): string {
  let metin = ham
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^[-*•>\d.\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();

  metin = metin.replace(/^(merhaba|selam|hey|hi|hello|gunaydin|günaydın|iyi aksamlar|iyi akşamlar)[,!.\s]*/i, "");
  if (!metin) metin = ham.replace(/\s+/g, " ").trim();
  if (!metin) return "";

  if (metin.length > 48) {
    const kes = metin.slice(0, 48);
    const bosluk = kes.lastIndexOf(" ");
    metin = `${(bosluk > 24 ? kes.slice(0, bosluk) : kes).trim()}…`;
  }

  return metin.charAt(0).toUpperCase() + metin.slice(1);
}

function ozetYap(ham: string): string {
  let metin = ham
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#*_>~-]+/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  if (metin.length > 150) {
    const kes = metin.slice(0, 150);
    const nokta = Math.max(kes.lastIndexOf(". "), kes.lastIndexOf("! "), kes.lastIndexOf("? "));
    metin = nokta > 80 ? kes.slice(0, nokta + 1) : `${kes.slice(0, kes.lastIndexOf(" ")).trim()}…`;
  }

  return metin;
}

export class Store {
  private db: Database;

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path, { create: true });
    this.db.exec(SEMA);

    const kolonlar = this.db.query("PRAGMA table_info(threads)").all() as { name: string }[];
    if (!kolonlar.some((k) => k.name === "archived_at")) {
      this.db.exec("ALTER TABLE threads ADD COLUMN archived_at INTEGER");
    }
    this.db.exec("CREATE INDEX IF NOT EXISTS ix_threads_archived ON threads (archived_at)");

    this.temizle();
  }

  kapat(): void {
    this.db.close();
  }

  threads(arsiv = false): ThreadSatir[] {
    const kosul = arsiv ? "t.archived_at IS NOT NULL" : "t.archived_at IS NULL";
    return this.db
      .query(`SELECT ${THREAD_KOLON} FROM threads t WHERE ${kosul} ORDER BY t.updated_at DESC`)
      .all() as ThreadSatir[];
  }

  tek(id: string): ThreadSatir | null {
    return (this.db
      .query(`SELECT ${THREAD_KOLON} FROM threads t WHERE t.id = ?`)
      .get(id) ?? null) as ThreadSatir | null;
  }

  var(id: string): boolean {
    return !!this.tek(id);
  }

  ac(id: string): ThreadDetay | null {
    const thread = this.tek(id);
    if (!thread) return null;

    const ham = this.db
      .query(
        `SELECT id, seq, role, kind, content, meta, created_at AS createdAt
         FROM events WHERE thread_id = ? ORDER BY seq`,
      )
      .all(id) as HamOlay[];

    return {
      thread,
      events: ham.map((e) => ({
        id: e.id,
        seq: e.seq,
        role: e.role,
        kind: e.kind,
        content: JSON.parse(e.content) as Block[],
        ...(e.meta ? { meta: JSON.parse(e.meta) as Record<string, unknown> } : {}),
        createdAt: e.createdAt,
      })),
    };
  }

  olustur(title = "", project = "default"): ThreadSatir {
    const id = crypto.randomUUID();
    const now = Date.now();
    this.db
      .query(
        "INSERT INTO threads (id, title, project, summary, created_at, updated_at) VALUES (?, ?, ?, '', ?, ?)",
      )
      .run(id, title, project, now, now);
    return this.tek(id)!;
  }

  adlandir(id: string, title: string): boolean {
    const sonuc = this.db.query("UPDATE threads SET title = ? WHERE id = ?").run(title, id);
    return sonuc.changes > 0;
  }

  /** son asistan cevabini siler (yeniden uretme). Yalniz son kullanici mesajindan sonraki cevabi siler. */
  sonCevapSil(threadId: string): boolean {
    const satir = this.db
      .query(
        `SELECT e.id FROM events e
         WHERE e.thread_id = ? AND e.role = 'assistant'
           AND e.seq > COALESCE(
             (SELECT MAX(u.seq) FROM events u WHERE u.thread_id = ? AND u.role = 'user'), 0
           )
         ORDER BY e.seq DESC LIMIT 1`,
      )
      .get(threadId, threadId) as { id: string } | null;
    if (!satir) return false;
    this.db.query("DELETE FROM events WHERE id = ?").run(satir.id);
    return true;
  }

  sil(id: string, kalici = false): boolean {
    if (!kalici) {
      const simdi = Date.now();
      const sonuc = this.db
        .query("UPDATE threads SET archived_at = ? WHERE id = ? AND archived_at IS NULL")
        .run(simdi, id);
      return sonuc.changes > 0;
    }

    this.db.query("DELETE FROM events WHERE thread_id = ?").run(id);
    const sonuc = this.db.query("DELETE FROM threads WHERE id = ?").run(id);
    return sonuc.changes > 0;
  }

  geriAl(id: string): boolean {
    const sonuc = this.db
      .query("UPDATE threads SET archived_at = NULL WHERE id = ? AND archived_at IS NOT NULL")
      .run(id);
    return sonuc.changes > 0;
  }

  temizle(gun = 30): number {
    const sinir = Date.now() - gun * 24 * 60 * 60 * 1000;
    const eskiler = this.db
      .query("SELECT id FROM threads WHERE archived_at IS NOT NULL AND archived_at <= ?")
      .all(sinir) as { id: string }[];
    for (const t of eskiler) {
      this.db.query("DELETE FROM events WHERE thread_id = ?").run(t.id);
      this.db.query("DELETE FROM threads WHERE id = ?").run(t.id);
    }
    return eskiler.length;
  }

  olayEkle(
    threadId: string,
    role: "user" | "assistant" | "tool",
    kind: "message" | "answer" | "tool",
    content: Block[],
    meta?: Record<string, unknown>,
  ): string {
    const now = Date.now();
    const n = this.db
      .query("SELECT COALESCE(MAX(seq), 0) AS n FROM events WHERE thread_id = ?")
      .get(threadId) as { n: number };

    const id = crypto.randomUUID();
    this.db
      .query(
        "INSERT INTO events (id, thread_id, seq, role, kind, content, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        id,
        threadId,
        n.n + 1,
        role,
        kind,
        JSON.stringify(content),
        meta ? JSON.stringify(meta) : null,
        now,
      );

    this.db.query("UPDATE threads SET updated_at = ? WHERE id = ?").run(now, threadId);

    if (role === "user") {
      const metin = metinOf(content);
      const aday = baslikYap(metin);
      if (aday) {
        const durum = this.db
          .query(
            `SELECT title,
               (SELECT COUNT(*) FROM events WHERE thread_id = ? AND role = 'user') AS n
             FROM threads WHERE id = ?`,
          )
          .get(threadId, threadId) as { title: string; n: number } | null;
        if (durum && (!durum.title || (durum.n <= 3 && aday.length > durum.title.length + 4))) {
          this.db.query("UPDATE threads SET title = ? WHERE id = ?").run(aday, threadId);
        }
      }
    }

    if (role === "assistant") {
      const durum = this.db
        .query("SELECT summary FROM threads WHERE id = ?")
        .get(threadId) as { summary: string } | null;
      if (durum && !durum.summary) {
        const ozet = ozetYap(metinOf(content));
        if (ozet) {
          this.db.query("UPDATE threads SET summary = ? WHERE id = ?").run(ozet, threadId);
        }
      }
    }

    return id;
  }

  profiller(): ProfilSatir[] {
    return this.db
      .query(
        "SELECT id, ad, notlar AS [not], updated_at AS updatedAt FROM profiles ORDER BY updated_at DESC",
      )
      .all() as ProfilSatir[];
  }

  profilKaydet(id: string | undefined, ad: string, not: string): ProfilSatir {
    const pid = (id ?? "").trim() || crypto.randomUUID().slice(0, 8);
    if (pid === "default") throw new Error("default profil degistirilemez");
    const now = Date.now();
    this.db
      .query(
        `INSERT INTO profiles (id, ad, notlar, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           ad = excluded.ad,
           notlar = excluded.notlar,
           updated_at = excluded.updated_at`,
      )
      .run(pid, ad.slice(0, 60), not, now, now);

    return this.db
      .query("SELECT id, ad, notlar AS [not], updated_at AS updatedAt FROM profiles WHERE id = ?")
      .get(pid) as ProfilSatir;
  }

  profilSil(id: string): boolean {
    if (id === "default") return false;
    return this.db.query("DELETE FROM profiles WHERE id = ?").run(id).changes > 0;
  }

  iceAktar(items: { title?: string; messages?: { role: string; content: Block[] }[] }[]): number {
    let sayi = 0;
    for (const it of items) {
      if (!it || typeof it !== "object") continue;
      const t = this.olustur(String(it.title ?? "").slice(0, 80), "default");
      for (const m of Array.isArray(it.messages) ? it.messages : []) {
        if (!m || typeof m !== "object" || !Array.isArray(m.content)) continue;
        const rol = m.role === "user" ? "user" : "assistant";
        this.olayEkle(t.id, rol, rol === "user" ? "message" : "answer", m.content);
        sayi++;
      }
    }
    return sayi;
  }
}
