import { dbRaw } from "./db.js";
import type { DayMark } from "../src/lib/checkinRules.js";

const clean = (e: string) => e.toLowerCase().trim();

// ─────────────── CHECK-INS ───────────────
export async function getCheckins(email: string): Promise<Record<string, DayMark>> {
  const pool = dbRaw.pool;
  const out: Record<string, DayMark> = {};
  if (pool) {
    const res = await pool.query("SELECT date, status FROM checkins WHERE user_email = $1", [clean(email)]);
    for (const r of res.rows) out[r.date] = r.status as DayMark;
  } else {
    const data = dbRaw.load();
    for (const r of data.checkins || []) if (r.user_email === clean(email)) out[r.date] = r.status;
  }
  return out;
}

export async function setCheckin(email: string, date: string, status: DayMark | null): Promise<void> {
  const pool = dbRaw.pool;
  if (pool) {
    if (status) {
      await pool.query(
        `INSERT INTO checkins (user_email, date, status) VALUES ($1, $2, $3)
         ON CONFLICT (user_email, date) DO UPDATE SET status = EXCLUDED.status`,
        [clean(email), date, status]
      );
    } else {
      await pool.query("DELETE FROM checkins WHERE user_email = $1 AND date = $2", [clean(email), date]);
    }
  } else {
    const data = dbRaw.load();
    data.checkins = (data.checkins || []).filter((r: any) => !(r.user_email === clean(email) && r.date === date));
    if (status) data.checkins.push({ user_email: clean(email), date, status });
    dbRaw.save(data);
  }
}

// ─────────────── NOTIFICAÇÕES ───────────────
export interface Notif {
  id: number;
  type: string;
  title: string;
  body: string;
  go: string | null;
  read: boolean;
  created_at: string;
}

export async function listNotifications(email: string): Promise<Notif[]> {
  const pool = dbRaw.pool;
  if (pool) {
    const res = await pool.query(
      "SELECT id, type, title, body, go, read, created_at FROM notifications WHERE user_email = $1 ORDER BY created_at DESC, id DESC LIMIT 50",
      [clean(email)]
    );
    return res.rows.map((r: any) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));
  }
  const data = dbRaw.load();
  return (data.notifications || [])
    .filter((n: any) => n.user_email === clean(email))
    .sort((a: any, b: any) => b.id - a.id)
    .slice(0, 50)
    .map(({ user_email, ...n }: any) => n);
}

export async function addNotification(email: string, type: string, title: string, body: string, go: string | null = null) {
  const pool = dbRaw.pool;
  if (pool) {
    await pool.query("INSERT INTO notifications (user_email, type, title, body, go) VALUES ($1, $2, $3, $4, $5)", [
      clean(email),
      type,
      title,
      body,
      go
    ]);
  } else {
    const data = dbRaw.load();
    data.notifications = data.notifications || [];
    data.notifications.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      user_email: clean(email),
      type,
      title,
      body,
      go,
      read: false,
      created_at: new Date().toISOString()
    });
    dbRaw.save(data);
  }
}

export async function markNotificationsRead(email: string, id?: number) {
  const pool = dbRaw.pool;
  if (pool) {
    if (id) await pool.query("UPDATE notifications SET read = TRUE WHERE user_email = $1 AND id = $2", [clean(email), id]);
    else await pool.query("UPDATE notifications SET read = TRUE WHERE user_email = $1", [clean(email)]);
  } else {
    const data = dbRaw.load();
    for (const n of data.notifications || []) if (n.user_email === clean(email) && (!id || n.id === id)) n.read = true;
    dbRaw.save(data);
  }
}

export async function clearNotifications(email: string) {
  const pool = dbRaw.pool;
  if (pool) await pool.query("DELETE FROM notifications WHERE user_email = $1", [clean(email)]);
  else {
    const data = dbRaw.load();
    data.notifications = (data.notifications || []).filter((n: any) => n.user_email !== clean(email));
    dbRaw.save(data);
  }
}

// ─────────────── TROCA DE SENHA COM CÓDIGO ───────────────
export interface PendingPasswordChange {
  email: string;
  code_hash: string;
  new_hash: string;
  attempts: number;
  expires_at: number;
  created_at: number;
}

export async function getPasswordChange(email: string): Promise<PendingPasswordChange | null> {
  const pool = dbRaw.pool;
  if (pool) {
    const res = await pool.query("SELECT * FROM password_changes WHERE email = $1", [clean(email)]);
    if (!res.rows.length) return null;
    const r = res.rows[0];
    return {
      email: r.email,
      code_hash: r.code_hash,
      new_hash: r.new_hash,
      attempts: parseInt(r.attempts) || 0,
      expires_at: new Date(r.expires_at).getTime(),
      created_at: new Date(r.created_at).getTime()
    };
  }
  const data = dbRaw.load();
  return (data.passwordChanges || []).find((r: any) => r.email === clean(email)) || null;
}

