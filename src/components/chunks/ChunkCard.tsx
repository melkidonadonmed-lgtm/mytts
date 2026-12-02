import React from 'react';
import {
  Volume2,
  RotateCcw,
  Sparkles,
  Pause,
  Copy,
  Check,
  BookOpen,
  Trash2,
  Loader2,
} from 'lucide-react';
import type { ChunkItem } from '../../types/chunks';

export interface ChunkCardProps {
  item: ChunkItem;
  isSpeaking: boolean;
  isDrilling: boolean;
  isCached: boolean;
  isLoadingNeural: boolean;
  isCopied: boolean;
  isAddedFlashcard: boolean;
  onSendToFlashcard: (item: ChunkItem) => void;
  onDeleteCustomChunk: (id: string) => void;
  onCopy: (text: string, id: string) => void;
  onSpeakNeural: (text: string, id: string) => void;
  onSpeakNative: (text: string, id: string) => void;
  onToggleLoopDrill: (text: string, id: string) => void;
}

export const ChunkCard: React.FC<ChunkCardProps> = ({
  item,
  isSpeaking,
  isDrilling,
  isCached,
  isLoadingNeural,
  isCopied,
  isAddedFlashcard,
  onSendToFlashcard,
  onDeleteCustomChunk,
  onCopy,
  onSpeakNeural,
  onSpeakNative,
  onToggleLoopDrill,
}) => (
  <article
    className={`relative rounded-2xl border p-4 transition-colors duration-200 flex flex-col justify-between gap-3 ${
      isDrilling
        ? 'card-matte-active ring-1 ring-amber-400/50'
        : 'card-matte'
    }`}
  >
    <div>
      {/* Cabeçalho do Card */}
      <div className="flex items-center justify-between gap-2 mb-2 min-h-11">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap text-secondary bg-[var(--surface-inset)] px-2 py-0.5 rounded-md border border-[var(--border-subtle)]">
            {item.context}
          </span>
          {isCached && (
            <span
              className="text-[9px] font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded border border-emerald-400/25 flex items-center gap-0.5"
              title="Áudio persistido no cache local IndexedDB (0ms de latência)"
            >
              <span>CACHE 0ms</span>
            </span>
          )}
          {item.isCustom && (
            <span className="text-[9px] font-mono text-amber-700 dark:text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded border border-amber-400/20">
              Salvo na Nuvem
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSendToFlashcard(item)}
            className={`min-h-11 px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              isAddedFlashcard
                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                : 'bg-[var(--surface-inset)] hover:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-[var(--border-subtle)] hover:border-amber-500/35'
            }`}
            title="Enviar este bloco para a Área de Estudo (Flashcards Deck)"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{isAddedFlashcard ? 'No Baralho!' : '+ Flashcard'}</span>
          </button>
          {item.isCustom && (
            <button
              type="button"
              onClick={() => onDeleteCustomChunk(item.id)}
              className="min-h-11 min-w-11 flex items-center justify-center text-secondary hover:text-rose-400 transition-colors rounded-lg cursor-pointer"
              title="Remover chunk salvo"
              aria-label="Remover chunk salvo"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onCopy(item.chunk, item.id)}
            className="min-h-11 min-w-11 flex items-center justify-center text-secondary hover:text-primary transition-colors rounded-lg cursor-pointer"
            aria-label="Copiar chunk"
            title="Copiar texto"
          >
            {isCopied ? (
              <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Frase / Expressão Nativa em Destaque */}
      <h2 className="text-lg font-bold text-primary tracking-tight leading-snug mb-1">
        {item.chunk}
      </h2>

      {/* Guia Fonético */}
      {item.pronunciationHint && (
        <p className="text-xs font-mono text-amber-700 dark:text-amber-300 mb-2 flex items-center gap-1.5">
          <Volume2 className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
          <span>/{item.pronunciationHint}/</span>
        </p>
      )}

      {/* Equivalência da Vida Real & Explicação */}
      <div className="bg-[var(--surface-inset)] rounded-xl p-3 border border-[var(--border-subtle)] space-y-1">
        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">→ {item.literalOrNuance}</p>
        <p className="text-xs text-secondary leading-relaxed">{item.meaning}</p>
      </div>
    </div>

    {/* Barra de Ação de Áudio */}
    <div className="grid grid-cols-12 gap-2">
      <button
        type="button"
        disabled={isLoadingNeural}
        onClick={() => onSpeakNeural(item.chunk, item.id)}
        title="Ouvir com voz neural hiper-realista do Gemini (respiração e tom natural)"
        className={`col-span-6 min-h-11 flex items-center justify-center gap-1.5 rounded-xl transition-colors text-xs font-bold cursor-pointer border shadow-sm ${
          isCached
            ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500/40'
            : 'btn-matte-amber text-white'
        }`}
      >
        {isLoadingNeural ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
            <span>Sintetizando...</span>
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>{isSpeaking ? 'Tocando...' : isCached ? 'Neural (0ms)' : 'Voz Neural IA'}</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => onSpeakNative(item.chunk, item.id)}
        title="Síntese rápida local do navegador"
        className="col-span-3 min-h-11 flex items-center justify-center gap-1 rounded-xl btn-matte-dark text-secondary hover:text-primary transition-colors text-xs font-semibold cursor-pointer border border-[var(--border-subtle)]"
      >
        <Volume2 className="w-3.5 h-3.5 text-secondary" />
        <span>Nativo</span>
      </button>

      <button
        type="button"
        onClick={() => onToggleLoopDrill(item.chunk, item.id)}
        title="Repetição contínua para treinar fala"
        className={`col-span-3 min-h-11 flex items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
          isDrilling
            ? 'btn-matte-amber text-white font-bold'
            : 'btn-matte-dark border-[var(--border-subtle)] text-secondary hover:text-primary'
        }`}
      >
        {isDrilling ? (
          <>
            <Pause className="w-3.5 h-3.5 fill-current" />
            <span>Parar</span>
          </>
        ) : (
          <>
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Drill</span>
          </>
        )}
      </button>
    </div>
  </article>
);
