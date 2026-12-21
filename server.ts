import express from "express";
import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

import { db, publicUser, UserRecord, TERMS_VERSION } from "./server/db.js";
import {
  getCheckins,
  setCheckin,
  listNotifications,
  addNotification,
  markNotificationsRead,
  clearNotifications,
  getPasswordChange,
  savePasswordChange,
  bumpPasswordChangeAttempts,
  deletePasswordChange,
  usersWithEmailOptIn,
  exportUserData,
  claimVisit,
  claimPendNotif,
  loginLockSeconds,
  registerLoginFail,
  clearLoginFails
} from "./server/features.js";
import { computeStats, canMark, daysBetween, shiftDay, saoPauloToday, dayStatus } from "./src/lib/checkinRules.js";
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
import { sendResetCodeEmail, sendPasswordChangeCode, sendPendingEmail, sendAwayEmail, appUrl } from "./server/mailer.js";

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
      const { name, email, password, birthDate, height, acceptTerms, emailOptIn, today } = req.body || {};
      if (!acceptTerms) return res.status(400).json({ error: "Para criar a conta, aceite os termos." });
      if (!name || !email || !password) {
        return res.status(400).json({ error: "Nome, e-mail e senha são obrigatórios." });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: "Digite um e-mail válido." });
      }
      const weak = validatePasswordStrength(String(password), birthDate);
      if (weak) return res.status(400).json({ error: weak });

      const serverToday = saoPauloToday();
      const start = typeof today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(today) && Math.abs(daysBetween(serverToday, today)) <= 1 ? today : serverToday;
      const user = await db.signupUser(String(name).trim(), email, String(password), birthDate || "", parseInt(height) || 175, {
        checkin_start: start,
        email_opt_in: Boolean(emailOptIn),
        terms_version: TERMS_VERSION
      });
      await addNotification(user.email, "welcome", "Bem-vindo ao PULSO", "Todo dia, marque se treinou, se foi folga ou se faltou. Você monta o seu ritmo.", "dashboard");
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
      const cleanEmail = String(email).toLowerCase().trim().slice(0, 255);
      const lock = await loginLockSeconds(cleanEmail);
      if (lock > 0) {
        const min = Math.ceil(lock / 60);
        return res.status(429).json({ error: `Muitas tentativas. Tente de novo em ${min} min ou use "Esqueci minha senha".`, retryAfter: lock });
      }
      let user;
      try {
        user = await db.loginUser(cleanEmail, String(password));
      } catch {
        await registerLoginFail(cleanEmail);
        return res.status(401).json({ error: "E-mail ou senha incorretos." });
      }
      await clearLoginFails(cleanEmail);
      res.json(authResponse(user));
    } catch (err: any) {
      console.error("[Pulso] login:", err);
      res.status(500).json({ error: "Não foi possível entrar agora. Tente de novo em instantes." });
    }
  });

  // Esqueci minha senha — passo 1: envia o código por e-mail
  const RESEND_COOLDOWN_MS = 60 * 1000;
  const AWAY_DAYS = 7;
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
      await clearLoginFails(user.email); // senha nova libera o login bloqueado
      res.json({ message: "Senha redefinida com sucesso." });
    } catch (err: any) {
      console.error("[Pulso] reset-password:", err);
      res.status(500).json({ error: "Erro ao redefinir a senha." });
    }
  });

