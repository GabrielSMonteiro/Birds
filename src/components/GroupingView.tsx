import React, { useState, useEffect } from 'react';
import { useGame } from '../context/GameContext';
import { AnswerGroup } from '../types';
import { autoGroupAnswers, calculateRoundScores } from '../utils/grouping';
import { BirdAvatar } from './BirdAvatar';
import { Merge, Split, Check, Sparkles, Feather } from 'lucide-react';
import { sounds } from '../utils/audio';

export const GroupingView: React.FC = () => {
  const {
    room,
    players,
    answers,
    currentRound,
    isHost,
    confirmGroupingAndFly,
    updateAnswerGrouping,
  } = useGame();

  const [groups, setGroups] = useState<AnswerGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  // Inicializa pré-agrupamento inteligente
  useEffect(() => {
    if (answers.length > 0) {
      const initialGroups = autoGroupAnswers(answers, players);
      setGroups(initialGroups);
    }
  }, [answers, players]);

  // Calcula pontuação projetada com base nos grupos atuais
  const scorePreview = calculateRoundScores(groups, players);

  // Fundir grupo selecionado com outro
  const handleSelectToMerge = (targetGroupId: string) => {
    if (!isHost) return;

    if (!selectedGroupId) {
      setSelectedGroupId(targetGroupId);
      sounds.playPop();
      return;
    }

    if (selectedGroupId === targetGroupId) {
      setSelectedGroupId(null);
      return;
    }

    // Funde os dois grupos
    const sourceGroup = groups.find(g => g.id === selectedGroupId);
    const targetGroup = groups.find(g => g.id === targetGroupId);

    if (sourceGroup && targetGroup) {
      const mergedAnswers = [...targetGroup.answers, ...sourceGroup.answers];
      const remainingGroups = groups
        .filter(g => g.id !== selectedGroupId && g.id !== targetGroupId)
        .concat([
          {
            ...targetGroup,
            answers: mergedAnswers,
          },
        ])
        .sort((a, b) => b.answers.length - a.answers.length);

      setGroups(remainingGroups);
      setSelectedGroupId(null);
      updateAnswerGrouping(remainingGroups);
      sounds.playPop();
    }
  };

  // Desagrupar uma resposta específica para virar grupo próprio
  const handleSplitAnswer = (groupId: string, answerId: string) => {
    if (!isHost) return;

    const group = groups.find(g => g.id === groupId);
    if (!group || group.answers.length <= 1) return;

    const targetAnswer = group.answers.find(a => a.answerId === answerId);
    if (!targetAnswer) return;

    const updatedCurrentGroup = {
      ...group,
      answers: group.answers.filter(a => a.answerId !== answerId),
    };

    const newGroup: AnswerGroup = {
      id: `group-split-${Date.now().toString(36)}`,
      displayTitle: targetAnswer.text,
      answers: [targetAnswer],
    };

    const updatedGroups = groups
      .map(g => (g.id === groupId ? updatedCurrentGroup : g))
      .concat(newGroup)
      .sort((a, b) => b.answers.length - a.answers.length);

    setGroups(updatedGroups);
    updateAnswerGrouping(updatedGroups);
    sounds.playPop();
  };

  const handleConfirm = () => {
    if (!isHost) return;
    confirmGroupingAndFly(groups);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      {/* Cabeçalho da Mesa de Julgamento */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 space-y-2 text-center">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-flock-ochre rounded-full border-2 border-ink shadow-brutal-sm text-xs font-display font-black text-ink">
          <Sparkles size={14} /> Mesa de Julgamento do Bando
        </div>
        <h2 className="font-display font-black text-2xl md:text-3xl text-ink">
          &ldquo;{currentRound?.question_text}&rdquo;
        </h2>
        <p className="text-xs text-ink-light max-w-lg mx-auto">
          {isHost ? (
            <span>
              O sistema pré-agrupou sinônimos e erros de digitação. Como <strong>Host</strong>, você pode unir galhos parecidos antes de soltar os pássaros!
            </span>
          ) : (
            <span>O Host está revisando os galhos de respostas parecidas. Aguarde a confirmação!</span>
          )}
        </p>
      </div>

      {/* Lista de Galhos (Grupos de Respostas) */}
      <div className="space-y-3">
        {groups.map((group, idx) => {
          const isMajority = scorePreview.majorityGroupIds.includes(group.id);
          const isSelected = selectedGroupId === group.id;
          const penalty = isMajority ? 0 : group.answers.length >= 2 ? 1 : 2;

          return (
            <div
              key={group.id}
              className={`rounded-2xl border-3 border-ink shadow-brutal transition-all p-5 ${
                isMajority
                  ? 'bg-flock-green/15 border-flock-green'
                  : penalty === 1
                  ? 'bg-paper-card'
                  : 'bg-flock-coral/10 border-flock-coral'
              } ${isSelected ? 'ring-4 ring-flock-ochre scale-[1.01]' : ''}`}
            >
              {/* Topo do Galho */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink/10 pb-3 mb-3">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 bg-paper rounded-full border-2 border-ink shadow-brutal-sm font-display font-black text-xs flex items-center justify-center">
                    #{idx + 1}
                  </span>
                  <span className="font-handwriting font-bold text-2xl md:text-3xl text-ink">
                    {group.displayTitle}
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 bg-paper rounded-lg border border-ink">
                    {group.answers.length} {group.answers.length === 1 ? 'voto' : 'votos'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {/* Status da pontuação */}
                  {isMajority ? (
                    <span className="px-3 py-1 bg-flock-green text-paper rounded-full border-2 border-ink shadow-brutal-sm text-xs font-display font-black">
                      Seguiu o Bando (0 penalidade)
                    </span>
                  ) : penalty === 1 ? (
                    <span className="px-3 py-1 bg-flock-sand text-ink rounded-full border-2 border-ink shadow-brutal-sm text-xs font-display font-bold">
                      Minoria (+1 pássaro)
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-flock-coral text-paper rounded-full border-2 border-ink shadow-brutal-sm text-xs font-display font-black">
                      Pássaro Solitário (+2 pássaros)
                    </span>
                  )}

                  {/* Botão de Fundir (Host) */}
                  {isHost && (
                    <button
                      onClick={() => handleSelectToMerge(group.id)}
                      className={`p-2 rounded-xl border-2 border-ink text-xs font-display font-bold flex items-center gap-1 transition-all ${
                        isSelected
                          ? 'bg-flock-ochre shadow-none'
                          : 'bg-paper hover:bg-flock-sand shadow-brutal-sm active:translate-y-0.5'
                      }`}
                      title="Fundir este galho com outro"
                    >
                      <Merge size={14} />
                      <span className="hidden sm:inline">
                        {isSelected ? 'Selecionado' : 'Fundir'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Lista de Respostas / Jogadores no Galho */}
              <div className="flex flex-wrap gap-2">
                {group.answers.map((ans) => (
                  <div
                    key={ans.answerId}
                    className="flex items-center gap-2 bg-paper px-3 py-1.5 rounded-xl border-2 border-ink shadow-brutal-sm"
                  >
                    <BirdAvatar type={ans.playerAvatar} size="sm" />
                    <div>
                      <span className="font-handwriting text-lg text-ink font-bold block leading-none">
                        &ldquo;{ans.text}&rdquo;
                      </span>
                      <span className="text-[10px] text-ink-light font-bold">
                        por {ans.playerName}
                      </span>
                    </div>

                    {isHost && group.answers.length > 1 && (
                      <button
                        onClick={() => handleSplitAnswer(group.id, ans.answerId)}
                        title="Separar esta resposta em um novo galho"
                        className="ml-1 p-1 hover:bg-flock-sand rounded text-ink-light hover:text-ink transition-colors"
                      >
                        <Split size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Botão de Confirmação do Host */}
      <div className="pt-2">
        {isHost ? (
          <button
            onClick={handleConfirm}
            className="w-full py-4 px-6 bg-flock-coral hover:bg-red-500 text-paper font-display font-black text-xl rounded-2xl border-3 border-ink shadow-brutal flex items-center justify-center gap-3 active:translate-y-1 active:shadow-none transition-all"
          >
            <Check size={24} />
            <span>Confirmar e Soltar os Pássaros!</span>
            <Feather size={20} />
          </button>
        ) : (
          <div className="p-4 bg-flock-sand/60 rounded-2xl border-2 border-ink text-center font-display font-bold text-ink">
            Aguardando o Host confirmar os galhos para soltar os pássaros...
          </div>
        )}
      </div>
    </div>
  );
};
