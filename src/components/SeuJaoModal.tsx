import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Lock, X } from 'lucide-react';
import { BAIT_BY_ID, ROD_BY_ID } from '../game/catalog';
import { getLevelFromTotalXp } from '../game/progression';
import { JAO_QUESTS, QUEST_BY_ID, QuestDef } from '../game/quests';
import { SaveData } from '../game/types';

interface SeuJaoModalProps {
  save: SaveData;
  onAcceptQuest: (questId: string) => void;
  onClaimQuest: (questId: string) => void;
  onAbandonQuest: () => void;
  onClose: () => void;
}

type FilterTab = 'disponiveis' | 'concluidas' | 'todas';

function isQuestReady(q: QuestDef, save: SaveData, level: number): boolean {
  if (save.activeQuestId !== q.id) return false;
  if (q.type === 'reach_level') return level >= q.target;
  return save.activeQuestProgress >= q.target;
}

function getQuestProgressValue(q: QuestDef, save: SaveData, level: number): number {
  if (save.completedQuestIds.includes(q.id)) return q.target;
  if (q.type === 'reach_level') return Math.min(q.target, level);
  if (save.activeQuestId === q.id) return Math.min(q.target, save.activeQuestProgress);
  return 0;
}

export function SeuJaoModal({
  save,
  onAcceptQuest,
  onClaimQuest,
  onAbandonQuest,
  onClose,
}: SeuJaoModalProps) {
  const [filter, setFilter] = useState<FilterTab>('disponiveis');
  const lvlInfo = getLevelFromTotalXp(save.xp);
  const completedCount = save.completedQuestIds.length;
  // Flexible tier unlocking: player can always choose up to 6 quests ahead of their completed count
  const maxUnlockedIndex = completedCount + 6;
  const activeQuest = save.activeQuestId ? QUEST_BY_ID[save.activeQuestId] ?? null : null;

  const filteredQuests = useMemo(() => {
    if (filter === 'concluidas') {
      return JAO_QUESTS.filter((q) => save.completedQuestIds.includes(q.id));
    }
    if (filter === 'todas') {
      return JAO_QUESTS;
    }
    // Disponíveis: active quest first, then unlocked incomplete quests
    const incomplete = JAO_QUESTS.filter(
      (q) => !save.completedQuestIds.includes(q.id) && q.index <= maxUnlockedIndex
    );
    if (activeQuest && !incomplete.some((q) => q.id === activeQuest.id)) {
      return [activeQuest, ...incomplete];
    }
    return incomplete.sort((a, b) => {
      if (a.id === save.activeQuestId) return -1;
      if (b.id === save.activeQuestId) return 1;
      return a.index - b.index;
    });
  }, [filter, save.completedQuestIds, save.activeQuestId, maxUnlockedIndex, activeQuest]);

  const greetingLine = activeQuest
    ? isQuestReady(activeQuest, save, lvlInfo.level)
      ? `"Excelente trabalho! Pode resgatar sua recompensa da missão #${activeQuest.index}."`
      : `"Firme na linha! Tá fazendo a missão #${activeQuest.index}: ${activeQuest.title}."`
    : completedCount === JAO_QUESTS.length
    ? '"Você virou lenda do rio! Completou todas as minhas 50 missões."'
    : '"Fala, pescador! Escolhe uma missão aí que eu pago bem e tenho varas exclusivas que o Seu Zé não vende."';

  return (
    <div className="shop-backdrop-in fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      <div className="shop-panel-in flex h-full max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border-2 border-[#a87f3d] bg-[#211710] text-[#f3ebdc] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#4a3624] bg-[#2c1f15] px-5 py-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-[#f6eedb]">Cabana do Seu Jão</h2>
            <p className="mt-0.5 text-xs italic leading-snug text-[#d6c29b]">{greetingLine}</p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#e6b960]">
              Missões: {completedCount}/50 · Nível {lvlInfo.level}/100
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#5f4731] bg-[#38281b] text-[#f0e5d1] hover:bg-[#493424]"
            aria-label="Fechar cabana do Seu Jão"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter tabs */}
        <div className="flex items-center gap-1.5 border-b border-[#3d2c1e] bg-[#261b12] px-4 py-2 sm:px-5">
          {(
            [
              ['disponiveis', 'Disponíveis'],
              ['concluidas', `Concluídas (${completedCount})`],
              ['todas', 'Todas (50)'],
            ] as Array<[FilterTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`h-8 shrink-0 rounded-md px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                filter === id
                  ? 'bg-[#b58333] text-[#1c130a]'
                  : 'text-[#d2c3a8] hover:bg-[#362619]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Quest list */}
        <div className="wood-scroll flex-1 overflow-y-auto p-3.5 sm:p-4">
          {filteredQuests.length === 0 ? (
            <div className="rounded-lg border border-[#4a3624] bg-[#291d14] px-5 py-10 text-center text-xs text-[#c7b38f]">
              {filter === 'concluidas'
                ? 'Você ainda não concluiu nenhuma missão do Seu Jão.'
                : 'Todas as missões desta lista já foram concluídas!'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filteredQuests.map((q) => {
                const done = save.completedQuestIds.includes(q.id);
                const isActive = save.activeQuestId === q.id;
                const ready = isQuestReady(q, save, lvlInfo.level);
                const unlocked = done || isActive || q.index <= maxUnlockedIndex;
                const prog = getQuestProgressValue(q, save, lvlInfo.level);
                const pct = Math.max(0, Math.min(100, (prog / q.target) * 100));
                const rewardRod = q.reward.rodId ? ROD_BY_ID[q.reward.rodId] : null;
                const rewardLure = q.reward.lureId ? BAIT_BY_ID[q.reward.lureId] : null;

                return (
                  <div
                    key={q.id}
                    className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                      ready
                        ? 'border-[#e8c166] bg-[#362717]'
                        : isActive
                        ? 'border-[#cfa052] bg-[#2f2318]'
                        : done
                        ? 'border-[#3e5444] bg-[#1e2a22]'
                        : !unlocked
                        ? 'border-[#382b20] bg-[#1f1711] opacity-75'
                        : 'border-[#4a3624] bg-[#291d14]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[10px] font-bold text-[#d8ab5e]">
                            #{q.index}
                          </span>
                          <h3 className="font-display text-base font-bold leading-tight text-[#f6eedb]">
                            {q.title}
                          </h3>
                        </div>
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#7fc494]" />
                        ) : !unlocked ? (
                          <Lock className="h-4 w-4 shrink-0 text-[#8a7a64]" />
                        ) : (rewardRod || rewardLure) ? (
                          <Award className="h-4 w-4 shrink-0 text-[#ffd26a]" />
                        ) : null}
                      </div>

                      <p className="mt-1 text-xs leading-snug text-[#cbbca1]">{q.description}</p>

                      {/* Progress bar for active or completed quests */}
                      {(isActive || done) && (
                        <div className="mt-2.5">
                          <div className="mb-0.5 flex justify-between font-mono text-[10px] tabular-nums text-[#dfd0b4]">
                            <span>Progresso</span>
                            <span>
                              {prog}/{q.target}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a130c]">
                            <div
                              className="h-full origin-left transition-transform"
                              style={{
                                transform: `scaleX(${Math.max(0.02, pct / 100)})`,
                                backgroundColor: done || ready ? '#6fc988' : '#d8a644',
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Rewards */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
                        <span className="font-mono text-[#e6ba62]">+R$ {q.reward.money}</span>
                        <span className="text-[#6e5a42]">·</span>
                        <span className="font-mono text-[#9ad4ab]">+{q.reward.xp} XP</span>
                        {rewardRod && (
                          <span className="rounded border border-[#e6ba62]/70 bg-[#4a2617] px-1.5 py-0.5 text-[10px] font-bold text-[#ffd985]">
                            Exclusiva: {rewardRod.name}
                          </span>
                        )}
                        {rewardLure && (
                          <span className="rounded border border-[#72c48c]/70 bg-[#1c3829] px-1.5 py-0.5 text-[10px] font-bold text-[#b8f0c8]">
                            Exclusiva: {rewardLure.name}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3">
                      {done ? (
                        <button
                          disabled
                          className="h-9 w-full rounded-lg border border-[#3e5947] bg-[#1a2920] text-xs font-semibold text-[#9dd0ab]"
                        >
                          Concluída
                        </button>
                      ) : ready ? (
                        <button
                          onClick={() => onClaimQuest(q.id)}
                          className="h-9 w-full rounded-lg border border-[#f5d47a] bg-[#b58333] text-xs font-bold text-[#1c130a] hover:bg-[#cc963d] active:scale-[0.98]"
                        >
                          Resgatar Recompensa
                        </button>
                      ) : isActive ? (
                        <button
                          onClick={onAbandonQuest}
                          className="h-9 w-full rounded-lg border border-[#6a4c32] bg-[#362518] text-xs font-semibold text-[#e6d3b3] hover:bg-[#463020]"
                        >
                          Em andamento (Trocar)
                        </button>
                      ) : !unlocked ? (
                        <button
                          disabled
                          className="h-9 w-full cursor-not-allowed rounded-lg border border-[#3a2d22] bg-[#241b14] text-xs font-medium text-[#8a7a64]"
                        >
                          Conclua mais missões antes
                        </button>
                      ) : (
                        <button
                          onClick={() => onAcceptQuest(q.id)}
                          className="h-9 w-full rounded-lg border border-[#cfa052] bg-[#3e2d1e] text-xs font-semibold text-[#f5eedf] hover:bg-[#4f3a26] active:scale-[0.98]"
                        >
                          {activeQuest ? 'Trocar para esta missão' : 'Aceitar missão'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
