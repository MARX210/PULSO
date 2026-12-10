import React, { useState } from "react";
import { WeightLog } from "../types";
import { Plus, ChevronRight, TrendingDown, Scale, Edit2, Trash2, Check, X } from "lucide-react";

interface ProgressViewProps {
  weightLogs: WeightLog[];
  onAddWeightLog: (date: string, weight: number) => Promise<void>;
  onUpdateWeightLog: (id: number, date: string, weight: number) => Promise<void>;
  onDeleteWeightLog: (id: number) => Promise<void>;
  toast: (text: string) => void;
  targetWeight: number;
  onUpdateTargetWeight: (weight: number) => void;
}

export default function ProgressView({
  weightLogs,
  onAddWeightLog,
  onUpdateWeightLog,
  onDeleteWeightLog,
  toast,
  targetWeight,
  onUpdateTargetWeight
 }: ProgressViewProps) {
  const getTodayDateStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const [newWeight, setNewWeight] = useState("");
  const [logDate, setLogDate] = useState(getTodayDateStr);
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState(targetWeight.toString());

  // Editing state for detailed logs
  const [editingLogId, setEditingLogId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editWeight, setEditWeight] = useState("");
  const [deletingLogId, setDeletingLogId] = useState<number | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<number | null>(null);

  // Date Helper Functions
  const formatDateDisplay = (rawDate: string) => {
    if (!rawDate) return "--/--/----";
    if (rawDate.includes("-")) {
      const clean = rawDate.replace("T", " ");
      const parts = clean.split(" ");
      const [y, m, d] = parts[0].split("-");
      if (y && m && d) {
        const formattedDate = `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
        if (parts[1]) {
          const timeShort = parts[1].substring(0, 5);
          return `${formattedDate} às ${timeShort}`;
        }
        return formattedDate;
      }
    }
    return rawDate;
  };

  const getShortDateLabel = (dateStr: string) => {
    if (!dateStr) return "";
    const clean = dateStr.replace("T", " ").split(" ")[0];
    const [y, m, d] = clean.split("-");
    if (d && m) {
      const monthMap: Record<string, string> = {
        "01": "Jan", "02": "Fev", "03": "Mar", "04": "Abr",
        "05": "Mai", "06": "Jun", "07": "Jul", "08": "Ago",
        "09": "Set", "10": "Out", "11": "Nov", "12": "Dez"
      };
      const monLabel = monthMap[m] || m;
      return `${parseInt(d, 10)}/${monLabel}`;
    }
    return dateStr;
  };

  // Sort weight logs to render chronological chart
  const sortedLogs = [...weightLogs].sort((a, b) => a.date.localeCompare(b.date));

  const handleWeightSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(newWeight);
    if (isNaN(parsed) || parsed <= 0) {
      toast("Por favor, digite um peso válido.");
      return;
    }

    try {
      await onAddWeightLog(logDate, parsed);
      setNewWeight("");
      toast("Peso registrado com sucesso!");
    } catch (err) {
      console.error(err);
      toast("Erro ao registrar peso.");
    }
  };

  // SVG Chart Projection
  const chartWidth = 620;
  const chartHeight = 220;
  const paddingLeft = 50;
  const paddingRight = 30;
  const paddingTop = 40;
  const paddingBottom = 40;

  const getChartPath = () => {
    if (sortedLogs.length < 2) return { linePath: "", areaPath: "", points: [] };

    const minWeight = Math.min(...sortedLogs.map(l => l.weight)) - 2;
    const maxWeight = Math.max(...sortedLogs.map(l => l.weight)) + 2;
    const weightRange = maxWeight - minWeight || 1;

    const points = sortedLogs.map((log, index) => {
      const x = paddingLeft + (index / (sortedLogs.length - 1)) * (chartWidth - paddingLeft - paddingRight);
      const y = chartHeight - paddingBottom - ((log.weight - minWeight) / weightRange) * (chartHeight - paddingTop - paddingBottom);
      return { x, y };
    });

    const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)} ${(chartHeight - paddingBottom).toFixed(1)} L${points[0].x.toFixed(1)} ${(chartHeight - paddingBottom).toFixed(1)} Z`;

    return { linePath, areaPath, points };
  };

  const chartData = getChartPath();

  // Metrics
  const currentWeight = sortedLogs.length > 0 ? sortedLogs[sortedLogs.length - 1].weight : 0;
  const initialWeight = sortedLogs.length > 0 ? sortedLogs[0].weight : 0;
  const weightDiff = sortedLogs.length > 0 ? currentWeight - initialWeight : 0;

  // Determine dynamically if they are trying to lose or gain weight
  // If the current weight is more than 5 kg on the opposite side of the target compared to initial weight,
  // we assume a new goal direction (e.g. they dropped past 80 to 60, and now want to gain back to 80).
  const isLoss = (() => {
    if (sortedLogs.length === 0) return true;
    const gap = Math.abs(currentWeight - targetWeight);
    if (gap > 5) {
      return currentWeight > targetWeight;
    }
    return initialWeight > targetWeight;
  })();

  const startWeight = isLoss 
    ? Math.max(...sortedLogs.map(l => l.weight), initialWeight) 
    : Math.min(...sortedLogs.map(l => l.weight), initialWeight);

  const hasReachedGoal = sortedLogs.length > 0 && (isLoss ? currentWeight <= targetWeight : currentWeight >= targetWeight);
  const totalToChange = Math.abs(startWeight - targetWeight);
  const changeMade = isLoss ? (startWeight - currentWeight) : (currentWeight - startWeight);
  const pctWay = sortedLogs.length > 0 && totalToChange > 0 ? Math.min(100, Math.max(0, Math.round((changeMade / totalToChange) * 100))) : 0;

  return (
    <div className="space-y-6 view-animate">
      
      {/* Title */}
      <div className="mb-8">
        <div className="font-mono text-[10px] text-[#00FF41] tracking-widest uppercase font-bold">MONITORAMENTO DE METAS</div>
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-sans font-black uppercase italic tracking-tighter text-white mt-1">Sua Trajetória</h1>
        <p className="text-muted text-xs uppercase font-mono mt-2">Acompanhe seu progresso e mantenha o registro do seu peso em dia.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: INTERACTIVE SVG CHART */}
        <div className="lg:col-span-8 space-y-6">
          <div className="glass p-6 rounded-none space-y-4 border-2 border-white/12">
            <div className="flex justify-between items-start border-b border-line pb-3">
              <div>
                <h2 className="text-white font-black uppercase italic tracking-wider text-sm">Sua Curva de Peso</h2>
                <p className="text-muted text-xs uppercase font-mono mt-1">
                  Evolução registrada {sortedLogs.length > 0 ? `de ${getShortDateLabel(sortedLogs[0].date)} até ${getShortDateLabel(sortedLogs[sortedLogs.length - 1].date)}` : "ao longo do tempo"}
                </p>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-widest text-[#00FF41] bg-[#00FF41]/10 px-2.5 py-1 rounded-none border border-[#00FF41]/20 font-bold">
                {sortedLogs.length} LOGS
              </span>
            </div>

            {sortedLogs.length < 2 ? (
              <div className="h-56 flex items-center justify-center text-muted text-xs italic font-mono uppercase">
                Insira pelo menos 2 registros de peso para visualizar a curva de evolução.
              </div>
            ) : (
              <div className="relative w-full overflow-x-auto select-none">
                <p className="text-muted text-[10px] font-mono uppercase mb-1">Toque numa bolinha para ver o peso e a data</p>
                <svg className="chart-svg min-w-[620px] h-[220px]" viewBox="0 0 620 220" role="img">
                  <defs>
                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop stopColor="#00FF41" stopOpacity="0.29" />
                      <stop offset="1" stopColor="#00FF41" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal grid lines */}
                  <g className="chart-grid">
                    <line x1={paddingLeft} y1={paddingTop} x2={chartWidth - paddingRight} y2={paddingTop} stroke="rgba(255,255,255,0.06)" strokeDasharray="3,3" />
                    <line x1={paddingLeft} y1={(paddingTop + (chartHeight - paddingTop - paddingBottom) / 2)} x2={chartWidth - paddingRight} y2={(paddingTop + (chartHeight - paddingTop - paddingBottom) / 2)} stroke="rgba(255,255,255,0.06)" strokeDasharray="3,3" />
                    <line x1={paddingLeft} y1={chartHeight - paddingBottom} x2={chartWidth - paddingRight} y2={chartHeight - paddingBottom} stroke="rgba(255,255,255,0.06)" strokeDasharray="3,3" />
                  </g>

                  {/* Area path */}
                  <path fill="url(#chartGradient)" d={chartData.areaPath} className="transition-all duration-300" />

                  {/* Line path */}
                  <path 
                    fill="none" 
                    stroke="#00FF41" 
                    strokeWidth="3.5" 
                    strokeLinecap="square" 
                    strokeLinejoin="miter" 
                    d={chartData.linePath} 
                    className="transition-all duration-300"
                  />

                  {/* Data Dots */}
                  <g>
                    {chartData.points.map((p, i) => {
                      const last = chartData.points.length - 1;
                      const sel = selectedPoint === i;
                      const showLabel = !sel && (i === 0 || i === last) && selectedPoint === null;
                      return (
                        <g
                          key={i}
                          className="cursor-pointer"
                          onClick={() => setSelectedPoint(sel ? null : i)}
                          role="button"
                          aria-label={`${sortedLogs[i].weight} kg em ${getShortDateLabel(sortedLogs[i].date)}`}
                        >
                          <circle cx={p.x} cy={p.y} r="16" fill="transparent" />
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={sel ? 7 : 5}
                            className={sel ? "fill-[#00FF41] stroke-white stroke-[2]" : "fill-[#111111] stroke-[#00FF41] stroke-[2.5]"}
                          />
                          {showLabel && (
                            <text x={p.x} y={p.y - 12} textAnchor="middle" className="fill-white font-mono text-[10px] font-black">
                              {sortedLogs[i].weight}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {selectedPoint !== null && chartData.points[selectedPoint] && (() => {
                      const p = chartData.points[selectedPoint];
                      const log = sortedLogs[selectedPoint];
                      const [d, t] = log.date.split(" ");
                      const [, m, dd] = d.split("-");
                      const line2 = `${dd}/${m}${t ? " às " + t : ""}`;
                      const w = 118;
                      const x = Math.min(Math.max(p.x - w / 2, 4), chartWidth - w - 4);
                      const above = p.y > 70;
                      const y = above ? p.y - 54 : p.y + 14;
                      return (
                        <g pointerEvents="none">
                          <rect x={x} y={y} width={w} height={40} fill="#0A0A0A" stroke="#00FF41" strokeWidth="1.5" />
                          <text x={x + w / 2} y={y + 17} textAnchor="middle" className="fill-white font-mono text-[13px] font-black">
                            {log.weight} kg
                          </text>
                          <text x={x + w / 2} y={y + 32} textAnchor="middle" className="fill-[#8c8c8c] font-mono text-[10px]">
                            {line2}
                          </text>
                        </g>
                      );
                    })()}
                  </g>

                  {/* Axis labels */}
                  <g className="axis">
                    {sortedLogs.map((log, index) => {
                      const x = paddingLeft + (index / (sortedLogs.length - 1)) * (chartWidth - paddingLeft - paddingRight);
                      return (
                        <text 
                          key={index} 
                          x={x} 
                          y={chartHeight - 12} 
                          textAnchor="middle" 
                          className="fill-muted font-mono text-[9px] font-bold uppercase"
                        >
                          {getShortDateLabel(log.date)}
                        </text>
                      );
                    })}
                  </g>
                </svg>
              </div>
            )}
          </div>

          {/* HISTORICAL REGISTRY TABLE */}
          <div className="glass p-6 rounded-none space-y-4 border-2 border-white/12">
            <h3 className="text-white font-black uppercase italic tracking-wider text-sm">Histórico Detalhado</h3>
            <div className="max-h-[220px] overflow-y-auto border border-line rounded-none divide-y divide-white/5 bg-black/10 font-mono">
              {sortedLogs.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted uppercase">Nenhum registro encontrado</div>
              ) : (
                sortedLogs.map((log) => {
                  const isEditing = editingLogId === log.id;
                  return (
                    <div key={log.id} className="p-3 text-xs text-white hover:bg-white/5 transition uppercase">
                      {isEditing ? (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full">
                          <input 
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="bg-black border border-line text-xs text-white px-2 py-1 outline-none font-mono flex-1"
                            required
                          />
                          <div className="flex items-center gap-1">
                            <input 
                              type="number"
                              step="0.1"
                              value={editWeight}
                              onChange={(e) => setEditWeight(e.target.value)}
                              className="bg-black border border-line text-xs text-white px-2 py-1 w-20 outline-none font-mono"
                              required
                            />
                            <span className="text-[10px] text-muted mr-2">KG</span>
                          </div>
                          <div className="flex items-center gap-1 self-end sm:self-auto">
                            <button 
                              type="button"
                              onClick={async () => {
                                const parsed = parseFloat(editWeight);
                                if (!isNaN(parsed) && parsed > 0 && editDate) {
                                  await onUpdateWeightLog(log.id, editDate, parsed);
                                  setEditingLogId(null);
                                } else {
                                  toast("Valores inválidos.");
                                }
                              }}
                              className="bg-[#00FF41] hover:bg-white text-black font-bold uppercase text-[9px] px-2.5 py-1.5 transition flex items-center justify-center"
                              title="Salvar"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              type="button"
                              onClick={() => setEditingLogId(null)}
                              className="bg-white/5 hover:bg-white/10 text-white font-bold uppercase text-[9px] px-2.5 py-1.5 transition border border-line flex items-center justify-center"
                              title="Cancelar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-between items-center w-full">
                          <span className="font-mono text-muted flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 bg-[#00FF41]/70 inline-block"></span>
                            {formatDateDisplay(log.date)}
                          </span>
                          <div className="flex items-center gap-3">
                            <b className="text-white font-mono">{log.weight} kg</b>
                            <div className="flex items-center gap-1">
                              {deletingLogId === log.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      await onDeleteWeightLog(log.id);
                                      setDeletingLogId(null);
                                    }}
                                    className="bg-red-600 hover:bg-red-700 text-white font-bold uppercase text-[9px] px-2 py-1 transition"
                                    title="Confirmar Exclusão"
                                  >
                                    Deletar?
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDeletingLogId(null);
                                    }}
                                    className="text-muted hover:text-white p-1 hover:bg-white/5 transition"
                                    title="Cancelar"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button 
                                    type="button"
                                    onClick={() => {
                                      setEditingLogId(log.id);
                                      setEditDate(log.date);
                                      setEditWeight(log.weight.toString());
                                      setDeletingLogId(null);
                                    }}
                                    className="text-[#00FF41] hover:text-white p-1 hover:bg-white/5 transition"
                                    title="Editar"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button 
                                    type="button"
                                    onClick={() => {
                                      setDeletingLogId(log.id);
                                    }}
                                    className="text-red-500 hover:text-white p-1 hover:bg-white/5 transition"
                                    title="Excluir"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: LOG FORM & METRICS */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* LOG WEIGHT FORM */}
          <form onSubmit={handleWeightSubmit} className="glass p-6 rounded-none space-y-4 border-2 border-white/12">
            <h3 className="text-xs font-black uppercase italic text-white tracking-wider flex items-center gap-1.5 border-b border-line pb-3">
              <Scale className="w-4 h-4 text-[#00FF41]" /> Registrar Peso do Dia
            </h3>

            <div className="space-y-3 font-mono">
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Selecione a Data</label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-muted block mb-1 font-sans">Peso Corporal (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Ex: 77.5"
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-[#00FF41] hover:bg-white text-black font-black uppercase italic py-3 rounded-none text-xs flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4 stroke-[3]" /> REGISTRAR PESO
            </button>
          </form>

          {/* TRAJECTORY SUMMARY CARD */}
          <div className="glass p-6 rounded-none space-y-4 border-2 border-white/12">
            <h3 className="text-white font-black uppercase italic tracking-wider text-sm">Resumo da Trajetória</h3>
            <div className="space-y-3">
              <div className="p-3 bg-white/[0.02] border border-line rounded-none flex items-center gap-3">
                <div className="p-2 bg-green-400/10 text-[#00FF41] border border-green-400/20 rounded-none">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono text-muted block uppercase font-bold">Variação Geral</span>
                  <b className="text-white text-xs block font-mono uppercase">
                    {weightDiff <= 0 ? "" : "+"}{weightDiff.toFixed(1)} kg desde fevereiro
                  </b>
                </div>
              </div>

              {/* Path way to goal */}
              <div className="p-4 bg-[#111111] border border-line rounded-none space-y-2">
                <div className="flex justify-between items-center">
                  <h4 className="text-white font-black uppercase italic tracking-wider text-xs">Meta Corporal: {targetWeight} kg</h4>
                  {!isEditingGoal && (
                    <button 
                      type="button" 
                      onClick={() => {
                        setGoalInput(targetWeight.toString());
                        setIsEditingGoal(true);
                      }}
                      className="text-[9px] font-mono text-[#00FF41] hover:underline uppercase font-bold"
                    >
                      [EDITAR]
                    </button>
                  )}
                </div>

                {isEditingGoal ? (
                  <form onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = parseFloat(goalInput);
                    if (!isNaN(parsed) && parsed > 0) {
                      onUpdateTargetWeight(parsed);
                      setIsEditingGoal(false);
                    }
                  }} className="flex items-center gap-1.5 pt-1.5 border-t border-line/30 font-mono">
                    <input 
                      type="number" 
                      step="0.1" 
                      value={goalInput} 
                      onChange={(e) => setGoalInput(e.target.value)}
                      className="bg-black border border-line text-xs text-white px-2 py-1.5 w-20 outline-none focus:border-[#00FF41]"
                      required
                    />
                    <button type="submit" className="bg-[#00FF41] hover:bg-white text-black font-bold uppercase text-[9px] px-2.5 py-1.5 transition">
                      SALVAR
                    </button>
                    <button type="button" onClick={() => setIsEditingGoal(false)} className="bg-white/5 hover:bg-white/10 text-white font-bold uppercase text-[9px] px-2 py-1.5 transition border border-line">
                      X
                    </button>
                  </form>
                ) : (
                  <p className="text-[10px] text-muted leading-relaxed uppercase font-mono">
                    {sortedLogs.length === 0 ? (
                      `Registre seu peso para começar a acompanhar seu progresso para a meta de ${targetWeight} kg.`
                    ) : hasReachedGoal ? (
                      currentWeight === targetWeight 
                        ? `Meta atingida exatamente! Parabéns por alcançar os ${targetWeight} kg! 🎉`
                        : `Meta ultrapassada! Objetivo era ${targetWeight} kg e seu peso atual é ${currentWeight} kg! Excelente progresso! 🔥`
                    ) : (
                      `Você está a ${Math.abs(currentWeight - targetWeight).toFixed(1)} kg de atingir sua meta de ${targetWeight} kg.`
                    )}
                  </p>
                )}

                <div className="w-full h-1.5 bg-white/10 rounded-none overflow-hidden mt-3">
                  <div className="h-full bg-[#00FF41] rounded-none" style={{ width: `${pctWay}%` }} />
                </div>
                <div className="flex justify-between text-[9px] text-[#00FF41] mt-1.5 font-mono uppercase font-bold">
                  <span>{pctWay}% do caminho</span>
                  <span>{targetWeight} kg</span>
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
