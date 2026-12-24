import React, { useState, useEffect, useMemo, useRef } from "react";
import MotionBackground from "./components/MotionBackground";
import CalendarSection from "./components/CalendarSection";
import DashboardView from "./components/DashboardView";
import WorkoutView from "./components/WorkoutView";
import NutritionView from "./components/NutritionView";
import ProgressView from "./components/ProgressView";
import ProfileView from "./components/ProfileView";
import { Reminder, Workout, Meal, WeightLog, WorkoutExercise } from "./types";
import { 
  LayoutDashboard, 
  Calendar as CalendarIcon, 
  Dumbbell, 
  Apple, 
  TrendingUp, 
  Bell, 
  User, 
  X, 
  Check,
  Menu,
  Eye,
  EyeOff,
  Scale,
  ArrowRight
} from "lucide-react";
import PasswordStrengthIndicator from "./components/PasswordStrengthIndicator";
import { checkPasswordStrength } from "./lib/passwordUtils";
import ForgotPassword from "./components/ForgotPassword";
import { getToken, setToken, UNAUTHORIZED_EVENT } from "./lib/session";
import { localDateStr } from "./lib/dates";
import { computeStats, DayMark } from "./lib/checkinRules";
import NotificationsPanel, { AppNotification } from "./components/NotificationsPanel";
import { PolicyModal, TermsModal, PrivacyBanner, ConsentChecks } from "./components/Consent";

