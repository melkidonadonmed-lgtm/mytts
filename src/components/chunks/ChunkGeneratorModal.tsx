import React, { useRef } from 'react';
import { Sparkles, X, Loader2 } from 'lucide-react';
import { useNativeDialog } from '../../utils/nativeDialog';

export interface ChunkGeneratorModalProps {
  isOpen: boolean;
  inputText: string;
  isGenerating: boolean;
  generateError: string | null;
  onChangeInputText: (val: string) => void;
  onClose: () => void;
  onGenerate: () => void;
}

export const ChunkGeneratorModal: React.FC<ChunkGeneratorModalProps> = ({
  isOpen,
  inputText,
  isGenerating,
  generateError,
  onChangeInputText,
  onClose,
  onGenerate,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useNativeDialog(dialogRef, isOpen, onClose);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="generator-modal-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg glass-layer p-0 text-primary"
    >
      {isOpen && (
        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" aria-hidden="true" />
              <h3 id="generator-modal-title" className="text-sm font-bold text-primary font-display">
                Gerador de Chunks de Bolso (Gemini 3.8)
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 min-w-11 flex items-center justify-center rounded-xl text-secondary hover:text-primary cursor-pointer transition-colors"
              aria-label="Fechar modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-xs text-secondary">
            Cole uma intenção informal (ex:{' '}
            <em>&quot;como pedir desculpas sem parecer muito formal&quot;</em>) ou cole um trecho de
            notícia/podcast para extrair os chunks mais coloquiais.
          </p>

          <textarea
            autoFocus
            value={inputText}
            onChange={(e) => onChangeInputText(e.target.value)}
            placeholder="Digite uma situação ou cole o parágrafo..."
            rows={4}
            className="w-full glass-recessed p-3 text-xs text-primary"
          />

          {generateError && (
            <p role="alert" className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2 rounded-lg">
              {generateError}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 ui-btn glass-button--outline text-xs font-semibold text-secondary hover:text-primary cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isGenerating || !inputText.trim()}
              onClick={onGenerate}
              className="flex-1 ui-btn glass-button--primary rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Extraindo...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 fill-current" />
                  <span>Gerar 3 Chunks</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};
