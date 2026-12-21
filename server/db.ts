import { Pool } from "pg";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { hashPassword, verifyPassword, isHashed } from "./auth.js";

dotenv.config({ path: ".env.local" });
dotenv.config();

// Define TypeScript interfaces for our database records
export interface Reminder {
  id: number;
  date: string; // YYYY-MM-DD
  text: string;
  completed: boolean;
  created_at?: Date;
}

export interface WorkoutExercise {
  id?: number;
  workout_id?: number;
  exercise_name: string;
  sets: number;
  reps: string; // e.g. "8-10" or "10"
  weight: number; // in kg
}

export interface Workout {
  id: number;
  date: string; // YYYY-MM-DD
  title: string;
  notes?: string;
  exercises: WorkoutExercise[];
}

export interface Meal {
  id: number;
  date: string; // YYYY-MM-DD
  meal_type: string; // e.g. "Café da manhã", "Almoço", etc.
  description: string;
  amount: string; // e.g. "250g" or "1kg"
  calories: number;
  protein: number; // grams
  carbs: number; // grams
  fat: number; // grams
}

export interface WeightLog {
  id: number;
  date: string; // YYYY-MM-DD
  weight: number; // in kg
}

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  birth_date: string;
  height: number;
  target_weight: number;
  streak_count: number;
  checked_in_today: boolean;
  last_checkin_date?: string | null; // YYYY-MM-DD (data local do usuário)
  session_version: number;
  checkin_start?: string | null; // primeiro dia que conta no calendário de check-ins
  terms_accepted_at?: string | null;
  terms_version?: number;
  email_opt_in?: boolean;
  last_seen_at?: string | null;
  away_email_for?: string | null;
  pend_email_date?: string | null;
  pend_notif_date?: string | null;
  medals_notified?: string;
  created_at?: Date;
}

export interface PasswordReset {
  id: number;
  email: string;
  code_hash: string;
  attempts: number;
  expires_at: number; // ms
  created_at: number; // ms
}

const JSON_DB_PATH = process.env.VERCEL
  ? path.join("/tmp", "data-store.json")
  : path.join(process.cwd(), "data-store.json");

let memoryCacheDb: any = null;

// Helper to check and load JSON DB
function loadJsonDb() {
  if (memoryCacheDb) return memoryCacheDb;
  try {
    if (!fs.existsSync(JSON_DB_PATH)) {
      const initialData = {
        users: [],
        reminders: [],
        workouts: [],
        meals: [],
        weightLogs: []
      };
      try {
        fs.writeFileSync(JSON_DB_PATH, JSON.stringify(initialData, null, 2));
      } catch (err) {
        // Read-only filesystem (e.g. Vercel Serverless)
      }
      memoryCacheDb = initialData;
      return initialData;
    }
    const loaded = JSON.parse(fs.readFileSync(JSON_DB_PATH, "utf-8"));
    if (!loaded.users) loaded.users = [];
    memoryCacheDb = loaded;
    return loaded;
  } catch (err) {
    if (!memoryCacheDb) {
      memoryCacheDb = { users: [], reminders: [], workouts: [], meals: [], weightLogs: [] };
    }
    return memoryCacheDb;
  }
}

function saveJsonDb(data: any) {
  memoryCacheDb = data;
  try {
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify(data, null, 2));
  } catch (err) {
    // Read-only filesystem warning
    console.warn("[Pulso DB] Non-fatal: Could not write to disk (read-only filesystem):", err);
  }
}

// PostgreSQL setup
const databaseUrl = process.env.DATABASE_URL;
let pool: Pool | null = null;

