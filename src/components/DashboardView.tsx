import React, { useState } from "react";
import { Reminder, Workout, Meal, WeightLog } from "../types";
import { Bell, Check, ArrowRight, X } from "lucide-react";
import { DayMark, Medal, dayStatus, shiftDay, weekStart, PENDING_DAYS } from "../lib/checkinRules";

interface DashboardViewProps {
  reminders: Reminder[];
  workouts: Workout[];
  meals: Meal[];
  weightLogs: WeightLog[];
  onToggleReminder: (id: number, completed: boolean) => Promise<void>;
  marks: Record<string, DayMark>;
  checkinStart: string | null;
  today: string;
  stats: { streak: number; best: number; total: number; weeksRow: number; weeksTotal: number; medals: Medal[] };
  onSetDay: (date: string, status: DayMark | null) => void;
  onNavigate: (view: string) => void;
  targetWeight: number;
  onUpdateTargetWeight: (weight: number) => void;
  /** true enquanto os dados do servidor ainda não chegaram */
  loading?: boolean;
}

export default function DashboardView({
  reminders,
  workouts,
  meals,
  weightLogs,
  onToggleReminder,
  marks,
  checkinStart,
  today,
  stats,
  onSetDay,
  onNavigate,
  targetWeight,
  onUpdateTargetWeight,
  loading = false
}: DashboardViewProps) {
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState(targetWeight.toString());
  const [showRetro, setShowRetro] = useState(false);
  const [shareMsg, setShareMsg] = useState("");

  const todayStr = today;
  const todayMark = marks[today] || null;
  const fresh = !Object.keys(marks).length;

  // Semana atual (segunda a domingo) com o status de cada dia
  const ws = weekStart(today);
  const DOW = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
  const weekDays = DOW.map((label, i) => {
    const k = shiftDay(ws, i);
    return { label, k, num: Number(k.slice(8)), st: dayStatus(k, today, marks, checkinStart) };
  });
  const weekCount = {
    t: weekDays.filter((d) => d.st === "done").length,
    f: weekDays.filter((d) => d.st === "rest").length,
    x: weekDays.filter((d) => d.st === "skip" || d.st === "miss").length
  };
  const pendingDays = Array.from({ length: PENDING_DAYS }, (_, i) => shiftDay(today, -(i + 1))).filter(
    (k) => dayStatus(k, today, marks, checkinStart) === "pend"
  );
  const oldestPending = pendingDays[pendingDays.length - 1];
  const recentlyBroke =
    stats.streak === 0 &&
    Array.from({ length: 7 }, (_, i) => dayStatus(shiftDay(today, -i), today, marks, checkinStart)).some((s) => s === "skip" || s === "miss");
  const medalsGot = stats.medals.filter((m) => m.unlocked).length;
  const weekRange = `${Number(ws.slice(8))}–${Number(shiftDay(ws, 6).slice(8))} ${new Date(shiftDay(ws, 6) + "T12:00")
    .toLocaleDateString("pt-BR", { month: "short" })
    .replace(".", "")
    .toUpperCase()}`;
  const year = today.slice(0, 4);

  // Filter uncompleted reminders from today or any past date
  const activeAlerts = reminders.filter(r => !r.completed && r.date <= todayStr);

  // Sum up calories and macros for TODAY
  const todayMeals = meals.filter(m => m.date === todayStr);
  const totalCalories = todayMeals.reduce((acc, m) => acc + m.calories, 0);
  const totalProtein = todayMeals.reduce((acc, m) => acc + m.protein, 0);
  const totalCarbs = todayMeals.reduce((acc, m) => acc + m.carbs, 0);
  const totalFat = todayMeals.reduce((acc, m) => acc + m.fat, 0);

  const calorieLimit = 2400;
  const calPercent = Math.min(100, Math.round((totalCalories / calorieLimit) * 100));

  // Check if there's a workout scheduled for today
  const todayWorkout = workouts.find(w => w.date === todayStr);

  // Get current weight and initial weight for comparison
  const sortedWeights = [...weightLogs].sort((a, b) => a.date.localeCompare(b.date));
  const currentWeight = sortedWeights.length > 0 ? sortedWeights[sortedWeights.length - 1].weight : 0;
  const initialWeight = sortedWeights.length > 0 ? sortedWeights[0].weight : 0;
  const weightChange = currentWeight - initialWeight;

  return (
    <div className="space-y-6 view-animate">
      
      {/* 1. URGENT PENDING ALERTS / REMINDERS BAR */}
      {activeAlerts.length > 0 && (
        <div className="bg-[#FF3E3E] text-black p-6 rounded-none flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-2 border-black">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-black/10 text-black rounded-none mt-0.5">
              <Bell className="w-4 h-4 text-black" />
            </div>
            <div>
              <b className="text-black text-xs font-mono tracking-widest uppercase block">ALERTAS E LEMBRETES ATIVOS</b>
              <p className="text-black/80 text-xs mt-1 font-sans">Você possui lembretes pendentes que exigem a sua atenção:</p>
              <div className="mt-2 space-y-1">
                {activeAlerts.map(alert => (
                  <div key={alert.id} className="text-xs text-black flex items-center gap-2 font-mono">
                    <span className="w-2 h-2 bg-black" />
                    <span><b>[{alert.date.split("-")[2]}/{alert.date.split("-")[1]}]:</b> {alert.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 w-full md:w-auto">
            {activeAlerts.map(alert => (
              <button
                key={alert.id}
                onClick={() => onToggleReminder(alert.id, true)}
                className="bg-black hover:bg-white text-white hover:text-black font-black uppercase italic text-[10px] px-4 py-2.5 rounded-none transition flex items-center gap-1.5 border border-black"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" /> CONCLUIR "{alert.text.toUpperCase()}"
              </button>
            ))}
          </div>
        </div>
      )}

      {/* AVISO DE CHECK-IN — só depois que as marcações reais chegarem do servidor */}
      {loading ? (
        <div className="border-2 border-white/10 p-4 flex gap-3 items-center animate-pulse" aria-busy="true">
          <span className="w-9 h-9 flex-none bg-white/10" />
          <div className="flex-1 space-y-2">
            <div className="h-3 bg-white/10 w-2/3" />
            <div className="h-3 bg-white/10 w-1/2" />
          </div>
          <span className="sr-only">Carregando seus dados…</span>
        </div>
      ) : oldestPending ? (
        <div className="border-2 border-[#FFC83D] bg-[#FFC83D]/5 p-4 flex gap-3 items-start">
          <span className="w-9 h-9 flex-none bg-[#FFC83D] text-black font-black flex items-center justify-center">?</span>
          <div className="flex-1">
            <b className="text-white text-sm uppercase block">
              Você não marcou {oldestPending === shiftDay(today, -1) ? "ontem" : new Date(oldestPending + "T12:00").toLocaleDateString("pt-BR", { weekday: "long" })}
            </b>
            <span className="text-[#cfcfcf] text-[13px] block mt-0.5">
              Treinou, foi folga ou faltou? {stats.streak > 0
                ? `Sem marcar, sua sequência de ${stats.streak} ${stats.streak === 1 ? "dia" : "dias"} zera.`
                : "Marque para manter seu histórico em dia."}
            </span>
            <div className="flex flex-wrap gap-2 mt-3">
              <button onClick={() => onSetDay(oldestPending, "t")} className="flex-1 min-w-[80px] min-h-11 bg-[#00FF41] text-black font-mono font-extrabold text-[11px] uppercase">Treinei</button>
              <button onClick={() => onSetDay(oldestPending, "f")} className="flex-1 min-w-[80px] min-h-11 border border-[#5AB0FF] text-[#5AB0FF] font-mono font-extrabold text-[11px] uppercase">Folga</button>
              <button onClick={() => onSetDay(oldestPending, "x")} className="flex-1 min-w-[80px] min-h-11 border border-[#FF3E3E] text-[#FF3E3E] font-mono font-extrabold text-[11px] uppercase">Faltei</button>
            </div>
          </div>
        </div>
      ) : recentlyBroke ? (
        <div className="border-2 border-[#FF3E3E] bg-[#FF3E3E]/5 p-4 flex gap-3 items-start">
          <span className="w-9 h-9 flex-none bg-[#FF3E3E] text-white font-black flex items-center justify-center">!</span>
          <div>
            <b className="text-white text-sm uppercase block">Sua sequência zerou</b>
            <span className="text-[#cfcfcf] text-[13px] block mt-0.5">Tudo bem — marque o dia de hoje e comece de novo. Seu recorde de {stats.best} {stats.best === 1 ? "dia" : "dias"} continua salvo.</span>
          </div>
        </div>
      ) : fresh ? (
        <div className="border-2 border-[#00FF41]/60 bg-[#00FF41]/5 p-4 flex gap-3 items-start">
          <span className="w-9 h-9 flex-none bg-[#00FF41] text-black font-black flex items-center justify-center">✓</span>
          <div>
            <b className="text-white text-sm uppercase block">Bem-vindo ao PULSO</b>
            <span className="text-[#cfcfcf] text-[13px] block mt-0.5">Todo dia, marque se treinou, se foi folga ou se faltou. Você monta o seu ritmo.</span>
          </div>
        </div>
      ) : null}

      {/* 2. HERO CARD */}
      <section className="hero glass rounded-none overflow-hidden p-8 relative flex flex-col justify-between min-h-[310px] border-2 border-[#00FF41]/20">
        <div className="hero-grid absolute right-[4%] top-[15%] w-[38%] height-[77%] opacity-20 pointer-events-none" />
        <div className="flex items-center gap-2 bg-[#00FF41]/10 border border-[#00FF41]/30 px-3 py-1 text-[#00FF41] font-mono text-[9px] uppercase tracking-widest">
          <span className="w-2 h-2 bg-[#00FF41]" />
          PROTOCOLO DE EVOLUÇÃO ATIVO
        </div>

        <div className="mt-6">
          <h1 className="text-5xl md:text-6xl lg:text-7xl font-sans font-black uppercase italic leading-none tracking-tighter text-white max-w-[800px]">
            Seu corpo não espera. <em className="text-[#00FF41] not-italic">Seu próximo nível também não.</em>
          </h1>
          <p className="text-muted text-xs md:text-sm max-w-[500px] mt-4 leading-relaxed tracking-wide uppercase font-mono">
            Planeje, execute e veja o que muda quando cada treino, refeição e escolha trabalha na mesma direção.
          </p>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mt-8">
          <button 
            onClick={() => onNavigate("treino")}
            className="bg-[#00FF41] hover:bg-white text-black font-black uppercase italic px-6 py-4 rounded-none text-xs flex items-center gap-2 transition duration-200"
          >
            VER TREINO DE HOJE <ArrowRight className="w-4 h-4 stroke-[3]" />
          </button>
          
          <div className="text-left md:text-right">
            <small className="font-mono text-[9px] uppercase tracking-widest text-[#00FF41] font-bold">PRÓXIMA SESSÃO</small>
            <b className="text-white text-md block uppercase font-black italic tracking-wide mt-1">
              {loading ? "Carregando…" : todayWorkout ? todayWorkout.title : "Nenhum treino planejado"}
            </b>
            <span className="text-[11px] text-muted block font-mono mt-0.5">
              {loading ? "\u00a0" : todayWorkout ? "HOJE · " + todayWorkout.exercises.length + (todayWorkout.exercises.length === 1 ? " EXERCÍCIO" : " EXERCÍCIOS") : "CLIQUE EM CALENDÁRIO PARA PLANEJAR"}
            </span>
          </div>
        </div>
      </section>

      {/* 3. GRID PANELS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* HOJE */}
        <article className="glass p-6 rounded-none flex flex-col border-2 border-white/12">
          <div className="flex justify-between items-start border-b border-line pb-3 mb-3">
            <div>
              <h2 className="text-white font-black uppercase italic tracking-wider text-xs">HOJE</h2>
              <p className="text-muted text-[11px] font-mono mt-1 uppercase">{new Date(today + "T12:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
            </div>
            <span className="font-mono text-[10px] uppercase text-[#00FF41] font-bold">{loading ? "—" : `${stats.streak} ${stats.streak === 1 ? "dia" : "dias"} 🔥`}</span>
          </div>
          <b className="text-white text-sm uppercase">
            {todayMark === "t" ? "Treino de hoje feito." : todayMark === "f" ? "Hoje é folga." : todayMark === "x" ? "Hoje ficou de fora." : "Como foi hoje?"}
          </b>
          <p className="text-muted text-[12px] mt-1">
            {todayMark === "t"
              ? "Mais um dia na conta. Bora!"
              : todayMark === "f"
              ? "Descanse. Folga também faz parte."
              : todayMark === "x"
              ? "Acontece. Amanhã é um novo começo."
              : "Marque treino, folga ou falta — você decide o seu ritmo."}
          </p>
          {loading ? (
            <div className="grid grid-cols-2 gap-2 mt-3 animate-pulse" aria-busy="true">
              <div className="col-span-2 min-h-12 bg-white/10" />
              <div className="min-h-12 bg-white/5" />
              <div className="min-h-12 bg-white/5" />
            </div>
          ) : todayMark ? (
            <>
              <div
                className={`mt-3 min-h-12 flex items-center justify-center font-mono font-extrabold text-xs uppercase tracking-wider border ${
                  todayMark === "t" ? "bg-[#00FF41] text-black border-[#00FF41]" : todayMark === "f" ? "border-[#5AB0FF] text-[#5AB0FF]" : "border-[#FF3E3E] text-[#FF3E3E]"
                }`}
              >
                {todayMark === "t" ? "Check-in feito ✓" : todayMark === "f" ? "Folga marcada" : "Falta registrada"}
              </div>
              <button onClick={() => onSetDay(today, null)} className="min-h-10 text-muted font-mono text-[11px] font-bold underline mt-1">
                Desfazer o de hoje
              </button>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button onClick={() => onSetDay(today, "t")} className="col-span-2 min-h-12 bg-[#00FF41] text-black font-mono font-extrabold text-xs uppercase tracking-wider">
                Fazer check-in
              </button>
              <button onClick={() => onSetDay(today, "f")} className="min-h-12 bg-[#5AB0FF]/10 border border-[#5AB0FF]/50 text-[#5AB0FF] font-mono font-extrabold text-xs uppercase">
                Hoje é folga
              </button>
              <button onClick={() => onSetDay(today, "x")} className="min-h-12 bg-[#FF3E3E]/5 border border-[#FF3E3E]/50 text-[#FF3E3E] font-mono font-extrabold text-xs uppercase">
                Faltei
              </button>
            </div>
          )}
        </article>

        {/* SUA SEMANA */}
        <article className="glass p-6 rounded-none flex flex-col border-2 border-white/12">
          <div className="flex justify-between items-start border-b border-line pb-3 mb-3">
            <div>
              <h2 className="text-white font-black uppercase italic tracking-wider text-xs">SUA SEMANA</h2>
              <p className="text-muted text-[11px] font-mono mt-1 uppercase">De segunda a domingo</p>
            </div>
            <span className="font-mono text-[9px] uppercase tracking-widest text-[#00FF41] font-bold">{weekRange}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((d) => {
              if (loading) {
                return (
                  <div key={d.k} className="text-center">
                    <div className="aspect-square border border-line bg-white/5 animate-pulse" />
                    <small className="text-[9px] font-mono text-muted font-bold">{d.label}</small>
                  </div>
                );
              }
              const cls: Record<string, string> = {
                done: "bg-[#00FF41] border-[#00FF41] text-black",
                rest: "bg-[#5AB0FF]/15 border-[#5AB0FF] text-[#5AB0FF]",
                skip: "bg-[#FF3E3E]/15 border-[#FF3E3E] text-[#FF3E3E]",
                miss: "border-[#FF3E3E] text-[#FF3E3E]",
                pend: "border-dashed border-[#FFC83D] text-[#FFC83D]",
                open: "border-white text-white border-2",
                future: "border-line text-white/35",
                before: "border-line text-white/35"
              };
              const sym: Record<string, string> = { done: "✓", rest: "F", skip: "×", miss: "×", pend: "?" };
              return (
                <div key={d.k} className="text-center">
                  <div className={`aspect-square border flex items-center justify-center font-black text-sm ${cls[d.st]}`}>{sym[d.st] || d.num}</div>
                  <small className="text-[9px] font-mono text-muted font-bold">{d.label}</small>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4">
            {[
              ["Treinos", weekCount.t, "#00FF41"],
              ["Folgas", weekCount.f, "#5AB0FF"],
              ["Faltas", weekCount.x, "#FF3E3E"]
            ].map(([l, n, c]) => (
              <div key={l as string} className="border border-line p-2 text-center">
                <b className="block text-2xl font-black italic leading-tight" style={{ color: c as string }}>{loading ? "—" : n}</b>
                <small className="text-[9px] font-mono text-muted uppercase font-bold">{l}</small>
              </div>
            ))}
          </div>
        </article>

        {/* SEQUÊNCIA */}
        <article className="glass p-6 rounded-none flex flex-col border-2 border-white/12">
          <div className="border-b border-line pb-3 mb-3">
            <h2 className="text-white font-black uppercase italic tracking-wider text-xs">SEQUÊNCIA</h2>
            <p className="text-muted text-[11px] font-mono mt-1 uppercase">Folga não zera · falta zera</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="border border-line p-3">
              <small className="text-[9px] font-mono text-muted uppercase font-bold block">Dias seguidos</small>
              <b className="text-3xl font-black italic text-[#00FF41]">{loading ? "—" : String(stats.streak).padStart(2, "0")}</b> <span className="text-xs text-white">{loading ? "" : stats.streak === 1 ? "dia" : "dias"}</span>
            </div>
            <div className="border border-line p-3">
              <small className="text-[9px] font-mono text-muted uppercase font-bold block">Recorde</small>
              <b className="text-3xl font-black italic text-[#00FF41]">{loading ? "—" : String(stats.best).padStart(2, "0")}</b> <span className="text-xs text-white">{loading ? "" : stats.best === 1 ? "dia" : "dias"}</span>
            </div>
          </div>
          <div className="mt-3 p-3 border border-[#00FF41]/30 bg-gradient-to-r from-[#00FF41]/10 to-transparent">
            <b className="text-white text-sm italic uppercase block">
              {loading ? "Carregando…" : stats.weeksRow ? stats.weeksRow === 1 ? "1 semana ativa 🔥" : `${stats.weeksRow} semanas ativas seguidas 🔥` : "Treine esta semana para acender"}
            </b>
            <div className="flex flex-wrap gap-1 mt-2">
              {Array.from({ length: Math.min(stats.weeksRow, 10) }).map((_, i) => (
                <span key={i} className="w-5 h-5 bg-[#00FF41] text-black text-[10px] font-black flex items-center justify-center" style={{ clipPath: "polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)" }}>
                  ✓
                </span>
              ))}
            </div>
          </div>
          <p className="text-muted text-[11px] mt-2">Semana ativa = pelo menos 1 treino de segunda a domingo.</p>
        </article>

        {/* NUTRITION RADAR */}
        <article className="glass p-6 rounded-none flex flex-col justify-between min-h-[230px] border-2 border-white/12">
          <div className="flex justify-between items-start border-b border-line pb-3 mb-3">
            <div>
              <h2 className="text-white font-black uppercase italic tracking-wider text-xs">COMBUSTÍVEL DO DIA</h2>
              <p className="text-muted text-[11px] font-mono mt-1 uppercase">Soma das refeições de hoje.</p>
            </div>
            <button 
              onClick={() => onNavigate("nutricao")}
              className="p-1.5 border border-line rounded-none hover:border-[#00FF41]/40 text-white bg-black/20 hover:text-[#00FF41] transition"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 flex-none rounded-full flex items-center justify-center transition"
                 style={{ background: `conic-gradient(#00FF41 ${calPercent}%, rgba(255,255,255,0.1) 0)` }}>
              <div className="absolute inset-1.5 bg-[#111111] rounded-full" />
              <b className="relative font-mono text-sm text-white">{totalCalories}</b>
              <small className="absolute text-[8px] text-muted translate-y-3.5">kcal</small>
            </div>

            <div className="flex-1">
              <b className="text-white text-xs block font-bold uppercase">{totalCalories} KCAL</b>
              <p className="text-muted text-[10px] font-mono mt-0.5 uppercase">de {calorieLimit} kcal planejadas</p>
              <div className="w-full h-1.5 bg-white/10 rounded-none overflow-hidden mt-2">
                <div className="h-full bg-[#00FF41] transition-all duration-300" style={{ width: `${calPercent}%` }} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-line/50">
            <div className="text-center">
              <span className="text-muted text-[8px] font-mono block uppercase">Proteína</span>
              <b className="text-white text-[11px] font-mono font-bold">{totalProtein}g</b>
            </div>
            <div className="text-center">
              <span className="text-muted text-[8px] font-mono block uppercase">Carbo</span>
              <b className="text-[#00FF41] text-[11px] font-mono font-bold">{totalCarbs}g</b>
            </div>
            <div className="text-center">
              <span className="text-muted text-[8px] font-mono block uppercase">Gordura</span>
              <b className="text-[#ff7f27] text-[11px] font-mono font-bold">{totalFat}g</b>
            </div>
          </div>
        </article>

      </div>

      {/* 4. MEDALS & PROGRESS ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* QUICK PROGRESS WRAP */}
        <div className="lg:col-span-2 glass p-6 rounded-none flex flex-col justify-between border-2 border-white/12">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h2 className="text-white font-black uppercase italic tracking-wider text-xs">TRAJETÓRIA CORPORAL</h2>
              <p className="text-muted text-[11px] font-mono mt-1 uppercase">Variação de peso desde o início.</p>
            </div>
            <button 
              onClick={() => onNavigate("progresso")}
              className="text-xs text-[#00FF41] font-black uppercase italic hover:underline flex items-center gap-1"
            >
              VER GRÁFICOS <ArrowRight className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>

          <div className="flex items-center gap-6 py-3">
            <div className="text-left">
              <span className="text-muted text-[10px] uppercase font-mono tracking-wider block">Peso Atual</span>
              <b className="text-white text-3xl font-black italic">{currentWeight > 0 ? `${currentWeight} kg` : "--"}</b>
            </div>
            <div className="w-px h-10 bg-line" />
            <div className="text-left">
              <span className="text-muted text-[10px] uppercase font-mono tracking-wider block">Variação Total</span>
              <b className={`text-2xl font-black italic ${weightChange <= 0 ? 'text-[#00FF41]' : 'text-red'}`}>
                {weightChange <= 0 ? "" : "+"}{weightChange.toFixed(1)} kg
              </b>
            </div>
          </div>

          {(() => {
            // Determine dynamically if they are trying to lose or gain weight
            // If the current weight is more than 5 kg on the opposite side of the target compared to initial weight,
            // we assume a new goal direction (e.g. they dropped past 80 to 60, and now want to gain back to 80).
            const isLoss = (() => {
              if (sortedWeights.length === 0) return true;
              const gap = Math.abs(currentWeight - targetWeight);
              if (gap > 5) {
                return currentWeight > targetWeight;
              }
              return initialWeight > targetWeight;
            })();

            const startWeight = isLoss 
              ? Math.max(...sortedWeights.map(l => l.weight), initialWeight) 
              : Math.min(...sortedWeights.map(l => l.weight), initialWeight);

            const hasReachedGoal = sortedWeights.length > 0 && (isLoss ? currentWeight <= targetWeight : currentWeight >= targetWeight);
            const totalToChange = Math.abs(startWeight - targetWeight);
            const changeMade = isLoss ? (startWeight - currentWeight) : (currentWeight - startWeight);
            const pctWay = sortedWeights.length > 0 && totalToChange > 0 ? Math.min(100, Math.max(0, Math.round((changeMade / totalToChange) * 100))) : 0;

            let statusText = "";
            if (sortedWeights.length === 0) {
              statusText = `Registre seu peso para começar a acompanhar seu progresso em direção aos ${targetWeight} kg.`;
            } else if (hasReachedGoal) {
              if (currentWeight === targetWeight) {
                statusText = `Meta atingida exatamente! Parabéns por alcançar seu objetivo de ${targetWeight} kg! 🎉`;
              } else {
                statusText = `Meta ultrapassada! Seu objetivo era ${targetWeight} kg e você está com ${currentWeight} kg. Excelente trabalho! 🔥`;
              }
            } else {
              const kgLeft = Math.abs(currentWeight - targetWeight).toFixed(1);
              statusText = `Você está a ${kgLeft} kg de atingir seu objetivo de ${targetWeight} kg. Mantenha o ritmo!`;
            }

            return (
              <div className="space-y-3">
                <div className="w-full h-1.5 bg-white/10 rounded-none overflow-hidden mt-1">
                  <div className="h-full bg-[#00FF41] transition-all duration-300" style={{ width: `${pctWay}%` }} />
                </div>
                
                <div className="flex justify-between text-[9px] text-[#00FF41] font-mono uppercase font-bold">
                  <span>{pctWay}% do caminho para {targetWeight} kg</span>
                  <span>{sortedWeights.length === 0 ? "Sem registros" : hasReachedGoal ? "Meta Atingida! 🎉" : "Em progresso"}</span>
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-t border-line/30 pt-3 mt-2">
                  <div className="flex-1">
                    {isEditingGoal ? (
                      <form onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = parseFloat(goalInput);
                        if (!isNaN(parsed) && parsed > 0) {
                          onUpdateTargetWeight(parsed);
                          setIsEditingGoal(false);
                        }
                      }} className="flex items-center gap-2 font-mono">
                        <span className="text-muted text-[10px] uppercase">Nova Meta (kg):</span>
                        <input 
                          type="number" 
                          step="0.1" 
                          value={goalInput} 
                          onChange={(e) => setGoalInput(e.target.value)}
                          className="bg-black border border-line text-xs text-white px-2 py-1 w-20 outline-none focus:border-[#00FF41]"
                          required
                        />
                        <button type="submit" className="bg-[#00FF41] hover:bg-white text-black font-bold uppercase text-[9px] px-2.5 py-1 transition">
                          SALVAR
                        </button>
                        <button type="button" onClick={() => setIsEditingGoal(false)} className="bg-white/5 hover:bg-white/10 text-white font-bold uppercase text-[9px] px-2 py-1 transition border border-line">
                          CANCELAR
                        </button>
                      </form>
                    ) : (
                      <p className="text-muted text-[11px] font-mono uppercase leading-relaxed">
                        {statusText}
                      </p>
                    )}
                  </div>
                  {!isEditingGoal && (
                    <button 
                      onClick={() => {
                        setGoalInput(targetWeight.toString());
                        setIsEditingGoal(true);
                      }}
                      className="text-[9px] font-mono text-[#00FF41] bg-[#00FF41]/10 px-2.5 py-1 border border-[#00FF41]/20 hover:bg-[#00FF41] hover:text-black transition uppercase font-bold self-end"
                    >
                      Alterar Meta
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* CONQUISTAS */}
        <div className="glass p-6 rounded-none flex flex-col border-2 border-white/12 lg:col-span-3">
          <div className="flex justify-between items-start border-b border-line pb-3 mb-3">
            <div>
              <h2 className="text-white font-black uppercase italic tracking-wider text-xs">CONQUISTAS</h2>
              <p className="text-muted text-[11px] font-mono mt-1 uppercase">Tudo fica salvo e vai somando</p>
            </div>
            <span className="font-mono text-[10px] uppercase text-[#00FF41] font-bold">{loading ? "—" : `${medalsGot}/${stats.medals.length} medalhas`}</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-4">
            {[
              ["Check-ins", stats.total, "#fff"],
              ["Maior sequência", stats.best, "#00FF41"],
              ["Semanas ativas", stats.weeksTotal, "#fff"]
            ].map(([l, n, c]) => (
              <div key={l as string} className="border border-line p-2 text-center">
                <b className="block text-2xl font-black italic" style={{ color: c as string }}>{loading ? "—" : n}</b>
                <small className="text-[9px] font-mono text-muted uppercase font-bold">{l}</small>
              </div>
            ))}
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory">
            {stats.medals.map((m) => (
              <div key={m.id} className="flex-none w-[90px] text-center snap-start">
                <svg viewBox="0 0 72 80" className={`w-[70px] h-[78px] mx-auto mb-1 ${loading ? "opacity-10 animate-pulse" : m.unlocked ? "" : "grayscale opacity-25"}`} aria-hidden="true">
                  <defs>
                    <linearGradient id={`mg-${m.id}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={m.color} />
                      <stop offset="1" stopColor="#111" />
                    </linearGradient>
                  </defs>
                  <polygon points="36,2 70,21 70,59 36,78 2,59 2,21" fill={`url(#mg-${m.id})`} stroke={m.color} strokeWidth="2" />
                  <polygon points="36,12 61,26 61,54 36,68 11,54 11,26" fill="#0A0A0A" opacity=".55" />
                  <text x="36" y="47" textAnchor="middle" fontFamily="Space Grotesk" fontWeight="800" fontStyle="italic" fontSize={m.label.length > 2 ? 17 : 22} fill="#fff">
                    {m.label}
                  </text>
                </svg>
                <span className={`block text-[11px] leading-tight ${m.unlocked ? "text-white" : "text-muted"}`}>{m.name}</span>
                <small className="text-[9px] font-mono text-muted">{loading ? "\u00a0" : m.unlocked ? "CONQUISTADA" : "BLOQUEADA"}</small>
              </div>
            ))}
          </div>
          <button onClick={() => { setShareMsg(""); setShowRetro(true); }} className="mt-3 min-h-12 bg-[#00FF41] text-black font-mono font-extrabold text-xs uppercase tracking-wider">
            Ver minha retrospectiva {year}
          </button>
        </div>

        {showRetro && (
          <div className="fixed inset-0 z-[60] bg-black/80 flex items-end sm:items-center justify-center" onClick={() => setShowRetro(false)}>
            <div className="w-full sm:max-w-md bg-[#111] border border-line p-5 animate-fade" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Retrospectiva">
              <div className="flex justify-between items-center">
                <span className="font-mono text-[10px] uppercase text-[#00FF41] font-bold">PULSO · {year}</span>
                <button onClick={() => setShowRetro(false)} className="w-11 h-11 flex items-center justify-center text-white" aria-label="Fechar"><X className="w-5 h-5" /></button>
              </div>
              <p className="text-3xl font-black italic uppercase leading-none text-white">Sua retrospectiva {year}</p>
              <div className="grid grid-cols-2 gap-2 mt-4">
                {[
                  ["Check-ins", stats.total],
                  ["Medalhas", medalsGot],
                  ["Maior sequência", stats.best],
                  ["Semanas ativas", stats.weeksTotal]
                ].map(([l, n], i) => (
                  <div key={l as string} className={`p-3 min-h-[104px] flex flex-col justify-between border-2 ${i === 1 ? "bg-[#00FF41] border-[#00FF41] text-black" : "border-white/12 text-white"}`}>
                    <small className="font-mono text-[10px] uppercase font-bold">{l}</small>
                    <b className="text-4xl font-black italic leading-none">{n}</b>
                  </div>
                ))}
              </div>
              <button
                onClick={async () => {
                  const txt = `Minha retrospectiva PULSO ${year}: ${stats.total} check-ins e maior sequência de ${stats.best} dias! 💪`;
                  try {
                    if (navigator.share) await navigator.share({ text: txt });
                    else {
                      await navigator.clipboard.writeText(txt);
                      setShareMsg("Texto copiado — cole no seu story.");
                    }
                  } catch {
                    setShareMsg(txt);
                  }
                }}
                className="w-full mt-4 min-h-12 bg-[#00FF41] text-black font-mono font-extrabold text-xs uppercase tracking-wider"
              >
                Compartilhar
              </button>
              {shareMsg && <p className="text-muted text-xs text-center mt-2">{shareMsg}</p>}
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
