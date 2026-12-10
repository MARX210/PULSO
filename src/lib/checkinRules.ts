// Regras do check-in diário — usadas no app e no servidor (e-mails e medalhas).
// t = treinou · f = folga · x = faltou

export type DayMark = "t" | "f" | "x";
export type DayStatus = "done" | "rest" | "skip" | "open" | "pend" | "miss" | "future" | "before";

export const PENDING_DAYS = 2; // dias para marcar depois; passou disso, conta como falta

function toDate(k: string): Date {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function shiftDay(k: string, days: number): string {
  const d = toDate(k);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
}
/** Segunda-feira da semana de k */
export function weekStart(k: string): string {
  const dow = (toDate(k).getUTCDay() + 6) % 7;
  return shiftDay(k, -dow);
}

export function dayStatus(k: string, today: string, marks: Record<string, DayMark>, start: string | null): DayStatus {
  if (k > today) return "future";
  if (start && k < start) return "before";
  const v = marks[k];
  if (v === "t") return "done";
  if (v === "f") return "rest";
  if (v === "x") return "skip";
  const ago = daysBetween(k, today);
  if (ago === 0) return "open";
  if (ago <= PENDING_DAYS) return "pend";
  return "miss";
}

export function canMark(k: string, today: string, start: string | null): boolean {
  const ago = daysBetween(k, today);
  return ago >= 0 && ago <= PENDING_DAYS && !(start && k < start);
}

/** Sequência atual: treino e folga somam; dia em aberto/pendente não quebra; falta quebra. */
export function currentStreak(today: string, marks: Record<string, DayMark>, start: string | null): number {
  let n = 0;
  for (let i = 0; i < 2000; i++) {
    const s = dayStatus(shiftDay(today, -i), today, marks, start);
    if (s === "done" || s === "rest") n++;
    else if (s === "open" || s === "pend") continue;
    else break;
  }
  return n;
}

export function bestStreak(today: string, marks: Record<string, DayMark>, start: string | null): number {
  const keys = Object.keys(marks).sort();
  const first = [start, keys[0]].filter(Boolean).sort()[0] as string | undefined;
  if (!first) return 0;
  let best = 0, run = 0;
  for (let k = first; k <= today; k = shiftDay(k, 1)) {
    const s = dayStatus(k, today, marks, start);
    if (s === "done" || s === "rest") { run++; best = Math.max(best, run); }
    else if (s === "open" || s === "pend" || s === "before") continue;
    else run = 0;
  }
  return best;
}

function weekHasTraining(ws: string, marks: Record<string, DayMark>): boolean {
  for (let i = 0; i < 7; i++) if (marks[shiftDay(ws, i)] === "t") return true;
  return false;
}

/** Semanas ativas seguidas (semana com pelo menos 1 treino). A semana atual ainda não conta contra. */
export function activeWeeksStreak(today: string, marks: Record<string, DayMark>): number {
  let n = 0;
  let ws = weekStart(today);
  for (let i = 0; i < 260; i++) {
    if (weekHasTraining(ws, marks)) n++;
    else if (i > 0) break;
    ws = shiftDay(ws, -7);
  }
  return n;
}

export function totalActiveWeeks(marks: Record<string, DayMark>): number {
  const weeks = new Set<string>();
  for (const [k, v] of Object.entries(marks)) if (v === "t") weeks.add(weekStart(k));
  return weeks.size;
}

export function totalTrainings(marks: Record<string, DayMark>): number {
  return Object.values(marks).filter((v) => v === "t").length;
}

/** Algum mês inteiro (já terminado) sem falta e com todos os dias marcados */
function hasPerfectMonth(today: string, marks: Record<string, DayMark>, start: string | null): boolean {
  const firstMark = Object.keys(marks).sort()[0];
  if (!firstMark) return false;
  let y = Number(firstMark.slice(0, 4)), m = Number(firstMark.slice(5, 7));
  for (let guard = 0; guard < 120; guard++) {
    const monthStart = `${y}-${String(m).padStart(2, "0")}-01`;
    const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const monthEnd = shiftDay(next, -1);
    if (monthEnd >= today) return false;
    if (!start || monthStart >= start) {
      let ok = true;
      for (let k = monthStart; k <= monthEnd; k = shiftDay(k, 1)) {
        const v = marks[k];
        if (v !== "t" && v !== "f") { ok = false; break; }
      }
      if (ok) return true;
    }
    if (m === 12) { y++; m = 1; } else m++;
  }
  return false;
}

export interface Medal {
  id: string;
  name: string;
  label: string;
  color: string;
  unlocked: boolean;
}

export function computeStats(today: string, marks: Record<string, DayMark>, start: string | null, legacyBest = 0) {
  const streak = currentStreak(today, marks, start);
  const best = Math.max(bestStreak(today, marks, start), streak, legacyBest);
  const total = totalTrainings(marks);
  const weeksRow = activeWeeksStreak(today, marks);
  const weeksTotal = totalActiveWeeks(marks);
  const medals: Medal[] = [
    { id: "first", name: "Primeiro treino", label: "1", color: "#00FF41", unlocked: total >= 1 },
    { id: "d7", name: "7 dias seguidos", label: "7", color: "#FFC83D", unlocked: best >= 7 },
    { id: "c50", name: "50 check-ins", label: "50", color: "#FF7F27", unlocked: total >= 50 },
    { id: "c100", name: "100 check-ins", label: "100", color: "#FF3E3E", unlocked: total >= 100 },
    { id: "d30", name: "30 dias seguidos", label: "30", color: "#B57BFF", unlocked: best >= 30 },
    { id: "w4", name: "4 semanas ativas", label: "4S", color: "#5AB0FF", unlocked: weeksRow >= 4 || weeksTotal >= 4 },
    { id: "month", name: "Mês sem faltar", label: "M", color: "#00FF41", unlocked: hasPerfectMonth(today, marks, start) }
  ];
  return { streak, best, total, weeksRow, weeksTotal, medals };
}

/** Data local no fuso de São Paulo (usada no servidor para e-mails) */
export function saoPauloToday(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}
