import React, { useState } from "react";
import { DayMark, dayStatus, canMark } from "../lib/checkinRules";
import { 
  Reminder, 
  Workout, 
  Meal, 
  WorkoutExercise, 
  EXERCISE_DATABASE, 
  ExerciseDefinition 
} from "../types";
import { 
  Calendar as CalendarIcon, 
  Plus, 
  Check, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  Bell, 
  Dumbbell, 
  Apple, 
  Clock,
  X
} from "lucide-react";

interface CalendarSectionProps {
  reminders: Reminder[];
  workouts: Workout[];
  meals: Meal[];
  onAddReminder: (date: string, text: string) => Promise<void>;
  onToggleReminder: (id: number, completed: boolean) => Promise<void>;
  onDeleteReminder: (id: number) => Promise<void>;
  onSaveWorkout: (date: string, title: string, notes: string, exercises: WorkoutExercise[]) => Promise<void>;
  onDeleteWorkout: (id: number) => Promise<void>;
  onAddMeal: (
    date: string, 
    type: string, 
    description: string, 
    amount: string, 
    calories: number, 
    protein: number, 
    carbs: number, 
    fat: number
  ) => Promise<void>;
  onDeleteMeal: (id: number) => Promise<void>;
  toast: (text: string) => void;
  marks: Record<string, DayMark>;
  checkinStart: string | null;
  today: string;
  onSetDay: (date: string, status: DayMark | null) => void;
  /** true enquanto os dados do servidor ainda não chegaram */
  loading?: boolean;
}