if (databaseUrl) {
  console.log("PostgreSQL DATABASE_URL detected. Setting up Postgres pool...");
  pool = new Pool({
    connectionString: databaseUrl,
    max: 3, // serverless: poucas conexões por instância
    connectionTimeoutMillis: 10000,
    ssl: {
      rejectUnauthorized: false // Required for Neon and other hosted postgres instances
    }
  });
  pool.on("error", (e) => console.error("[Pulso DB] pool error:", e));

  // Guarda as funções originais (as versões "com espera" são definidas mais abaixo)
  const rawConnect = pool.connect.bind(pool) as any;
  const rawQuery = pool.query.bind(pool) as any;

  // Initialize tables in PostgreSQL automatically
  // Aumente este número sempre que mudar as tabelas/migrações abaixo.
  // Com a versão já gravada no banco, o servidor pula as migrações (inicia bem mais rápido).
  const SCHEMA_VERSION = "2026-12-21";

  const initDb = async () => {
    let client: any;
    try {
      client = await rawConnect();
      const hasMeta = await client.query(`SELECT to_regclass('public.app_meta') AS t`);
      if (hasMeta.rows[0]?.t) {
        const v = await client.query(`SELECT value FROM app_meta WHERE key = 'schema'`);
        if (v.rows[0]?.value === SCHEMA_VERSION) {
          initDone = true;
          return;
        }
      }
      console.log("Initializing PostgreSQL database tables if they do not exist...");
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          birth_date VARCHAR(20),
          height INTEGER DEFAULT 175,
          target_weight NUMERIC DEFAULT 75.0,
          streak_count INTEGER DEFAULT 0,
          checked_in_today BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS reminders (
          id SERIAL PRIMARY KEY,
          user_email VARCHAR(255),
          date VARCHAR(50) NOT NULL,
          text TEXT NOT NULL,
          completed BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS workouts (
          id SERIAL PRIMARY KEY,
          user_email VARCHAR(255),
          date VARCHAR(50) NOT NULL,
          title VARCHAR(255) NOT NULL,
          notes TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS workout_exercises (
          id SERIAL PRIMARY KEY,
          workout_id INTEGER REFERENCES workouts(id) ON DELETE CASCADE,
          exercise_name VARCHAR(255) NOT NULL,
          sets INTEGER NOT NULL,
          reps VARCHAR(50) NOT NULL,
          weight NUMERIC NOT NULL
        );

        CREATE TABLE IF NOT EXISTS meals (
          id SERIAL PRIMARY KEY,
          user_email VARCHAR(255),
          date VARCHAR(50) NOT NULL,
          meal_type VARCHAR(100) NOT NULL,
          description TEXT NOT NULL,
          amount VARCHAR(50) NOT NULL,
          calories INTEGER NOT NULL,
          protein NUMERIC NOT NULL,
          carbs NUMERIC NOT NULL,
          fat NUMERIC NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS weight_logs (
          id SERIAL PRIMARY KEY,
          user_email VARCHAR(255),
          date VARCHAR(50) NOT NULL,
          weight NUMERIC NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        ALTER TABLE reminders ALTER COLUMN date TYPE VARCHAR(50);
        ALTER TABLE workouts ALTER COLUMN date TYPE VARCHAR(50);
        ALTER TABLE meals ALTER COLUMN date TYPE VARCHAR(50);
        ALTER TABLE weight_logs ALTER COLUMN date TYPE VARCHAR(50);

        ALTER TABLE reminders ADD COLUMN IF NOT EXISTS user_email VARCHAR(255);
        ALTER TABLE workouts ADD COLUMN IF NOT EXISTS user_email VARCHAR(255);
        ALTER TABLE meals ADD COLUMN IF NOT EXISTS user_email VARCHAR(255);
        ALTER TABLE weight_logs ADD COLUMN IF NOT EXISTS user_email VARCHAR(255);

        ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS last_checkin_date VARCHAR(10);

        CREATE TABLE IF NOT EXISTS password_resets (
          id SERIAL PRIMARY KEY,
          email VARCHAR(255) NOT NULL,
          code_hash VARCHAR(128) NOT NULL,
          attempts INTEGER DEFAULT 0,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_password_resets_email ON password_resets(email);

        ALTER TABLE users ADD COLUMN IF NOT EXISTS checkin_start VARCHAR(10);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version INTEGER DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS email_opt_in BOOLEAN DEFAULT FALSE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS away_email_for TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS pend_email_date VARCHAR(10);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS pend_notif_date VARCHAR(10);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS medals_notified TEXT DEFAULT '';

        CREATE TABLE IF NOT EXISTS checkins (
          id SERIAL PRIMARY KEY,
          user_email VARCHAR(255) NOT NULL,
          date VARCHAR(10) NOT NULL,
          status CHAR(1) NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(user_email, date)
        );
        CREATE TABLE IF NOT EXISTS notifications (
          id SERIAL PRIMARY KEY,
          user_email VARCHAR(255) NOT NULL,
          type VARCHAR(20) NOT NULL,
          title TEXT NOT NULL,
          body TEXT NOT NULL,
          go VARCHAR(20),
          read BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_email);
        CREATE TABLE IF NOT EXISTS password_changes (
          email VARCHAR(255) PRIMARY KEY,
          code_hash VARCHAR(128) NOT NULL,
          new_hash VARCHAR(255) NOT NULL,
          attempts INTEGER DEFAULT 0,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      // Contas antigas: o calendário de check-ins começa hoje (ou no último check-in)
      const spToday = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      await client.query(
        `INSERT INTO checkins (user_email, date, status)
         SELECT email, last_checkin_date, 't' FROM users
         WHERE last_checkin_date IS NOT NULL AND checkin_start IS NULL
         ON CONFLICT (user_email, date) DO NOTHING`
      );
      await client.query(
        `UPDATE users SET checkin_start = LEAST(COALESCE(last_checkin_date, $1), $1) WHERE checkin_start IS NULL`,
        [spToday]
      );

      // O sistema antigo só guardava "sequência de N dias" + data do último check-in.
      // Recria esses N dias como treino no histórico (uma vez só), para nada começar do zero.
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS legacy_backfilled BOOLEAN DEFAULT FALSE`);
      await client.query(
        `INSERT INTO checkins (user_email, date, status)
         SELECT u.email, to_char(u.last_checkin_date::date - g, 'YYYY-MM-DD'), 't'
         FROM users u, generate_series(0, LEAST(u.streak_count, 365) - 1) AS g
         WHERE NOT COALESCE(u.legacy_backfilled, FALSE) AND u.streak_count > 0
           AND u.last_checkin_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
         ON CONFLICT (user_email, date) DO NOTHING`
      );
      await client.query(
        `UPDATE users SET checkin_start = LEAST(checkin_start, to_char(last_checkin_date::date - (LEAST(streak_count, 365) - 1), 'YYYY-MM-DD'))
         WHERE NOT COALESCE(legacy_backfilled, FALSE) AND streak_count > 0
           AND last_checkin_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`
      );
      await client.query(`UPDATE users SET legacy_backfilled = TRUE WHERE NOT COALESCE(legacy_backfilled, FALSE)`);

      // Contas antigas sem data do último check-in: libera os 2 dias anteriores ao início
      // para a pessoa marcar ela mesma (treino, folga ou falta).
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS start_extended BOOLEAN DEFAULT FALSE`);
      await client.query(
        `UPDATE users
         SET checkin_start = GREATEST(to_char(created_at::date, 'YYYY-MM-DD'), to_char(checkin_start::date - 2, 'YYYY-MM-DD'))
         WHERE NOT COALESCE(start_extended, FALSE) AND checkin_start IS NOT NULL
           AND created_at::date < checkin_start::date`
      );
      await client.query(`UPDATE users SET start_extended = TRUE WHERE NOT COALESCE(start_extended, FALSE)`);

      // Migração: senhas antigas salvas em texto puro viram hash (scrypt)
      const plain = await client.query("SELECT id, password_hash FROM users WHERE password_hash NOT LIKE 'scrypt$%'");
      for (const row of plain.rows) {
        const hashed = await hashPassword(String(row.password_hash ?? ""));
        await client.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hashed, row.id]);
      }
      if (plain.rows.length > 0) {
        console.log(`[Pulso DB] ${plain.rows.length} senha(s) antiga(s) convertida(s) para hash.`);
      }
      // Limite de tentativas de login
      await client.query(`
        CREATE TABLE IF NOT EXISTS login_attempts (
          email VARCHAR(255) PRIMARY KEY,
          fails INTEGER NOT NULL DEFAULT 0,
          first_fail TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          locked_until TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS idx_checkins_user ON checkins(user_email);
        CREATE TABLE IF NOT EXISTS app_meta (key VARCHAR(50) PRIMARY KEY, value TEXT NOT NULL);
      `);
      await client.query(
        `INSERT INTO app_meta (key, value) VALUES ('schema', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [SCHEMA_VERSION]
      );
      console.log("PostgreSQL database tables initialized successfully.");

      // Check if weight logs are empty
      const checkWeight = await client.query("SELECT COUNT(*) FROM weight_logs");
      if (parseInt(checkWeight.rows[0].count) === 0) {
        console.log("Database initialized clean for weight logs.");
      }
      initDone = true;
    } catch (err) {
      console.error("Error setting up PostgreSQL database tables:", err);
    } finally {
      if (client) client.release(initDone ? undefined : true);
    }
  };

  // Em serverless a função pode atender requisições antes das tabelas existirem.
  // Toda query/connect espera a criação das tabelas terminar. Se a conexão
  // falhar (ex.: Neon acordando), tenta de novo na próxima requisição.
  let initDone = false;
  let initPromise: Promise<void> | null = null;
  const ensureInit = async () => {
    if (initDone) return;
    if (!initPromise) {
      initPromise = (async () => {
        for (let attempt = 1; attempt <= 3 && !initDone; attempt++) {
          await initDb();
          if (!initDone && attempt < 3) await new Promise((r) => setTimeout(r, 800 * attempt));
        }
      })().finally(() => {
        initPromise = null;
      });
    }
    await initPromise;
  };
  ensureInit();
  (pool as any).query = async (...args: any[]) => {
    await ensureInit();
    return rawQuery(...args);
  };
  (pool as any).connect = async (...args: any[]) => {
    await ensureInit();
    return rawConnect(...args);
  };
} else {
  console.log("No DATABASE_URL provided. Operating in JSON File mode for preview.");
  loadJsonDb(); // Seed JSON if not exists
}

// Data methods
export const db = {
  // REMINDERS
  getReminders: async (userEmail?: string): Promise<Reminder[]> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "SELECT * FROM reminders";
      const params: any[] = [];
      if (cleanEmail) {
        query += " WHERE user_email = $1";
        params.push(cleanEmail);
      } else {
        query += " WHERE (user_email IS NULL OR user_email = '')";
      }
      query += " ORDER BY date ASC, id ASC";
      const res = await pool.query(query, params);
      return res.rows.map(r => ({
        id: r.id,
        date: r.date,
        text: r.text,
        completed: r.completed
      }));
    } else {
      const data = loadJsonDb();
      if (!cleanEmail) {
        return (data.reminders || []).filter((r: any) => !r.user_email);
      }
      return (data.reminders || []).filter((r: any) => r.user_email && r.user_email.toLowerCase() === cleanEmail);
    }
  },

  addReminder: async (userEmail: string, date: string, text: string): Promise<Reminder> => {
    const cleanEmail = userEmail.toLowerCase().trim();
    if (pool) {
      const res = await pool.query(
        "INSERT INTO reminders (user_email, date, text, completed) VALUES ($1, $2, $3, FALSE) RETURNING *",
        [cleanEmail, date, text]
      );
      const r = res.rows[0];
      return { id: r.id, date: r.date, text: r.text, completed: r.completed };
    } else {
      const data = loadJsonDb();
      if (!data.reminders) data.reminders = [];
      const newReminder: any = {
        id: data.reminders.length > 0 ? Math.max(...data.reminders.map((r: any) => r.id)) + 1 : 1,
        user_email: cleanEmail,
        date,
        text,
        completed: false
      };
      data.reminders.push(newReminder);
      saveJsonDb(data);
      return { id: newReminder.id, date, text, completed: false };
    }
  },

  completeReminder: async (id: number, completed: boolean, userEmail?: string): Promise<boolean> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "UPDATE reminders SET completed = $1 WHERE id = $2";
      const params: any[] = [completed, id];
      if (cleanEmail) {
        query += " AND user_email = $3";
        params.push(cleanEmail);
      }
      const res = await pool.query(query, params);
      return (res.rowCount ?? 0) > 0;
    } else {
      const data = loadJsonDb();
      const idx = (data.reminders || []).findIndex((r: any) => r.id === id && (!cleanEmail || (r.user_email || '').toLowerCase() === cleanEmail));
      if (idx !== -1) {
        data.reminders[idx].completed = completed;
        saveJsonDb(data);
        return true;
      }
      return false;
    }
  },

  deleteReminder: async (id: number, userEmail?: string): Promise<boolean> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "DELETE FROM reminders WHERE id = $1";
      const params: any[] = [id];
      if (cleanEmail) {
        query += " AND user_email = $2";
        params.push(cleanEmail);
      }
      const res = await pool.query(query, params);
      return (res.rowCount ?? 0) > 0;
    } else {
      const data = loadJsonDb();
      const initialLen = (data.reminders || []).length;
      data.reminders = (data.reminders || []).filter((r: any) => !(r.id === id && (!cleanEmail || (r.user_email || '').toLowerCase() === cleanEmail)));
      saveJsonDb(data);
      return data.reminders.length < initialLen;
    }
  },

  // WORKOUTS
  getWorkouts: async (userEmail?: string, date?: string): Promise<Workout[]> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "SELECT * FROM workouts WHERE 1=1";
      const params: any[] = [];
      if (cleanEmail) {
        params.push(cleanEmail);
        query += ` AND user_email = $${params.length}`;
      } else {
        query += ` AND (user_email IS NULL OR user_email = '')`;
      }
      if (date) {
        params.push(date);
        query += ` AND date = $${params.length}`;
      }
      query += " ORDER BY id ASC";
      const res = await pool.query(query, params);
      const workouts: Workout[] = [];

      for (const w of res.rows) {
        const exercisesRes = await pool.query(
          "SELECT * FROM workout_exercises WHERE workout_id = $1 ORDER BY id ASC",
          [w.id]
        );
        workouts.push({
          id: w.id,
          date: w.date,
          title: w.title,
          notes: w.notes || "",
          exercises: exercisesRes.rows.map(e => ({
            id: e.id,
            workout_id: e.workout_id,
            exercise_name: e.exercise_name,
            sets: parseInt(e.sets),
            reps: e.reps,
            weight: parseFloat(e.weight)
          }))
        });
      }
      return workouts;
    } else {
      const data = loadJsonDb();
      let list = data.workouts || [];
      if (cleanEmail) {
        list = list.filter((w: any) => w.user_email && w.user_email.toLowerCase() === cleanEmail);
      } else {
        list = list.filter((w: any) => !w.user_email);
      }
      if (date) {
        list = list.filter((w: any) => w.date === date);
      }
      return list;
    }
  },

  saveWorkout: async (userEmail: string, date: string, title: string, notes: string, exercises: WorkoutExercise[]): Promise<Workout> => {
    const cleanEmail = userEmail.toLowerCase().trim();
    if (pool) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const existingRes = await client.query("SELECT id FROM workouts WHERE date = $1 AND user_email = $2", [date, cleanEmail]);
        let workoutId: number;

        if (existingRes.rows.length > 0) {
          workoutId = existingRes.rows[0].id;
          await client.query("UPDATE workouts SET title = $1, notes = $2, user_email = $3 WHERE id = $4", [title, notes, cleanEmail, workoutId]);
          await client.query("DELETE FROM workout_exercises WHERE workout_id = $1", [workoutId]);
        } else {
          const newWorkoutRes = await client.query(
            "INSERT INTO workouts (user_email, date, title, notes) VALUES ($1, $2, $3, $4) RETURNING id",
            [cleanEmail, date, title, notes]
          );
          workoutId = newWorkoutRes.rows[0].id;
        }

        for (const e of exercises) {
          await client.query(
            "INSERT INTO workout_exercises (workout_id, exercise_name, sets, reps, weight) VALUES ($1, $2, $3, $4, $5)",
            [workoutId, e.exercise_name, e.sets, e.reps, e.weight]
          );
        }

        await client.query("COMMIT");

        const exercisesRes = await client.query(
          "SELECT * FROM workout_exercises WHERE workout_id = $1 ORDER BY id ASC",
          [workoutId]
        );
        return {
          id: workoutId,
          date,
          title,
          notes,
          exercises: exercisesRes.rows.map(e => ({
            id: e.id,
            workout_id: e.workout_id,
            exercise_name: e.exercise_name,
            sets: parseInt(e.sets),
            reps: e.reps,
            weight: parseFloat(e.weight)
          }))
        };
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    } else {
      const data = loadJsonDb();
      if (!data.workouts) data.workouts = [];
      const existingIdx = data.workouts.findIndex((w: any) => w.date === date && w.user_email?.toLowerCase() === cleanEmail);

      let workoutId: number;
      if (existingIdx !== -1) {
        workoutId = data.workouts[existingIdx].id;
        data.workouts[existingIdx] = {
          id: workoutId,
          user_email: cleanEmail,
          date,
          title,
          notes,
          exercises: exercises.map((e, idx) => ({ ...e, id: idx + 1, workout_id: workoutId }))
        };
      } else {
        workoutId = data.workouts.length > 0 ? Math.max(...data.workouts.map((w: any) => w.id)) + 1 : 1;
        data.workouts.push({
          id: workoutId,
          user_email: cleanEmail,
          date,
          title,
          notes,
          exercises: exercises.map((e, idx) => ({ ...e, id: idx + 1, workout_id: workoutId }))
        });
      }

      saveJsonDb(data);
      return data.workouts.find((w: any) => w.id === workoutId);
    }
  },

  deleteWorkout: async (id: number, userEmail?: string): Promise<boolean> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      if (cleanEmail) {
        await pool.query("DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE id = $1 AND user_email = $2)", [id, cleanEmail]);
      } else {
        await pool.query("DELETE FROM workout_exercises WHERE workout_id = $1", [id]);
      }
      let query = "DELETE FROM workouts WHERE id = $1";
      const params: any[] = [id];
      if (cleanEmail) {
        query += " AND user_email = $2";
        params.push(cleanEmail);
      }
      const res = await pool.query(query, params);
      return (res.rowCount ?? 0) > 0;
    } else {
      const data = loadJsonDb();
      const initialLen = (data.workouts || []).length;
      data.workouts = (data.workouts || []).filter((w: any) => !(w.id === id && (!cleanEmail || (w.user_email || '').toLowerCase() === cleanEmail)));
      saveJsonDb(data);
      return data.workouts.length < initialLen;
    }
  },

  // MEALS
  getMeals: async (userEmail?: string, date?: string): Promise<Meal[]> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "SELECT * FROM meals WHERE 1=1";
      const params: any[] = [];
      if (cleanEmail) {
        params.push(cleanEmail);
        query += ` AND user_email = $${params.length}`;
      } else {
        query += ` AND (user_email IS NULL OR user_email = '')`;
      }
      if (date) {
        params.push(date);
        query += ` AND date = $${params.length}`;
      }
      query += " ORDER BY id ASC";
      const res = await pool.query(query, params);
      return res.rows.map(m => ({
        id: m.id,
        date: m.date,
        meal_type: m.meal_type,
        description: m.description,
        amount: m.amount,
        calories: parseInt(m.calories),
        protein: parseFloat(m.protein),
        carbs: parseFloat(m.carbs),
        fat: parseFloat(m.fat)
      }));
    } else {
      const data = loadJsonDb();
      let list = data.meals || [];
      if (cleanEmail) {
        list = list.filter((m: any) => m.user_email && m.user_email.toLowerCase() === cleanEmail);
      } else {
        list = list.filter((m: any) => !m.user_email);
      }
      if (date) {
        list = list.filter((m: any) => m.date === date);
      }
      return list;
    }
  },

  addMeal: async (
    userEmail: string,
    date: string,
    meal_type: string,
    description: string,
    amount: string,
    calories: number,
    protein: number,
    carbs: number,
    fat: number
  ): Promise<Meal> => {
    const cleanEmail = userEmail.toLowerCase().trim();
    if (pool) {
      const res = await pool.query(
        `INSERT INTO meals (user_email, date, meal_type, description, amount, calories, protein, carbs, fat) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [cleanEmail, date, meal_type, description, amount, calories, protein, carbs, fat]
      );
      const m = res.rows[0];
      return {
        id: m.id,
        date: m.date,
        meal_type: m.meal_type,
        description: m.description,
        amount: m.amount,
        calories: parseInt(m.calories),
        protein: parseFloat(m.protein),
        carbs: parseFloat(m.carbs),
        fat: parseFloat(m.fat)
      };
    } else {
      const data = loadJsonDb();
      if (!data.meals) data.meals = [];
      const newMeal: any = {
        id: data.meals.length > 0 ? Math.max(...data.meals.map((m: any) => m.id)) + 1 : 1,
        user_email: cleanEmail,
        date,
        meal_type,
        description,
        amount,
        calories,
        protein,
        carbs,
        fat
      };
      data.meals.push(newMeal);
      saveJsonDb(data);
      return newMeal;
    }
  },

  deleteMeal: async (id: number, userEmail?: string): Promise<boolean> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "DELETE FROM meals WHERE id = $1";
      const params: any[] = [id];
      if (cleanEmail) {
        query += " AND user_email = $2";
        params.push(cleanEmail);
      }
      const res = await pool.query(query, params);
      return (res.rowCount ?? 0) > 0;
    } else {
      const data = loadJsonDb();
      const initialLen = (data.meals || []).length;
      data.meals = (data.meals || []).filter((m: any) => !(m.id === id && (!cleanEmail || (m.user_email || '').toLowerCase() === cleanEmail)));
      saveJsonDb(data);
      return data.meals.length < initialLen;
    }
  },

  // WEIGHT LOGS
  getWeightLogs: async (userEmail?: string): Promise<WeightLog[]> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "SELECT * FROM weight_logs";
      const params: any[] = [];
      if (cleanEmail) {
        query += " WHERE user_email = $1";
        params.push(cleanEmail);
      } else {
        query += " WHERE (user_email IS NULL OR user_email = '')";
      }
      query += " ORDER BY date ASC, id ASC";
      const res = await pool.query(query, params);
      return res.rows.map(w => ({
        id: w.id,
        date: w.date,
        weight: parseFloat(w.weight)
      }));
    } else {
      const data = loadJsonDb();
      let list = data.weightLogs || [];
      if (cleanEmail) {
        list = list.filter((w: any) => w.user_email && w.user_email.toLowerCase() === cleanEmail);
      } else {
        list = list.filter((w: any) => !w.user_email);
      }
      return list;
    }
  },

  addWeightLog: async (userEmail: string, date: string, weight: number): Promise<WeightLog> => {
    const cleanEmail = userEmail.toLowerCase().trim();
    if (pool) {
      const existing = await pool.query("SELECT id FROM weight_logs WHERE date = $1 AND user_email = $2", [date, cleanEmail]);
      if (existing.rows.length > 0) {
        const id = existing.rows[0].id;
        const res = await pool.query("UPDATE weight_logs SET weight = $1, user_email = $2 WHERE id = $3 RETURNING *", [weight, cleanEmail, id]);
        const w = res.rows[0];
        return { id: w.id, date: w.date, weight: parseFloat(w.weight) };
      } else {
        const res = await pool.query(
          "INSERT INTO weight_logs (user_email, date, weight) VALUES ($1, $2, $3) RETURNING *",
          [cleanEmail, date, weight]
        );
        const w = res.rows[0];
        return { id: w.id, date: w.date, weight: parseFloat(w.weight) };
      }
    } else {
      const data = loadJsonDb();
      if (!data.weightLogs) data.weightLogs = [];
      const existingIdx = data.weightLogs.findIndex((w: any) => w.date === date && w.user_email?.toLowerCase() === cleanEmail);

      if (existingIdx !== -1) {
        data.weightLogs[existingIdx].weight = weight;
        data.weightLogs[existingIdx].user_email = cleanEmail;
        saveJsonDb(data);
        return data.weightLogs[existingIdx];
      } else {
        const newLog: any = {
          id: data.weightLogs.length > 0 ? Math.max(...data.weightLogs.map((w: any) => w.id)) + 1 : 1,
          user_email: cleanEmail,
          date,
          weight
        };
        data.weightLogs.push(newLog);
        data.weightLogs.sort((a: any, b: any) => a.date.localeCompare(b.date));
        saveJsonDb(data);
        return newLog;
      }
    }
  },

  updateWeightLog: async (id: number, date: string, weight: number, userEmail?: string): Promise<WeightLog> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "UPDATE weight_logs SET date = $1, weight = $2 WHERE id = $3";
      const params: any[] = [date, weight, id];
      if (cleanEmail) {
        query += " AND user_email = $4";
        params.push(cleanEmail);
      }
      query += " RETURNING *";
      const res = await pool.query(query, params);
      if (res.rows.length === 0) throw new Error("Registro de peso não encontrado.");
      const w = res.rows[0];
      return { id: w.id, date: w.date, weight: parseFloat(w.weight) };
    } else {
      const data = loadJsonDb();
      const idx = (data.weightLogs || []).findIndex((w: any) => w.id === id && (!cleanEmail || (w.user_email || '').toLowerCase() === cleanEmail));
      if (idx !== -1) {
        data.weightLogs[idx].date = date;
        data.weightLogs[idx].weight = weight;
        data.weightLogs.sort((a: any, b: any) => a.date.localeCompare(b.date));
        saveJsonDb(data);
        return data.weightLogs[idx];
      }
      throw new Error("Weight log not found");
    }
  },

  deleteWeightLog: async (id: number, userEmail?: string): Promise<boolean> => {
    const cleanEmail = userEmail?.toLowerCase().trim();
    if (pool) {
      let query = "DELETE FROM weight_logs WHERE id = $1";
      const params: any[] = [id];
      if (cleanEmail) {
        query += " AND user_email = $2";
        params.push(cleanEmail);
      }
      const res = await pool.query(query, params);
      return (res.rowCount ?? 0) > 0;
    } else {
      const data = loadJsonDb();
      const initialLen = (data.weightLogs || []).length;
      data.weightLogs = (data.weightLogs || []).filter((w: any) => !(w.id === id && (!cleanEmail || (w.user_email || '').toLowerCase() === cleanEmail)));
      saveJsonDb(data);
      return data.weightLogs.length < initialLen;
    }
  },


  // USER MANAGEMENT
  signupUser: async (
    name: string,
    email: string,
    password: string,
    birth_date: string,
    height: number,
    extra: { checkin_start: string; email_opt_in: boolean; terms_version: number }
  ): Promise<UserRecord> => {
    const cleanEmail = email.toLowerCase().trim();
    const password_hash = await hashPassword(password);
    if (pool) {
      const existing = await pool.query("SELECT id FROM users WHERE email = $1", [cleanEmail]);
      if (existing.rows.length > 0) {
        throw new Error("E-mail já cadastrado no sistema.");
      }
      const res = await pool.query(
        `INSERT INTO users (name, email, password_hash, birth_date, height, target_weight, streak_count, checked_in_today, session_version,
                            checkin_start, email_opt_in, terms_version, terms_accepted_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, 75.0, 0, FALSE, 0, $6, $7, $8, NOW(), NOW()) RETURNING *`,
        [name, cleanEmail, password_hash, birth_date || null, height, extra.checkin_start, extra.email_opt_in, extra.terms_version]
      );
      return mapUserRow(res.rows[0]);
    } else {
      const data = loadJsonDb();
      if (!data.users) data.users = [];
      if (data.users.some((u: any) => u.email.toLowerCase() === cleanEmail)) {
        throw new Error("E-mail já cadastrado no sistema.");
      }
      const newUser: UserRecord = {
        id: data.users.length > 0 ? Math.max(...data.users.map((u: any) => u.id)) + 1 : 1,
        name,
        email: cleanEmail,
        password_hash,
        birth_date,
        height,
        target_weight: 75.0,
        streak_count: 0,
        checked_in_today: false,
        session_version: 0,
        checkin_start: extra.checkin_start,
        email_opt_in: extra.email_opt_in,
        terms_version: extra.terms_version,
        terms_accepted_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
        medals_notified: ""
      };
      data.users.push(newUser);
      saveJsonDb(data);
      return newUser;
    }
  },

  loginUser: async (email: string, password: string): Promise<UserRecord> => {
    const u = await db.getUserByEmail(email);
    // Mensagem genérica: não revela se o e-mail existe
    if (!u) throw new Error("E-mail ou senha incorretos.");
    const { ok, legacy } = await verifyPassword(password, u.password_hash);
    if (!ok) throw new Error("E-mail ou senha incorretos.");
    if (legacy) {
      // Senha antiga em texto puro: converte para hash agora
      await db.updateUserProfile(u.email, { password_hash: await hashPassword(password) });
    }
    return u;
  },

  getUserByEmail: async (email: string): Promise<UserRecord | null> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      const res = await pool.query("SELECT * FROM users WHERE email = $1", [cleanEmail]);
      if (res.rows.length === 0) return null;
      return mapUserRow(res.rows[0]);
    } else {
      const data = loadJsonDb();
      if (!data.users) data.users = [];
      const u = data.users.find((user: any) => user.email.toLowerCase() === cleanEmail);
      return u ? { ...u, session_version: u.session_version || 0, medals_notified: u.medals_notified || "" } : null;
    }
  },

  updateUserProfile: async (
    email: string,
    updates: {
      name?: string;
      birth_date?: string;
      height?: number;
      password_hash?: string; // já deve vir com hash
      target_weight?: number;
      streak_count?: number;
      checked_in_today?: boolean;
      last_checkin_date?: string | null;
      checkin_start?: string | null;
      terms_accepted_at?: string | null;
      terms_version?: number;
      email_opt_in?: boolean;
      last_seen_at?: string | null;
      away_email_for?: string | null;
      pend_email_date?: string | null;
      pend_notif_date?: string | null;
      medals_notified?: string;
      bump_session?: boolean; // derruba as outras sessões
    }
  ): Promise<UserRecord> => {
    const cleanEmail = email.toLowerCase().trim();
    if (updates.password_hash !== undefined && !isHashed(updates.password_hash)) {
      throw new Error("Senha precisa ser salva com hash.");
    }
    if (pool) {
      const setClauses: string[] = [];
      const params: any[] = [];
      const fields: [keyof typeof updates, string][] = [
        ["name", "name"],
        ["birth_date", "birth_date"],
        ["height", "height"],
        ["password_hash", "password_hash"],
        ["target_weight", "target_weight"],
        ["streak_count", "streak_count"],
        ["checked_in_today", "checked_in_today"],
        ["last_checkin_date", "last_checkin_date"]
      ];
      for (const [key, col] of fields) {
        if (updates[key] !== undefined) {
          params.push(updates[key]);
          setClauses.push(`${col} = $${params.length}`);
        }
      }
      for (const col of EXTRA_USER_FIELDS) {
        if ((updates as any)[col] !== undefined) {
          params.push((updates as any)[col]);
          setClauses.push(`${col} = $${params.length}`);
        }
      }
      if (updates.bump_session) {
        setClauses.push("session_version = COALESCE(session_version, 0) + 1");
      }

      if (setClauses.length === 0) {
        const u = await db.getUserByEmail(cleanEmail);
        if (!u) throw new Error("Usuário não encontrado.");
        return u;
      }

      params.push(cleanEmail);
      const res = await pool.query(
        `UPDATE users SET ${setClauses.join(", ")} WHERE email = $${params.length} RETURNING *`,
        params
      );
      if (res.rows.length === 0) throw new Error("Usuário não encontrado.");
      return mapUserRow(res.rows[0]);
    } else {
      const data = loadJsonDb();
      if (!data.users) data.users = [];
      const idx = data.users.findIndex((u: any) => u.email.toLowerCase() === cleanEmail);
      if (idx === -1) throw new Error("Usuário não encontrado.");
      const u = data.users[idx];
      if (updates.name !== undefined) u.name = updates.name;
      if (updates.birth_date !== undefined) u.birth_date = updates.birth_date;
      if (updates.height !== undefined) u.height = updates.height;
      if (updates.password_hash !== undefined) u.password_hash = updates.password_hash;
      if (updates.target_weight !== undefined) u.target_weight = updates.target_weight;
      if (updates.streak_count !== undefined) u.streak_count = updates.streak_count;
      if (updates.checked_in_today !== undefined) u.checked_in_today = updates.checked_in_today;
      if (updates.last_checkin_date !== undefined) u.last_checkin_date = updates.last_checkin_date;
      for (const col of EXTRA_USER_FIELDS) {
        if ((updates as any)[col] !== undefined) u[col] = (updates as any)[col];
      }
      if (updates.bump_session) u.session_version = (u.session_version || 0) + 1;
      saveJsonDb(data);
      return { ...u, session_version: u.session_version || 0 };
    }
  },

  deleteUserAccount: async (email: string): Promise<boolean> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      await pool.query("DELETE FROM weight_logs WHERE user_email = $1", [cleanEmail]);
      await pool.query("DELETE FROM workout_exercises WHERE workout_id IN (SELECT id FROM workouts WHERE user_email = $1)", [cleanEmail]);
      await pool.query("DELETE FROM workouts WHERE user_email = $1", [cleanEmail]);
      await pool.query("DELETE FROM meals WHERE user_email = $1", [cleanEmail]);
      await pool.query("DELETE FROM reminders WHERE user_email = $1", [cleanEmail]);
      await pool.query("DELETE FROM password_resets WHERE email = $1", [cleanEmail]);
      await pool.query("DELETE FROM password_changes WHERE email = $1", [cleanEmail]);
      await pool.query("DELETE FROM checkins WHERE user_email = $1", [cleanEmail]);
      await pool.query("DELETE FROM notifications WHERE user_email = $1", [cleanEmail]);
      await pool.query("DELETE FROM login_attempts WHERE email = $1", [cleanEmail]);
      const res = await pool.query("DELETE FROM users WHERE email = $1", [cleanEmail]);
      return (res.rowCount ?? 0) > 0;
    } else {
      const data = loadJsonDb();
      if (!data.users) data.users = [];
      const initialLen = data.users.length;
      data.users = data.users.filter((u: any) => u.email.toLowerCase() !== cleanEmail);
      data.weightLogs = (data.weightLogs || []).filter((w: any) => w.user_email?.toLowerCase() !== cleanEmail);
      data.workouts = (data.workouts || []).filter((w: any) => w.user_email?.toLowerCase() !== cleanEmail);
      data.meals = (data.meals || []).filter((m: any) => m.user_email?.toLowerCase() !== cleanEmail);
      data.reminders = (data.reminders || []).filter((r: any) => r.user_email?.toLowerCase() !== cleanEmail);
      data.passwordResets = (data.passwordResets || []).filter((r: any) => r.email !== cleanEmail);
      data.passwordChanges = (data.passwordChanges || []).filter((r: any) => r.email !== cleanEmail);
      data.checkins = (data.checkins || []).filter((r: any) => r.user_email !== cleanEmail);
      data.notifications = (data.notifications || []).filter((r: any) => r.user_email !== cleanEmail);
      saveJsonDb(data);
      return data.users.length < initialLen;
    }
  },

  // PASSWORD RESET (código de 6 dígitos, guardado só como hash)
  getPasswordReset: async (email: string): Promise<PasswordReset | null> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      const res = await pool.query(
        "SELECT * FROM password_resets WHERE email = $1 ORDER BY created_at DESC LIMIT 1",
        [cleanEmail]
      );
      if (res.rows.length === 0) return null;
      const r = res.rows[0];
      return {
        id: r.id,
        email: r.email,
        code_hash: r.code_hash,
        attempts: parseInt(r.attempts) || 0,
        expires_at: new Date(r.expires_at).getTime(),
        created_at: new Date(r.created_at).getTime()
      };
    } else {
      const data = loadJsonDb();
      const list = (data.passwordResets || []).filter((r: any) => r.email === cleanEmail);
      return list.length ? list[list.length - 1] : null;
    }
  },

  createPasswordReset: async (email: string, codeHash: string, ttlMs: number): Promise<number> => {
    const cleanEmail = email.toLowerCase().trim();
    const now = Date.now();
    if (pool) {
      // Um código novo invalida os anteriores
      await pool.query("DELETE FROM password_resets WHERE email = $1", [cleanEmail]);
      const res = await pool.query(
        `INSERT INTO password_resets (email, code_hash, attempts, expires_at, created_at)
         VALUES ($1, $2, 0, $3, $4) RETURNING id`,
        [cleanEmail, codeHash, new Date(now + ttlMs), new Date(now)]
      );
      return res.rows[0].id;
    } else {
      const data = loadJsonDb();
      data.passwordResets = (data.passwordResets || []).filter((r: any) => r.email !== cleanEmail);
      const id = now;
      data.passwordResets.push({ id, email: cleanEmail, code_hash: codeHash, attempts: 0, expires_at: now + ttlMs, created_at: now });
      saveJsonDb(data);
      return id;
    }
  },

  incrementResetAttempts: async (id: number): Promise<void> => {
    if (pool) {
      await pool.query("UPDATE password_resets SET attempts = attempts + 1 WHERE id = $1", [id]);
    } else {
      const data = loadJsonDb();
      const r = (data.passwordResets || []).find((x: any) => x.id === id);
      if (r) {
        r.attempts = (r.attempts || 0) + 1;
        saveJsonDb(data);
      }
    }
  },

  deletePasswordResets: async (email: string): Promise<void> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      await pool.query("DELETE FROM password_resets WHERE email = $1", [cleanEmail]);
    } else {
      const data = loadJsonDb();
      data.passwordResets = (data.passwordResets || []).filter((r: any) => r.email !== cleanEmail);
      saveJsonDb(data);
    }
  }
};