export async function savePasswordChange(email: string, codeHash: string, newHash: string, ttlMs: number) {
  const pool = dbRaw.pool;
  const now = Date.now();
  if (pool) {
    await pool.query(
      `INSERT INTO password_changes (email, code_hash, new_hash, attempts, expires_at, created_at)
       VALUES ($1, $2, $3, 0, $4, $5)
       ON CONFLICT (email) DO UPDATE SET code_hash = EXCLUDED.code_hash, new_hash = EXCLUDED.new_hash,
         attempts = 0, expires_at = EXCLUDED.expires_at, created_at = EXCLUDED.created_at`,
      [clean(email), codeHash, newHash, new Date(now + ttlMs), new Date(now)]
    );
  } else {
    const data = dbRaw.load();
    data.passwordChanges = (data.passwordChanges || []).filter((r: any) => r.email !== clean(email));
    data.passwordChanges.push({ email: clean(email), code_hash: codeHash, new_hash: newHash, attempts: 0, expires_at: now + ttlMs, created_at: now });
    dbRaw.save(data);
  }
}

export async function bumpPasswordChangeAttempts(email: string) {
  const pool = dbRaw.pool;
  if (pool) await pool.query("UPDATE password_changes SET attempts = attempts + 1 WHERE email = $1", [clean(email)]);
  else {
    const data = dbRaw.load();
    const r = (data.passwordChanges || []).find((x: any) => x.email === clean(email));
    if (r) r.attempts++;
    dbRaw.save(data);
  }
}

export async function deletePasswordChange(email: string) {
  const pool = dbRaw.pool;
  if (pool) await pool.query("DELETE FROM password_changes WHERE email = $1", [clean(email)]);
  else {
    const data = dbRaw.load();
    data.passwordChanges = (data.passwordChanges || []).filter((r: any) => r.email !== clean(email));
    dbRaw.save(data);
  }
}

// ─────────────── LISTA DE USUÁRIOS PARA E-MAILS ───────────────
export async function usersWithEmailOptIn(): Promise<any[]> {
  const pool = dbRaw.pool;
  if (pool) {
    const res = await pool.query("SELECT * FROM users WHERE email_opt_in = TRUE");
    return res.rows;
  }
  const data = dbRaw.load();
  return (data.users || []).filter((u: any) => u.email_opt_in);
}

// ─────────────── EXPORTAR DADOS ───────────────
export async function exportUserData(email: string) {
  const pool = dbRaw.pool;
  const e = clean(email);
  if (pool) {
    const q = (sql: string) => pool.query(sql, [e]).then((r: any) => r.rows);
    const [user] = await q(
      "SELECT name, email, birth_date, height, target_weight, created_at, checkin_start, terms_accepted_at, email_opt_in FROM users WHERE email = $1"
    );
    return {
      exportado_em: new Date().toISOString(),
      perfil: user,
      check_ins: await q("SELECT date, status FROM checkins WHERE user_email = $1 ORDER BY date"),
      pesos: await q("SELECT date, weight FROM weight_logs WHERE user_email = $1 ORDER BY date"),
      treinos: await q(
        `SELECT w.date, w.title, w.notes, COALESCE(json_agg(json_build_object('exercicio', e.exercise_name, 'series', e.sets, 'reps', e.reps, 'carga', e.weight)) FILTER (WHERE e.id IS NOT NULL), '[]') AS exercicios
         FROM workouts w LEFT JOIN workout_exercises e ON e.workout_id = w.id WHERE w.user_email = $1 GROUP BY w.id ORDER BY w.date`
      ),
      refeicoes: await q("SELECT date, meal_type, description, amount, calories, protein, carbs, fat FROM meals WHERE user_email = $1 ORDER BY date"),
      lembretes: await q("SELECT date, text, completed FROM reminders WHERE user_email = $1 ORDER BY date"),
      notificacoes: await q("SELECT type, title, body, read, created_at FROM notifications WHERE user_email = $1 ORDER BY created_at")
    };
  }
  const data = dbRaw.load();
  const mine = (list: any[] = []) => list.filter((x: any) => (x.user_email || "").toLowerCase() === e);
  const { password_hash, session_version, ...perfil } = (data.users || []).find((u: any) => u.email === e) || {};
  return {
    exportado_em: new Date().toISOString(),
    perfil,
    check_ins: mine(data.checkins),
    pesos: mine(data.weightLogs),
    treinos: mine(data.workouts),
    refeicoes: mine(data.meals),
    lembretes: mine(data.reminders),
    notificacoes: mine(data.notifications)
  };
}

// ─────────────── AVISOS SEM DUPLICAR ───────────────
// Duas requisições ao mesmo tempo (ex.: app abrindo) não podem criar o mesmo aviso duas vezes.
// Só quem "ganha" a atualização no banco cria a notificação.

