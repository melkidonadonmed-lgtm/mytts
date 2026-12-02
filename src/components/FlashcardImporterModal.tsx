import React, { useEffect, useRef, useState } from 'react';
import { GoogleIcon } from './GoogleIcon';
import {
  parseFlashcardsInput,
  candidatesToFlashcardItems,
  type ParsedFlashcardCandidate,
} from '../utils/flashcardParser';
import { toLocalCalendarDateKey } from '../utils/flashcardOrganizer';
import { useNativeDialog } from '../utils/nativeDialog';
import { readPreferredTargetLanguage } from '../services/polyglotClient';
import type { DeckNamingMode, FlashcardItem } from '../types/polyglot';

interface FlashcardImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (cards: FlashcardItem[]) => void;
  defaultVoiceId?: string;
}

const SAMPLE_MARKDOWN = `| Frente (Expressão) | Verso (Significado PT-BR) | Contexto / Pronúncia | Idioma |
| --- | --- | --- | --- |
| Break the ice | Quebrar o gelo / iniciar conversa | Let's play a quick game to break the ice. | EN |
| In bocca al lupo! | Boa sorte! (lit. na boca do lobo) | Crepi il lupo! Grazie mille! | IT |
| お疲れ様です (Otsukaresama desu) | Bom trabalho / Obrigado pelo esforço | Expressão essencial no cotidiano japonês | JA |`;

const SAMPLE_CSV = `front;back;context;lang
"Hit the nail on the head";"Acertar em cheio / ir direto ao ponto";"You really hit the nail on the head with that diagnosis.";"EN"
"Non vedo l'ora";"Mal posso esperar / Estou ansioso";"Non vedo l'ora di visitare Roma quest'estate.";"IT"
"よろしくお願いします (Yoroshiku onegaishimasu)";"Conto com você / Prazer em conhecê-lo";"Usado ao iniciar colaborações ou apresentações";"JA"`;