// A coluna birth_date pode ser DATE (o pg devolve um objeto Date) ou texto.
function toDateString(v: any): string {
  if (!v) return "";
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return "";
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${v.getFullYear()}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
}

function mapUserRow(u: any): UserRecord {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    password_hash: u.password_hash,
    birth_date: toDateString(u.birth_date),
    height: parseInt(u.height) || 175,
    target_weight: parseFloat(u.target_weight) || 75.0,
    streak_count: parseInt(u.streak_count) || 0,
    checked_in_today: u.checked_in_today || false,
    last_checkin_date: u.last_checkin_date || null,
    session_version: parseInt(u.session_version) || 0,
    checkin_start: u.checkin_start || null,
    terms_accepted_at: u.terms_accepted_at ? new Date(u.terms_accepted_at).toISOString() : null,
    terms_version: parseInt(u.terms_version) || 0,
    email_opt_in: Boolean(u.email_opt_in),
    last_seen_at: u.last_seen_at ? new Date(u.last_seen_at).toISOString() : null,
    away_email_for: u.away_email_for ? new Date(u.away_email_for).toISOString() : null,
    pend_email_date: u.pend_email_date || null,
    pend_notif_date: u.pend_notif_date || null,
    medals_notified: u.medals_notified || ""
  };
}

/** Dados do usuário que podem ir para o navegador (nunca a senha). */
export function publicUser(u: UserRecord) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    birth_date: u.birth_date || "",
    height: u.height,
    target_weight: u.target_weight,
    streak_count: u.streak_count,
    checked_in_today: u.checked_in_today,
    last_checkin_date: u.last_checkin_date || null,
    checkin_start: u.checkin_start || null,
    terms_accepted_at: u.terms_accepted_at || null,
    terms_ok: (u.terms_version || 0) >= TERMS_VERSION && Boolean(u.terms_accepted_at),
    email_opt_in: Boolean(u.email_opt_in)
  };
}

export const TERMS_VERSION = 1;

const EXTRA_USER_FIELDS = [
  "checkin_start",
  "terms_accepted_at",
  "terms_version",
  "email_opt_in",
  "last_seen_at",
  "away_email_for",
  "pend_email_date",
  "pend_notif_date",
  "medals_notified"
] as const;

/** Acesso direto para os módulos novos (check-ins, notificações). */
export const dbRaw = {
  get pool() {
    return pool;
  },
  load: () => loadJsonDb(),
  save: (data: any) => saveJsonDb(data)
};
