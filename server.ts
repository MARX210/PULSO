import express from "express";
import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

import { db, publicUser, UserRecord } from "./server/db.js";
import {
  createToken,
  readToken,
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
  generateResetCode,
  hashResetCode,
  resetCodeMatches,
  isValidEmail,
  SESSION_TTL_MS,
  RESET_TTL_MS
} from "./server/auth.js";
import { sendResetCodeEmail } from "./server/mailer.js";

export const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

app.disable("x-powered-by");

// Middleware to parse JSON
app.use(express.json({ limit: "1mb" }));

// CORS & Preflight middleware
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

// API ROUTES

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userEmail: string;
    }
  }
}

const sessionFor = (u: UserRecord) => createToken({ e: u.email, v: u.session_version || 0, k: "session" }, SESSION_TTL_MS);
const authResponse = (u: UserRecord) => ({ ...publicUser(u), token: sessionFor(u) });

// ─────────────── AUTENTICAÇÃO (rotas públicas) ───────────────

  // Signup
  app.post("/api/auth/signup", async (req, res) => {
    try {
      const { name, email, password, birthDate, height } = req.body || {};
      if (!name || !email || !password) {
        return res.status(400).json({ error: "Nome, e-mail e senha são obrigatórios." });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: "Digite um e-mail válido." });
      }
      const weak = validatePasswordStrength(String(password), birthDate);
      if (weak) return res.status(400).json({ error: weak });

      const user = await db.signupUser(String(name).trim(), email, String(password), birthDate || "", parseInt(height) || 175);
      res.status(201).json(authResponse(user));
    } catch (err: any) {
      console.error(err);
      res.status(400).json({ error: err.message || "Erro ao cadastrar usuário." });
    }
  });

  // Login
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: "E-mail e senha são obrigatórios." });
      }
      const user = await db.loginUser(String(email), String(password));
      res.json(authResponse(user));
    } catch (err: any) {
      console.error(err?.message);
      res.status(401).json({ error: "E-mail ou senha incorretos." });
    }
  });

  // Esqueci minha senha — passo 1: envia o código por e-mail
  const RESEND_COOLDOWN_MS = 60 * 1000;
  const MAX_CODE_ATTEMPTS = 5;
  const GENERIC_SENT = "Se existir uma conta com esse e-mail, o código chega em instantes.";

  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = req.body || {};
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: "Digite um e-mail válido." });
      }
      const cleanEmail = email.toLowerCase().trim();
      const last = await db.getPasswordReset(cleanEmail);
      if (last && Date.now() - last.created_at < RESEND_COOLDOWN_MS) {
        const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - last.created_at)) / 1000);
        return res.status(429).json({ error: `Aguarde ${wait}s para pedir outro código.`, retryAfter: wait });
      }

      const user = await db.getUserByEmail(cleanEmail);
      if (user) {
        const code = generateResetCode();
        await db.createPasswordReset(cleanEmail, hashResetCode(cleanEmail, code), RESET_TTL_MS);
        try {
          await sendResetCodeEmail(cleanEmail, user.name, code);
        } catch (mailErr) {
          // Se o e-mail não saiu, libera para tentar de novo na hora
          await db.deletePasswordResets(cleanEmail);
          throw mailErr;
        }
      }
      // Mesma resposta exista ou não a conta (não revela quem é cadastrado)
      res.json({ message: GENERIC_SENT, retryAfter: RESEND_COOLDOWN_MS / 1000 });
    } catch (err: any) {
      console.error("[Pulso] forgot-password:", err);
      res.status(500).json({ error: "Não foi possível enviar o e-mail agora. Tente de novo em instantes." });
    }
  });

  // Passo 2: confere o código e devolve um token temporário de redefinição
  app.post("/api/auth/verify-reset-code", async (req, res) => {
    try {
      const { email, code } = req.body || {};
      if (!isValidEmail(email) || !/^\d{6}$/.test(String(code || ""))) {
        return res.status(400).json({ error: "Código inválido." });
      }
      const cleanEmail = email.toLowerCase().trim();
      const reset = await db.getPasswordReset(cleanEmail);
      if (!reset || reset.expires_at < Date.now()) {
        return res.status(400).json({ error: "Código expirado. Peça um novo código.", expired: true });
      }
      if (reset.attempts >= MAX_CODE_ATTEMPTS) {
        return res.status(429).json({ error: "Muitas tentativas. Peça um novo código.", locked: true });
      }
      if (!resetCodeMatches(cleanEmail, String(code), reset.code_hash)) {
        const used = reset.attempts + 1;
        await db.incrementResetAttempts(reset.id);
        const left = MAX_CODE_ATTEMPTS - used;
        if (left <= 0) {
          return res.status(429).json({ error: "Muitas tentativas. Peça um novo código.", locked: true });
        }
        return res.status(400).json({ error: `Código incorreto. ${left} tentativa${left > 1 ? "s" : ""} restante${left > 1 ? "s" : ""}.`, attemptsLeft: left });
      }
      const user = await db.getUserByEmail(cleanEmail);
      if (!user) return res.status(400).json({ error: "Código inválido." });

      const resetToken = createToken({ e: cleanEmail, v: user.session_version, k: "reset", r: reset.id }, RESET_TTL_MS);
      res.json({ resetToken });
    } catch (err: any) {
      console.error("[Pulso] verify-reset-code:", err);
      res.status(500).json({ error: "Erro ao verificar o código." });
    }
  });

  // Passo 3: salva a nova senha
  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { resetToken, password } = req.body || {};
      const payload = readToken(resetToken, "reset");
      if (!payload) {
        return res.status(400).json({ error: "Sessão de recuperação expirou. Comece de novo.", expired: true });
      }
      const [user, reset] = await Promise.all([db.getUserByEmail(payload.e), db.getPasswordReset(payload.e)]);
      if (!user || !reset || reset.id !== payload.r || user.session_version !== payload.v) {
        return res.status(400).json({ error: "Esse código já foi usado. Comece de novo.", expired: true });
      }
      const weak = validatePasswordStrength(String(password || ""), user.birth_date);
      if (weak) return res.status(400).json({ error: weak });

      await db.updateUserProfile(user.email, { password_hash: await hashPassword(String(password)), bump_session: true });
      await db.deletePasswordResets(user.email);
      res.json({ message: "Senha redefinida com sucesso." });
    } catch (err: any) {
      console.error("[Pulso] reset-password:", err);
      res.status(500).json({ error: "Erro ao redefinir a senha." });
    }
  });