export const FlashcardImporterModal: React.FC<FlashcardImporterModalProps> = ({
  isOpen,
  onClose,
  onImport,
  defaultVoiceId,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawInput, setRawInput] = useState('');
  const [deckName, setDeckName] = useState('Baralho Poliglota');
  const [deckMode, setDeckMode] = useState<DeckNamingMode>('custom');
  const [customDateKey, setCustomDateKey] = useState<string>(() => toLocalCalendarDateKey(Date.now()));
  const [defaultLanguage, setDefaultLanguage] = useState<'EN' | 'IT' | 'JA'>(() => {
    const pref = readPreferredTargetLanguage().toUpperCase();
    return pref === 'IT' || pref === 'JA' ? pref : 'EN';
  });
  const [detectedFormat, setDetectedFormat] = useState<string>('markdown');
  const [candidates, setCandidates] = useState<ParsedFlashcardCandidate[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const hasUserEditedDeckNameRef = useRef(false);
  const hasManualTableEditsRef = useRef(false);
  const prevRawInputRef = useRef('');
  const deckNameRef = useRef(deckName);
  deckNameRef.current = deckName;

  // Synchronize native <dialog>.showModal() with pointer light-dismiss fallback
  useNativeDialog(dialogRef, isOpen, onClose);

  // Sync preferred target language when changed from UserSessionPopover
  useEffect(() => {
    const syncPref = () => {
      const pref = readPreferredTargetLanguage().toUpperCase();
      setDefaultLanguage(pref === 'IT' || pref === 'JA' ? pref : 'EN');
    };
    window.addEventListener('mytts-preferred-lang-changed', syncPref);
    return () => window.removeEventListener('mytts-preferred-lang-changed', syncPref);
  }, []);

  // Re-analisa apenas quando o texto bruto ou idioma padrão mudam (preservando edições manuais na tabela ao renomear deck)
  useEffect(() => {
    const rawChanged = prevRawInputRef.current !== rawInput;
    prevRawInputRef.current = rawInput;
    if (rawChanged) {
      hasManualTableEditsRef.current = false;
    }

    if (!rawInput.trim()) {
      setCandidates([]);
      setWarnings([]);
      return;
    }
    if (!rawChanged && hasManualTableEditsRef.current) {
      return;
    }

    const result = parseFlashcardsInput(rawInput, {
      deckName: deckNameRef.current,
      defaultLanguage,
    });
    setDetectedFormat(result.detectedFormat);
    setCandidates(result.cards);
    setWarnings(result.warnings);
  }, [rawInput, defaultLanguage]);

  const handleFileLoad = async (file: File) => {
    if (file.size > 1_000_000) {
      setWarnings(['O arquivo excede o limite de 1 MB. Divida o baralho em partes menores.']);
      return;
    }
    try {
      const text = await file.text();
      setUploadedFileName(file.name);
      setRawInput(text);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao ler o arquivo selecionado.';
      setWarnings([msg]);
    }
  };

  const handleUpdateCandidate = (
    idx: number,
    field: keyof ParsedFlashcardCandidate,
    value: string
  ) => {
    hasManualTableEditsRef.current = true;
    setCandidates((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveCandidate = (idx: number) => {
    hasManualTableEditsRef.current = true;
    setCandidates((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirmImport = () => {
    const valid = candidates.filter(
      (c) => c.front.trim().length > 0 && c.back.trim().length > 0
    );
    if (valid.length === 0) {
      setWarnings([
        'Nenhum cartão válido encontrado: preencha Frente e Verso em pelo menos 1 cartão.',
      ]);
      return;
    }
    const items = candidatesToFlashcardItems(valid, deckName, {
      deckMode,
      customDateKey: customDateKey || undefined,
      preserveCandidateDeckName: !hasUserEditedDeckNameRef.current,
    }).map((item) => ({
      ...item,
      voiceId: defaultVoiceId || item.voiceId,
    }));
    onImport(items);
    hasUserEditedDeckNameRef.current = false;
    hasManualTableEditsRef.current = false;
    setRawInput('');
    setCandidates([]);
    setUploadedFileName(null);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="flashcard-importer-title"
      className="m-auto w-[calc(100%-1.5rem)] max-w-4xl glass-layer text-primary p-0 open:flex open:flex-col overflow-hidden max-h-[90dvh]"
    >
      {/* Cabeçalho */}
      <div className="px-6 py-4 border-b border-[var(--glass-rim)] flex items-center justify-between glass-scrim rounded-none shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl btn-matte-amber flex items-center justify-center text-white shadow-lg shadow-amber-500/20 shrink-0">
            <GoogleIcon name="upload_file" size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="flashcard-importer-title"
                className="text-base font-extrabold text-primary font-display tracking-tight"
              >
                Importação Rápida de Flashcards
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md surface-inset text-amber-400 border border-[var(--border-subtle)] font-bold">
                JSON · CSV Anki · Markdown · HTML
              </span>
            </div>
            <p className="text-xs text-secondary">
              Arraste um arquivo ou cole diretamente (Ctrl + V) para gerar cartões sincronizados com o TTS
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar importador de flashcards"
          className="btn-compact-touch p-2 rounded-xl text-secondary hover:text-primary hover:bg-slate-800/15 transition-colors cursor-pointer"
        >
          <GoogleIcon name="close" size={18} />
        </button>
      </div>

      {/* Corpo Rolável */}
      <div className="p-6 space-y-5 overflow-y-auto ui-scroller flex-1">
        {/* Linha de Configuração do Baralho e Idioma Padrão */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="flashcard-deck-name-input"
              className="block text-[10px] font-mono uppercase tracking-wider text-secondary font-bold mb-1"
            >
              Nome do Baralho (Deck)
            </label>
            <input
              id="flashcard-deck-name-input"
              type="text"
              value={deckName}
              onChange={(e) => {
                hasUserEditedDeckNameRef.current = true;
                setDeckName(e.target.value);
              }}
              placeholder="Ex.: Inglês · Expressões Clínicas"
              className="w-full px-3.5 py-2 glass-recessed text-xs text-primary"
            />
          </div>

          <div>
            <span className="block text-[10px] font-mono uppercase tracking-wider text-secondary font-bold mb-1">
              Idioma Padrão (Fallback)
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['EN', 'IT', 'JA'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setDefaultLanguage(lang)}
                  className={`py-2 rounded-xl text-xs font-mono font-bold border transition-colors cursor-pointer ${
                    defaultLanguage === lang
                      ? 'card-matte-active text-amber-400'
                      : 'surface-flat text-secondary border-[var(--border-subtle)] hover:text-primary'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Separação Automática do Lote por Língua / Data */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-2xl surface-flat border border-[var(--border-subtle)]">
          <div className="sm:col-span-2">
            <span className="block text-[10px] font-mono uppercase tracking-wider text-secondary font-bold mb-1">
              Separação na Importação
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {([
                { id: 'custom' as const, label: 'Baralho Único' },
                { id: 'by_language' as const, label: 'Por Língua' },
                { id: 'by_date' as const, label: 'Por Data' },
                { id: 'by_language_and_date' as const, label: 'Língua + Data' },
              ]).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={deckMode === mode.id}
                  onClick={() => setDeckMode(mode.id)}
                  className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                    deckMode === mode.id
                      ? 'card-matte-active text-amber-400'
                      : 'surface-inset text-secondary border-[var(--border-subtle)] hover:text-primary'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label
              htmlFor="flashcard-import-date"
              className="block text-[10px] font-mono uppercase tracking-wider text-secondary font-bold mb-1"
            >
              Data do Lote
            </label>
            <input
              id="flashcard-import-date"
              type="date"
              value={customDateKey}
              onChange={(e) => setCustomDateKey(e.target.value)}
              className="w-full px-3 py-1.5 glass-recessed text-xs font-mono text-primary"
            />
          </div>
        </div>

        {/* Dropzone + Textarea de Colagem Instantânea */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFileLoad(file);
          }}
          className={`p-4 rounded-2xl border transition-colors space-y-3 ${
            isDragging
              ? 'border-amber-400 bg-amber-500/10'
              : 'surface-inset border-[var(--border-subtle)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,.tsv,.md,.txt,.html"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileLoad(file);
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl btn-matte-dark text-primary border border-[var(--border-control)] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <GoogleIcon name="upload_file" size={15} className="text-amber-400" />
                <span>Selecionar Arquivo (.json, .csv, .md, .html)</span>
              </button>
              {uploadedFileName && (
                <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  {uploadedFileName}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setUploadedFileName(null);
                  setRawInput(SAMPLE_MARKDOWN);
                }}
                className="px-2.5 py-1 rounded-lg surface-flat hover:border-[var(--border-hover)] text-secondary hover:text-primary border border-[var(--border-subtle)] text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Exemplo Markdown
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadedFileName(null);
                  setRawInput(SAMPLE_CSV);
                }}
                className="px-2.5 py-1 rounded-lg surface-flat hover:border-[var(--border-hover)] text-secondary hover:text-primary border border-[var(--border-subtle)] text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Exemplo CSV Anki
              </button>
              {rawInput && (
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileName(null);
                    setRawInput('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-[11px] font-semibold cursor-pointer transition-colors"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          <textarea
            id="flashcard-raw-paste-textarea"
            rows={5}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="Cole aqui (Ctrl + V) sua tabela Markdown, lista 'Frente :: Verso', pares 'Q: / A:', CSV/TSV do Anki ou JSON de flashcards..."
            className="w-full p-3 glass-recessed text-xs font-mono text-primary resize-y"
          />
        </div>

        {/* Avisos de Parser */}
        {warnings.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs space-y-1">
            {warnings.map((w, i) => (
              <p key={i} className="flex items-center gap-1.5">
                <GoogleIcon name="warning" size={15} className="text-amber-400 shrink-0" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}

        {/* Tabela de Pré-Visualização Editável */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-primary font-display">
                Pré-visualização Mapeada
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded surface-inset text-amber-400 border border-[var(--border-subtle)] tabular-nums">
                {candidates.length} {candidates.length === 1 ? 'card detectado' : 'cards detectados'}
              </span>
              {rawInput.trim() && (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded surface-inset text-primary border border-[var(--border-subtle)]">
                  Formato: {detectedFormat}
                </span>
              )}
            </div>
          </div>

          {candidates.length === 0 ? (
            <div className="p-6 rounded-2xl surface-flat border border-[var(--border-subtle)] text-center text-xs text-secondary">
              Nenhum card mapeado ainda. Cole texto acima, arraste um arquivo ou clique em{' '}
              <strong className="text-amber-400">Exemplo Markdown</strong> para testar.
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] overflow-hidden max-h-64 overflow-y-auto ui-scroller">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="surface-flat text-[10px] font-mono uppercase text-secondary sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-3 border-b border-[var(--border-subtle)] w-10">#</th>
                    <th className="py-2 px-3 border-b border-[var(--border-subtle)]">
                      Frente (Expressão / Idioma Alvo)
                    </th>
                    <th className="py-2 px-3 border-b border-[var(--border-subtle)]">
                      Verso (Significado / Tradução)
                    </th>
                    <th className="py-2 px-3 border-b border-[var(--border-subtle)]">Contexto / Nota</th>
                    <th className="py-2 px-3 border-b border-[var(--border-subtle)] w-20">Idioma</th>
                    <th className="py-2 px-2 border-b border-[var(--border-subtle)] w-10 text-center">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] surface-inset">
                  {candidates.map((cand, index) => (
                    <tr key={index} className="hover:bg-white/[0.03]">
                      <td className="py-1.5 px-3 font-mono text-[11px] text-secondary tabular-nums">
                        {index + 1}
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={cand.front}
                          onChange={(e) => handleUpdateCandidate(index, 'front', e.target.value)}
                          aria-label={`Frente do card ${index + 1}`}
                          className="w-full px-2 py-1 glass-recessed text-xs text-primary"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={cand.back}
                          onChange={(e) => handleUpdateCandidate(index, 'back', e.target.value)}
                          aria-label={`Verso do card ${index + 1}`}
                          className="w-full px-2 py-1 glass-recessed text-xs text-primary"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={cand.context}
                          onChange={(e) => handleUpdateCandidate(index, 'context', e.target.value)}
                          aria-label={`Contexto do card ${index + 1}`}
                          className="w-full px-2 py-1 glass-recessed text-[11px] text-secondary"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          value={cand.language}
                          onChange={(e) =>
                            handleUpdateCandidate(index, 'language', e.target.value)
                          }
                          aria-label={`Idioma do card ${index + 1}`}
                          className="w-full px-1.5 py-1 glass-recessed text-[11px] font-mono font-bold text-amber-400"
                        >
                          <option value="en-US">EN</option>
                          <option value="it-IT">IT</option>
                          <option value="ja-JP">JA</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveCandidate(index)}
                          aria-label={`Remover card ${index + 1}`}
                          className="p-1 rounded-lg text-secondary hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
                        >
                          <GoogleIcon name="delete" size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Rodapé com Ação de Confirmação */}
      <div className="px-6 py-4 border-t border-[var(--glass-rim)] glass-scrim rounded-none flex items-center justify-between shrink-0">
        <span className="text-[11px] text-secondary">
          Os flashcards serão salvos localmente e sincronizados na nuvem (southamerica-east1).
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl btn-matte-dark text-primary text-xs font-bold transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={candidates.length === 0}
            onClick={handleConfirmImport}
            className="px-4 py-2 rounded-xl btn-matte-amber text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-amber-500/20 disabled:opacity-40 disabled:pointer-events-none transition-[background-color,transform,opacity] cursor-pointer"
          >
            <GoogleIcon name="check" size={16} />
            <span className="tabular-nums">
              Importar {candidates.length} {candidates.length === 1 ? 'Flashcard' : 'Flashcards'}
            </span>
          </button>
        </div>
      </div>
    </dialog>
  );
};
