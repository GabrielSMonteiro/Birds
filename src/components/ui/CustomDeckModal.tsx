import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  Trash2,
  Pencil,
  Check,
  Download,
  Upload,
  Link2,
  UserPlus,
  ListPlus,
  AlertCircle,
} from 'lucide-react';
import { TactileButton } from './TactileButton';
import { TactileCard } from './TactileCard';
import {
  addBulkCustomQuestions,
  addCustomQuestion,
  encodeDeckToParam,
  exportCustomQuestionsJson,
  getCustomQuestions,
  importCustomQuestionsJson,
  MAX_CUSTOM_QUESTION_LENGTH,
  MAX_IMPORT_JSON_BYTES,
  removeCustomQuestion,
  subscribeCustomQuestions,
  updateCustomQuestion,
  type CustomQuestion,
} from '../../utils/customQuestions';
import { PLAYER_PLACEHOLDER } from '../../utils/questionTemplates';
import { playPop } from '../../utils/sound';

interface CustomDeckModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AddModeTab = 'single' | 'bulk';

export const CustomDeckModal: React.FC<CustomDeckModalProps> = ({ isOpen, onClose }) => {
  const [questions, setQuestions] = useState<CustomQuestion[]>(() => getCustomQuestions());
  const [tab, setTab] = useState<AddModeTab>('single');
  const [singleText, setSingleText] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuestions(getCustomQuestions());
    setFeedback(null);
    return subscribeCustomQuestions(() => {
      setQuestions(getCustomQuestions());
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const showFeedback = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleText.trim()) return;
    const res = addCustomQuestion(singleText);
    setQuestions(res.list);
    if (res.added) {
      playPop();
      setSingleText('');
      showFeedback('ok', 'Card adicionado ao seu baralho!');
    } else {
      showFeedback('err', 'Essa pergunta já existe no seu baralho.');
    }
  };

  const handleAddBulk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkText.trim()) return;
    const res = addBulkCustomQuestions(bulkText);
    setQuestions(res.list);
    if (res.addedCount > 0) {
      playPop();
      setBulkText('');
      showFeedback(
        'ok',
        `${res.addedCount} ${res.addedCount === 1 ? 'card adicionado' : 'cards adicionados'} ao baralho!`
      );
    } else {
      showFeedback('err', 'Nenhuma pergunta nova encontrada (linhas vazias ou repetidas).');
    }
  };

  const handleStartEdit = (q: CustomQuestion) => {
    setEditingId(q.id);
    setEditingText(q.text);
  };

  const handleSaveEdit = (id: string) => {
    if (!editingText.trim()) return;
    const next = updateCustomQuestion(id, editingText);
    setQuestions(next);
    setEditingId(null);
    setEditingText('');
    playPop();
  };

  const handleRemove = (id: string) => {
    const next = removeCustomQuestion(id);
    setQuestions(next);
    if (editingId === id) {
      setEditingId(null);
      setEditingText('');
    }
  };

  const handleCopyShareLink = async () => {
    if (questions.length === 0) {
      showFeedback('err', 'Adicione ao menos um card antes de compartilhar.');
      return;
    }
    const { param, includedCount, truncated } = encodeDeckToParam(questions);
    if (!param) {
      showFeedback('err', 'Não foi possível gerar o link do baralho.');
      return;
    }
    const shareUrl = `${window.location.origin}/?deck=${param}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      playPop();
      showFeedback(
        'ok',
        truncated
          ? `Link copiado com ${includedCount} cards (limite da URL)! Mande para a turma.`
          : `Link com ${includedCount} ${includedCount === 1 ? 'card' : 'cards'} copiado! Mande no WhatsApp.`
      );
    } catch {
      showFeedback('err', 'Não foi possível copiar o link automaticamente.');
    }
  };

  const handleInsertPlaceholder = () => {
    playPop();
    if (tab === 'single') {
      setSingleText((prev) => {
        const sep = prev.length > 0 && !prev.endsWith(' ') ? ' ' : '';
        return `${prev}${sep}${PLAYER_PLACEHOLDER}`.slice(0, MAX_CUSTOM_QUESTION_LENGTH);
      });
    } else {
      setBulkText((prev) => {
        const sep = prev.length > 0 && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : '';
        return `${prev}${sep}${PLAYER_PLACEHOLDER}`;
      });
    }
  };

  const handleExport = () => {
    if (questions.length === 0) {
      showFeedback('err', 'Adicione ao menos um card antes de exportar.');
      return;
    }
    try {
      const json = exportCustomQuestionsJson(questions);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'meus-cards-voe-junto.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      playPop();
      showFeedback('ok', 'Arquivo JSON exportado com sucesso.');
    } catch {
      showFeedback('err', 'Não foi possível exportar o arquivo.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_JSON_BYTES) {
      showFeedback('err', 'Arquivo muito grande. O limite para importação é de 500 KB.');
      return;
    }
    try {
      const content = await file.text();
      const res = importCustomQuestionsJson(content);
      setQuestions(res.list);
      if (res.importedCount > 0) {
        playPop();
        showFeedback(
          'ok',
          `${res.importedCount} ${res.importedCount === 1 ? 'card importado' : 'cards importados'}!`
        );
      } else {
        showFeedback('err', 'Nenhum card novo encontrado no arquivo.');
      }
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Arquivo JSON inválido.'
      );
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-ink/55 flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ scale: 0.94, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] flex flex-col"
          >
            <TactileCard className="p-4 sm:p-5 flex flex-col gap-3.5 max-h-[88dvh]" size="lg">
              {/* Cabeçalho */}
              <div className="flex items-start justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-btn bg-sand border border-sepia/45 flex items-center justify-center shrink-0 p-1">
                    <img
                      src="/art/icon-deck.webp"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-lg text-ink leading-tight">
                      Meus Cards
                    </h3>
                    <p className="text-xs font-sans text-ink-muted">
                      {questions.length}{' '}
                      {questions.length === 1 ? 'pergunta salva' : 'perguntas salvas'} neste dispositivo
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar Meus Cards"
                  className="p-1.5 rounded-btn border border-sepia bg-sand hover:bg-nest/30 text-ink transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Abas: Adicionar 1 vs Em lote */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-sand rounded-btn border border-sepia/25 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setTab('single');
                    setFeedback(null);
                  }}
                  className={[
                    'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-display font-bold text-xs transition-all cursor-pointer',
                    tab === 'single'
                      ? 'bg-surface text-ink border border-sepia shadow-hard-xs'
                      : 'text-ink-muted hover:text-ink',
                  ].join(' ')}
                >
                  <Plus size={13} />
                  <span>Adicionar 1 card</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('bulk');
                    setFeedback(null);
                  }}
                  className={[
                    'flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg font-display font-bold text-xs transition-all cursor-pointer',
                    tab === 'bulk'
                      ? 'bg-surface text-ink border border-sepia shadow-hard-xs'
                      : 'text-ink-muted hover:text-ink',
                  ].join(' ')}
                >
                  <ListPlus size={13} />
                  <span>Colar vários (1 por linha)</span>
                </button>
              </div>

              {/* Formulário de adição */}
              {tab === 'single' ? (
                <form onSubmit={handleAddSingle} className="space-y-1.5 shrink-0">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={singleText}
                      maxLength={MAX_CUSTOM_QUESTION_LENGTH}
                      onChange={(e) => {
                        setSingleText(e.target.value);
                        if (feedback) setFeedback(null);
                      }}
                      placeholder="Ex.: Qual superpoder combinaria com {JOGADOR}?"
                      className="flex-1 min-w-0 h-10 px-3 font-sans text-sm text-ink bg-sand border-[1.5px] border-sepia rounded-btn outline-none placeholder:text-ink-muted/70 focus:ring-2 focus:ring-nest"
                    />
                    <TactileButton
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!singleText.trim()}
                      className="h-10 px-3.5 py-0 shrink-0"
                    >
                      <Plus size={15} />
                      <span>Adicionar</span>
                    </TactileButton>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-sans text-ink-muted">
                      Use <code className="px-1 py-0.5 rounded bg-sand text-ink font-bold">{'{JOGADOR}'}</code> para sortear um nome da sala.
                    </span>
                    <button
                      type="button"
                      onClick={handleInsertPlaceholder}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sand hover:bg-nest/30 border border-sepia/40 font-display font-bold text-[11px] text-ink transition-colors cursor-pointer shrink-0"
                    >
                      <UserPlus size={11} />
                      <span>Inserir {'{JOGADOR}'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleAddBulk} className="space-y-2 shrink-0">
                  <textarea
                    value={bulkText}
                    onChange={(e) => {
                      setBulkText(e.target.value);
                      if (feedback) setFeedback(null);
                    }}
                    rows={4}
                    placeholder={
                      'Cole uma pergunta por linha:\nQual superpoder combinaria com {JOGADOR}?\nMelhor comida de madrugada?\nQual gíria todo mundo aqui repete?'
                    }
                    className="w-full p-2.5 font-sans text-xs sm:text-sm text-ink bg-sand border-[1.5px] border-sepia rounded-btn outline-none resize-none placeholder:text-ink-muted/70 focus:ring-2 focus:ring-nest"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleInsertPlaceholder}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sand hover:bg-nest/30 border border-sepia/40 font-display font-bold text-[11px] text-ink transition-colors cursor-pointer shrink-0"
                    >
                      <UserPlus size={11} />
                      <span>Inserir {'{JOGADOR}'}</span>
                    </button>
                    <TactileButton
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!bulkText.trim()}
                      className="h-9 px-3.5 py-0 shrink-0"
                    >
                      <ListPlus size={14} />
                      <span>Adicionar lote</span>
                    </TactileButton>
                  </div>
                </form>
              )}

              {/* Feedback de ação */}
              {feedback && (
                <div
                  className={[
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-btn border text-xs font-sans font-semibold shrink-0',
                    feedback.type === 'ok'
                      ? 'bg-flow-green-soft border-flow-green text-flow-green'
                      : 'bg-rebel-coral-soft border-rebel-coral text-ink',
                  ].join(' ')}
                >
                  {feedback.type === 'ok' ? (
                    <Check size={14} strokeWidth={3} className="shrink-0" />
                  ) : (
                    <AlertCircle size={14} className="text-rebel-coral shrink-0" />
                  )}
                  <span>{feedback.msg}</span>
                </div>
              )}

              {/* Lista de cards salvos */}
              <div className="flex-1 min-h-[140px] max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
                {questions.length === 0 ? (
                  <div className="h-full min-h-[130px] rounded-btn border border-dashed border-sepia/35 bg-sand/50 flex flex-col items-center justify-center text-center p-4 gap-1">
                    <img
                      src="/art/icon-deck.webp"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-8 h-8 object-contain opacity-80"
                    />
                    <p className="font-display font-bold text-sm text-ink">
                      Nenhum card pessoal ainda
                    </p>
                    <p className="text-xs font-sans text-ink-muted max-w-xs">
                      Crie perguntas com piadas internas da turma para jogar no modo Meus Cards ou Misturado.
                    </p>
                  </div>
                ) : (
                  questions.map((q) => {
                    const isEditing = editingId === q.id;
                    return (
                      <div
                        key={q.id}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-btn bg-surface border border-sepia/30 shadow-hard-xs"
                      >
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleSaveEdit(q.id);
                            }}
                            className="flex-1 flex items-center gap-1.5 min-w-0"
                          >
                            <input
                              type="text"
                              value={editingText}
                              maxLength={MAX_CUSTOM_QUESTION_LENGTH}
                              onChange={(e) => setEditingText(e.target.value)}
                              autoFocus
                              className="flex-1 min-w-0 px-2 py-1 text-xs sm:text-sm font-sans text-ink bg-sand border border-sepia rounded outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Salvar alteração"
                              className="p-1.5 rounded bg-flow-green text-white cursor-pointer"
                            >
                              <Check size={13} strokeWidth={3} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancelar edição"
                              className="p-1.5 rounded bg-sand text-ink-muted cursor-pointer"
                            >
                              <X size={13} />
                            </button>
                          </form>
                        ) : (
                          <>
                            <p className="flex-1 min-w-0 text-xs sm:text-sm font-sans text-ink leading-snug break-words">
                              {q.text}
                            </p>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(q)}
                                title="Editar pergunta"
                                aria-label="Editar pergunta"
                                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-sand transition-colors cursor-pointer"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemove(q.id)}
                                title="Remover pergunta"
                                aria-label="Remover pergunta"
                                className="p-1.5 rounded-lg text-ink-muted hover:text-rebel-coral hover:bg-rebel-coral-soft transition-colors cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Rodapé: Compartilhar Link + Importar / Exportar JSON + Fechar */}
              <div className="pt-2 border-t border-sepia/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    disabled={questions.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-btn bg-nest-soft hover:bg-nest/40 border border-sepia/45 text-[11px] font-display font-bold text-ink transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <Link2 size={12} />
                    <span>Copiar Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-btn bg-sand hover:bg-nest/25 border border-sepia/30 text-[11px] font-display font-bold text-ink transition-colors cursor-pointer"
                  >
                    <Upload size={12} />
                    <span>Importar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={questions.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-btn bg-sand hover:bg-nest/25 border border-sepia/30 text-[11px] font-display font-bold text-ink transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <Download size={12} />
                    <span>JSON</span>
                  </button>
                </div>

                <TactileButton
                  variant="secondary"
                  size="sm"
                  onClick={onClose}
                  className="h-9 px-4 py-0"
                >
                  Pronto
                </TactileButton>
              </div>
            </TactileCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