export default function App() {
  const [activeView, setActiveView] = useState<string>("dashboard");
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [targetWeight, setTargetWeight] = useState<number>(() => {
    const saved = localStorage.getItem("pulso_target_weight");
    return saved ? parseFloat(saved) : 75.0;
  });

  // Authentication state
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    // Senha nunca mais fica guardada no navegador (limpa a de versões antigas)
    localStorage.removeItem("pulso_profile_password");
    // Sessões antigas (sem token) precisam entrar de novo
    return localStorage.getItem("pulso_logged_in") === "true" && Boolean(getToken());
  });

  // State elements
  // Check-in diário: treino (t) / folga (f) / faltei (x) por dia
  const [marks, setMarks] = useState<Record<string, DayMark>>({});
  const [checkinStart, setCheckinStart] = useState<string | null>(null);
  const [legacyBest, setLegacyBest] = useState(0);
  const [todayStr, setTodayStr] = useState<string>(() => localDateStr());
  // Só vira true quando perfil + check-ins chegaram do servidor (evita mostrar avisos com dados vazios)
  const [dataLoaded, setDataLoaded] = useState(false);
  const loadingRef = useRef<Promise<void> | null>(null);
  const retryRef = useRef(0);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [emailOptIn, setEmailOptIn] = useState(false);
  const [termsOk, setTermsOk] = useState(true);
  const [termsAcceptedAt, setTermsAcceptedAt] = useState<string | null>(null);
  const [showPolicy, setShowPolicy] = useState(false);
  const [privacyOk, setPrivacyOk] = useState(() => localStorage.getItem("pulso_privacy_ok") === "1");
  const [authAcceptTerms, setAuthAcceptTerms] = useState(false);
  const [authEmailOptIn, setAuthEmailOptIn] = useState(false);

  // Vira o dia sozinho (meia-noite, ou quando o app volta a ficar aberto)
  useEffect(() => {
    const tick = () => setTodayStr(localDateStr());
    const id = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);

  const stats = useMemo(() => computeStats(todayStr, marks, checkinStart, legacyBest), [todayStr, marks, checkinStart, legacyBest]);
  const todayMark = marks[todayStr] || null;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const applyProfile = (u: any) => {
    setProfileName(u.name || "");
    setProfileEmail(u.email || "");
    setProfileBirthDate(u.birth_date || "");
    setProfileHeight(u.height || 175);
    setTargetWeight(u.target_weight || 75.0);
    setCheckinStart(u.checkin_start || null);
    setLegacyBest(parseInt(u.streak_count) || 0);
    setEmailOptIn(Boolean(u.email_opt_in));
    setTermsOk(u.terms_ok !== false);
    setTermsAcceptedAt(u.terms_accepted_at || null);
    localStorage.setItem("pulso_profile_name", u.name || "");
    localStorage.setItem("pulso_profile_email", u.email || "");
  };

  const loadNotifications = async () => {
    try {
      const r = await fetch("/api/notifications");
      if (r.ok) setNotifications(await r.json());
    } catch (e) {
      console.error(e);
    }
  };
  const [profileName, setProfileName] = useState(() => {
    return localStorage.getItem("pulso_profile_name") || "";
  });
  const [profileEmail, setProfileEmail] = useState(() => {
    return localStorage.getItem("pulso_profile_email") || "";
  });
  const [profileBirthDate, setProfileBirthDate] = useState(() => {
    return localStorage.getItem("pulso_profile_birth_date") || "";
  });
  const [profileHeight, setProfileHeight] = useState<number>(() => {
    const saved = localStorage.getItem("pulso_profile_height");
    return saved ? parseInt(saved) : 175;
  });

  // Auth Modal/Screen inputs
  const [authMode, setAuthMode] = useState<"login" | "signup" | "forgot">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authShowPassword, setAuthShowPassword] = useState(false);
  const [authPasswordConfirm, setAuthPasswordConfirm] = useState("");
  const [authShowConfirm, setAuthShowConfirm] = useState(false);
  const [authNameInput, setAuthNameInput] = useState("");
  const [authBirthDateInput, setAuthBirthDateInput] = useState("");
  const [authHeightInput, setAuthHeightInput] = useState("");

  // Onboarding Trajectory Modal
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [onboardingInitialWeight, setOnboardingInitialWeight] = useState("");
  const [onboardingTargetWeight, setOnboardingTargetWeight] = useState("");
  const [onboardingHeight, setOnboardingHeight] = useState("");

  // Toast notifications
  const [toastText, setToastText] = useState("");
  const [showToast, setShowToast] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToastNotification = (text: string) => {
    setToastText(text);
    setShowToast(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setShowToast(false);
    }, 3400);
  };

  // Carrega tudo do servidor de uma vez (em paralelo). Se já estiver carregando, reaproveita a mesma carga.
  const fetchAllData = (): Promise<void> => {
    if (!getToken()) return Promise.resolve();
    if (loadingRef.current) return loadingRef.current;
    const job = (async () => {
      const getJson = async (url: string) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${url} → ${r.status}`);
        return r.json();
      };
      // Essenciais: sem eles o painel não pode mostrar avisos de check-in
      const [profileRes, checkinsRes] = await Promise.allSettled([getJson("/api/users/profile"), getJson("/api/checkins")]);
      // Complementares: se algum falhar, o resto da tela continua funcionando
      const [notifRes, remRes, wkRes, mlRes, wtRes] = await Promise.allSettled([
        getJson("/api/notifications"),
        getJson("/api/reminders"),
        getJson("/api/workouts"),
        getJson("/api/meals"),
        getJson("/api/weight")
      ]);
      if (!getToken()) return; // saiu da conta enquanto carregava

      if (profileRes.status === "fulfilled") applyProfile(profileRes.value);
      if (checkinsRes.status === "fulfilled") setMarks(checkinsRes.value || {});
      if (notifRes.status === "fulfilled") setNotifications(notifRes.value);
      if (remRes.status === "fulfilled") setReminders(remRes.value);
      if (wkRes.status === "fulfilled") setWorkouts(wkRes.value);
      if (mlRes.status === "fulfilled") setMeals(mlRes.value);
      if (wtRes.status === "fulfilled") setWeightLogs(wtRes.value);

      const failed = [profileRes, checkinsRes, notifRes, remRes, wkRes, mlRes, wtRes].filter((x) => x.status === "rejected");
      failed.forEach((f) => console.error("[Pulso] falha ao carregar:", (f as PromiseRejectedResult).reason));

      if (profileRes.status === "fulfilled" && checkinsRes.status === "fulfilled") {
        retryRef.current = 0;
        setDataLoaded(true);
      } else if (retryRef.current < 3) {
        retryRef.current++;
        showToastNotification("Não foi possível carregar seus dados. Tentando de novo…");
        setTimeout(() => fetchAllData(), 3000 * retryRef.current);
      } else {
        retryRef.current = 0;
        showToastNotification("Sem conexão com o servidor. Feche e abra o app de novo.");
      }
    })().finally(() => {
      loadingRef.current = null;
    });
    loadingRef.current = job;
    return job;
  };

  useEffect(() => {
    if (!isLoggedIn) {
      setDataLoaded(false);
      return;
    }
    fetchAllData();
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setSidebarOpen(true);
    }
  }, [isLoggedIn]);

  // Puxar para atualizar (public/ptr.js): busca os dados e continua na mesma tela
  useEffect(() => {
    (window as any).ptrApp = {
      seguro: true,
      atualizar: () => (isLoggedIn && getToken() ? fetchAllData() : false)
    };
    return () => { delete (window as any).ptrApp; };
  });

  // Helper to ensure we always have the active logged-in email
  const getActiveUserEmail = () => profileEmail || localStorage.getItem("pulso_profile_email") || "";

  // API operations
  const handleAddReminder = async (date: string, text: string) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userEmail, date, text })
      });
      if (res.ok) {
        const newRem = await res.json();
        setReminders([...reminders, newRem]);
        showToastNotification(`Lembrete criado: "${text}" para dia ${date.split("-")[2]}.`);
      } else {
        const d = await res.json().catch(() => ({}));
        showToastNotification(d.error || "Erro ao criar lembrete.");
      }
    } catch (err) {
      console.error(err);
      showToastNotification("Erro ao criar lembrete.");
    }
  };

  const handleToggleReminder = async (id: number, completed: boolean) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch(`/api/reminders/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userEmail, completed })
      });
      if (res.ok) {
        setReminders(reminders.map(r => r.id === id ? { ...r, completed } : r));
        showToastNotification(completed ? "Lembrete concluído! ✓" : "Lembrete reaberto.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteReminder = async (id: number) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch(`/api/reminders/${id}?userEmail=${encodeURIComponent(userEmail)}`, { method: "DELETE" });
      if (res.ok) {
        setReminders(reminders.filter(r => r.id !== id));
        showToastNotification("Lembrete removido.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveWorkout = async (date: string, title: string, notes: string, exercises: WorkoutExercise[]) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userEmail, date, title, notes, exercises })
      });
      if (res.ok) {
        const saved = await res.json();
        const filtered = workouts.filter(w => w.date !== date);
        setWorkouts([...filtered, saved]);
        showToastNotification(`Treino "${title}" salvo.`);
      } else {
        const d = await res.json().catch(() => ({}));
        showToastNotification(d.error || "Erro ao salvar treino.");
      }
    } catch (err) {
      console.error(err);
      showToastNotification("Erro ao salvar treino.");
    }
  };

  const handleDeleteWorkout = async (id: number) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch(`/api/workouts/${id}?userEmail=${encodeURIComponent(userEmail)}`, { method: "DELETE" });
      if (res.ok) {
        setWorkouts(workouts.filter(w => w.id !== id));
        showToastNotification("Treino removido com sucesso.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddMeal = async (
    date: string, 
    type: string, 
    description: string, 
    amount: string, 
    calories: number, 
    protein: number, 
    carbs: number, 
    fat: number
  ) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userEmail, date, meal_type: type, description, amount, calories, protein, carbs, fat })
      });
      if (res.ok) {
        const newMeal = await res.json();
        setMeals([...meals, newMeal]);
        showToastNotification(`${type} adicionado: +${calories} kcal.`);
      } else {
        const d = await res.json().catch(() => ({}));
        showToastNotification(d.error || "Erro ao adicionar refeição.");
      }
    } catch (err) {
      console.error(err);
      showToastNotification("Erro ao adicionar refeição.");
    }
  };

  const handleDeleteMeal = async (id: number) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch(`/api/meals/${id}?userEmail=${encodeURIComponent(userEmail)}`, { method: "DELETE" });
      if (res.ok) {
        setMeals(meals.filter(m => m.id !== id));
        showToastNotification("Refeição deletada.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddWeightLog = async (date: string, weight: number) => {
    const userEmail = getActiveUserEmail();
    try {
      let formattedDateWithTime = date;
      if (date && !date.includes(" ") && !date.includes("T")) {
        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        formattedDateWithTime = `${date} ${hours}:${minutes}`;
      }

      const res = await fetch("/api/weight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userEmail, date: formattedDateWithTime, weight })
      });
      if (res.ok) {
        const newLog = await res.json();
        const filtered = weightLogs.filter(w => w.id !== newLog.id);
        const updated = [...filtered, newLog].sort((a, b) => a.date.localeCompare(b.date));
        setWeightLogs(updated);
        showToastNotification(`Peso de ${weight} kg gravado para o histórico.`);
      } else {
        const d = await res.json().catch(() => ({}));
        showToastNotification(d.error || "Erro ao salvar o peso.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateWeightLog = async (id: number, date: string, weight: number) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch(`/api/weight/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userEmail, date, weight })
      });
      if (res.ok) {
        const updatedLog = await res.json();
        const updated = weightLogs.map(w => w.id === id ? updatedLog : w).sort((a, b) => a.date.localeCompare(b.date));
        setWeightLogs(updated);
        showToastNotification("Registro de peso atualizado.");
      } else {
        const d = await res.json().catch(() => ({}));
        showToastNotification(d.error || "Erro ao atualizar o peso.");
      }
    } catch (err) {
      console.error(err);
      showToastNotification("Erro ao atualizar o peso.");
    }
  };

  const handleDeleteWeightLog = async (id: number) => {
    const userEmail = getActiveUserEmail();
    try {
      const res = await fetch(`/api/weight/${id}?userEmail=${encodeURIComponent(userEmail)}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setWeightLogs(weightLogs.filter(w => w.id !== id));
        showToastNotification("Registro de peso removido.");
      }
    } catch (err) {
      console.error(err);
      showToastNotification("Erro ao remover o peso.");
    }
  };

  // Marca treino / folga / faltei (ou limpa) em hoje ou nos 2 dias anteriores
  const handleSetDay = async (date: string, status: DayMark | null) => {
    // Nunca salva por cima de uma marcação que ainda não carregou
    if (!dataLoaded) {
      showToastNotification("Aguarde, carregando seus dados…");
      return;
    }
    const today = localDateStr();
    setTodayStr(today);
    const prev = marks;
    const next = { ...marks };
    if (status) next[date] = status;
    else delete next[date];
    setMarks(next);
    try {
      const res = await fetch("/api/checkins", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, status, today })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Erro ao salvar o dia.");
      setMarks(data.marks || next);
      if (data.newMedals?.length) {
        showToastNotification(`🏅 Nova medalha: ${data.newMedals.join(", ")}!`);
        loadNotifications();
      } else {
        const msg: Record<string, string> = {
          t: "Check-in confirmado! 💪",
          f: "Folga marcada. Descanse.",
          x: "Falta registrada. Amanhã é um novo começo."
        };
        showToastNotification(status ? msg[status] : "Marcação removida.");
      }
    } catch (e: any) {
      console.error(e);
      setMarks(prev);
      showToastNotification(e?.message || "Erro ao salvar o dia.");
    }
  };

  const handleOpenNotification = async (n: AppNotification) => {
    setNotifications((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    fetch("/api/notifications/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: n.id }) }).catch(() => {});
    if (n.go) {
      setActiveView(n.go);
      setShowNotifications(false);
    }
  };
  const handleReadAll = async () => {
    setNotifications((list) => list.map((x) => ({ ...x, read: true })));
    fetch("/api/notifications/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
  };
  const handleClearNotifications = async () => {
    setNotifications([]);
    fetch("/api/notifications", { method: "DELETE" }).catch(() => {});
    showToastNotification("Notificações apagadas.");
  };

  const handleToggleEmails = async (on: boolean) => {
    setEmailOptIn(on);
    try {
      const res = await fetch("/api/users/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOptIn: on })
      });
      if (!res.ok) throw new Error();
      showToastNotification(on ? "Lembretes por e-mail autorizados." : "Lembretes por e-mail desligados.");
    } catch {
      setEmailOptIn(!on);
      showToastNotification("Não foi possível salvar. Tente de novo.");
    }
  };

  const handleAcceptTerms = async (emailOpt: boolean) => {
    const res = await fetch("/api/users/terms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accept: true, emailOptIn: emailOpt })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Erro ao registrar o aceite.");
    applyProfile(data);
    showToastNotification("Termos aceitos. Bons treinos!");
  };

  const handleUpdateTargetWeight = async (weight: number) => {
    const userEmail = getActiveUserEmail();
    setTargetWeight(weight);
    localStorage.setItem("pulso_target_weight", weight.toString());

    if (userEmail) {
      try {
        await fetch("/api/users/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: userEmail,
            targetWeight: weight
          })
        });
      } catch (e) {
        console.error(e);
      }
    }
    showToastNotification(`Objetivo de peso atualizado para ${weight} kg!`);
  };

  const handleUpdateProfile = async (name: string, _email: string, birthDate: string, height: number): Promise<boolean> => {
    try {
      const res = await fetch("/api/users/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, birthDate, height })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        applyProfile(data);
        localStorage.setItem("pulso_profile_birth_date", data.birth_date || "");
        localStorage.setItem("pulso_profile_height", String(data.height || height));
        showToastNotification("Perfil salvo!");
        return true;
      }
      showToastNotification(data.error || "Erro ao salvar perfil.");
      return false;
    } catch (e) {
      console.error(e);
      showToastNotification("Erro ao conectar com o servidor.");
      return false;
    }
  };

  // Troca de senha concluída (com código): este aparelho recebe um token novo
  const handlePasswordChanged = (data: any) => {
    if (data?.token) setToken(data.token);
    loadNotifications();
    showToastNotification("Senha alterada! Outros aparelhos vão pedir login de novo.");
  };

  const handleLogout = (message = "Sessão encerrada com sucesso.") => {
    // Clear account & weight information from localStorage
    setToken("");
    localStorage.removeItem("pulso_logged_in");
    localStorage.removeItem("pulso_profile_name");
    localStorage.removeItem("pulso_profile_email");
    localStorage.removeItem("pulso_profile_password");
    localStorage.removeItem("pulso_profile_birth_date");
    localStorage.removeItem("pulso_profile_height");
    localStorage.removeItem("pulso_checked_in_today");
    localStorage.removeItem("pulso_streak_count");
    localStorage.removeItem("pulso_last_checkin");

    // Reset local states to default empty values
    setProfileName("");
    setProfileEmail("");
    setProfileBirthDate("");
    setProfileHeight(175);
    setMarks({});
    setCheckinStart(null);
    setNotifications([]);
    setIsLoggedIn(false);

    // Reset data states so no data bleeds into next session
    setReminders([]);
    setWorkouts([]);
    setMeals([]);
    setWeightLogs([]);

    // Reset auth input fields
    setAuthEmail("");
    setAuthPassword("");
    setAuthPasswordConfirm("");
    setAuthNameInput("");
    setAuthBirthDateInput("");
    setAuthHeightInput("");

    // Redirect to Dashboard view
    setActiveView("dashboard");
    setAuthMode("login");
    showToastNotification(message);
  };

  // Token expirado ou senha trocada em outro aparelho → volta pro login
  useEffect(() => {
    const onUnauthorized = () => {
      if (localStorage.getItem("pulso_logged_in") === "true") {
        handleLogout("Sua sessão expirou. Entre novamente.");
      }
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const handleDeleteAccount = async () => {
    if (profileEmail) {
      try {
        await fetch("/api/users/account", {
          method: "DELETE"
        });
      } catch (e) {
        console.error("Erro ao excluir conta no backend:", e);
      }
    }

    // Clear all local storage
    localStorage.clear();

    // Reset all application state
    setProfileName("");
    setProfileEmail("");
    setProfileBirthDate("");
    setProfileHeight(175);
    setTargetWeight(75.0);
    setMarks({});
    setCheckinStart(null);
    setNotifications([]);
    setIsLoggedIn(false);

    // Reset data states
    setReminders([]);
    setWorkouts([]);
    setMeals([]);
    setWeightLogs([]);

    // Reset auth input fields
    setAuthEmail("");
    setAuthPassword("");
    setAuthPasswordConfirm("");
    setAuthNameInput("");
    setAuthBirthDateInput("");
    setAuthHeightInput("");
    setAuthMode("signup");

    setActiveView("painel");
    showToastNotification("Sua conta e dados foram excluídos com sucesso. Iniciando do zero!");
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authMode === "signup") {
      if (!authNameInput || !authEmail || !authPassword || !authBirthDateInput || !authHeightInput) {
        showToastNotification("Por favor, preencha todos os campos do cadastro.");
        return;
      }

      if (!authAcceptTerms) {
        showToastNotification("Para criar a conta, aceite os Termos de uso e a Política de privacidade.");
        return;
      }
      if (authPassword !== authPasswordConfirm) {
        showToastNotification("As senhas não são iguais. Digite a mesma senha nos dois campos.");
        return;
      }
      if (authPassword.length < 6) {
        showToastNotification("A senha deve ter pelo menos 6 caracteres.");
        return;
      }

      const pwdCheck = checkPasswordStrength(authPassword, authBirthDateInput);
      if (!pwdCheck.isValid) {
        if (!pwdCheck.hasTwoNumbers) {
          showToastNotification("A senha deve conter pelo menos 2 números.");
          return;
        }
        if (!pwdCheck.hasSpecialChar) {
          showToastNotification("A senha deve conter pelo menos 1 caractere especial (!@#$...).");
          return;
        }
        if (!pwdCheck.notBirthDate) {
          showToastNotification("A senha não pode conter sua data de nascimento ou ano!");
          return;
        }
      }

      try {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: authNameInput,
            email: authEmail,
            password: authPassword,
            birthDate: authBirthDateInput,
            height: authHeightInput,
            acceptTerms: authAcceptTerms,
            emailOptIn: authEmailOptIn,
            today: localDateStr()
          })
        });

        let data: any = {};
        const contentType = res.headers.get("content-type");
        if (contentType && contentType.includes("application/json")) {
          data = await res.json();
        } else {
          const rawText = await res.text();
          console.error("Non-JSON signup response:", res.status, rawText);
          showToastNotification(`Erro no servidor (${res.status}). Verifique a conexão com o banco de dados.`);
          return;
        }

        if (res.ok) {
          setProfileName(data.name);
          setProfileEmail(data.email);
          setToken(data.token);
          setProfileBirthDate(data.birth_date || authBirthDateInput);
          setProfileHeight(data.height || parseInt(authHeightInput));
          setTargetWeight(data.target_weight || 75.0);
          applyProfile(data);

          localStorage.setItem("pulso_profile_name", data.name);
          localStorage.setItem("pulso_profile_email", data.email);
          localStorage.setItem("pulso_profile_birth_date", data.birth_date || authBirthDateInput);
          localStorage.setItem("pulso_profile_height", (data.height || authHeightInput).toString());
          localStorage.setItem("pulso_logged_in", "true");
          setIsLoggedIn(true);

          // (os dados carregam sozinhos quando isLoggedIn vira true)

          // Prompt user immediately to set their trajectory & weights
          setShowOnboardingModal(true);
          setOnboardingInitialWeight("");
          setOnboardingTargetWeight("");
          setOnboardingHeight((data.height || authHeightInput || "").toString());
          setActiveView("progresso");

          showToastNotification("Conta criada! Defina agora seu peso inicial e sua meta de trajetória.");
        } else {
          showToastNotification(data.error || "Erro ao realizar cadastro.");
        }
      } catch (err: any) {
        console.error("Signup network error:", err);
        showToastNotification(err?.message ? `Erro de conexão: ${err.message}` : "Erro ao conectar com o servidor.");
      }
    } else {
      if (!authEmail || !authPassword) {
        showToastNotification("Preencha e-mail e senha para entrar.");
        return;
      }

      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: authEmail,
            password: authPassword
          })
        });

        let data: any = {};
        const contentType = res.headers.get("content-type");
        if (contentType && contentType.includes("application/json")) {
          data = await res.json();
        } else {
          const rawText = await res.text();
          console.error("Non-JSON login response:", res.status, rawText);
          showToastNotification(`Erro no servidor (${res.status}). Verifique a conexão com o banco de dados.`);
          return;
        }

        if (res.ok) {
          setProfileName(data.name);
          setProfileEmail(data.email);
          setToken(data.token);
          setProfileBirthDate(data.birth_date || "");
          setProfileHeight(data.height || 175);
          setTargetWeight(data.target_weight || 75.0);
          applyProfile(data);

          localStorage.setItem("pulso_profile_name", data.name);
          localStorage.setItem("pulso_profile_email", data.email);
          localStorage.setItem("pulso_profile_birth_date", data.birth_date || "");
          localStorage.setItem("pulso_profile_height", (data.height || 175).toString());
          localStorage.setItem("pulso_logged_in", "true");
          setIsLoggedIn(true);

          showToastNotification(`Bem-vindo de volta, ${data.name}!`);
        } else {
          showToastNotification(data.error || "E-mail ou senha incorretos.");
        }
      } catch (err: any) {
        console.error("Login network error:", err);
        showToastNotification(err?.message ? `Erro de conexão: ${err.message}` : "Erro ao conectar com o servidor.");
      }
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingInitialWeight.trim() || !onboardingTargetWeight.trim()) {
      showToastNotification("Por favor, digite seu peso atual/inicial e sua meta de peso.");
      return;
    }

    const initWt = parseFloat(onboardingInitialWeight);
    const targetWt = parseFloat(onboardingTargetWeight);
    const heightVal = parseInt(onboardingHeight, 10);

    if (isNaN(initWt) || initWt <= 0 || isNaN(targetWt) || targetWt <= 0) {
      showToastNotification("Por favor, digite números válidos para os pesos.");
      return;
    }

    try {
      const hVal = isNaN(heightVal) || heightVal <= 0 ? profileHeight : heightVal;
      await handleUpdateProfile(
        profileName, 
        profileEmail, 
        profileBirthDate, 
        hVal
      );
      await handleUpdateTargetWeight(targetWt);

      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const todayStrWithTime = `${year}-${month}-${day} ${hours}:${minutes}`;

      await handleAddWeightLog(todayStrWithTime, initWt);

      setShowOnboardingModal(false);
      setActiveView("progresso");
      showToastNotification("Trajetória e pesos inicial e meta registrados com sucesso!");
    } catch (err) {
      console.error(err);
      showToastNotification("Erro ao registrar trajetória.");
    }
  };

  const viewNames: Record<string, string> = {
    dashboard: "Visão geral",
    calendar: "Calendário",
    treino: "Meus treinos",
    nutricao: "Alimentação",
    progresso: "Meu progresso",
    perfil: "Meu perfil"
  };

  return (
    <div className="relative min-h-screen">
      
      {/* Interactive canvas particle simulation */}
      <MotionBackground />

      {!isLoggedIn ? (
        <div className="min-h-screen flex justify-center items-center p-4 relative z-10 animate-fade">
          <div className="glass w-full max-w-sm rounded-[27px] p-8 border border-line relative shadow-2xl">
            <div className="text-center mb-6">
              <div className="brand-mark w-12 h-12 rounded-none bg-lime text-black font-serif italic font-bold flex items-center justify-center text-2xl mx-auto shadow-[0_0_20px_rgba(186,255,74,0.4)] mb-3">
                p
              </div>
              <h1 className="font-sans text-2xl font-extrabold tracking-tight text-white uppercase">PULSO</h1>
              <p className="text-[9px] tracking-[3px] text-muted font-mono uppercase mt-1">MOVE WITH PURPOSE</p>
            </div>

            {authMode === "forgot" ? (
              <ForgotPassword
                initialEmail={authEmail}
                onBack={(email) => {
                  if (email) setAuthEmail(email);
                  setAuthPassword("");
                  setAuthMode("login");
                }}
              />
            ) : (
            <>
            <div className="border-b border-line pb-3 mb-5 text-center">
              <span className="text-muted text-[10px] font-mono uppercase tracking-widest">
                {authMode === "signup" ? "SEU PRIMEIRO PASSO" : "BEM-CONECTADO"}
              </span>
              <h2 className="text-lg font-serif italic text-white font-bold mt-1">
                {authMode === "signup" ? "Comece seu próximo nível." : "Entre no seu pulso."}
              </h2>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4 text-left">
              {authMode === "signup" && (
                <>
                  <div>
                    <label className="text-[10px] font-bold text-muted block mb-1">Nome completo</label>
                    <input
                      type="text"
                      placeholder="Como podemos te chamar?"
                      value={authNameInput}
                      onChange={(e) => setAuthNameInput(e.target.value)}
                      className="w-full bg-black/25 border border-line rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-lime"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-muted block mb-1">Data de Nascimento</label>
                    <input
                      type="date"
                      value={authBirthDateInput}
                      onChange={(e) => setAuthBirthDateInput(e.target.value)}
                      className="w-full bg-black/25 border border-line rounded-xl px-3 py-2 text-xs text-[#00FF41] outline-none focus:border-lime font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-muted block mb-1">Altura (cm)</label>
                    <input
                      type="number"
                      min="50"
                      max="250"
                      placeholder="Ex: 175"
                      value={authHeightInput}
                      onChange={(e) => setAuthHeightInput(e.target.value)}
                      className="w-full bg-black/25 border border-line rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-lime font-mono"
                      required
                    />
                  </div>
                </>
              )}
              <div>
                <label className="text-[10px] font-bold text-muted block mb-1">E-mail</label>
                <input
                  type="email"
                  placeholder="voce@email.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full bg-black/25 border border-line rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-lime"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-muted block mb-1">Senha</label>
                <div className="relative">
                  <input
                    type={authShowPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="w-full bg-black/25 border border-line rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-lime pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setAuthShowPassword(!authShowPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-white transition cursor-pointer p-1"
                    title={authShowPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {authShowPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {authMode === "signup" && (
                  <PasswordStrengthIndicator 
                    password={authPassword} 
                    birthDate={authBirthDateInput} 
                  />
                )}
                {authMode === "signup" && (
                  <div className="mt-3">
                    <label className="text-[10px] font-bold text-muted block mb-1">Repetir senha</label>
                    <div className="relative">
                      <input
                        type={authShowConfirm ? "text" : "password"}
                        placeholder="••••••••"
                        value={authPasswordConfirm}
                        onChange={(e) => setAuthPasswordConfirm(e.target.value)}
                        autoComplete="new-password"
                        className={`w-full bg-black/25 border rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-lime pr-10 ${
                          authPasswordConfirm && authPasswordConfirm !== authPassword ? "border-[#FF3E3E]" : "border-line"
                        }`}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setAuthShowConfirm(!authShowConfirm)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-white transition cursor-pointer p-1"
                        title={authShowConfirm ? "Ocultar senha" : "Mostrar senha"}
                        aria-label={authShowConfirm ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {authShowConfirm ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {authPasswordConfirm && authPasswordConfirm !== authPassword && (
                      <p className="text-[#FF3E3E] text-[10px] font-mono mt-1">As senhas não são iguais.</p>
                    )}
                  </div>
                )}
                {authMode === "login" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setAuthMode("forgot")}
                      className="text-lime font-bold hover:underline font-mono text-[10px] min-h-11 px-1 -mb-2"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                )}
              </div>

              {authMode === "signup" && (
                <ConsentChecks
                  terms={authAcceptTerms}
                  mail={authEmailOptIn}
                  onTerms={setAuthAcceptTerms}
                  onMail={setAuthEmailOptIn}
                  onOpenPolicy={() => setShowPolicy(true)}
                />
              )}

              <button
                type="submit"
                className="w-full bg-[#00FF41] text-black font-extrabold py-2.5 rounded-xl text-xs hover:bg-lime transition uppercase tracking-wider font-mono"
              >
                {authMode === "signup" ? "Criar minha conta" : "Entrar na plataforma"}
              </button>
            </form>

            <p className="text-center text-muted text-[10px] mt-5">
              {authMode === "signup" ? "Já faz parte?" : "Ainda não faz parte?"}{" "}
              <button 
                type="button"
                onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")}
                className="text-lime font-bold hover:underline font-mono uppercase text-[9px]"
              >
                {authMode === "signup" ? "Fazer login" : "Criar minha conta"}
              </button>
            </p>
            </>
            )}
          </div>
        </div>
      ) : (
        <div className={`app relative z-10 transition-all duration-300 ${sidebarOpen ? "sidebar-active" : ""}`}>
        
        {/* RESPONSIVE TOGGLEABLE SIDEBAR */}
        <aside 
          id="sidebar-panel" 
          className={`sidebar glass fixed inset-y-0 left-0 z-40 flex flex-col transition-transform duration-300 ease-in-out ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="brand flex justify-between items-center w-full">
            <div className="flex items-center gap-3">
              <div className="brand-mark">p</div>
              <div>
                <span className="font-sans text-lg font-extrabold tracking-tight">PULSO</span>
                <small className="block text-[8px] tracking-[2px] text-muted font-mono">MOVE WITH PURPOSE</small>
              </div>
            </div>
            {/* Close button for mobile */}
            <button 
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 text-muted hover:text-[#00FF41] hover:bg-white/5 transition"
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="menu-label mb-2">Seu espaço</div>
          
          <nav className="nav flex flex-col gap-1" aria-label="Navegação principal">
            <button 
              onClick={() => {
                setActiveView("dashboard");
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              className={`nav-btn ${activeView === "dashboard" ? "active" : ""}`}
            >
              <LayoutDashboard className="nav-icon" /> Visão geral
            </button>
            <button 
              onClick={() => {
                setActiveView("calendar");
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              className={`nav-btn ${activeView === "calendar" ? "active" : ""}`}
            >
              <CalendarIcon className="nav-icon" /> Calendário Solo
            </button>
            <button 
              onClick={() => {
                setActiveView("treino");
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              className={`nav-btn ${activeView === "treino" ? "active" : ""}`}
            >
              <Dumbbell className="nav-icon" /> Meus treinos
            </button>
            <button 
              onClick={() => {
                setActiveView("nutricao");
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              className={`nav-btn ${activeView === "nutricao" ? "active" : ""}`}
            >
              <Apple className="nav-icon" /> Alimentação
            </button>
            <button 
              onClick={() => {
                setActiveView("progresso");
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              className={`nav-btn ${activeView === "progresso" ? "active" : ""}`}
            >
              <TrendingUp className="nav-icon" /> Meu progresso
            </button>
          </nav>

          <div className="side-bottom mt-auto pt-4 space-y-4">
            <div className="streak-card p-4 rounded-xl bg-lime/5 border border-lime/30 space-y-1">
              <p className="font-mono text-[9px] uppercase tracking-wider text-lime/80 font-bold">Sequência atual</p>
              <div className="streak-number text-3xl font-black italic text-lime tracking-tighter uppercase">
                {stats.streak.toString().padStart(2, "0")} <span className="text-xs font-bold tracking-normal not-italic text-white">{stats.streak === 1 ? "dia" : "dias"}</span>
              </div>
              <p className="text-[10px] text-muted font-mono uppercase">
                Recorde: {stats.best} · Hoje: {todayMark === "t" ? "treino ✓" : todayMark === "f" ? "folga" : todayMark === "x" ? "faltou" : "em aberto"}
              </p>
            </div>

            <div 
              onClick={() => {
                setActiveView("perfil");
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              className="profile border-t border-line pt-3 flex items-center gap-3 cursor-pointer hover:bg-white/5 p-2 -mx-2 transition-all duration-200 select-none"
              title="Meu perfil"
            >
              <div className="avatar w-9 h-9 rounded-none bg-lime text-black font-black flex items-center justify-center text-xs">
                {profileName.split(" ").map(n => n[0]).join("").toUpperCase()}
              </div>
              <div>
                <b className="text-white text-xs block font-bold uppercase tracking-wide">{profileName}</b>
                <span className="text-muted text-[10px] block mt-0.5">{stats.total} check-ins · {stats.medals.filter((m) => m.unlocked).length} medalhas</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Mobile Sidebar Backdrop overlay */}
        {sidebarOpen && (
          <div 
            className="fixed inset-0 bg-black/75 z-30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* MAIN BODY PANELS */}
        <main className="flex-1">
          
          {/* RESPONSIVE MOBILE NAVIGATION BAR */}
          <div className="mobile-bar lg:hidden flex justify-between items-center mb-6">
            <div className="brand flex items-center gap-2">
              <button 
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-1.5 border border-line bg-[#111111] text-white hover:text-[#00FF41] hover:border-[#00FF41]/40 transition rounded-none mr-1"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5 stroke-[2.5]" />
              </button>
              <div 
                onClick={() => setActiveView("dashboard")}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveView("dashboard");
                  }
                }}
                role="button"
                tabIndex={0}
                className="brand-mark w-8 h-8 rounded-none bg-lime text-black font-serif italic font-bold flex items-center justify-center text-lg shadow-[0_0_15px_rgba(186,255,74,0.35)] cursor-pointer hover:scale-105 active:scale-95 transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-[#00FF41]"
                title="Ir para o Início"
              >
                p
              </div>
              <div 
                onClick={() => setActiveView("dashboard")}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveView("dashboard");
                  }
                }}
                role="button"
                tabIndex={0}
                className="cursor-pointer hover:opacity-80 active:scale-98 transition-all duration-200 select-none focus:outline-none text-left"
                title="Ir para o Início"
              >
                <span className="font-bold text-md text-white font-sans block hover:text-[#00FF41] transition-colors">PULSO</span>
                <small className="block text-[8px] text-muted tracking-widest font-mono">MOVE</small>
              </div>
            </div>

            <div className="flex items-center gap-2">
            <button
              onClick={() => setShowNotifications(true)}
              className="relative w-10 h-10 border border-line bg-black/20 text-white flex items-center justify-center hover:text-[#00FF41] transition"
              aria-label={unreadCount ? `Notificações: ${unreadCount} novas` : "Notificações"}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#00FF41] text-black font-mono font-extrabold text-[10px] flex items-center justify-center">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
            <button 
              onClick={() => {
                setActiveView("perfil");
              }}
              className={`flex items-center gap-2 px-3 py-1.5 border transition rounded-none font-bold text-xs ${
                activeView === "perfil" 
                  ? "border-lime text-lime bg-lime/10" 
                  : "border-line bg-black/20 text-white hover:border-[#00FF41]/40 hover:text-[#00FF41]"
              }`}
              title="Minha Conta / Perfil"
            >
              <div className="avatar w-5 h-5 rounded-none bg-lime text-black font-black flex items-center justify-center text-[9px]">
                {profileName.split(" ").map(n => n[0]).join("").toUpperCase()}
              </div>
              <span className="text-[10px] tracking-wider uppercase font-mono">Conta</span>
            </button>
            </div>
          </div>

          {/* HEADER TOPBAR */}
          <header className="topbar hidden lg:flex justify-between items-center mb-6">
            <div className="breadcrumb flex items-center gap-3 text-muted font-mono text-[10px] uppercase tracking-widest">
              <button 
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-1.5 border border-line bg-black/40 text-white hover:text-[#00FF41] hover:border-[#00FF41]/40 transition rounded-none"
                title="Alternar Menu"
                aria-label="Alternar Menu"
              >
                <Menu className="w-4 h-4 stroke-[2.5]" />
              </button>
              <span>
                PULSO / <b className="text-white font-semibold">{viewNames[activeView]}</b>
              </span>
            </div>

            <div className="top-actions flex items-center gap-3">
              <button 
                onClick={() => setShowNotifications(true)}
                className="relative icon-button w-9 h-9 rounded-none border border-line bg-black/20 text-white flex items-center justify-center hover:text-lime transition"
                aria-label={unreadCount ? `Notificações: ${unreadCount} novas` : "Notificações"}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#00FF41] text-black font-mono font-extrabold text-[10px] flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              
              <button 
                onClick={() => setActiveView("perfil")}
                className={`user-button border px-3 py-1.5 rounded-none text-xs font-bold flex items-center gap-2 transition ${
                  activeView === "perfil"
                    ? "border-lime bg-lime/10 text-lime"
                    : "border-line bg-black/20 text-white hover:border-[#00FF41]/40 hover:text-[#00FF41]"
                }`}
              >
                <div className="avatar w-6 h-6 rounded-none bg-lime text-black font-black flex items-center justify-center text-[10px]">
                  {profileName.split(" ").map(n => n[0]).join("").toUpperCase()}
                </div>
                <span>Minha conta</span>
              </button>
            </div>
          </header>

          {/* CORE NAV VIEWS CONTAINER */}
          <div className="view-content relative z-10">
            {activeView === "dashboard" && (
              <DashboardView 
                reminders={reminders}
                workouts={workouts}
                meals={meals}
                weightLogs={weightLogs}
                onToggleReminder={handleToggleReminder}
                marks={marks}
                checkinStart={checkinStart}
                today={todayStr}
                stats={stats}
                onSetDay={handleSetDay}
                loading={!dataLoaded}
                onNavigate={(v) => setActiveView(v)}
                targetWeight={targetWeight}
                onUpdateTargetWeight={handleUpdateTargetWeight}
              />
            )}

            {activeView === "calendar" && (
              <CalendarSection 
                reminders={reminders}
                workouts={workouts}
                meals={meals}
                onAddReminder={handleAddReminder}
                onToggleReminder={handleToggleReminder}
                onDeleteReminder={handleDeleteReminder}
                onSaveWorkout={handleSaveWorkout}
                onDeleteWorkout={handleDeleteWorkout}
                onAddMeal={handleAddMeal}
                onDeleteMeal={handleDeleteMeal}
                toast={showToastNotification}
                marks={marks}
                checkinStart={checkinStart}
                today={todayStr}
                onSetDay={handleSetDay}
                loading={!dataLoaded}
              />
            )}

            {activeView === "treino" && (
              <WorkoutView 
                workouts={workouts}
                onSaveWorkout={handleSaveWorkout}
                onDeleteWorkout={handleDeleteWorkout}
                toast={showToastNotification}
              />
            )}

            {activeView === "nutricao" && (
              <NutritionView 
                meals={meals}
                onAddMeal={handleAddMeal}
                onDeleteMeal={handleDeleteMeal}
                toast={showToastNotification}
              />
            )}

            {activeView === "progresso" && (
              <ProgressView 
                weightLogs={weightLogs}
                onAddWeightLog={handleAddWeightLog}
                onUpdateWeightLog={handleUpdateWeightLog}
                onDeleteWeightLog={handleDeleteWeightLog}
                toast={showToastNotification}
                targetWeight={targetWeight}
                onUpdateTargetWeight={handleUpdateTargetWeight}
              />
            )}

            {activeView === "perfil" && (
              <ProfileView 
                profileName={profileName}
                profileEmail={profileEmail}
                profileBirthDate={profileBirthDate}
                profileHeight={profileHeight}
                currentWeight={weightLogs.length > 0 ? [...weightLogs].sort((a,b) => a.date.localeCompare(b.date))[weightLogs.length - 1].weight : 0}
                onUpdateProfile={handleUpdateProfile}
                onLogout={() => handleLogout()}
                onDeleteAccount={handleDeleteAccount}
                toast={showToastNotification}
                emailOptIn={emailOptIn}
                onToggleEmails={handleToggleEmails}
                termsAcceptedAt={termsAcceptedAt}
                onOpenPolicy={() => setShowPolicy(true)}
                onPasswordChanged={handlePasswordChanged}
              />
            )}
          </div>

        </main>
      </div>
      )}

      {/* ONBOARDING TRAJECTORY MODAL */}
      {showOnboardingModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade">
          <div className="max-w-md w-full glass p-6 md:p-8 border-2 border-[#00FF41]/40 rounded-none shadow-[0_0_60px_rgba(0,255,65,0.2)] space-y-6 animate-scaleUp">
            <div className="border-b border-line pb-4">
              <div className="font-mono text-[10px] text-[#00FF41] tracking-widest uppercase font-bold flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#00FF41]" /> BOAS-VINDAS AO PULSO
              </div>
              <h2 className="text-2xl md:text-3xl font-sans font-black uppercase italic tracking-tighter text-white mt-1">
                Sua Trajetória
              </h2>
              <p className="text-xs text-muted uppercase font-mono mt-1">
                Sua conta foi criada! Defina agora seu peso inicial e sua meta de peso principal.
              </p>
            </div>

            <form onSubmit={handleCompleteOnboarding} className="space-y-4 font-mono">
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-[#00FF41] uppercase font-bold block">
                  1. Seu Peso Atual / Inicial (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Ex: 80.0"
                  value={onboardingInitialWeight}
                  onChange={(e) => setOnboardingInitialWeight(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-3.5 py-3 text-sm text-white outline-none focus:border-[#00FF41]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-[#00FF41] uppercase font-bold block">
                  2. Sua Meta de Peso Principal (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Ex: 72.0"
                  value={onboardingTargetWeight}
                  onChange={(e) => setOnboardingTargetWeight(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-3.5 py-3 text-sm text-white outline-none focus:border-[#00FF41]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-muted uppercase block">
                  3. Sua Altura (cm)
                </label>
                <input
                  type="number"
                  placeholder="Ex: 175"
                  value={onboardingHeight}
                  onChange={(e) => setOnboardingHeight(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-3.5 py-3 text-sm text-white outline-none focus:border-[#00FF41]"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full bg-[#00FF41] hover:bg-white text-black font-black uppercase italic py-4 rounded-none text-xs tracking-wider flex items-center justify-center gap-2 transition cursor-pointer mt-4"
              >
                SALVAR TRAJETÓRIA E INICIAR <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {showNotifications && (
        <NotificationsPanel
          items={notifications}
          onClose={() => setShowNotifications(false)}
          onOpen={handleOpenNotification}
          onReadAll={handleReadAll}
          onClear={handleClearNotifications}
        />
      )}
      {isLoggedIn && !termsOk && (
        <TermsModal name={profileName} onAccept={handleAcceptTerms} onLogout={() => handleLogout()} onOpenPolicy={() => setShowPolicy(true)} />
      )}
      {!privacyOk && (
        <PrivacyBanner
          onOk={() => {
            localStorage.setItem("pulso_privacy_ok", "1");
            setPrivacyOk(true);
          }}
          onOpenPolicy={() => setShowPolicy(true)}
        />
      )}
      {showPolicy && <PolicyModal onClose={() => setShowPolicy(false)} />}

      {/* TOAST SYSTEM */}
      <div 
        className={`fixed z-50 right-6 bottom-6 flex items-center gap-3 max-w-sm p-4 border border-lime/30 rounded-2xl text-white bg-[#0c231b]/95 shadow-[0_30px_90px_rgba(0,0,0,0.42)] backdrop-blur-md text-xs transition-all duration-300
          ${showToast ? "translate-y-0 opacity-100" : "translate-y-24 opacity-0 pointer-events-none"}
        `}
      >
        <span className="w-5 h-5 rounded-full bg-lime text-black font-extrabold flex items-center justify-center text-[10px] flex-none">✓</span>
        <span className="leading-relaxed">{toastText}</span>
      </div>

    </div>
  );
}
