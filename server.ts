import express from "express";
import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

import { db } from "./server/db.js";

export const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

// Middleware to parse JSON
app.use(express.json());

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

// USER AUTHENTICATION & PROFILE

  // Signup
  app.post("/api/auth/signup", async (req, res) => {
    try {
      const { name, email, password, birthDate, height } = req.body;
      if (!name || !email || !password) {
        return res.status(400).json({ error: "Nome, e-mail e senha são obrigatórios." });
      }
      const user = await db.signupUser(name, email, password, birthDate || "", parseInt(height) || 175);
      res.status(201).json(user);
    } catch (err: any) {
      console.error(err);
      res.status(400).json({ error: err.message || "Erro ao cadastrar usuário." });
    }
  });

  // Login
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: "E-mail e senha são obrigatórios." });
      }
      const user = await db.loginUser(email, password);
      res.json(user);
    } catch (err: any) {
      console.error(err);
      res.status(401).json({ error: err.message || "E-mail ou senha incorretos." });
    }
  });

  // Get Profile
  app.get("/api/users/profile", async (req, res) => {
    try {
      const email = req.query.email as string;
      if (!email) {
        return res.status(400).json({ error: "E-mail do usuário é obrigatório." });
      }
      const user = await db.getUserByEmail(email);
      if (!user) {
        return res.status(404).json({ error: "Usuário não encontrado." });
      }
      res.json(user);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  // Update Profile / User state
  app.put("/api/users/profile", async (req, res) => {
    try {
      const { email, name, birthDate, height, password, targetWeight, streakCount, checkedInToday } = req.body;
      if (!email) {
        return res.status(400).json({ error: "E-mail do usuário é obrigatório." });
      }
      const updatedUser = await db.updateUserProfile(email, {
        name,
        birth_date: birthDate,
        height: height !== undefined ? parseInt(height) : undefined,
        password_hash: password,
        target_weight: targetWeight !== undefined ? parseFloat(targetWeight) : undefined,
        streak_count: streakCount !== undefined ? parseInt(streakCount) : undefined,
        checked_in_today: checkedInToday !== undefined ? Boolean(checkedInToday) : undefined
      });
      res.json(updatedUser);
    } catch (err: any) {
      console.error(err);
      res.status(400).json({ error: err.message || "Erro ao atualizar perfil." });
    }
  });

  // Delete User Account
  app.delete("/api/users/account", async (req, res) => {
    try {
      const email = req.query.email as string;
      if (!email) {
        return res.status(400).json({ error: "E-mail do usuário é obrigatório." });
      }
      await db.deleteUserAccount(email);
      res.json({ message: "Conta e dados excluídos com sucesso." });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message || "Erro ao excluir conta." });
    }
  });

  // Get all reminders
  app.get("/api/reminders", async (req, res) => {
    try {
      const userEmail = req.query.userEmail as string | undefined;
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
      const { userEmail, date, text } = req.body;
      if (!date || !text) {
        return res.status(400).json({ error: "Missing required fields: date, text" });
      }
      const reminder = await db.addReminder(userEmail || "", date, text);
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
      const { completed, userEmail } = req.body;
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
      const userEmail = req.query.userEmail as string | undefined;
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
      const userEmail = req.query.userEmail as string | undefined;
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
      const { userEmail, date, title, notes, exercises } = req.body;
      if (!date || !title || !Array.isArray(exercises)) {
        return res.status(400).json({ error: "Missing required fields: date, title, exercises" });
      }
      const workout = await db.saveWorkout(userEmail || "", date, title, notes || "", exercises);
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
      const userEmail = req.query.userEmail as string | undefined;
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
      const userEmail = req.query.userEmail as string | undefined;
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
      const { userEmail, date, meal_type, description, amount, calories, protein, carbs, fat } = req.body;
      if (!date || !meal_type || !description || !amount) {
        return res.status(400).json({ error: "Missing required fields: date, meal_type, description, amount" });
      }
      const meal = await db.addMeal(
        userEmail || "",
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
      const userEmail = req.query.userEmail as string | undefined;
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
      const userEmail = req.query.userEmail as string | undefined;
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
      const { userEmail, date, weight } = req.body;
      if (!date || weight === undefined) {
        return res.status(400).json({ error: "Missing required fields: date, weight" });
      }
      const log = await db.addWeightLog(userEmail || "", date, parseFloat(weight));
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
      const { userEmail, date, weight } = req.body;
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
      const userEmail = req.query.userEmail as string | undefined;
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
