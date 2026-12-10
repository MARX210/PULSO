import React from "react";
import { X } from "lucide-react";

export interface AppNotification {
  id: number;
  type: string;
  title: string;
  body: string;
  go: string | null;
  read: boolean;
  created_at: string;
}

const ICONS: Record<string, [string, string]> = {
  away: ["#FFC83D", "!"],
  pend: ["#FFC83D", "?"],
  broke: ["#FF3E3E", "!"],
  medal: ["#00FF41", "★"],
  sec: ["#5AB0FF", "✓"],
  welcome: ["#00FF41", "p"]
};

function when(iso: string) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const days = Math.floor(h / 24);
  if (days === 1) return "ontem";
  if (days < 7) return `há ${days} dias`;
  return d.toLocaleDateString("pt-BR");
}

interface Props {
  items: AppNotification[];
  onClose: () => void;
  onOpen: (n: AppNotification) => void;
  onReadAll: () => void;
  onClear: () => void;
}

export default function NotificationsPanel({ items, onClose, onOpen, onReadAll, onClear }: Props) {
  const unread = items.filter((n) => !n.read).length;
  return (
    <div className="fixed inset-0 z-[60] bg-black/75 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-[#111] border border-line p-5 max-h-[88vh] overflow-y-auto animate-fade"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Notificações"
      >
        <div className="flex justify-between items-center mb-1">
          <h3 className="text-lg font-black italic uppercase text-white">Notificações</h3>
          <button onClick={onClose} className="w-11 h-11 flex items-center justify-center text-white" aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-muted text-xs mb-3">{unread ? `${unread} ${unread === 1 ? "nova" : "novas"} · toque para abrir` : "Tudo lido ✓"}</p>

        {items.length === 0 ? (
          <div className="border border-dashed border-line p-6 text-center text-muted font-mono text-xs uppercase">Nenhuma notificação.</div>
        ) : (
          <>
            <div className="space-y-2">
              {items.map((n) => {
                const [color, sym] = ICONS[n.type] || ["#00FF41", "•"];
                return (
                  <button
                    key={n.id}
                    onClick={() => onOpen(n)}
                    className={`relative w-full text-left flex gap-3 items-start p-3 border transition ${
                      n.read ? "border-line bg-[#161616]" : "border-[#00FF41]/45 bg-[#00FF41]/5"
                    }`}
                  >
                    <span className="w-8 h-8 flex-none flex items-center justify-center font-black text-black" style={{ background: color }}>
                      {sym}
                    </span>
                    <span className="flex-1 min-w-0 pr-3">
                      <b className="block text-white text-[13px]">{n.title}</b>
                      <span className="block text-[#cfcfcf] text-xs mt-0.5">{n.body}</span>
                      <small className="block text-muted font-mono text-[10px] mt-1">{when(n.created_at)}</small>
                    </span>
                    {!n.read && <span className="absolute top-3 right-3 w-2 h-2 rounded-full bg-[#00FF41]" />}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                onClick={onReadAll}
                disabled={!unread}
                className="min-h-11 border border-line text-white font-mono text-[11px] font-bold uppercase disabled:opacity-40"
              >
                Marcar como lidas
              </button>
              <button onClick={onClear} className="min-h-11 border border-[#FF3E3E]/50 text-[#FF3E3E] font-mono text-[11px] font-bold uppercase">
                Apagar todas
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
