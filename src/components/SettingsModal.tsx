import React, { useState } from 'react';
import { X, Database, Check, RefreshCw, ExternalLink } from 'lucide-react';
import { supabaseUrl, supabaseAnonKey, updateSupabaseConfig, clearSupabaseConfig, isSupabaseConfigured } from '../lib/supabase';
import { sounds } from '../utils/audio';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [url, setUrl] = useState(supabaseUrl);
  const [key, setKey] = useState(supabaseAnonKey);
  const [copiedSql, setCopiedSql] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSupabaseConfig(url, key);
  };

  const handleClear = () => {
    clearSupabaseConfig();
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-paper-card w-full max-w-lg rounded-3xl border-3 border-ink shadow-brutal p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b-2 border-ink/10 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-flock-sand rounded-xl border-2 border-ink shadow-brutal-sm">
              <Database size={20} className="text-ink" />
            </div>
            <h3 className="font-display font-black text-xl text-ink">
              Configurações do Jogo
            </h3>
          </div>
          <button
            onClick={() => {
              sounds.playPop();
              onClose();
            }}
            className="p-1.5 hover:bg-flock-sand rounded-xl border border-transparent hover:border-ink transition-all text-ink"
          >
            <X size={20} />
          </button>
        </div>

        {/* Status atual */}
        <div className="p-3.5 bg-paper rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center justify-between text-xs font-display font-bold">
          <span>Modo de Conexão:</span>
          {isSupabaseConfigured ? (
            <span className="px-2.5 py-1 bg-flock-green text-paper rounded-full border border-ink shadow-brutal-sm">
              ● Supabase Ativo
            </span>
          ) : (
            <span className="px-2.5 py-1 bg-flock-sand text-ink rounded-full border border-ink shadow-brutal-sm">
              ● Modo Local (Múltiplas Abas)
            </span>
          )}
        </div>

        {/* Formulário Supabase */}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-display font-bold uppercase text-ink-light block">
              Supabase Project URL
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://xyzcompany.supabase.co"
              className="w-full px-3.5 py-2.5 bg-paper rounded-xl border-2 border-ink shadow-brutal-sm font-sans text-sm text-ink focus:outline-none focus:ring-2 focus:ring-flock-ochre"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-display font-bold uppercase text-ink-light block">
              Supabase Anon Public Key
            </label>
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              className="w-full px-3.5 py-2.5 bg-paper rounded-xl border-2 border-ink shadow-brutal-sm font-sans text-sm text-ink focus:outline-none focus:ring-2 focus:ring-flock-ochre"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 py-3 px-4 bg-flock-green hover:bg-emerald-600 text-paper font-display font-black text-sm rounded-xl border-2 border-ink shadow-brutal-sm flex items-center justify-center gap-1.5 active:translate-y-0.5 transition-all"
            >
              <Check size={16} /> Salvar e Conectar
            </button>

            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={handleClear}
                className="py-3 px-4 bg-paper hover:bg-flock-coral hover:text-paper font-display font-bold text-sm text-flock-coral rounded-xl border-2 border-ink shadow-brutal-sm transition-all"
              >
                Desconectar
              </button>
            )}
          </div>
        </form>

        <div className="p-3 bg-flock-sand/40 rounded-xl border border-ink/30 text-xs text-ink-light space-y-1.5">
          <div className="font-bold text-ink flex items-center gap-1">
            <span>💡 Dica de Hospedagem Grátis</span>
          </div>
          <p>
            O script SQL com as 4 tabelas e o Realtime está em <code>supabase/schema.sql</code> pronto para colar no SQL Editor do Supabase.
          </p>
        </div>
      </div>
    </div>
  );
};