// ─────────────── CANCELAR E-MAILS (link do e-mail) ───────────────
app.get("/api/email/unsubscribe", async (req, res) => {
  const payload = readToken(String(req.query.t || ""), "unsub");
  const page = (title: string, msg: string) =>
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PULSO</title></head>
    <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0A0A0A;color:#fff;font-family:Arial,sans-serif;padding:20px">
    <div style="max-width:380px;text-align:center"><div style="display:inline-block;width:48px;height:48px;line-height:48px;background:#00FF41;color:#000;font-weight:800;font-style:italic;font-size:26px">p</div>
    <h1 style="font-size:22px;margin:18px 0 8px">${title}</h1><p style="color:#cfcfcf;font-size:15px">${msg}</p>
    <a href="${appUrl()}" style="display:inline-block;margin-top:14px;background:#00FF41;color:#000;font-weight:800;padding:12px 18px;text-decoration:none">ABRIR O PULSO</a></div></body></html>`;
  try {
    if (!payload) return res.status(400).send(page("Link inválido", "Esse link expirou. Você pode desligar os e-mails no seu perfil."));
    await db.updateUserProfile(payload.e, { email_opt_in: false });
    res.send(page("E-mails cancelados", "Você não vai mais receber lembretes por e-mail. Dá para ligar de novo no seu perfil quando quiser."));
  } catch {
    res.status(500).send(page("Algo deu errado", "Tente de novo ou desligue os e-mails no seu perfil."));
  }
});

// ─────────────── ROTINA DIÁRIA (Vercel Cron, ~10h de Brasília) ───────────────
// Só manda e-mail para quem autorizou. Horário fixo dentro da janela 9h–18h.
app.get("/api/cron/daily", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "Não autorizado." });
  const hourSP = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
  if ((hourSP < 9 || hourSP >= 18) && process.env.CRON_IGNORE_WINDOW !== "1") return res.json({ skipped: "fora da janela 9h–18h", hourSP });
  const today = saoPauloToday();
  const result = { away: 0, pending: 0, errors: 0 };
  const users = await usersWithEmailOptIn();
  for (const raw of users) {
    try {
      const u = await db.getUserByEmail(raw.email);
      if (!u || !u.email_opt_in) continue;
      const unsub = `${appUrl()}/api/email/unsubscribe?t=${encodeURIComponent(createToken({ e: u.email, v: 0, k: "unsub" }, 365 * 86400000))}`;
      const lastSeen = u.last_seen_at ? new Date(u.last_seen_at).getTime() : 0;
      const awayDays = lastSeen ? Math.floor((Date.now() - lastSeen) / 86400000) : 0;
      const alreadyAway = u.away_email_for && new Date(u.away_email_for).getTime() >= lastSeen;
      if (lastSeen && awayDays >= AWAY_DAYS && !alreadyAway) {
        await sendAwayEmail(u.email, u.name, awayDays, unsub);
        await db.updateUserProfile(u.email, { away_email_for: new Date(lastSeen).toISOString() });
        result.away++;
        continue;
      }
      if (u.pend_email_date === today) continue;
      const marks = await getCheckins(u.email);
      const start = u.checkin_start || null;
      const d1 = shiftDay(today, -1), d2 = shiftDay(today, -2);
      const bothPending = [d1, d2].every((k) => dayStatus(k, today, marks, start) === "pend");
      if (!bothPending) continue;
      const stats = computeStats(today, marks, start, 0);
      if (stats.streak < 1) continue;
      await sendPendingEmail(u.email, u.name, stats.streak, unsub);
      await db.updateUserProfile(u.email, { pend_email_date: today });
      result.pending++;
    } catch (err) {
      result.errors++;
      console.error("[Pulso Cron] erro com", raw.email, err);
    }
  }
  console.log("[Pulso Cron]", today, result);
  res.json({ today, ...result });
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

  // ─────────────── PERFIL ───────────────
  const isDateStr = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

  // Get Profile — também registra a "visita" e cria avisos (sumiu 7 dias, dia sem marcar).
  // Os avisos usam atualização atômica no banco: chamadas simultâneas não duplicam notificação.
  app.get("/api/users/profile", async (req, res) => {
    try {
      const user = await db.getUserByEmail(req.userEmail);
      if (!user) return res.status(404).json({ error: "Usuário não encontrado." });
      const today = saoPauloToday();

      const awayDays = await claimVisit(user.email, AWAY_DAYS);
      if (awayDays !== null) {
        const marks = await getCheckins(user.email);
        const stats = computeStats(today, marks, user.checkin_start || null, user.streak_count || 0);
        await addNotification(
          user.email,
          "away",
          "Sentimos sua falta",
          `Você ficou ${awayDays} dias sem aparecer. Volte com um treino leve hoje — seu recorde de ${stats.best} ${stats.best === 1 ? "dia" : "dias"} continua salvo.`,
          "dashboard"
        );
      }

      const yesterday = shiftDay(today, -1);
      if (user.pend_notif_date !== yesterday && (!user.checkin_start || user.checkin_start <= yesterday)) {
        const marks = await getCheckins(user.email);
        if (!marks[yesterday] && (await claimPendNotif(user.email, yesterday))) {
          await addNotification(user.email, "pend", "Você não marcou ontem", "Treinou, foi folga ou faltou? Marque para não zerar sua sequência.", "calendar");
        }
      }

      const updated = await db.getUserByEmail(user.email);
      res.json(publicUser(updated || user));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao carregar perfil." });
    }
  });

  // Update Profile (a senha agora muda só com código por e-mail)
  app.put("/api/users/profile", async (req, res) => {
    try {
      const { name, birthDate, height, targetWeight, emailOptIn, password } = req.body || {};
      if (password) return res.status(400).json({ error: "Para trocar a senha, use a confirmação por e-mail." });
      if (birthDate !== undefined && birthDate !== "" && (!isDateStr(birthDate) || birthDate > saoPauloToday())) {
        return res.status(400).json({ error: "Data de nascimento inválida." });
      }
      const h = height !== undefined ? parseInt(height) : undefined;
      if (h !== undefined && (isNaN(h) || h < 50 || h > 250)) return res.status(400).json({ error: "Altura deve ficar entre 50 e 250 cm." });
      const updatedUser = await db.updateUserProfile(req.userEmail, {
        name: name !== undefined ? String(name).trim().slice(0, 120) : undefined,
        birth_date: birthDate,
        height: h,
        target_weight: targetWeight !== undefined ? parseFloat(targetWeight) : undefined,
        email_opt_in: emailOptIn !== undefined ? Boolean(emailOptIn) : undefined
      });
      res.json(publicUser(updatedUser));
    } catch (err: any) {
      console.error(err);
      res.status(400).json({ error: err.message || "Erro ao atualizar perfil." });
    }
  });

  // Aceite dos termos (contas antigas ou quando a versão mudar)
  app.post("/api/users/terms", async (req, res) => {
    try {
      const { accept, emailOptIn } = req.body || {};
      if (!accept) return res.status(400).json({ error: "Para continuar, aceite os termos." });
      const u = await db.updateUserProfile(req.userEmail, {
        terms_accepted_at: new Date().toISOString(),
        terms_version: TERMS_VERSION,
        email_opt_in: Boolean(emailOptIn)
      });
      res.json(publicUser(u));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao registrar o aceite." });
    }
  });

  // Troca de senha — passo 1: confere a senha atual e manda código por e-mail
  app.post("/api/users/password/request", async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body || {};
      const user = await db.getUserByEmail(req.userEmail);
      if (!user) return res.status(404).json({ error: "Usuário não encontrado." });
      const check = await verifyPassword(String(currentPassword || ""), user.password_hash);
      if (!check.ok) return res.status(400).json({ error: "Senha atual incorreta." });
      const weak = validatePasswordStrength(String(newPassword || ""), user.birth_date);
      if (weak) return res.status(400).json({ error: weak });
      const last = await getPasswordChange(user.email);
      if (last && Date.now() - last.created_at < RESEND_COOLDOWN_MS) {
        const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - last.created_at)) / 1000);
        return res.status(429).json({ error: `Aguarde ${wait}s para pedir outro código.`, retryAfter: wait });
      }
      const code = generateResetCode();
      await savePasswordChange(user.email, hashResetCode(user.email, code), await hashPassword(String(newPassword)), RESET_TTL_MS);
      try {
        await sendPasswordChangeCode(user.email, user.name, code);
      } catch (mailErr) {
        await deletePasswordChange(user.email);
        throw mailErr;
      }
      res.json({ message: "Código enviado para o seu e-mail.", retryAfter: RESEND_COOLDOWN_MS / 1000 });
    } catch (err: any) {
      console.error("[Pulso] password/request:", err);
      res.status(500).json({ error: "Não foi possível enviar o código agora." });
    }
  });

  // Troca de senha — passo 2: confirma o código
  app.post("/api/users/password/confirm", async (req, res) => {
    try {
      const { code } = req.body || {};
      const pending = await getPasswordChange(req.userEmail);
      if (!pending || pending.expires_at < Date.now()) return res.status(400).json({ error: "Código expirado. Comece de novo.", expired: true });
      if (pending.attempts >= MAX_CODE_ATTEMPTS) return res.status(429).json({ error: "Muitas tentativas. Comece de novo.", expired: true });
      if (!/^\d{6}$/.test(String(code || "")) || !resetCodeMatches(req.userEmail, String(code), pending.code_hash)) {
        await bumpPasswordChangeAttempts(req.userEmail);
        const left = MAX_CODE_ATTEMPTS - (pending.attempts + 1);
        if (left <= 0) return res.status(429).json({ error: "Muitas tentativas. Comece de novo.", expired: true });
        return res.status(400).json({ error: `Código incorreto. ${left} tentativa${left > 1 ? "s" : ""} restante${left > 1 ? "s" : ""}.` });
      }
      const u = await db.updateUserProfile(req.userEmail, { password_hash: pending.new_hash, bump_session: true });
      await deletePasswordChange(req.userEmail);
      await addNotification(u.email, "sec", "Senha alterada", "Sua senha foi trocada. Se não foi você, redefina pelo login em \"Esqueci minha senha\".");
      res.json(authResponse(u));
    } catch (err: any) {
      console.error("[Pulso] password/confirm:", err);
      res.status(500).json({ error: "Erro ao confirmar a troca de senha." });
    }
  });

  // ─────────────── CHECK-INS (treino / folga / faltei) ───────────────
  app.get("/api/checkins", async (req, res) => {
    try {
      res.json(await getCheckins(req.userEmail));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao carregar check-ins." });
    }
  });

  // A data vem do celular (fuso do usuário): aceita até 2 dias para trás e no máximo 1 dia de diferença do servidor
  app.put("/api/checkins", async (req, res) => {
    try {
      const { date, status, today } = req.body || {};
      if (!isDateStr(date) || !isDateStr(today)) return res.status(400).json({ error: "Data inválida." });
      if (status !== null && !["t", "f", "x"].includes(status)) return res.status(400).json({ error: "Marcação inválida." });
      const serverToday = saoPauloToday();
      if (Math.abs(daysBetween(serverToday, today)) > 1) return res.status(400).json({ error: "Confira a data do seu aparelho." });
      const user = await db.getUserByEmail(req.userEmail);
      if (!user) return res.status(404).json({ error: "Usuário não encontrado." });
      if (!canMark(date, today, user.checkin_start || null)) {
        return res.status(400).json({ error: "Só dá para marcar hoje e os 2 dias anteriores." });
      }
      await setCheckin(user.email, date, status);
      const marks = await getCheckins(user.email);
      const stats = computeStats(today, marks, user.checkin_start || null, user.streak_count || 0);

      // Medalha nova → notificação (uma vez só)
      const notified = new Set((user.medals_notified || "").split(",").filter(Boolean));
      const fresh = stats.medals.filter((m) => m.unlocked && !notified.has(m.id));
      for (const m of fresh) {
        await addNotification(user.email, "medal", `Nova medalha: ${m.name}`, "Que constância! Veja suas conquistas no painel.", "dashboard");
        notified.add(m.id);
      }
      if (fresh.length) await db.updateUserProfile(user.email, { medals_notified: [...notified].join(",") });

      res.json({ marks, newMedals: fresh.map((m) => m.name) });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao salvar o dia." });
    }
  });

  // ─────────────── NOTIFICAÇÕES ───────────────
  app.get("/api/notifications", async (req, res) => {
    try {
      res.json(await listNotifications(req.userEmail));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao carregar notificações." });
    }
  });
  app.post("/api/notifications/read", async (req, res) => {
    try {
      const id = req.body?.id ? parseInt(req.body.id) : undefined;
      await markNotificationsRead(req.userEmail, id);
      res.json({ ok: true });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao marcar como lida." });
    }
  });
  app.delete("/api/notifications", async (req, res) => {
    try {
      await clearNotifications(req.userEmail);
      res.json({ ok: true });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao apagar notificações." });
    }
  });

  // ─────────────── BAIXAR MEUS DADOS ───────────────
  app.get("/api/users/export", async (req, res) => {
    try {
      res.json(await exportUserData(req.userEmail));
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Erro ao exportar dados." });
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

  // ─────────────── VALIDAÇÃO COMUM ───────────────
  const parseId = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const optDate = (v: unknown): string | undefined => (isDateStr(v) ? v : undefined);
  const num = (v: unknown, min: number, max: number): number | null => {
    const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", "."));
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  // Peso aceita data com hora ("2026-12-21 10:30" ou "2026-12-21T10:30")
  const isDateTimeStr = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/.test(v);
  const txt = (v: unknown, max: number): string => String(v ?? "").trim().slice(0, max);
  // Erro interno: registra no log, mas não mostra detalhes do banco para o usuário
  const fail = (res: express.Response, err: unknown, msg: string) => {
    console.error("[Pulso]", msg, err);
    res.status(500).json({ error: msg });
  };

  // ─────────────── LEMBRETES ───────────────
  app.get("/api/reminders", async (req, res) => {
    try {
      res.json(await db.getReminders(req.userEmail));
    } catch (err) {
      fail(res, err, "Erro ao carregar lembretes.");
    }
  });

  app.post("/api/reminders", async (req, res) => {
    try {
      const { date } = req.body || {};
      const text = txt(req.body?.text, 200);
      if (!isDateStr(date) || !text) return res.status(400).json({ error: "Informe uma data válida e o texto do lembrete." });
      res.status(201).json(await db.addReminder(req.userEmail, date, text));
    } catch (err) {
      fail(res, err, "Erro ao criar lembrete.");
    }
  });

  app.put("/api/reminders/:id", async (req, res) => {
    try {
      const id = parseId(req.params.id);
      const { completed } = req.body || {};
      if (!id) return res.status(400).json({ error: "Lembrete inválido." });
      if (typeof completed !== "boolean") return res.status(400).json({ error: "Valor inválido." });
      const ok = await db.completeReminder(id, completed, req.userEmail);
      if (ok) res.json({ message: "Lembrete atualizado." });
      else res.status(404).json({ error: "Lembrete não encontrado." });
    } catch (err) {
      fail(res, err, "Erro ao atualizar lembrete.");
    }
  });

  app.delete("/api/reminders/:id", async (req, res) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: "Lembrete inválido." });
      const ok = await db.deleteReminder(id, req.userEmail);
      if (ok) res.json({ message: "Lembrete removido." });
      else res.status(404).json({ error: "Lembrete não encontrado." });
    } catch (err) {
      fail(res, err, "Erro ao remover lembrete.");
    }
  });

  // ─────────────── TREINOS ───────────────
  app.get("/api/workouts", async (req, res) => {
    try {
      res.json(await db.getWorkouts(req.userEmail, optDate(req.query.date)));
    } catch (err) {
      fail(res, err, "Erro ao carregar treinos.");
    }
  });

  app.post("/api/workouts", async (req, res) => {
    try {
      const { date, exercises } = req.body || {};
      const title = txt(req.body?.title, 120);
      if (!isDateStr(date) || !title || !Array.isArray(exercises)) {
        return res.status(400).json({ error: "Informe data, nome do treino e exercícios." });
      }
      if (exercises.length > 50) return res.status(400).json({ error: "Máximo de 50 exercícios por treino." });
      const clean = [];
      for (const e of exercises) {
        const name = txt(e?.exercise_name, 120);
        const sets = num(e?.sets || 0, 0, 100);
        const weight = num(e?.weight || 0, 0, 1000);
        if (!name || sets === null || weight === null) {
          return res.status(400).json({ error: "Confira nome, séries e carga de cada exercício." });
        }
        clean.push({ exercise_name: name, sets: Math.round(sets), reps: txt(e?.reps, 30), weight });
      }
      res.status(201).json(await db.saveWorkout(req.userEmail, date, title, txt(req.body?.notes, 2000), clean));
    } catch (err) {
      fail(res, err, "Erro ao salvar treino.");
    }
  });

  app.delete("/api/workouts/:id", async (req, res) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: "Treino inválido." });
      const ok = await db.deleteWorkout(id, req.userEmail);
      if (ok) res.json({ message: "Treino removido." });
      else res.status(404).json({ error: "Treino não encontrado." });
    } catch (err) {
      fail(res, err, "Erro ao remover treino.");
    }
  });

  // ─────────────── REFEIÇÕES ───────────────
  app.get("/api/meals", async (req, res) => {
    try {
      res.json(await db.getMeals(req.userEmail, optDate(req.query.date)));
    } catch (err) {
      fail(res, err, "Erro ao carregar refeições.");
    }
  });

  app.post("/api/meals", async (req, res) => {
    try {
      const { date } = req.body || {};
      const mealType = txt(req.body?.meal_type, 40);
      const description = txt(req.body?.description, 200);
      const amount = txt(req.body?.amount, 60);
      if (!isDateStr(date) || !mealType || !description || !amount) {
        return res.status(400).json({ error: "Informe data, tipo, descrição e quantidade." });
      }
      const calories = num(req.body?.calories || 0, 0, 20000);
      const protein = num(req.body?.protein || 0, 0, 2000);
      const carbs = num(req.body?.carbs || 0, 0, 2000);
      const fat = num(req.body?.fat || 0, 0, 2000);
      if (calories === null || protein === null || carbs === null || fat === null) {
        return res.status(400).json({ error: "Confira os valores de calorias e macros." });
      }
      res.status(201).json(await db.addMeal(req.userEmail, date, mealType, description, amount, Math.round(calories), protein, carbs, fat));
    } catch (err) {
      fail(res, err, "Erro ao salvar refeição.");
    }
  });

  app.delete("/api/meals/:id", async (req, res) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: "Refeição inválida." });
      const ok = await db.deleteMeal(id, req.userEmail);
      if (ok) res.json({ message: "Refeição removida." });
      else res.status(404).json({ error: "Refeição não encontrada." });
    } catch (err) {
      fail(res, err, "Erro ao remover refeição.");
    }
  });

  // ─────────────── PESO ───────────────
  app.get("/api/weight", async (req, res) => {
    try {
      res.json(await db.getWeightLogs(req.userEmail));
    } catch (err) {
      fail(res, err, "Erro ao carregar pesos.");
    }
  });

  app.post("/api/weight", async (req, res) => {
    try {
      const { date } = req.body || {};
      const weight = num(req.body?.weight, 20, 400);
      if (!isDateTimeStr(date) || weight === null) return res.status(400).json({ error: "Informe uma data válida e um peso entre 20 e 400 kg." });
      res.status(201).json(await db.addWeightLog(req.userEmail, date, weight));
    } catch (err) {
      fail(res, err, "Erro ao salvar peso.");
    }
  });

  app.put("/api/weight/:id", async (req, res) => {
    try {
      const id = parseId(req.params.id);
      const { date } = req.body || {};
      const weight = num(req.body?.weight, 20, 400);
      if (!id) return res.status(400).json({ error: "Registro inválido." });
      if (!isDateTimeStr(date) || weight === null) return res.status(400).json({ error: "Informe uma data válida e um peso entre 20 e 400 kg." });
      try {
        res.json(await db.updateWeightLog(id, date, weight, req.userEmail));
      } catch (e: any) {
        if (/não encontrado|not found/i.test(e?.message || "")) return res.status(404).json({ error: "Registro de peso não encontrado." });
        throw e;
      }
    } catch (err) {
      fail(res, err, "Erro ao atualizar peso.");
    }
  });

  app.delete("/api/weight/:id", async (req, res) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: "Registro inválido." });
      const ok = await db.deleteWeightLog(id, req.userEmail);
      if (ok) res.json({ message: "Peso removido." });
      else res.status(404).json({ error: "Registro de peso não encontrado." });
    } catch (err) {
      fail(res, err, "Erro ao remover peso.");
    }
  });

// Global Express error handler returning JSON
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("[Pulso Server Error]:", err);
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Dados inválidos." });
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "Envio grande demais." });
  res.status(500).json({ error: "Erro interno do servidor." });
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
