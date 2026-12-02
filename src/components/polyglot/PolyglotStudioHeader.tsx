import React from 'react';
import { GoogleIcon } from '../GoogleIcon';
import type { LangKey } from './polyglotConstants';

export interface PolyglotStudioHeaderProps {
  currentFocusedVoice: string;
  defaultVoiceByLang: Record<LangKey, string>;
  deckCount: number;
  onNewConversation: () => void;
  onOpenStudy: () => void;
  onOpenVoicesConfigTab?: () => void;
}

export const PolyglotStudioHeader: React.FC<PolyglotStudioHeaderProps> = ({
  currentFocusedVoice,
  defaultVoiceByLang,
  deckCount,
  onNewConversation,
  onOpenStudy,
  onOpenVoicesConfigTab,
}) => (
  <div className="lg:sticky lg:top-0 z-20 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-2">
    <header className="lg-glass-acrylic rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-500 dark:text-amber-400 shrink-0">
          <GoogleIcon name="translate" size={18} />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-bold text-primary font-display leading-snug">
            Chat Poliglota Multimodal
          </h1>
          <p className="text-[11px] text-secondary leading-snug mt-0.5">
            EN · IT · JA · Voz por card ({currentFocusedVoice})
          </p>
        </div>
      </div>

      {/* Barra de Ações Rápidas: Configurar Vozes + Nova Conversa + Área de Estudo */}
      <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2 w-full xl:w-auto">
        {onOpenVoicesConfigTab && (
          <button
            type="button"
            onClick={onOpenVoicesConfigTab}
            className="btn-matte btn-matte-dark min-h-11 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs text-secondary hover:text-primary font-medium cursor-pointer inline-flex items-center gap-1.5 transition-colors border border-[var(--border-subtle)] hover:border-amber-500/40"
            title="Configurar vozes favoritas no Catálogo de Vozes"
          >
            <GoogleIcon name="record_voice_over" size={15} className="text-amber-500 dark:text-amber-400" />
            <span className="font-mono text-[11px] text-primary">
              Vozes: {defaultVoiceByLang.en} · {defaultVoiceByLang.it} · {defaultVoiceByLang.ja}
            </span>
          </button>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onNewConversation}
            className="btn-matte btn-matte-dark btn-compact-touch min-h-11 px-3 sm:px-3.5 py-1.5 text-xs text-primary font-medium cursor-pointer inline-flex items-center gap-1.5"
            title="Iniciar Nova Conversa Limpa"
          >
            <GoogleIcon name="add" size={16} className="text-amber-500 dark:text-amber-400" />
            <span className="sm:hidden">Nova</span>
            <span className="hidden sm:inline">Nova Conversa</span>
          </button>

          <button
            type="button"
            onClick={onOpenStudy}
            className="btn-matte btn-matte-dark btn-compact-touch min-h-11 px-3 sm:px-3.5 py-1.5 text-xs text-primary font-medium cursor-pointer inline-flex items-center gap-1.5"
            title="Abrir Área de Estudo (Flashcards Deck)"
          >
            <GoogleIcon name="school" size={16} className="text-amber-500 dark:text-amber-400" />
            <span className="sm:hidden">Deck</span>
            <span className="hidden sm:inline">Área de Estudo</span>
            <span
              className={`font-bold px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                deckCount > 0
                  ? 'bg-amber-600 text-white'
                  : 'bg-[var(--surface-inset)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
              }`}
            >
              {deckCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  </div>
);