// ─────────────── A PARTIR DAQUI, SÓ COM LOGIN ───────────────
app.use("/api", async (req, res, next) => {
  if (req.path.startsWith("/auth/")) return next();
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    const payload = readToken(token, "session");
    if (!payload) return res.status(401).json({ error: "Sessão expirada. Entre novamente." });
    const user = await db.getUserByEmail(payload.e);
    if (!user || (user.session_version || 0) !== payload.v) {
      return res.status(401).json({ error: "Sessão expirada. Entre novamente." });
    }
    req.userEmail = user.email;
    next();
  } catch (err) {
    next(err);
  }
});

  // Get Profile
  app.get("/api/users/profile", async (req, res) => {
    try {
      const user = await db.getUserByEmail(req.userEmail);
      if (!user) return res.status(404).json({ error: "Usuário não encontrado." });
      res.json(publicUser(user));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao carregar perfil." });
    }
  });

  // Update Profile / User state
  app.put("/api/users/profile", async (req, res) => {
    try {
      const { name, birthDate, height, password, currentPassword, targetWeight, streakCount, checkedInToday, lastCheckinDate } = req.body || {};
      const current = await db.getUserByEmail(req.userEmail);
      if (!current) return res.status(404).json({ error: "Usuário não encontrado." });

      let password_hash: string | undefined;
      if (password) {
        const check = await verifyPassword(String(currentPassword || ""), current.password_hash);
        if (!check.ok) return res.status(400).json({ error: "Senha atual incorreta." });
        const weak = validatePasswordStrength(String(password), birthDate ?? current.birth_date);
        if (weak) return res.status(400).json({ error: weak });
        password_hash = await hashPassword(String(password));
      }

      const updatedUser = await db.updateUserProfile(req.userEmail, {
        name: name !== undefined ? String(name).trim() : undefined,
        birth_date: birthDate,
        height: height !== undefined ? parseInt(height) : undefined,
        password_hash,
        bump_session: Boolean(password_hash),
        target_weight: targetWeight !== undefined ? parseFloat(targetWeight) : undefined,
        streak_count: streakCount !== undefined ? parseInt(streakCount) : undefined,
        checked_in_today: checkedInToday !== undefined ? Boolean(checkedInToday) : undefined,
        last_checkin_date:
          lastCheckinDate === null ? null : typeof lastCheckinDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(lastCheckinDate) ? lastCheckinDate : undefined
      });
      // Se a senha mudou, as outras sessões caem e este aparelho recebe um token novo
      res.json(password_hash ? authResponse(updatedUser) : publicUser(updatedUser));
    } catch (err: any) {
      console.error(err);
      res.status(400).json({ error: err.message || "Erro ao atualizar perfil." });
    }
  });

  // CHECK-IN DIÁRIO — um por dia; a sequência soma em dias seguidos
  const isDateStr = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const shiftDate = (d: string, days: number) => {
    const [y, m, dd] = d.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, dd + days));
    return dt.toISOString().slice(0, 10);
  };
  // A data vem do celular (fuso do usuário); aceita no máximo 1 dia de diferença do servidor
  const plausibleToday = (d: string) => {
    const serverToday = new Date().toISOString().slice(0, 10);
    return d === serverToday || d === shiftDate(serverToday, -1) || d === shiftDate(serverToday, 1);
  };

  app.post("/api/users/checkin", async (req, res) => {
    try {
      const { date } = req.body || {};
      if (!isDateStr(date) || !plausibleToday(date)) {
        return res.status(400).json({ error: "Data do check-in inválida." });
      }
      const u = await db.getUserByEmail(req.userEmail);
      if (!u) return res.status(404).json({ error: "Usuário não encontrado." });
      const last = u.last_checkin_date || null;
      if (last === date) return res.json(publicUser(u)); // já fez hoje

      let streak: number;
      if (last === shiftDate(date, -1)) streak = (u.streak_count || 0) + 1;
      else if (!last && (u.streak_count || 0) > 0) streak = (u.streak_count || 0) + 1; // contas antigas, sem data salva
      else streak = 1;

      const updated = await db.updateUserProfile(req.userEmail, {
        streak_count: streak,
        last_checkin_date: date,
        checked_in_today: true
      });
      res.json(publicUser(updated));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao registrar check-in." });
    }
  });

  // Desfazer o check-in de hoje
  app.delete("/api/users/checkin", async (req, res) => {
    try {
      const date = (req.query.date as string) || "";
      if (!isDateStr(date)) return res.status(400).json({ error: "Data inválida." });
      const u = await db.getUserByEmail(req.userEmail);
      if (!u) return res.status(404).json({ error: "Usuário não encontrado." });
      if (u.last_checkin_date !== date) return res.json(publicUser(u));
      const streak = Math.max(0, (u.streak_count || 0) - 1);
      const updated = await db.updateUserProfile(req.userEmail, {
        streak_count: streak,
        last_checkin_date: streak > 0 ? shiftDate(date, -1) : null,
        checked_in_today: false
      });
      res.json(publicUser(updated));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao desfazer check-in." });
    }
  });

  // Delete User Account
  app.delete("/api/users/account", async (req, res) => {
    try {
      await db.deleteUserAccount(req.userEmail);
      res.json({ message: "Conta e dados excluídos com sucesso." });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao excluir conta." });
    }
  });

  // Get all reminders
  app.get("/api/reminders", async (req, res) => {
    try {
      const userEmail = req.userEmail;
      const reminders = await db.getReminders(userEmail);
      res.json(reminders);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Add a reminder
  app.post("/api/reminders", async (req, res) => {
    try {
      const userEmail = req.userEmail;
      const { date, text } = req.body;
      if (!date || !text) {
        return res.status(400).json({ error: "Missing required fields: date, text" });
      }
      const reminder = await db.addReminder(userEmail, date, text);
      res.status(201).json(reminder);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Complete/toggle a reminder
  app.put("/api/reminders/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userEmail = req.userEmail;
      const { completed } = req.body;
      if (typeof completed !== "boolean") {
        return res.status(400).json({ error: "completed must be a boolean" });
      }
      const success = await db.completeReminder(id, completed, userEmail);
      if (success) {
        res.json({ message: "Reminder updated successfully" });
      } else {
        res.status(404).json({ error: "Reminder not found" });
      }
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Delete a reminder
  app.delete("/api/reminders/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userEmail = req.userEmail;
      const success = await db.deleteReminder(id, userEmail);
      if (success) {
        res.json({ message: "Reminder deleted successfully" });
      } else {
        res.status(404).json({ error: "Reminder not found" });
      }
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Get workouts (optionally filter by date)
  app.get("/api/workouts", async (req, res) => {
    try {
      const date = req.query.date as string | undefined;
      const userEmail = req.userEmail;
      const workouts = await db.getWorkouts(userEmail, date);
      res.json(workouts);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Add or update a workout with exercises
  app.post("/api/workouts", async (req, res) => {
    try {
      const userEmail = req.userEmail;
      const { date, title, notes, exercises } = req.body;
      if (!date || !title || !Array.isArray(exercises)) {
        return res.status(400).json({ error: "Missing required fields: date, title, exercises" });
      }
      const workout = await db.saveWorkout(userEmail, date, title, notes || "", exercises);
      res.status(201).json(workout);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Delete a workout
  app.delete("/api/workouts/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userEmail = req.userEmail;
      const success = await db.deleteWorkout(id, userEmail);
      if (success) {
        res.json({ message: "Workout deleted successfully" });
      } else {
        res.status(404).json({ error: "Workout not found" });
      }
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Get meals (optionally filter by date)
  app.get("/api/meals", async (req, res) => {
    try {
      const date = req.query.date as string | undefined;
      const userEmail = req.userEmail;
      const meals = await db.getMeals(userEmail, date);
      res.json(meals);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Add meal
  app.post("/api/meals", async (req, res) => {
    try {
      const userEmail = req.userEmail;
      const { date, meal_type, description, amount, calories, protein, carbs, fat } = req.body;
      if (!date || !meal_type || !description || !amount) {
        return res.status(400).json({ error: "Missing required fields: date, meal_type, description, amount" });
      }
      const meal = await db.addMeal(
        userEmail,
        date,
        meal_type,
        description,
        amount,
        parseInt(calories) || 0,
        parseFloat(protein) || 0,
        parseFloat(carbs) || 0,
        parseFloat(fat) || 0
      );
      res.status(201).json(meal);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Delete meal
  app.delete("/api/meals/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userEmail = req.userEmail;
      const success = await db.deleteMeal(id, userEmail);
      if (success) {
        res.json({ message: "Meal deleted successfully" });
      } else {
        res.status(404).json({ error: "Meal not found" });
      }
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Get weight logs
  app.get("/api/weight", async (req, res) => {
    try {
      const userEmail = req.userEmail;
      const logs = await db.getWeightLogs(userEmail);
      res.json(logs);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Add/Update weight log
  app.post("/api/weight", async (req, res) => {
    try {
      const userEmail = req.userEmail;
      const { date, weight } = req.body;
      if (!date || weight === undefined) {
        return res.status(400).json({ error: "Missing required fields: date, weight" });
      }
      const log = await db.addWeightLog(userEmail, date, parseFloat(weight));
      res.status(201).json(log);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Update specific weight log
  app.put("/api/weight/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userEmail = req.userEmail;
      const { date, weight } = req.body;
      if (!date || weight === undefined) {
        return res.status(400).json({ error: "Missing required fields: date, weight" });
      }
      const log = await db.updateWeightLog(id, date, parseFloat(weight), userEmail);
      res.json(log);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Delete specific weight log
  app.delete("/api/weight/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userEmail = req.userEmail;
      const success = await db.deleteWeightLog(id, userEmail);
      if (success) {
        res.json({ message: "Weight log deleted successfully" });
      } else {
        res.status(404).json({ error: "Weight log not found" });
      }
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

// Global Express error handler returning JSON
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("[Pulso Server Error]:", err);
  res.status(500).json({ error: err?.message || "Erro interno do servidor." });
});

// Vite integration & Static serving
async function startServer() {
  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`[Pulso Backend] Server running at http://localhost:${PORT}`);
    });
  }
}

startServer();

export default app;