export default function CalendarSection({
  reminders,
  workouts,
  meals,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onSaveWorkout,
  onDeleteWorkout,
  onAddMeal,
  onDeleteMeal,
  toast,
  marks,
  checkinStart,
  today,
  onSetDay,
  loading = false
}: CalendarSectionProps) {
  const now = new Date();
  const currYear = now.getFullYear();
  const monthStr = String(now.getMonth() + 1).padStart(2, '0');
  const dayStr = String(now.getDate()).padStart(2, '0');
  const todayDateStr = `${currYear}-${monthStr}-${dayStr}`;

  // Current calendar navigation date
  const [currentDate, setCurrentDate] = useState<Date>(now);
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(todayDateStr);
  
  // Modal states
  const [isDayModalOpen, setIsDayModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"reminders" | "workout" | "meals">("reminders");

  // Local input states for reminders
  const [newReminderText, setNewReminderText] = useState("");

  // Local input states for workouts
  const [workoutTitle, setWorkoutTitle] = useState("");
  const [workoutNotes, setWorkoutNotes] = useState("");
  const [workoutExercises, setWorkoutExercises] = useState<WorkoutExercise[]>([]);
  const [selectedExerciseDef, setSelectedExerciseDef] = useState<string>("");
  const [customExerciseName, setCustomExerciseName] = useState("");
  const [useCustomExercise, setUseCustomExercise] = useState(false);
  const [exSets, setExSets] = useState(3);
  const [exReps, setExReps] = useState("10");
  const [exWeight, setExWeight] = useState(20);

  // Local input states for meals
  const [mealType, setMealType] = useState("Café da manhã");
  const [mealDesc, setMealDesc] = useState("");
  const [mealAmount, setMealAmount] = useState("");
  const [mealCal, setMealCal] = useState<number | "">("");
  const [mealProt, setMealProt] = useState<number | "">("");
  const [mealCarbs, setMealCarbs] = useState<number | "">("");
  const [mealFat, setMealFat] = useState<number | "">("");

  // Helper date conversions
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year: number, month: number) => {
    return new Date(year, month, 1).getDay(); // 0 is Sunday
  };

  const monthNames = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const formatSelectedDateTitle = (dateStr: string) => {
    const [year, month, day] = dateStr.split("-");
    const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    return `${d.getDate()} de ${monthNames[d.getMonth()]} de ${d.getFullYear()}`;
  };

  const handleDayClick = (dayNum: number) => {
    const monthStr = String(currentDate.getMonth() + 1).padStart(2, "0");
    const dayStr = String(dayNum).padStart(2, "0");
    const dateStr = `${currentDate.getFullYear()}-${monthStr}-${dayStr}`;
    
    setSelectedDateStr(dateStr);
    
    // Load existing workout if any to prefill workout form
    const existingWorkout = workouts.find(w => w.date === dateStr);
    if (existingWorkout) {
      setWorkoutTitle(existingWorkout.title);
      setWorkoutNotes(existingWorkout.notes || "");
      setWorkoutExercises(existingWorkout.exercises);
    } else {
      setWorkoutTitle("Treino de " + monthNames[currentDate.getMonth()]);
      setWorkoutNotes("");
      setWorkoutExercises([]);
    }

    // Reset meal inputs
    setMealDesc("");
    setMealAmount("");
    setMealCal("");
    setMealProt("");
    setMealCarbs("");
    setMealFat("");

    setIsDayModalOpen(true);
  };

  // Build grid
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDayIndex = getFirstDayOfMonth(year, month);
  const weekdayOffset = (firstDayIndex + 6) % 7; // Align to Monday start (0=Mon, 6=Sun)

  const calendarCells = [];
  // Empty space for previous month offset
  for (let i = 0; i < weekdayOffset; i++) {
    calendarCells.push({ day: null, key: `empty-${i}` });
  }
  // Days of month
  for (let day = 1; day <= daysInMonth; day++) {
    const monthStr = String(month + 1).padStart(2, "0");
    const dayStr = String(day).padStart(2, "0");
    const cellDateStr = `${year}-${monthStr}-${dayStr}`;
    
    const dayReminders = reminders.filter(r => r.date === cellDateStr);
    const dayWorkout = workouts.find(w => w.date === cellDateStr);
    const dayMeals = meals.filter(m => m.date === cellDateStr);
    
    calendarCells.push({
      day,
      key: `day-${day}`,
      dateStr: cellDateStr,
      reminders: dayReminders,
      workout: dayWorkout,
      meals: dayMeals
    });
  }

  // Reminders triggers
  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDateStr || !newReminderText.trim()) return;
    try {
      await onAddReminder(selectedDateStr, newReminderText.trim());
      setNewReminderText("");
    } catch (err) {
      console.error(err);
    }
  };

  // Workout add exercise
  const handleAddExerciseToWorkout = () => {
    let name = "";
    if (useCustomExercise) {
      if (!customExerciseName.trim()) {
        toast("Digite o nome do exercício customizado.");
        return;
      }
      name = customExerciseName.trim();
    } else {
      if (!selectedExerciseDef) {
        toast("Selecione um exercício da lista.");
        return;
      }
      name = selectedExerciseDef;
    }

    const newEx: WorkoutExercise = {
      exercise_name: name,
      sets: exSets,
      reps: String(exReps),
      weight: exWeight
    };

    setWorkoutExercises([...workoutExercises, newEx]);
    setCustomExerciseName("");
    setSelectedExerciseDef("");
    toast(`${name} adicionado ao treino.`);
  };

  const handleRemoveExerciseFromWorkout = (index: number) => {
    const updated = [...workoutExercises];
    updated.splice(index, 1);
    setWorkoutExercises(updated);
  };

  const handleSaveWorkoutForm = async () => {
    if (!selectedDateStr) return;
    if (!workoutTitle.trim()) {
      toast("Insira um título para o treino.");
      return;
    }
    try {
      await onSaveWorkout(selectedDateStr, workoutTitle.trim(), workoutNotes, workoutExercises);
      toast("Treino salvo com sucesso!");
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteWorkoutForm = async () => {
    const existing = workouts.find(w => w.date === selectedDateStr);
    if (!existing) return;
    if (confirm("Tem certeza que deseja remover o treino deste dia?")) {
      try {
        await onDeleteWorkout(existing.id);
        setWorkoutTitle("");
        setWorkoutNotes("");
        setWorkoutExercises([]);
        toast("Treino removido.");
      } catch (err) {
        console.error(err);
      }
    }
  };

  // Add meal trigger
  const handleAddMealForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDateStr || !mealDesc.trim() || !mealAmount.trim()) {
      toast("Preencha a descrição e a quantidade.");
      return;
    }

    try {
      await onAddMeal(
        selectedDateStr,
        mealType,
        mealDesc.trim(),
        mealAmount.trim(),
        Number(mealCal) || 0,
        Number(mealProt) || 0,
        Number(mealCarbs) || 0,
        Number(mealFat) || 0
      );
      setMealDesc("");
      setMealAmount("");
      setMealCal("");
      setMealProt("");
      setMealCarbs("");
      setMealFat("");
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="view-animate">
      <div className="mb-8">
        <div className="font-mono text-[10px] text-[#00FF41] tracking-widest uppercase font-bold">AGENDA E PLANEJAMENTO DE MARCOS</div>
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-sans font-black uppercase italic tracking-tighter text-white mt-1">Seu Calendário Solo</h1>
        <p className="text-muted text-xs uppercase font-mono mt-2">Visualize, agende treinos e defina lembretes e alertas para qualquer dia.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* LARGE CALENDAR CARD */}
        <div className="xl:col-span-2 glass p-6 rounded-none border-2 border-white/12 flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#00FF41]/10 border border-[#00FF41]/30 rounded-none text-[#00FF41]">
                <CalendarIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black uppercase italic tracking-wider text-white">{monthNames[month]} {year}</h2>
                <p className="text-xs font-mono uppercase text-muted">Selecione um dia para planejar</p>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <button 
                onClick={handlePrevMonth}
                className="p-2 border border-line rounded-none hover:border-[#00FF41]/40 text-white bg-black/20 hover:text-[#00FF41] transition"
                aria-label="Mês Anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button 
                onClick={handleNextMonth}
                className="p-2 border border-line rounded-none hover:border-[#00FF41]/40 text-white bg-black/20 hover:text-[#00FF41] transition"
                aria-label="Próximo Mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-mono mb-2">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d, i) => (
              <span key={i} className="text-muted font-bold uppercase tracking-widest py-1">{d}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2 flex-1 min-h-[350px]">
            {calendarCells.map((cell) => {
              if (cell.day === null) {
                return <div key={cell.key} className="bg-black/5 rounded-none border border-transparent" />;
              }

              const isToday = cell.dateStr === todayDateStr;
              const isSelected = cell.dateStr === selectedDateStr;
              const st = loading ? "loading" : dayStatus(cell.dateStr, today, marks, checkinStart);
              const stCls: Record<string, string> = {
                done: "bg-[#00FF41]/12 border-[#00FF41]/50",
                rest: "bg-[#5AB0FF]/10 border-[#5AB0FF]/50",
                skip: "bg-[#FF3E3E]/10 border-[#FF3E3E]/45",
                miss: "bg-[#FF3E3E]/5 border-[#FF3E3E]/35",
                pend: "border-dashed border-[#FFC83D]/70"
              };

              return (
                <button
                  key={cell.key}
                  onClick={() => handleDayClick(cell.day!)}
                  className={`relative min-h-[64px] flex flex-col justify-between p-2 rounded-none border text-left transition group
                    ${isToday ? 'bg-[#00FF41]/5 border-[#00FF41] text-white font-black' : stCls[st] ? stCls[st] + ' text-white' : 'bg-black/20 border-line hover:border-[#00FF41]/30 text-white'}
                    ${isSelected ? '!border-[#00FF41] border-2' : ''}
                  `}
                >
                  <span className={`text-xs font-mono rounded-none w-5 h-5 flex items-center justify-center
                    ${isToday ? 'bg-[#00FF41] text-black font-black' : 'group-hover:text-[#00FF41]'}
                  `}>
                    {cell.day}
                  </span>

                  {/* Indicators */}
                  <div className="flex flex-wrap gap-1 mt-2">
                    {cell.reminders && cell.reminders.length > 0 && (
                      <span 
                        title={`${cell.reminders.length} lembrete(s)`} 
                        className={`w-1.5 h-1.5 rounded-none ${cell.reminders.every(r => r.completed) ? 'bg-green-400 opacity-60' : 'bg-[#FF3E3E] animate-pulse'}`} 
                      />
                    )}
                    {cell.workout && (
                      <span 
                        title="Treino Agendado" 
                        className="w-1.5 h-1.5 rounded-none bg-[#00FF41]" 
                      />
                    )}
                    {cell.meals && cell.meals.length > 0 && (
                      <span 
                        title={`${cell.meals.length} refeição(ões)`} 
                        className="w-1.5 h-1.5 rounded-none bg-sky-400" 
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* SIDEBAR: ACTIVE DATE SUMMARY */}
        <div className="glass p-6 rounded-none border-2 border-white/12 flex flex-col justify-between h-full min-h-[450px]">
          <div>
            <div className="flex justify-between items-start border-b border-line pb-4 mb-4">
              <div>
                <span className="text-muted font-mono text-[10px] tracking-widest uppercase">DIA SELECIONADO</span>
                <h3 className="text-md font-black uppercase italic tracking-wider text-white mt-1">
                  {selectedDateStr ? formatSelectedDateTitle(selectedDateStr) : "Selecione um dia"}
                </h3>
              </div>
              <button 
                onClick={() => selectedDateStr && handleDayClick(parseInt(selectedDateStr.split("-")[2]))}
                className="text-xs text-[#00FF41] bg-[#00FF41]/10 px-3 py-1.5 rounded-none border border-[#00FF41]/20 hover:bg-[#00FF41] hover:text-black transition font-black uppercase italic"
              >
                PLANEJAR
              </button>
            </div>

            {selectedDateStr ? (
              <div className="space-y-4">
                {(() => {
                  const st = dayStatus(selectedDateStr, today, marks, checkinStart);
                  const v = marks[selectedDateStr] || null;
                  const label: Record<string, [string, string]> = {
                    done: ["✓ Treinou", "#00FF41"],
                    rest: ["Folga", "#5AB0FF"],
                    skip: ["Faltou", "#FF3E3E"],
                    miss: ["Sem registro", "#FF3E3E"],
                    pend: ["Falta marcar", "#FFC83D"]
                  };
                  const editable = canMark(selectedDateStr, today, checkinStart);
                  return (
                    <div>
                      {loading && <span className="font-mono text-[10px] font-bold uppercase text-muted">Carregando…</span>}
                      {!loading && label[st] && (
                        <span className="font-mono text-[10px] font-bold uppercase" style={{ color: label[st][1] }}>{label[st][0]}</span>
                      )}
                      {editable && !loading && (
                        <div className="grid grid-cols-3 gap-1.5 mt-2">
                          {([
                            ["t", "Treinei", "border-[#00FF41] text-[#00FF41] bg-[#00FF41]/10"],
                            ["f", "Folga", "border-[#5AB0FF] text-[#5AB0FF] bg-[#5AB0FF]/10"],
                            ["x", "Faltei", "border-[#FF3E3E] text-[#FF3E3E] bg-[#FF3E3E]/10"]
                          ] as [DayMark, string, string][]).map(([k, l, on]) => (
                            <button
                              key={k}
                              onClick={() => onSetDay(selectedDateStr, v === k ? null : k)}
                              className={`min-h-10 border font-mono text-[11px] font-bold uppercase transition ${v === k ? on : "border-line text-white bg-[#161616]"}`}
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {/* Reminders section in sidebar */}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase italic text-[#FF3E3E] mb-2 font-sans tracking-wide">
                    <Bell className="w-3.5 h-3.5" />
                    <span>LEMBRETES ({reminders.filter(r => r.date === selectedDateStr).length})</span>
                  </div>
                  {reminders.filter(r => r.date === selectedDateStr).length === 0 ? (
                    <p className="text-[11px] text-muted pl-5 uppercase font-mono">Nenhum lembrete para este dia.</p>
                  ) : (
                    <ul className="space-y-1.5 pl-5">
                      {reminders.filter(r => r.date === selectedDateStr).map(r => (
                        <li key={r.id} className="text-xs flex items-center justify-between text-white gap-2 font-mono">
                          <span className={r.completed ? 'line-through text-muted' : ''}>• {r.text}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-none uppercase ${r.completed ? 'bg-green-400/20 text-green-400' : 'bg-[#FF3E3E]/20 text-[#FF3E3E]'}`}>
                            {r.completed ? "OK" : "PENDENTE"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Workout section in sidebar */}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase italic text-[#00FF41] mb-2 font-sans tracking-wide">
                    <Dumbbell className="w-3.5 h-3.5" />
                    <span>TREINO</span>
                  </div>
                  {workouts.find(w => w.date === selectedDateStr) ? (
                    <div className="bg-white/[0.03] p-3 rounded-none border border-line pl-4">
                      <b className="text-xs text-white block uppercase font-bold">{workouts.find(w => w.date === selectedDateStr)?.title}</b>
                      <p className="text-[10px] text-muted font-mono uppercase mt-1">{workouts.find(w => w.date === selectedDateStr)?.exercises.length} exercícios planejados</p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted pl-5 uppercase font-mono">Nenhum treino definido.</p>
                  )}
                </div>

                {/* Meals section in sidebar */}
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase italic text-sky-400 mb-2 font-sans tracking-wide">
                    <Apple className="w-3.5 h-3.5" />
                    <span>Diário Alimentar ({meals.filter(m => m.date === selectedDateStr).length})</span>
                  </div>
                  {meals.filter(m => m.date === selectedDateStr).length === 0 ? (
                    <p className="text-[11px] text-muted pl-5 italic">Nenhuma refeição registrada.</p>
                  ) : (
                    <ul className="space-y-2 pl-4">
                      {meals.filter(m => m.date === selectedDateStr).map(m => (
                        <li key={m.id} className="text-xs bg-white/[0.02] p-2 rounded-xl border border-line flex justify-between items-center">
                          <div>
                            <span className="font-semibold text-white block text-[11px]">{m.meal_type}</span>
                            <span className="text-[10px] text-muted">{m.description} ({m.amount})</span>
                          </div>
                          <span className="text-[10px] font-mono text-orange font-bold">{m.calories} kcal</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted italic">Clique em qualquer dia para ver os detalhes ou agendar.</p>
            )}
          </div>

          <div className="border-t border-line pt-4 mt-4 bg-[#00FF41]/5 p-4 rounded-none border border-[#00FF41]/20 font-mono">
            <h4 className="text-xs font-black uppercase italic text-[#00FF41] flex items-center gap-1.5 font-sans">
              <Clock className="w-3.5 h-3.5" /> DICA DE TREINAMENTO
            </h4>
            <p className="text-[10px] text-muted uppercase mt-1 leading-relaxed">
              Consistência é a chave. Ao planejar seu treino com antecedência, você aumenta em até 80% as chances de executá-lo sem furos. Organize a sua semana!
            </p>
          </div>
        </div>
      </div>

      {/* DETAILED DATE MODAL / DRAWER */}
      {isDayModalOpen && selectedDateStr && (
        <div className="fixed inset-0 z-50 p-4 bg-black/80 flex justify-center items-center">
          <div className="glass w-full max-w-2xl rounded-none overflow-hidden border-2 border-[#00FF41]/40 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 border-b border-line flex justify-between items-start bg-[#111111]">
              <div>
                <span className="text-muted font-mono text-[9px] tracking-widest uppercase">PLANEJAMENTO DIÁRIO</span>
                <h2 className="text-2xl font-black uppercase italic tracking-wider text-white mt-1">{formatSelectedDateTitle(selectedDateStr)}</h2>
              </div>
              <button 
                onClick={() => setIsDayModalOpen(false)}
                className="p-2 text-muted hover:text-white bg-white/5 rounded-none hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-line bg-black/40 px-6 gap-2 overflow-x-auto whitespace-nowrap scrollbar-none">
              <button
                onClick={() => setActiveTab("reminders")}
                className={`py-3 px-4 text-xs font-black uppercase italic border-b-2 transition flex items-center gap-1.5 rounded-none shrink-0
                  ${activeTab === "reminders" ? "border-[#FF3E3E] text-[#FF3E3E]" : "border-transparent text-muted hover:text-white"}
                `}
              >
                <Bell className="w-4 h-4" />
                Alertas & Notas
              </button>
              <button
                onClick={() => setActiveTab("workout")}
                className={`py-3 px-4 text-xs font-black uppercase italic border-b-2 transition flex items-center gap-1.5 rounded-none shrink-0
                  ${activeTab === "workout" ? "border-[#00FF41] text-[#00FF41]" : "border-transparent text-muted hover:text-white"}
                `}
              >
                <Dumbbell className="w-4 h-4" />
                Treino do Dia
              </button>
              <button
                onClick={() => setActiveTab("meals")}
                className={`py-3 px-4 text-xs font-black uppercase italic border-b-2 transition flex items-center gap-1.5 rounded-none shrink-0
                  ${activeTab === "meals" ? "border-sky-400 text-sky-400" : "border-transparent text-muted hover:text-white"}
                `}
              >
                <Apple className="w-4 h-4" />
                Refeições
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 bg-[#0A0A0A]">
              
              {/* TAB 1: REMINDERS */}
              {activeTab === "reminders" && (
                <div className="space-y-6">
                  <form onSubmit={handleCreateReminder} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Ex: Tomar creatina, beber 3L de água, preparar marmita..."
                      value={newReminderText}
                      onChange={(e) => setNewReminderText(e.target.value)}
                      className="flex-1 bg-black/40 border border-line rounded-none px-4 py-2.5 text-xs text-white outline-none focus:border-[#FF3E3E] transition font-mono"
                    />
                    <button 
                      type="submit"
                      className="bg-[#FF3E3E] hover:bg-white text-black font-black uppercase italic px-5 py-2.5 rounded-none text-xs flex items-center gap-1.5 transition"
                    >
                      <Plus className="w-4 h-4 stroke-[3]" /> ADICIONAR
                    </button>
                  </form>

                  <div className="space-y-2">
                    <h3 className="text-xs font-black uppercase italic text-white tracking-wider">Lembretes Cadastrados</h3>
                    {reminders.filter(r => r.date === selectedDateStr).length === 0 ? (
                      <p className="text-xs text-muted font-mono uppercase p-4 bg-[#111111] border border-line rounded-none">
                        Nenhum lembrete ou anotação para hoje. Escreva um lembrete acima!
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {reminders.filter(r => r.date === selectedDateStr).map(r => (
                          <div 
                            key={r.id}
                            className={`flex items-center justify-between p-3 rounded-none border transition
                              ${r.completed ? 'bg-green-400/5 border-green-400/20' : 'bg-black/20 border-line'}
                            `}
                          >
                            <div className="flex items-center gap-3">
                              <button
                                onClick={() => onToggleReminder(r.id, !r.completed)}
                                className={`w-5 h-5 rounded-none border flex items-center justify-center transition
                                  ${r.completed ? 'bg-green-400 border-green-400 text-black font-black' : 'border-line hover:border-[#FF3E3E]'}
                                `}
                              >
                                {r.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </button>
                              <span className={`text-xs font-mono ${r.completed ? 'line-through text-muted' : 'text-white'}`}>
                                {r.text}
                              </span>
                            </div>
                            <button
                              onClick={() => onDeleteReminder(r.id)}
                              className="text-muted hover:text-[#FF3E3E] transition p-1.5"
                              title="Remover"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: WORKOUT */}
              {activeTab === "workout" && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono">
                    <div>
                      <label className="text-[10px] font-black text-muted uppercase tracking-wider block mb-1 font-sans">Título do Treino</label>
                      <input
                        type="text"
                        placeholder="Ex: Treino de Peito / Upper Body"
                        value={workoutTitle}
                        onChange={(e) => setWorkoutTitle(e.target.value)}
                        className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none focus:border-[#00FF41]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-muted uppercase tracking-wider block mb-1 font-sans">Observações / Foco</label>
                      <input
                        type="text"
                        placeholder="Ex: Foco na execução e progressão"
                        value={workoutNotes}
                        onChange={(e) => setWorkoutNotes(e.target.value)}
                        className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none focus:border-[#00FF41]"
                      />
                    </div>
                  </div>

                  {/* Exercise Builder Card */}
                  <div className="bg-white/[0.02] border border-line p-4 rounded-none space-y-4">
                    <h3 className="text-xs font-black uppercase italic text-[#00FF41] tracking-wider">Adicionar Exercício ao Treino</h3>
                    
                    <div className="flex gap-4 border-b border-line/50 pb-2">
                      <button 
                        type="button"
                        onClick={() => setUseCustomExercise(false)}
                        className={`text-xs pb-1 border-b-2 font-black uppercase italic ${!useCustomExercise ? 'border-[#00FF41] text-[#00FF41]' : 'border-transparent text-muted'}`}
                      >
                        Escolher do Banco Geral
                      </button>
                      <button 
                        type="button"
                        onClick={() => setUseCustomExercise(true)}
                        className={`text-xs pb-1 border-b-2 font-black uppercase italic ${useCustomExercise ? 'border-[#00FF41] text-[#00FF41]' : 'border-transparent text-muted'}`}
                      >
                        Digitar Nome Personalizado
                      </button>
                    </div>

                    {!useCustomExercise ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="block col-span-2">
                          <span className="text-[10px] font-black uppercase text-muted block mb-1">Selecione o Exercício</span>
                          <select
                            value={selectedExerciseDef}
                            onChange={(e) => {
                              setSelectedExerciseDef(e.target.value);
                              const found = EXERCISE_DATABASE.find(ex => ex.name === e.target.value);
                              if (found) {
                                setExSets(found.suggestedSets);
                                setExReps(found.suggestedReps);
                                setExWeight(found.suggestedWeight);
                              }
                            }}
                            className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                          >
                            <option value="" className="text-muted">-- Selecione do banco completo --</option>
                            {/* Group exercises by category */}
                            {["Peito", "Costas", "Pernas", "Ombros", "Braços", "Core"].map(cat => (
                              <optgroup label={cat} key={cat} className="text-muted font-bold uppercase tracking-wider">
                                {EXERCISE_DATABASE.filter(ex => ex.category === cat).map(ex => (
                                  <option value={ex.name} key={ex.name} className="text-white bg-[#111111]">{ex.name}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : (
                      <div>
                        <label className="block mb-1">
                          <span className="text-[10px] font-black uppercase text-muted block mb-1">Nome do Exercício</span>
                          <input
                            type="text"
                            placeholder="Ex: Agachamento búlgaro com salto"
                            value={customExerciseName}
                            onChange={(e) => setCustomExerciseName(e.target.value)}
                            className="w-full bg-black/40 border border-line rounded-none px-3 py-2 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                          />
                        </label>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-3 font-mono">
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Séries</label>
                        <input
                          type="number"
                          value={exSets}
                          onChange={(e) => setExSets(parseInt(e.target.value) || 3)}
                          className="w-full bg-black/40 border border-line rounded-none px-3 py-2 text-xs text-white text-center outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Reps</label>
                        <input
                          type="text"
                          value={exReps}
                          onChange={(e) => setExReps(e.target.value)}
                          className="w-full bg-black/40 border border-line rounded-none px-3 py-2 text-xs text-white text-center outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Carga (kg)</label>
                        <input
                          type="number"
                          value={exWeight}
                          onChange={(e) => setExWeight(parseFloat(e.target.value) || 0)}
                          className="w-full bg-black/40 border border-line rounded-none px-3 py-2 text-xs text-white text-center outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddExerciseToWorkout}
                      className="w-full bg-[#00FF41]/10 border border-[#00FF41]/30 hover:bg-[#00FF41] hover:text-black text-[#00FF41] font-black uppercase italic py-2.5 rounded-none text-xs transition"
                    >
                      INCLUIR EXERCÍCIO NO TREINO
                    </button>
                  </div>

                  {/* Active List */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-black uppercase italic text-white tracking-wider">Exercícios Planejados para o Dia</h3>
                    {workoutExercises.length === 0 ? (
                      <p className="text-xs text-muted font-mono uppercase p-4 bg-[#111111] border border-line rounded-none">
                        Nenhum exercício incluído ainda. Monte seu treino escolhendo exercícios acima!
                      </p>
                    ) : (
                      <div className="space-y-1.5 font-mono">
                        {workoutExercises.map((ex, index) => (
                          <div key={index} className="flex justify-between items-center p-2.5 bg-black/10 border border-line rounded-none uppercase">
                            <div>
                              <span className="text-xs font-bold text-white block">{ex.exercise_name}</span>
                              <span className="text-[10px] text-muted">{ex.sets} séries × {ex.reps} reps · <b>{ex.weight} kg</b></span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveExerciseFromWorkout(index)}
                              className="text-muted hover:text-[#FF3E3E] p-1.5 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Form actions */}
                  <div className="flex flex-col sm:flex-row gap-2 border-t border-line pt-4">
                    <button
                      type="button"
                      onClick={handleSaveWorkoutForm}
                      className="flex-1 bg-[#00FF41] hover:bg-white text-black font-black uppercase italic py-3 rounded-none text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <Check className="w-4 h-4 stroke-[3]" /> SALVAR TREINO COMPLETO
                    </button>
                    {workouts.find(w => w.date === selectedDateStr) && (
                      <button
                        type="button"
                        onClick={handleDeleteWorkoutForm}
                        className="bg-[#FF3E3E]/10 border border-[#FF3E3E]/30 text-[#FF3E3E] hover:bg-[#FF3E3E] hover:text-black font-black uppercase italic px-4 py-3 rounded-none text-xs transition"
                      >
                        EXCLUIR TREINO
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: MEALS */}
              {activeTab === "meals" && (
                <div className="space-y-6">
                  {/* Meal Add Form */}
                  <form onSubmit={handleAddMealForm} className="bg-white/[0.02] border border-line p-4 rounded-none space-y-4">
                    <h3 className="text-xs font-black uppercase italic text-sky-400 tracking-wider">Registrar Refeição no Diário</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Tipo da Refeição</label>
                        <select
                          value={mealType}
                          onChange={(e) => setMealType(e.target.value)}
                          className="w-full bg-[#111111] border border-line rounded-none px-2 py-2 text-xs text-white outline-none font-mono"
                        >
                          <option className="bg-[#111111] text-white">Café da manhã</option>
                          <option className="bg-[#111111] text-white">Almoço</option>
                          <option className="bg-[#111111] text-white">Café da tarde</option>
                          <option className="bg-[#111111] text-white">Jantar</option>
                          <option className="bg-[#111111] text-white">Pré-treino</option>
                          <option className="bg-[#111111] text-white">Pós-treino</option>
                          <option className="bg-[#111111] text-white">Ceia / Lanche</option>
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">O que você comeu?</label>
                        <input
                          type="text"
                          placeholder="Ex: 3 ovos, 50g tapioca, 30g queijo minas"
                          value={mealDesc}
                          onChange={(e) => setMealDesc(e.target.value)}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none focus:border-sky-400 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono">
                      <div className="col-span-2 md:col-span-1">
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Qtd</label>
                        <input
                          type="text"
                          placeholder="Ex: 250g"
                          value={mealAmount}
                          onChange={(e) => setMealAmount(e.target.value)}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Kcal</label>
                        <input
                          type="number"
                          placeholder="Kcal"
                          value={mealCal}
                          onChange={(e) => setMealCal(e.target.value !== "" ? parseInt(e.target.value) : "")}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Prot (g)</label>
                        <input
                          type="number"
                          placeholder="g"
                          value={mealProt}
                          onChange={(e) => setMealProt(e.target.value !== "" ? parseFloat(e.target.value) : "")}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Carb (g)</label>
                        <input
                          type="number"
                          placeholder="g"
                          value={mealCarbs}
                          onChange={(e) => setMealCarbs(e.target.value !== "" ? parseFloat(e.target.value) : "")}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Gord (g)</label>
                        <input
                          type="number"
                          placeholder="g"
                          value={mealFat}
                          onChange={(e) => setMealFat(e.target.value !== "" ? parseFloat(e.target.value) : "")}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2 text-xs text-white outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-sky-400 hover:bg-white text-black font-black uppercase italic py-2.5 rounded-none text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <Plus className="w-4 h-4 stroke-[3]" /> ADICIONAR REFEIÇÃO
                    </button>
                  </form>

                  {/* Registered meals */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-black uppercase italic text-white tracking-wider">Refeições Consumidas no Dia</h3>
                    {meals.filter(m => m.date === selectedDateStr).length === 0 ? (
                      <p className="text-xs text-muted font-mono uppercase p-4 bg-[#111111] border border-line rounded-none">
                        Nenhuma refeição registrada para este dia. Adicione a sua alimentação acima!
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {meals.filter(m => m.date === selectedDateStr).map(m => (
                          <div key={m.id} className="flex justify-between items-center p-3.5 bg-black/20 border border-line rounded-none font-mono uppercase">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-white">{m.meal_type}</span>
                                <span className="text-[9px] font-mono bg-white/5 border border-line px-1.5 py-0.5 rounded-none text-muted">{m.amount}</span>
                              </div>
                              <span className="text-xs text-white block mt-1 normal-case">{m.description}</span>
                              <span className="text-[10px] text-muted block mt-1 font-mono">
                                P: {m.protein}g · C: {m.carbs}g · G: {m.fat}g
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-mono text-[#00FF41] font-bold">{m.calories} kcal</span>
                              <button
                                type="button"
                                onClick={() => onDeleteMeal(m.id)}
                                className="text-muted hover:text-[#FF3E3E] transition p-1"
                                title="Deletar refeição"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
