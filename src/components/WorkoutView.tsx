import React, { useState } from "react";
import { Workout, WorkoutExercise, EXERCISE_DATABASE } from "../types";
import { Plus, Check, Trash2, Dumbbell, Play, RefreshCw, X } from "lucide-react";

interface WorkoutViewProps {
  workouts: Workout[];
  onSaveWorkout: (date: string, title: string, notes: string, exercises: WorkoutExercise[]) => Promise<void>;
  onDeleteWorkout: (id: number) => Promise<void>;
  toast: (text: string) => void;
}

export default function WorkoutView({
  workouts,
  onSaveWorkout,
  onDeleteWorkout,
  toast
}: WorkoutViewProps) {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;

  const [activeDate, setActiveDate] = useState(todayStr);
  const [selectedDayTab, setSelectedDayTab] = useState<string>("hoje");

  // Load existing workout or prepare a default skeleton
  const currentWorkout = workouts.find(w => w.date === activeDate);

  // Editor states
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(currentWorkout?.title || "");
  const [notes, setNotes] = useState(currentWorkout?.notes || "");
  const [exercises, setExercises] = useState<WorkoutExercise[]>(currentWorkout?.exercises || []);

  // Exercise builder states
  const [categoryFilter, setCategoryFilter] = useState("Todos");
  const [selectedExName, setSelectedExName] = useState("");
  const [customName, setCustomName] = useState("");
  const [isCustom, setIsCustom] = useState(false);
  const [sets, setSets] = useState(4);
  const [reps, setReps] = useState("10");
  const [weight, setWeight] = useState(20);

  // Active training session tracking
  const [sessionActive, setSessionActive] = useState(false);
  const [completedExercises, setCompletedExercises] = useState<Record<number, boolean>>({});

  const handleDayTabChange = (tab: string, date: string) => {
    setSelectedDayTab(tab);
    setActiveDate(date);
    
    // Auto populate editor states when changing dates
    const wk = workouts.find(w => w.date === date);
    if (wk) {
      setTitle(wk.title);
      setNotes(wk.notes || "");
      setExercises(wk.exercises);
    } else {
      setTitle(tab === "hoje" ? "Upper Body (Foco Carga)" : "Treino Personalizado");
      setNotes("");
      setExercises([]);
    }
    setIsEditing(false);
    setSessionActive(false);
    setCompletedExercises({});
  };

  const handleStartEdit = () => {
    const wk = workouts.find(w => w.date === activeDate);
    setTitle(wk?.title || "Treino do Dia");
    setNotes(wk?.notes || "");
    setExercises(wk?.exercises || []);
    setIsEditing(true);
  };

  const handleAddExercise = () => {
    let name = "";
    if (isCustom) {
      if (!customName.trim()) {
        toast("Insira o nome do exercício customizado.");
        return;
      }
      name = customName.trim();
    } else {
      if (!selectedExName) {
        toast("Selecione um exercício do banco de dados.");
        return;
      }
      name = selectedExName;
    }

    const newEx: WorkoutExercise = {
      exercise_name: name,
      sets: sets,
      reps: reps,
      weight: weight
    };

    setExercises([...exercises, newEx]);
    setCustomName("");
    setSelectedExName("");
    toast(`${name} incluído temporariamente.`);
  };

  const handleRemoveExercise = (index: number) => {
    const copy = [...exercises];
    copy.splice(index, 1);
    setExercises(copy);
  };

  const handleSaveRoutine = async () => {
    if (!title.trim()) {
      toast("Por favor, insira o título do treino.");
      return;
    }
    try {
      await onSaveWorkout(activeDate, title.trim(), notes.trim(), exercises);
      setIsEditing(false);
      toast("Treino gravado com sucesso no banco de dados!");
    } catch (err) {
      console.error(err);
      toast("Erro ao salvar treino.");
    }
  };

  const handleDeleteRoutine = async () => {
    if (!currentWorkout) return;
    if (confirm("Deseja realmente remover o treino desse dia?")) {
      try {
        await onDeleteWorkout(currentWorkout.id);
        setExercises([]);
        setTitle("Treino Removido");
        setNotes("");
        toast("Treino deletado.");
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleToggleExerciseComplete = (index: number) => {
    setCompletedExercises(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
    toast(completedExercises[index] ? "Exercício reaberto." : "Exercício marcado como concluído! ✓");
  };

  const categories = ["Todos", "Peito", "Costas", "Pernas", "Ombros", "Braços", "Core"];
  const filteredDatabase = categoryFilter === "Todos" 
    ? EXERCISE_DATABASE 
    : EXERCISE_DATABASE.filter(ex => ex.category === categoryFilter);

  // Dynamic relative days calculation based on current date
  const getRelativeDay = (offset: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() + offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dayNum = String(d.getDate()).padStart(2, '0');
    const monthsPt = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    return {
      date: `${y}-${m}-${dayNum}`,
      labelDate: `${dayNum}/${monthsPt[d.getMonth()]}`
    };
  };

  const dayHoje = getRelativeDay(0);
  const dayAmanha = getRelativeDay(1);
  const dayDepois = getRelativeDay(2);
  const dayOntem = getRelativeDay(-1);

  const dayTabs = [
    { id: "hoje", label: `Hoje (${dayHoje.labelDate})`, date: dayHoje.date },
    { id: "amanha", label: `Amanhã (${dayAmanha.labelDate})`, date: dayAmanha.date },
    { id: "depois", label: `Depois de Amanhã (${dayDepois.labelDate})`, date: dayDepois.date },
    { id: "ontem", label: `Ontem (${dayOntem.labelDate})`, date: dayOntem.date }
  ];

  return (
    <div className="space-y-6 view-animate">
      
      {/* View Title */}
      <div className="mb-8 flex flex-col md:flex-row md:justify-between md:items-end gap-4">
        <div>
          <div className="font-mono text-[10px] text-[#00FF41] tracking-widest uppercase font-bold">PLANEJAMENTO DE TREINOS</div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-sans font-black uppercase italic tracking-tighter text-white mt-1">Seus Treinos Solo</h1>
          <p className="text-muted text-xs uppercase font-mono mt-2">Crie, customize e registre repetições e cargas de forma 100% personalizada.</p>
        </div>
        {!isEditing && (
          <button 
            onClick={handleStartEdit}
            className="bg-[#00FF41] hover:bg-white text-black font-black uppercase italic text-xs tracking-wider px-5 py-3 rounded-none border border-[#00FF41] flex items-center gap-1.5 transition shrink-0"
          >
            {currentWorkout ? "EDITAR TREINO" : "CRIAR TREINO PARA HOJE"} <Plus className="w-4 h-4 stroke-[3]" />
          </button>
        )}
      </div>

      {/* Days Tabs selector */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-4 font-mono uppercase text-xs">
        {dayTabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => handleDayTabChange(tab.id, tab.date)}
            className={`px-4 py-2 rounded-none text-xs font-black uppercase italic transition border
              ${selectedDayTab === tab.id 
                ? "bg-[#00FF41] text-black border-[#00FF41]" 
                : "bg-black/20 text-muted hover:text-white border-line"
              }
            `}
          >
            {tab.label}
          </button>
        ))}

        {/* Custom date logger */}
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-[10px] text-muted font-mono uppercase font-bold tracking-wider">IR PARA DATA:</span>
          <input
            type="date"
            value={activeDate}
            onChange={(e) => e.target.value && handleDayTabChange("custom", e.target.value)}
            className="bg-black/40 border border-line rounded-none px-3 py-1.5 text-xs text-white focus:border-[#00FF41] outline-none font-mono"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: ACTIVE WORKOUT LIST OR EDITOR */}
        <div className="lg:col-span-7 space-y-6">
          
          {isEditing ? (
            /* EDITOR PANEL */
            <div className="glass p-6 rounded-none space-y-6 border-2 border-white/12">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[#FF3E3E] text-[10px] font-mono uppercase tracking-widest font-bold">MODO DE EDIÇÃO</span>
                  <h2 className="text-xl font-black uppercase italic tracking-wider text-white mt-1">Estruturar rotina</h2>
                </div>
                <button 
                  onClick={() => setIsEditing(false)}
                  className="text-xs text-muted hover:text-white flex items-center gap-1.5 bg-white/5 border border-line rounded-none px-3 py-1 font-mono uppercase font-bold"
                >
                  <X className="w-3.5 h-3.5" /> CANCELAR
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black text-muted uppercase block mb-1">Nome do Bloco de Treino</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-black/40 border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                    placeholder="Ex: Upper Body / Quadríceps e Glúteos"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-muted uppercase block mb-1">Anotações / Metas do Dia</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-black/40 border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                    placeholder="Ex: Foco no supino, 45 seg descanso"
                  />
                </div>
              </div>

              {/* Exercises in list builder */}
              <div className="space-y-3 font-mono">
                <h3 className="text-xs font-black uppercase italic text-white tracking-wider font-sans">Exercícios Selecionados ({exercises.length})</h3>
                {exercises.length === 0 ? (
                  <p className="text-xs text-muted font-mono uppercase p-4 bg-white/[0.02] border border-line rounded-none">
                    Nenhum exercício incluído ainda. Adicione exercícios usando o painel à direita!
                  </p>
                ) : (
                  <div className="space-y-2 uppercase">
                    {exercises.map((ex, index) => (
                      <div key={index} className="flex justify-between items-center p-3 bg-black/20 border border-line rounded-none">
                        <div>
                          <b className="text-xs text-white block">{ex.exercise_name}</b>
                          <span className="text-[10px] text-muted">{ex.sets} séries × {ex.reps} repetições · <b className="text-[#00FF41]">{ex.weight} kg</b></span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveExercise(index)}
                          className="text-muted hover:text-[#FF3E3E] p-2 transition"
                          title="Remover"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Editor actions */}
              <div className="flex flex-col sm:flex-row gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={handleSaveRoutine}
                  className="flex-1 bg-[#00FF41] hover:bg-white text-black font-black uppercase italic py-3 rounded-none text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Check className="w-4 h-4 stroke-[3]" /> GRAVAR TREINO COMPLETO
                </button>
                {currentWorkout && (
                  <button
                    type="button"
                    onClick={handleDeleteRoutine}
                    className="bg-[#FF3E3E]/10 border border-[#FF3E3E]/30 text-[#FF3E3E] hover:bg-[#FF3E3E] hover:text-black font-black uppercase italic px-4 py-3 rounded-none text-xs transition"
                  >
                    REMOVER TREINO
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* ACTIVE ROUTINE VIEWER */
            <div className="glass p-6 rounded-none space-y-6 border-2 border-white/12">
              {currentWorkout ? (
                <>
                  <div className="flex justify-between items-start border-b border-line pb-4">
                    <div>
                      <span className="text-[#00FF41] text-[10px] font-mono uppercase tracking-widest font-bold">SESSÃO DEFINIDA</span>
                      <h2 className="text-3xl font-black uppercase italic tracking-wider text-white mt-1">{currentWorkout.title}</h2>
                      {currentWorkout.notes && <p className="text-xs text-muted uppercase font-mono mt-1">{currentWorkout.notes}</p>}
                    </div>
                    <button 
                      onClick={() => setSessionActive(!sessionActive)}
                      className="text-xs bg-[#00FF41]/10 border border-[#00FF41]/30 text-[#00FF41] font-black uppercase italic px-4 py-2 rounded-none flex items-center gap-1.5 hover:bg-[#00FF41] hover:text-black transition shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> {sessionActive ? "SESSÃO ATIVA" : "INICIAR SESSÃO"}
                    </button>
                  </div>

                  <div className="space-y-3 font-mono">
                    <h3 className="text-xs font-black uppercase italic text-white tracking-wider font-sans">Ficha de Exercícios</h3>
                    <div className="space-y-2 uppercase">
                      {currentWorkout.exercises.map((ex, idx) => (
                        <div 
                          key={idx}
                          className={`flex justify-between items-center p-3.5 rounded-none border transition
                            ${completedExercises[idx] ? 'bg-green-400/5 border-green-400/30 opacity-60' : 'bg-black/20 border-line'}
                          `}
                        >
                          <div>
                            <span className={`text-xs font-bold block normal-case ${completedExercises[idx] ? 'line-through text-muted' : 'text-white'}`}>
                              {ex.exercise_name}
                            </span>
                            <span className="text-[10px] text-muted">
                              {ex.sets} séries × {ex.reps} reps · <b>{ex.weight} kg</b>
                            </span>
                          </div>
                          {sessionActive ? (
                            <button
                              onClick={() => handleToggleExerciseComplete(idx)}
                              className={`text-[10px] font-black uppercase italic px-3 py-1.5 rounded-none border transition
                                ${completedExercises[idx] 
                                  ? 'bg-green-400 text-black border-green-400' 
                                  : 'bg-black/30 border-line text-muted hover:border-[#00FF41] hover:text-[#00FF41]'
                                }
                              `}
                            >
                              {completedExercises[idx] ? "FEITO ✓" : "CONCLUIR"}
                            </button>
                          ) : (
                            <div className="text-[10px] font-mono text-muted bg-white/5 border border-line px-2.5 py-1 rounded-none">
                              {ex.weight} kg
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={handleStartEdit}
                    className="w-full bg-white/5 border border-line text-xs font-black uppercase italic text-white py-3 rounded-none hover:bg-white/10 transition text-center"
                  >
                    ADICIONAR OU REMOVER EXERCÍCIOS
                  </button>
                </>
              ) : (
                <div className="text-center py-10 space-y-4">
                  <div className="w-12 h-12 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/20 rounded-none flex items-center justify-center mx-auto text-lg font-black">
                    🏋️‍♂️
                  </div>
                  <div>
                    <h3 className="text-md font-black uppercase italic text-white">Nenhum treino definido para este dia</h3>
                    <p className="text-xs text-muted max-w-sm mx-auto mt-1 uppercase font-mono">
                      Você pode definir a sua rotina personalizada para hoje selecionando ou digitando exercícios ao lado!
                    </p>
                  </div>
                  <button 
                    onClick={() => {
                      setTitle("Meu Treino Personalizado");
                      setNotes("Foco total");
                      setExercises([]);
                      setIsEditing(true);
                    }}
                    className="bg-[#00FF41] text-black font-black uppercase italic text-xs px-5 py-2.5 rounded-none border border-[#00FF41] hover:bg-white transition"
                  >
                    MONTAR TREINO DE HOJE
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

        {/* RIGHT COLUMN: COMPLETE EXERCISE DATABASE PICKER */}
        <div className="lg:col-span-5">
          
          <div className="glass p-5 rounded-none border-2 border-white/12 space-y-4">
            <div className="border-b border-line pb-3">
              <h3 className="text-[10px] font-mono uppercase tracking-widest text-[#00FF41] font-bold">BANCO DE EXERCÍCIOS</h3>
              <p className="text-xs text-muted mt-1 uppercase font-mono">Busque de forma estruturada ou escreva um exercício próprio.</p>
            </div>

            <div className="flex gap-2 border-b border-line/50 pb-2 font-mono uppercase text-xs">
              <button 
                onClick={() => setIsCustom(false)}
                className={`text-xs pb-1 border-b-2 font-black uppercase italic ${!isCustom ? 'border-[#00FF41] text-[#00FF41]' : 'border-transparent text-muted'}`}
              >
                Lista Geral
              </button>
              <button 
                onClick={() => setIsCustom(true)}
                className={`text-xs pb-1 border-b-2 font-black uppercase italic ${isCustom ? 'border-[#00FF41] text-[#00FF41]' : 'border-transparent text-muted'}`}
              >
                Escrever Próprio
              </button>
            </div>

            {!isCustom ? (
              <div className="space-y-3">
                {/* Category filter pills */}
                <div className="flex flex-wrap gap-1 font-mono uppercase text-[9px]">
                  {categories.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setCategoryFilter(cat)}
                      className={`text-[9px] font-black uppercase px-2.5 py-1 rounded-none transition border
                        ${categoryFilter === cat 
                          ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/30' 
                          : 'bg-black/20 text-muted border-transparent hover:border-white/10'
                        }
                      `}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="max-h-[160px] overflow-y-auto bg-black/40 border border-line rounded-none p-1 divide-y divide-white/5 font-mono">
                  {filteredDatabase.map(ex => (
                    <button
                      key={ex.name}
                      onClick={() => {
                        setSelectedExName(ex.name);
                        setSets(ex.suggestedSets);
                        setReps(ex.suggestedReps);
                        setWeight(ex.suggestedWeight);
                        toast(`${ex.name} selecionado.`);
                      }}
                      className={`w-full text-left p-2.5 text-xs rounded-none transition flex justify-between items-center uppercase
                        ${selectedExName === ex.name ? 'bg-[#00FF41]/15 text-[#00FF41]' : 'text-white hover:bg-white/5'}
                      `}
                    >
                      <span className="normal-case font-bold">{ex.name}</span>
                      <span className="text-[9px] text-muted font-mono bg-white/5 px-1.5 py-0.5 border border-line rounded-none">{ex.category}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="block">
                  <span className="text-[10px] font-black uppercase text-muted block mb-1">Nome do Exercício customizado</span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Ex: Flexão declinada no banco"
                    className="w-full bg-black/40 border border-line rounded-none px-3 py-2 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                  />
                </label>
              </div>
            )}

            {/* Config inputs for addition */}
            <div className="grid grid-cols-3 gap-2 pt-2 font-mono">
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Séries</label>
                <input
                  type="number"
                  value={sets}
                  onChange={(e) => setSets(parseInt(e.target.value) || 3)}
                  className="w-full bg-[#111111] border border-line rounded-none p-2 text-xs text-white text-center"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Reps</label>
                <input
                  type="text"
                  value={reps}
                  onChange={(e) => setReps(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none p-2 text-xs text-white text-center"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Carga (kg)</label>
                <input
                  type="number"
                  value={weight}
                  onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[#111111] border border-line rounded-none p-2 text-xs text-white text-center"
                />
              </div>
            </div>

            <button
              onClick={handleAddExercise}
              disabled={!isEditing}
              className={`w-full py-3 rounded-none text-xs font-black uppercase italic transition flex items-center justify-center gap-1 border
                ${isEditing 
                  ? 'bg-[#00FF41] text-black border-[#00FF41] hover:bg-white hover:border-white' 
                  : 'bg-white/5 text-muted border-line cursor-not-allowed'
                }
              `}
            >
              <Plus className="w-4 h-4 stroke-[3]" /> INCLUIR EXERCÍCIO NO TREINO
            </button>
            {!isEditing && (
              <p className="text-[9px] text-muted text-center uppercase font-mono tracking-wider">
                * Clique em "Editar Treino" para habilitar a adição de exercícios.
              </p>
            )}
          </div>

        </div>

      </div>

    </div>
  );
}
