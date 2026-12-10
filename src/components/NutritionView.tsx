import React, { useState } from "react";
import { Meal } from "../types";
import { Plus, Trash2, Apple, ChevronLeft, ChevronRight, Activity } from "lucide-react";

interface NutritionViewProps {
  meals: Meal[];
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
}

export default function NutritionView({
  meals,
  onAddMeal,
  onDeleteMeal,
  toast
}: NutritionViewProps) {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;

  const [activeDate, setActiveDate] = useState(todayStr);

  // Form states
  const [mealType, setMealType] = useState("Café da manhã");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState(""); // grams or kg
  const [calories, setCalories] = useState<number | "">("");
  const [protein, setProtein] = useState<number | "">("");
  const [carbs, setCarbs] = useState<number | "">("");
  const [fat, setFat] = useState<number | "">("");

  // Sum up macros for active date
  const activeMeals = meals.filter(m => m.date === activeDate);
  const totalCalories = activeMeals.reduce((sum, m) => sum + m.calories, 0);
  const totalProtein = activeMeals.reduce((sum, m) => sum + m.protein, 0);
  const totalCarbs = activeMeals.reduce((sum, m) => sum + m.carbs, 0);
  const totalFat = activeMeals.reduce((sum, m) => sum + m.fat, 0);

  const calGoal = 2400;
  const calPercent = Math.min(100, Math.round((totalCalories / calGoal) * 100));

  const handlePrevDay = () => {
    const d = new Date(activeDate);
    d.setDate(d.getDate() - 1);
    setActiveDate(d.toISOString().split("T")[0]);
  };

  const handleNextDay = () => {
    const d = new Date(activeDate);
    d.setDate(d.getDate() + 1);
    setActiveDate(d.toISOString().split("T")[0]);
  };

  // Quick preset estimator based on quantity and description
  const handleAutoEstimate = () => {
    if (!description.trim()) {
      toast("Por favor, digite o que comeu antes de estimar.");
      return;
    }
    const descLower = description.toLowerCase();
    let estCal = 300;
    let estProt = 15;
    let estCarbs = 30;
    let estFat = 8;

    // A simple estimator
    if (descLower.includes("ovo") || descLower.includes("omelete")) {
      estCal = 220; estProt = 18; estCarbs = 2; estFat = 15;
    } else if (descLower.includes("frango") || descLower.includes("peito de frango")) {
      estCal = 350; estProt = 45; estCarbs = 0; estFat = 5;
    } else if (descLower.includes("arroz") || descLower.includes("feijão")) {
      estCal = 280; estProt = 6; estCarbs = 55; estFat = 2;
    } else if (descLower.includes("aveia") || descLower.includes("banana")) {
      estCal = 310; estProt = 9; estCarbs = 60; estFat = 4;
    } else if (descLower.includes("iogurte") || descLower.includes("granola")) {
      estCal = 240; estProt = 12; estCarbs = 38; estFat = 4;
    } else if (descLower.includes("whey") || descLower.includes("proteina")) {
      estCal = 180; estProt = 30; estCarbs = 5; estFat = 2;
    } else if (descLower.includes("carne") || descLower.includes("bife")) {
      estCal = 400; estProt = 38; estCarbs = 0; estFat = 20;
    }

    setCalories(estCal);
    setProtein(estProt);
    setCarbs(estCarbs);
    setFat(estFat);
    toast("Estimativa preenchida! Você pode ajustar os valores se desejar.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      toast("Por favor, informe a descrição do que comeu.");
      return;
    }
    if (!amount.trim()) {
      toast("Informe a quantidade em gramas ou quilos.");
      return;
    }

    try {
      await onAddMeal(
        activeDate,
        mealType,
        description.trim(),
        amount.trim(),
        Number(calories) || 0,
        Number(protein) || 0,
        Number(carbs) || 0,
        Number(fat) || 0
      );
      
      // Reset form
      setDescription("");
      setAmount("");
      setCalories("");
      setProtein("");
      setCarbs("");
      setFat("");
      toast("Refeição registrada com sucesso!");
    } catch (err) {
      console.error(err);
      toast("Erro ao registrar refeição.");
    }
  };

  const formatDateDisplay = (dateStr: string) => {
    const [y, m, d] = dateStr.split("-");
    const date = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const dayMonth = date.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
    if (date.toDateString() === now.toDateString()) return `Hoje, ${dayMonth}`;
    if (date.toDateString() === tomorrow.toDateString()) return `Amanhã, ${dayMonth}`;
    return date.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  };

  return (
    <div className="space-y-6 view-animate">
      
      {/* Title */}
      <div className="mb-8">
        <div className="font-mono text-[10px] text-sky-400 tracking-widest uppercase font-bold">DIÁRIO ALIMENTAR E CONSUMO</div>
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-sans font-black uppercase italic tracking-tighter text-white mt-1">Coma Para Vencer</h1>
        <p className="text-muted text-xs uppercase font-mono mt-2">O essencial do seu dia, sem transformar alimentação em planilha cansativa.</p>
      </div>

      {/* Day Selector */}
      <div className="flex justify-between items-center bg-black/20 p-3 rounded-none border border-line font-mono">
        <button 
          onClick={handlePrevDay}
          className="p-2 border border-line rounded-none text-white bg-[#111111] hover:bg-white hover:text-black transition"
        >
          <ChevronLeft className="w-4 h-4 stroke-[3]" />
        </button>
        <span className="text-xs font-black text-[#00FF41] uppercase tracking-wider">
          {formatDateDisplay(activeDate)}
        </span>
        <button 
          onClick={handleNextDay}
          className="p-2 border border-line rounded-none text-white bg-[#111111] hover:bg-white hover:text-black transition"
        >
          <ChevronRight className="w-4 h-4 stroke-[3]" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: META & LOG FORM */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* ENERGY RADAR PANEL */}
          <div className="glass p-6 rounded-none relative overflow-hidden flex flex-col justify-between min-h-[300px] border-2 border-white/12">
            <span className="text-muted text-[10px] font-mono uppercase tracking-widest block font-bold">META DE CONSUMO</span>
            
            <div className="relative w-44 h-44 my-4 mx-auto rounded-full flex items-center justify-center transition"
                 style={{ background: `conic-gradient(#00FF41 0 ${calPercent}%, rgba(255,255,255,0.09) ${calPercent}%)` }}>
              <div className="absolute inset-2.5 bg-[#111111] rounded-full border border-line" />
              <div className="relative text-center uppercase font-mono">
                <b className="text-white text-3xl font-black block tracking-tight">{totalCalories}</b>
                <span className="text-muted text-[10px] font-bold">de {calGoal} kcal</span>
              </div>
            </div>

            <p className="text-center text-xs text-muted px-2 uppercase font-mono">
              {totalCalories >= calGoal 
                ? "Meta diária alcançada! Excelente." 
                : `Faltam ${calGoal - totalCalories} kcal para a meta.`}
            </p>

            <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-line font-mono text-center">
              <div>
                <span className="text-muted text-[9px] block uppercase font-bold">Proteínas</span>
                <b className="text-white text-xs">{totalProtein}g</b>
              </div>
              <div>
                <span className="text-muted text-[9px] block uppercase font-bold">Carbos</span>
                <b className="text-sky-400 text-xs">{totalCarbs}g</b>
              </div>
              <div>
                <span className="text-muted text-[9px] block uppercase font-bold">Gorduras</span>
                <b className="text-[#FF3E3E] text-xs">{totalFat}g</b>
              </div>
            </div>
          </div>

          {/* MEAL LOGGER FORM */}
          <form onSubmit={handleSubmit} className="glass p-6 rounded-none space-y-4 border-2 border-white/12">
            <div className="border-b border-line pb-2 flex justify-between items-center">
              <h3 className="text-xs font-black uppercase italic text-white tracking-wider flex items-center gap-1.5">
                <Apple className="w-4 h-4 text-[#00FF41]" /> Registrar Nova Refeição
              </h3>
              <button
                type="button"
                onClick={handleAutoEstimate}
                className="text-[9px] font-mono font-black uppercase italic text-sky-400 bg-sky-400/10 border border-sky-400/30 px-2 py-1 rounded-none hover:bg-sky-400 hover:text-black transition"
                title="Estima macros baseado na descrição do que comeu"
              >
                ESTIMAR MACROS
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1">Refeição</label>
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-2.5 py-2.5 text-xs text-white outline-none font-mono"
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
                <label className="text-[10px] font-black uppercase text-muted block mb-1">O que comeu?</label>
                <input
                  type="text"
                  placeholder="Ex: 3 ovos mexidos, tapioca e café"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-black/40 border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-sky-400 font-mono"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono">
              <div className="col-span-2 md:col-span-1">
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Qtde</label>
                <input
                  type="text"
                  placeholder="Ex: 300g"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-black/40 border border-line rounded-none px-2 py-2.5 text-xs text-white outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Kcal</label>
                <input
                  type="number"
                  placeholder="Kcal"
                  value={calories}
                  onChange={(e) => setCalories(e.target.value !== "" ? parseInt(e.target.value) : "")}
                  className="w-full bg-black/40 border border-line rounded-none px-2 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Prot (g)</label>
                <input
                  type="number"
                  placeholder="Prot"
                  value={protein}
                  onChange={(e) => setProtein(e.target.value !== "" ? parseFloat(e.target.value) : "")}
                  className="w-full bg-black/40 border border-line rounded-none px-2 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Carb (g)</label>
                <input
                  type="number"
                  placeholder="Carb"
                  value={carbs}
                  onChange={(e) => setCarbs(e.target.value !== "" ? parseFloat(e.target.value) : "")}
                  className="w-full bg-black/40 border border-line rounded-none px-2 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Gord (g)</label>
                <input
                  type="number"
                  placeholder="Gord"
                  value={fat}
                  onChange={(e) => setFat(e.target.value !== "" ? parseFloat(e.target.value) : "")}
                  className="w-full bg-black/40 border border-line rounded-none px-2 py-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-sky-400 hover:bg-white text-black font-black uppercase italic py-3 rounded-none text-xs flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4 stroke-[3]" /> REGISTRAR REFEIÇÃO NO DIÁRIO
            </button>
          </form>

        </div>

        {/* RIGHT COLUMN: REGISTERED MEAL DIARY LIST */}
        <div className="lg:col-span-7 font-mono">
          
          <div className="glass p-6 rounded-none space-y-4 min-h-[400px] border-2 border-white/12">
            <div className="flex justify-between items-start border-b border-line pb-3">
              <div>
                <h3 className="text-white font-black uppercase italic tracking-wider text-sm font-sans">Diário de Alimentação</h3>
                <p className="text-muted text-xs uppercase">Suas refeições cadastradas para esta data.</p>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-widest text-[#00FF41] font-bold bg-[#00FF41]/10 px-2.5 py-1 rounded-none border border-[#00FF41]/20">
                {activeMeals.length} REGISTROS
              </span>
            </div>

            {activeMeals.length === 0 ? (
              <div className="text-center py-20 space-y-3 font-sans">
                <div className="text-2xl">🍽️</div>
                <div>
                  <h4 className="text-white text-xs font-black uppercase italic tracking-wider">Nenhum registro para hoje</h4>
                  <p className="text-muted text-[11px] max-w-xs mx-auto mt-1 uppercase font-mono">
                    Adicione o que você comeu informando gramas, quilos ou unidades no painel ao lado!
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {activeMeals.map(meal => (
                  <div 
                    key={meal.id}
                    className="flex justify-between items-center p-4 bg-white/[0.02] hover:bg-white/[0.04] border border-line rounded-none transition group"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-none bg-sky-400/10 text-sky-400 border border-sky-400/20 flex items-center justify-center text-lg">
                        ☀
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <b className="text-white text-xs block font-sans uppercase font-black italic">{meal.meal_type}</b>
                          <span className="text-[9px] font-mono bg-white/5 border border-line px-1.5 py-0.5 rounded-none text-muted">
                            {meal.amount}
                          </span>
                        </div>
                        <p className="text-white text-xs mt-1 font-sans">{meal.description}</p>
                        <div className="flex gap-2 mt-1 text-[10px] text-muted font-mono uppercase font-bold">
                          <span>P: {meal.protein}g</span>
                          <span>·</span>
                          <span>C: {meal.carbs}g</span>
                          <span>·</span>
                          <span>G: {meal.fat}g</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <b className="text-[#00FF41] text-sm font-mono font-bold">{meal.calories} kcal</b>
                      <button
                        onClick={() => onDeleteMeal(meal.id)}
                        className="text-muted hover:text-[#FF3E3E] transition p-1.5 rounded-none"
                        title="Remover refeição"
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

      </div>

    </div>
  );
}
