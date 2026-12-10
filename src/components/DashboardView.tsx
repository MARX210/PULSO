import React, { useState } from "react";
import { Reminder, Workout, Meal, WeightLog } from "../types";
import { Bell, Check, Dumbbell, Apple, ArrowRight, Award, Flame } from "lucide-react";

interface DashboardViewProps {
  reminders: Reminder[];
  workouts: Workout[];
  meals: Meal[];
  weightLogs: WeightLog[];
  onToggleReminder: (id: number, completed: boolean) => Promise<void>;
  onCheckinToday: () => void;
  checkedInToday: boolean;
  onNavigate: (view: string) => void;
  streakCount: number;
  targetWeight: number;
  onUpdateTargetWeight: (weight: number) => void;
}

export default function DashboardView({
  reminders,
  workouts,
  meals,
  weightLogs,
  onToggleReminder,
  onCheckinToday,
  checkedInToday,
  onNavigate,
  streakCount,
  targetWeight,
  onUpdateTargetWeight
}: DashboardViewProps) {
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState(targetWeight.toString());

  // Get today's date in YYYY-MM-DD
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;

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

  // Get current week days (Monday to Sunday) based on today's date
  const getCurrentWeekDays = () => {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0 is Sunday, 1 is Monday
    const distanceToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(today);
    monday.setDate(today.getDate() + distanceToMonday);

    const labels = ["S", "T", "Q", "Q", "S", "S", "D"];
    const days = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayNum = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dayNum}`;
      days.push({
        label: labels[i],
        date: dateStr,
        dayNum: d.getDate()
      });
    }
    return days;
  };

  const currentWeekDays = getCurrentWeekDays();
  const weekDates = currentWeekDays.map(w => w.date);

  const weekWorkouts = workouts.filter(w => weekDates.includes(w.date));
  const totalMinutes = weekWorkouts.reduce((acc, w) => acc + (w.exercises.length * 10 + 15), 0) + (checkedInToday ? 15 : 0);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const timeString = `${hours}H ${mins.toString().padStart(2, "0")}M`;

  const constancyBars = currentWeekDays.map(day => {
    const dayWorkout = workouts.find(w => w.date === day.date);
    const hasWorkout = !!dayWorkout;
    const isToday = day.date === todayStr;
    const hasCheckin = isToday && checkedInToday;

    let heightPct = 0;
    if (hasWorkout) {
      heightPct = Math.min(100, 30 + (dayWorkout.exercises.length * 15));
    } else if (hasCheckin) {
      heightPct = 25;
    }

    return {
      label: day.label,
      val: `${heightPct}%`,
      active: isToday
    };
  });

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
              {todayWorkout ? todayWorkout.title : "Nenhum treino planejado"}
            </b>
            <span className="text-[11px] text-muted block font-mono mt-0.5">
              {todayWorkout ? "HOJE · " + todayWorkout.exercises.length + " EXERCÍCIOS" : "CLIQUE EM CALENDÁRIO PARA PLANEJAR"}
            </span>
          </div>
        </div>
      </section>

      {/* 3. GRID PANELS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* CHECK-IN CARD */}
        <article className="glass p-6 rounded-none flex flex-col justify-between min-h-[230px] relative overflow-hidden group border-2 border-white/12">
          <div className="absolute w-[155px] h-[155px] border-[20px] border-[#00FF41]/10 border-t-[#00FF41]/40 rounded-full -right-[48px] -bottom-[64px] -rotate-12 transition duration-700 group-hover:rotate-12" />
          
          {(() => {
            const finalSessionsCount = streakCount === 0 
              ? (checkedInToday ? 1 : 0) 
              : (streakCount % 5 === 0 ? 5 : streakCount % 5);
            const rhythmPct = finalSessionsCount * 20;

            return (
              <>
                <div className="flex justify-between items-start border-b border-line pb-3 mb-3">
                  <div>
                    <h2 className="text-white font-black uppercase italic tracking-wider text-xs">RITMO DA SEMANA</h2>
                    <p className="text-muted text-[11px] font-mono mt-1 uppercase">
                      {finalSessionsCount} de 5 sessões concluídas
                    </p>
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-widest text-[#00FF41] font-bold">{new Date().toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "").replace(" de ", " ").toUpperCase()}</span>
                </div>

                <div className="flex items-center gap-4 relative z-10">
                  <div className="relative w-20 h-20 flex-none rounded-full flex items-center justify-center transition duration-300" 
                       style={{ background: `conic-gradient(#00FF41 ${rhythmPct}%, rgba(255,255,255,0.1) 0)` }}>
                    <div className="absolute inset-1.5 bg-[#111111] rounded-full" />
                    <span className="relative text-xl font-sans font-black italic text-white">
                      {rhythmPct}<small className="text-[10px] font-mono">%</small>
                    </span>
                  </div>

                  <div className="flex-1">
                    <b className="text-white text-xs block uppercase font-bold tracking-wide">{checkedInToday ? "Check-in garantido." : "Mantenha o embalo."}</b>
                    <p className="text-muted text-[10px] leading-relaxed mt-1 font-mono uppercase">
                      {checkedInToday ? "Presença marcada — continue construindo seu ritmo." : "Seu treino de hoje está pronto para começar."}
                    </p>
                    <button
                      onClick={onCheckinToday}
                      disabled={checkedInToday}
                      className={`mt-3 w-full py-2.5 px-3 rounded-none text-[10px] font-black tracking-widest uppercase transition duration-200
                        ${checkedInToday 
                          ? "bg-[#00FF41] text-black cursor-not-allowed" 
                          : "bg-[#00FF41]/10 border border-[#00FF41]/30 text-[#00FF41] hover:bg-[#00FF41] hover:text-black"
                        }
                      `}
                    >
                      {checkedInToday ? "CHECK-IN FEITO ✓" : "FAZER CHECK-IN"}
                    </button>
                  </div>
                </div>
              </>
            );
          })()}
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

        {/* CONSTANCY BARS */}
        <article className="glass p-6 rounded-none flex flex-col justify-between min-h-[230px] border-2 border-white/12">
          <div className="flex justify-between items-start border-b border-line pb-3 mb-3">
            <div>
              <h2 className="text-white font-black uppercase italic tracking-wider text-xs">CONSTÂNCIA</h2>
              <p className="text-muted text-[11px] font-mono mt-1 uppercase">Seu ritmo de foco nesta semana.</p>
            </div>
            <span className="font-mono text-[9px] uppercase tracking-widest text-[#00FF41] font-bold">{timeString}</span>
          </div>

          <div className="flex items-end justify-between h-24 gap-1.5">
            {constancyBars.map((bar, idx) => (
              <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <div 
                  className={`w-full rounded-none min-h-[6px] transition-all duration-300
                    ${bar.active 
                      ? "bg-[#00FF41]" 
                      : "bg-white/15"
                    }
                  `} 
                  style={{ height: bar.val }} 
                />
                <span className={`text-[9px] font-mono ${bar.active ? 'text-[#00FF41] font-bold' : 'text-muted'}`}>{bar.label}</span>
              </div>
            ))}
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

        {/* ACHIEVEMENTS */}
        <div className="glass p-6 rounded-none flex flex-col justify-between border-2 border-white/12">
          <div className="border-b border-line pb-3 mb-3">
            <h2 className="text-white font-black uppercase italic tracking-wider text-xs">CONQUISTAS</h2>
            <p className="text-muted text-[11px] font-mono mt-1 uppercase">Recompensas por disciplina e hábitos.</p>
          </div>

          <div className="space-y-3">
            {/* Ritmo de Aço: 7 check-ins seguidos */}
            {(() => {
              const unlocked = streakCount >= 7;
              return (
                <div className={`flex items-center gap-3 ${unlocked ? "" : "opacity-60"}`}>
                  <div className={`w-8 h-8 rounded-none font-black text-sm flex items-center justify-center ${unlocked ? "bg-[#00FF41] text-black" : "bg-white/10 text-muted"}`}>
                    ✦
                  </div>
                  <div className="flex-1">
                    <b className="text-white text-xs block uppercase font-bold">Ritmo de Aço</b>
                    <span className="text-muted text-[10px] block uppercase font-mono">7 check-ins seguidos</span>
                  </div>
                  {unlocked ? (
                    <span className="text-[9px] font-mono text-[#00FF41] bg-[#00FF41]/10 px-1.5 py-0.5 rounded-none border border-[#00FF41]/30 uppercase font-bold">DESBLOQ.</span>
                  ) : (
                    <span className="text-[9px] font-mono text-muted uppercase font-bold">{streakCount}/7</span>
                  )}
                </div>
              );
            })()}

            {/* Primeiro Marco: 10 sessões concluídas */}
            {(() => {
              const totalSessions = workouts.length;
              const unlocked = totalSessions >= 10;
              return (
                <div className={`flex items-center gap-3 ${unlocked ? "" : "opacity-60"}`}>
                  <div className={`w-8 h-8 rounded-none font-black text-sm flex items-center justify-center ${unlocked ? "bg-[#00FF41] text-black" : "bg-white/10 text-muted"}`}>
                    ⌁
                  </div>
                  <div className="flex-1">
                    <b className="text-white text-xs block uppercase font-bold">Primeiro Marco</b>
                    <span className="text-muted text-[10px] block uppercase font-mono">10 sessões concluídas</span>
                  </div>
                  {unlocked ? (
                    <span className="text-[9px] font-mono text-[#00FF41] bg-[#00FF41]/10 px-1.5 py-0.5 rounded-none border border-[#00FF41]/30 uppercase font-bold">DESBLOQ.</span>
                  ) : (
                    <span className="text-[9px] font-mono text-muted uppercase font-bold">{totalSessions}/10</span>
                  )}
                </div>
              );
            })()}

            {/* Inabalável: 30 check-ins seguidos */}
            {(() => {
              const unlocked = streakCount >= 30;
              return (
                <div className={`flex items-center gap-3 ${unlocked ? "" : "opacity-60"}`}>
                  <div className={`w-8 h-8 rounded-none font-black text-sm flex items-center justify-center ${unlocked ? "bg-[#00FF41] text-black" : "bg-white/10 text-muted"}`}>
                    ◈
                  </div>
                  <div className="flex-1">
                    <b className="text-white text-xs block uppercase font-bold">Inabalável</b>
                    <span className="text-muted text-[10px] block uppercase font-mono">30 check-ins seguidos</span>
                  </div>
                  {unlocked ? (
                    <span className="text-[9px] font-mono text-[#00FF41] bg-[#00FF41]/10 px-1.5 py-0.5 rounded-none border border-[#00FF41]/30 uppercase font-bold">DESBLOQ.</span>
                  ) : (
                    <span className="text-[9px] font-mono text-muted uppercase font-bold">{streakCount}/30</span>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

      </div>

    </div>
  );
}