/** Registra a visita. Se a pessoa estava sumida há `awayDays`+ dias, devolve quantos dias (só para UMA requisição). */
export async function claimVisit(email: string, awayDays: number): Promise<number | null> {
  const pool = dbRaw.pool;
  if (pool) {
    const res = await pool.query(
      `WITH old AS (SELECT id, last_seen_at FROM users WHERE email = $1 FOR UPDATE)
       UPDATE users u SET last_seen_at = NOW() FROM old WHERE u.id = old.id
       RETURNING old.last_seen_at AS prev`,
      [clean(email)]
    );
    const prev = res.rows[0]?.prev ? new Date(res.rows[0].prev).getTime() : 0;
    if (!prev) return null;
    const days = Math.floor((Date.now() - prev) / 86400000);
    return days >= awayDays ? days : null;
  }
  const data = dbRaw.load();
  const u = (data.users || []).find((x: any) => clean(x.email) === clean(email));
  if (!u) return null;
  const prev = u.last_seen_at ? new Date(u.last_seen_at).getTime() : 0;
  u.last_seen_at = new Date().toISOString();
  dbRaw.save(data);
  if (!prev) return null;
  const days = Math.floor((Date.now() - prev) / 86400000);
  return days >= awayDays ? days : null;
}

/** Marca que o aviso "não marcou ontem" do dia `day` já foi criado. true = esta requisição é a primeira. */
export async function claimPendNotif(email: string, day: string): Promise<boolean> {
  const pool = dbRaw.pool;
  if (pool) {
    const res = await pool.query(
      `UPDATE users SET pend_notif_date = $1 WHERE email = $2 AND pend_notif_date IS DISTINCT FROM $1 RETURNING id`,
      [day, clean(email)]
    );
    return res.rows.length > 0;
  }
  const data = dbRaw.load();
  const u = (data.users || []).find((x: any) => clean(x.email) === clean(email));
  if (!u || u.pend_notif_date === day) return false;
  u.pend_notif_date = day;
  dbRaw.save(data);
  return true;
}

// ─────────────── LIMITE DE TENTATIVAS DE LOGIN ───────────────
export const LOGIN_MAX_FAILS = 5;
const LOGIN_WINDOW_MIN = 15;
const memFails = new Map<string, { fails: number; first: number; lockedUntil: number }>();

/** Segundos que faltam para liberar o login (0 = liberado) */
export async function loginLockSeconds(email: string): Promise<number> {
  const pool = dbRaw.pool;
  if (pool) {
    const res = await pool.query(
      `SELECT CEIL(EXTRACT(EPOCH FROM (locked_until - NOW()))) AS s FROM login_attempts WHERE email = $1 AND locked_until > NOW()`,
      [clean(email)]
    );
    return res.rows[0] ? Math.max(0, Number(res.rows[0].s)) : 0;
  }
  const m = memFails.get(clean(email));
  return m && m.lockedUntil > Date.now() ? Math.ceil((m.lockedUntil - Date.now()) / 1000) : 0;
}

/** Conta uma senha errada. Na 5ª dentro de 15 min, bloqueia por 15 min. */
export async function registerLoginFail(email: string): Promise<void> {
  const pool = dbRaw.pool;
  if (pool) {
    await pool.query(
      `INSERT INTO login_attempts (email, fails, first_fail) VALUES ($1, 1, NOW())
       ON CONFLICT (email) DO UPDATE SET
         fails = CASE WHEN login_attempts.first_fail < NOW() - make_interval(mins => $2) THEN 1 ELSE login_attempts.fails + 1 END,
         first_fail = CASE WHEN login_attempts.first_fail < NOW() - make_interval(mins => $2) THEN NOW() ELSE login_attempts.first_fail END,
         locked_until = CASE
           WHEN login_attempts.first_fail >= NOW() - make_interval(mins => $2) AND login_attempts.fails + 1 >= $3
           THEN NOW() + make_interval(mins => $2) ELSE login_attempts.locked_until END`,
      [clean(email), LOGIN_WINDOW_MIN, LOGIN_MAX_FAILS]
    );
    return;
  }
  const k = clean(email);
  const now = Date.now();
  const m = memFails.get(k);
  if (!m || now - m.first > LOGIN_WINDOW_MIN * 60000) memFails.set(k, { fails: 1, first: now, lockedUntil: 0 });
  else {
    m.fails++;
    if (m.fails >= LOGIN_MAX_FAILS) m.lockedUntil = now + LOGIN_WINDOW_MIN * 60000;
  }
}

export async function clearLoginFails(email: string): Promise<void> {
  const pool = dbRaw.pool;
  if (pool) {
    await pool.query("DELETE FROM login_attempts WHERE email = $1", [clean(email)]);
    return;
  }
  memFails.delete(clean(email));
}
