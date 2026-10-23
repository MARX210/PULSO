import { Pool } from "pg";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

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
  created_at?: Date;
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
  const initDb = async () => {
    let client: any;
    try {
      console.log("Initializing PostgreSQL database tables if they do not exist...");
      client = await rawConnect();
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
      `);
      console.log("PostgreSQL database tables initialized successfully.");

      // Check if weight logs are empty
      const checkWeight = await client.query("SELECT COUNT(*) FROM weight_logs");
      if (parseInt(checkWeight.rows[0].count) === 0) {
        console.log("Database initialized clean for weight logs.");
      }
    } catch (err) {
      console.error("Error setting up PostgreSQL database tables:", err);
    } finally {
      if (client) client.release();
    }
  };

  // Em serverless a função pode atender requisições antes das tabelas existirem.
  // Toda query/connect espera a criação das tabelas terminar.
  const initPromise = initDb();
  (pool as any).query = async (...args: any[]) => {
    await initPromise;
    return rawQuery(...args);
  };
  (pool as any).connect = async (...args: any[]) => {
    await initPromise;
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
      const idx = (data.reminders || []).findIndex((r: any) => r.id === id);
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
      data.reminders = (data.reminders || []).filter((r: any) => r.id !== id);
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
      await pool.query("DELETE FROM workout_exercises WHERE workout_id = $1", [id]);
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
      data.workouts = (data.workouts || []).filter((w: any) => w.id !== id);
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
      data.meals = (data.meals || []).filter((m: any) => m.id !== id);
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
      const existing = await pool.query("SELECT id FROM weight_logs WHERE date = $1 AND (user_email = $2 OR user_email IS NULL)", [date, cleanEmail]);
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
      const idx = (data.weightLogs || []).findIndex((w: any) => w.id === id);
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
      data.weightLogs = (data.weightLogs || []).filter((w: any) => w.id !== id);
      saveJsonDb(data);
      return data.weightLogs.length < initialLen;
    }
  },

  // USER MANAGEMENT
  signupUser: async (name: string, email: string, password_hash: string, birth_date: string, height: number): Promise<UserRecord> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      const existing = await pool.query("SELECT * FROM users WHERE email = $1", [cleanEmail]);
      if (existing.rows.length > 0) {
        throw new Error("E-mail já cadastrado no sistema.");
      }
      const res = await pool.query(
        `INSERT INTO users (name, email, password_hash, birth_date, height, target_weight, streak_count, checked_in_today)
         VALUES ($1, $2, $3, $4, $5, 75.0, 0, FALSE) RETURNING *`,
        [name, cleanEmail, password_hash, birth_date || null, height]
      );
      const u = res.rows[0];
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        password_hash: u.password_hash,
        birth_date: u.birth_date || "",
        height: parseInt(u.height) || 175,
        target_weight: parseFloat(u.target_weight) || 75.0,
        streak_count: parseInt(u.streak_count) || 0,
        checked_in_today: u.checked_in_today || false
      };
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
        checked_in_today: false
      };
      data.users.push(newUser);
      saveJsonDb(data);
      return newUser;
    }
  },

  loginUser: async (email: string, password_hash: string): Promise<UserRecord> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      const res = await pool.query("SELECT * FROM users WHERE email = $1", [cleanEmail]);
      if (res.rows.length === 0) {
        throw new Error("E-mail incorreto ou não cadastrado.");
      }
      const u = res.rows[0];
      if (u.password_hash !== password_hash) {
        throw new Error("Senha incorreta. Tente novamente.");
      }
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        password_hash: u.password_hash,
        birth_date: u.birth_date || "",
        height: parseInt(u.height) || 175,
        target_weight: parseFloat(u.target_weight) || 75.0,
        streak_count: parseInt(u.streak_count) || 0,
        checked_in_today: u.checked_in_today || false
      };
    } else {
      const data = loadJsonDb();
      if (!data.users) data.users = [];
      const u = data.users.find((user: any) => user.email.toLowerCase() === cleanEmail);
      if (!u) {
        throw new Error("E-mail incorreto ou não cadastrado.");
      }
      if (u.password_hash !== password_hash) {
        throw new Error("Senha incorreta. Tente novamente.");
      }
      return u;
    }
  },

  getUserByEmail: async (email: string): Promise<UserRecord | null> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      const res = await pool.query("SELECT * FROM users WHERE email = $1", [cleanEmail]);
      if (res.rows.length === 0) return null;
      const u = res.rows[0];
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        password_hash: u.password_hash,
        birth_date: u.birth_date || "",
        height: parseInt(u.height) || 175,
        target_weight: parseFloat(u.target_weight) || 75.0,
        streak_count: parseInt(u.streak_count) || 0,
        checked_in_today: u.checked_in_today || false
      };
    } else {
      const data = loadJsonDb();
      if (!data.users) data.users = [];
      return data.users.find((user: any) => user.email.toLowerCase() === cleanEmail) || null;
    }
  },

  updateUserProfile: async (
    email: string,
    updates: {
      name?: string;
      birth_date?: string;
      height?: number;
      password_hash?: string;
      target_weight?: number;
      streak_count?: number;
      checked_in_today?: boolean;
    }
  ): Promise<UserRecord> => {
    const cleanEmail = email.toLowerCase().trim();
    if (pool) {
      const setClauses: string[] = [];
      const params: any[] = [];

      if (updates.name !== undefined) {
        params.push(updates.name);
        setClauses.push(`name = $${params.length}`);
      }
      if (updates.birth_date !== undefined) {
        params.push(updates.birth_date);
        setClauses.push(`birth_date = $${params.length}`);
      }
      if (updates.height !== undefined) {
        params.push(updates.height);
        setClauses.push(`height = $${params.length}`);
      }
      if (updates.password_hash !== undefined) {
        params.push(updates.password_hash);
        setClauses.push(`password_hash = $${params.length}`);
      }
      if (updates.target_weight !== undefined) {
        params.push(updates.target_weight);
        setClauses.push(`target_weight = $${params.length}`);
      }
      if (updates.streak_count !== undefined) {
        params.push(updates.streak_count);
        setClauses.push(`streak_count = $${params.length}`);
      }
      if (updates.checked_in_today !== undefined) {
        params.push(updates.checked_in_today);
        setClauses.push(`checked_in_today = $${params.length}`);
      }

      if (setClauses.length === 0) {
        const u = await db.getUserByEmail(cleanEmail);
        if (!u) throw new Error("Usuário não encontrado.");
        return u;
      }

      params.push(cleanEmail);
      const query = `UPDATE users SET ${setClauses.join(", ")} WHERE email = $${params.length} RETURNING *`;

      const res = await pool.query(query, params);
      if (res.rows.length === 0) {
        throw new Error("Usuário não encontrado.");
      }
      const u = res.rows[0];
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        password_hash: u.password_hash,
        birth_date: u.birth_date || "",
        height: parseInt(u.height) || 175,
        target_weight: parseFloat(u.target_weight) || 75.0,
        streak_count: parseInt(u.streak_count) || 0,
        checked_in_today: u.checked_in_today || false
      };
    } else {
      const data = loadJsonDb();
      if (!data.users) data.users = [];
      const idx = data.users.findIndex((u: any) => u.email.toLowerCase() === cleanEmail);
      if (idx !== -1) {
        if (updates.name !== undefined) data.users[idx].name = updates.name;
        if (updates.birth_date !== undefined) data.users[idx].birth_date = updates.birth_date;
        if (updates.height !== undefined) data.users[idx].height = updates.height;
        if (updates.password_hash !== undefined) data.users[idx].password_hash = updates.password_hash;
        if (updates.target_weight !== undefined) data.users[idx].target_weight = updates.target_weight;
        if (updates.streak_count !== undefined) data.users[idx].streak_count = updates.streak_count;
        if (updates.checked_in_today !== undefined) data.users[idx].checked_in_today = updates.checked_in_today;
        saveJsonDb(data);
        return data.users[idx];
      }
      throw new Error("Usuário não encontrado.");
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
      saveJsonDb(data);
      return data.users.length < initialLen;
    }
  }
};