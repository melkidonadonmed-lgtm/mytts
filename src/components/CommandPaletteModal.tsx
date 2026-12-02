import React, { useState, useEffect, useRef, useMemo } from 'react';
import type { AppTab, StudySubTab, VoiceConfigSubTab } from '../utils/navigationOrganizer';
import { VoiceProfile, GEMINI_VOICES } from '../types/voices';
import { SOFT_UI_PRESETS } from '../config/tokens';
import type { SoftUIThemePreset } from '../types';
import { GoogleIcon } from './GoogleIcon';
import { useNativeDialog } from '../utils/nativeDialog';
import type { UnifiedHistoryItem } from '../types/polyglot';

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tab: AppTab, subTab?: VoiceConfigSubTab | StudySubTab) => void;
  onSelectVoice: (voice: VoiceProfile) => void;
  currentVoice: VoiceProfile;
  onOpenDeck?: () => void;
  onToggleLeftSidebar?: () => void;
  onToggleRightHistory?: () => void;
  onOpenAuthModal?: () => void;
  historyItems?: UnifiedHistoryItem[];
  onSelectHistoryItem?: (item: UnifiedHistoryItem) => void;
  theme?: 'dark' | 'light';
  onSelectPreset?: (preset: SoftUIThemePreset) => void;
  onToggleTheme?: () => void;
}

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  category: 'Navegação' | 'Vozes Neurais' | 'Ações Rápidas' | 'Histórico Recente';
  icon: string;
  shortcut?: string;
  action: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onSelectTab,
  onSelectVoice,
  currentVoice,
  onOpenDeck,
  onToggleLeftSidebar,
  onToggleRightHistory,
  onOpenAuthModal,
  historyItems = [],
  onSelectHistoryItem,
  theme = 'dark',
  onSelectPreset,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useNativeDialog(dialogRef, isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const commands: CommandItem[] = useMemo(() => {
    const list: CommandItem[] = [
      {
        id: 'tab-polyglot',
        title: 'Chat Poliglota Multimodal (Página Principal)',
        subtitle: 'Tradução paralela EN, IT & JA com voz por card + atalho Live Mic',
        category: 'Navegação',
        icon: 'translate',
        shortcut: '1',
        action: () => {
          onSelectTab('polyglot');
          onClose();
        },
      },
      {
        id: 'tab-voices-catalog',
        title: 'Configuração de Vozes · Catálogo & Favoritas',
        subtitle: 'Catálogo de vozes neurais e preferências por idioma do Chat',
        category: 'Navegação',
        icon: 'record_voice_over',
        shortcut: '2',
        action: () => {
          onSelectTab('voices', 'catalog');
          onClose();
        },
      },
      {
        id: 'tab-voices-solo',
        title: 'Estúdio de Criação · Leitura Solo (1 Voz)',
        subtitle: 'Ingestão de texto/PDF, calibração prosódica e síntese WAV',
        category: 'Navegação',
        icon: 'headphones',
        shortcut: '3',
        action: () => {
          onSelectTab('voices', 'solo');
          onClose();
        },
      },
      {
        id: 'tab-voices-debate',
        title: 'Estúdio de Debate & Conversa (2 Vozes)',
        subtitle: 'Discussão dialética, podcast e embates de ideias com 2 vozes',
        category: 'Navegação',
        icon: 'group',
        shortcut: '4',
        action: () => {
          onSelectTab('voices', 'debate');
          onClose();
        },
      },
      {
        id: 'tab-chunks',
        title: 'FastChunks (Treino Lexical)',
        subtitle: 'Frases coloquiais em EN, IT & JA com repetição espaçada',
        category: 'Navegação',
        icon: 'bolt',
        shortcut: '5',
        action: () => {
          onSelectTab('chunks');
          onClose();
        },
      },
      {
        id: 'tab-study-decks',
        title: 'Área de Estudo · Visão Geral de Baralhos',
        subtitle: 'Resumo por baralho, idioma (EN/IT/JA) e data de criação',
        category: 'Navegação',
        icon: 'style',
        shortcut: '6',
        action: () => {
          onSelectTab('study', 'decks');
          onClose();
        },
      },
      {
        id: 'tab-study-review',
        title: 'Área de Estudo · Fila de Revisão SRS',
        subtitle: 'Treinar flashcards pendentes com repetição espaçada e TTS',
        category: 'Navegação',
        icon: 'auto_awesome',
        shortcut: '7',
        action: () => {
          onSelectTab('study', 'review');
          onClose();
        },
      },
      {
        id: 'tab-study-create',
        title: 'Área de Estudo · Criar Flashcard & Catálogo',
        subtitle: 'Criação manual/IA trilíngue, importador em lote e catálogo',
        category: 'Navegação',
        icon: 'school',
        shortcut: '8',
        action: () => {
          onSelectTab('study', 'create');
          onClose();
        },
      },
      {
        id: 'tab-architecture',
        title: 'Arquitetura do Sistema & Governança',
        subtitle: 'Ver mapa de endpoints, diretrizes de áudio e status dos modelos',
        category: 'Navegação',
        icon: 'account_tree',
        action: () => {
          onSelectTab('architecture');
          onClose();
        },
      },
    ];

    if (onToggleLeftSidebar) {
      list.push({
        id: 'action-toggle-sidebar',
        title: 'Alternar Barra Lateral Esquerda (Rail Mode)',
        subtitle: 'Expandir ou recolher o menu de navegação lateral (280px ↔ 68px)',
        category: 'Ações Rápidas',
        icon: 'panel_left_close',
        shortcut: 'Ctrl+B',
        action: () => {
          onToggleLeftSidebar();
          onClose();
        },
      });
    }

    if (onToggleRightHistory) {
      list.push({
        id: 'action-toggle-history',
        title: 'Alternar Gaveta de Histórico & Sessões',
        subtitle: 'Abrir ou recolher a linha do tempo lateral direita',
        category: 'Ações Rápidas',
        icon: 'history',
        shortcut: 'Ctrl+H',
        action: () => {
          onToggleRightHistory();
          onClose();
        },
      });
    }

    if (onOpenAuthModal) {
      list.push({
        id: 'action-open-auth',
        title: 'Gerenciar Conta Google & Sessão',
        subtitle: 'Conectar conta Google, trocar perfil ou usar modo local',
        category: 'Ações Rápidas',
        icon: 'cloud_done',
        action: () => {
          onOpenAuthModal();
          onClose();
        },
      });
    }

    GEMINI_VOICES.forEach((voice) => {
      list.push({
        id: `voice-${voice.id}`,
        title: `Voz: ${voice.name} (${voice.archetype})`,
        subtitle: `${voice.gender === 'female' ? 'Feminina' : 'Masculina'} · Sincroniza com o card focado`,
        category: 'Vozes Neurais',
        icon: 'mic_none',
        shortcut: currentVoice.id === voice.id ? 'Ativa' : undefined,
        action: () => {
          onSelectVoice(voice);
          onClose();
        },
      });
    });

    if (onOpenDeck) {
      list.push({
        id: 'action-deck',
        title: 'Abrir Meu Deck de Flashcards',
        subtitle: 'Ver frases salvas e treinar repetição espaçada',
        category: 'Ações Rápidas',
        icon: 'style',
        action: () => {
          onSelectTab('study');
          onOpenDeck();
          onClose();
        },
      });
    }

    const isCurrentlyDark = theme === 'dark';

    list.push({
      id: 'toggle-theme',
      title: 'Alternar Tema (Claro / Escuro)',
      subtitle: isCurrentlyDark
        ? `Mudar para ${SOFT_UI_PRESETS.slate.label} (slate)`
        : `Mudar para ${SOFT_UI_PRESETS.obsidian.label} (obsidian)`,
      category: 'Ações Rápidas',
      icon: isCurrentlyDark ? 'light_mode' : 'dark_mode',
      action: () => {
        if (onToggleTheme) {
          onToggleTheme();
        } else {
          onSelectPreset?.(isCurrentlyDark ? 'slate' : 'obsidian');
        }
        onClose();
      },
    });

    list.push({
      id: 'preset-obsidian',
      title: `Ativar ${SOFT_UI_PRESETS.obsidian.label}`,
      subtitle: 'Superfícies carvão-ardósia com vidro escopado',
      category: 'Ações Rápidas',
      icon: 'dark_mode',
      action: () => {
        onSelectPreset?.('obsidian');
        onClose();
      },
    });

    list.push({
      id: 'preset-slate',
      title: `Ativar ${SOFT_UI_PRESETS.slate.label}`,
      subtitle: 'Superfícies mineral claras sem branco puro',
      category: 'Ações Rápidas',
      icon: 'light_mode',
      action: () => {
        onSelectPreset?.('slate');
        onClose();
      },
    });

    if (onSelectHistoryItem && historyItems.length > 0) {
      historyItems.slice(0, 12).forEach((item) => {
        const langBadge = item.languages.join(' · ');
        list.push({
          id: `hist-${item.kind}-${item.id}`,
          title: item.title,
          subtitle: `${item.subtitle} · ${langBadge}`,
          category: 'Histórico Recente',
          icon:
            item.kind === 'chat'
              ? 'translate'
              : item.kind === 'debate_tts'
              ? 'group'
              : 'school',
          shortcut: langBadge || undefined,
          action: () => {
            onSelectHistoryItem(item);
            onClose();
          },
        });
      });
    }

    return list;
  }, [
    onSelectTab,
    onSelectVoice,
    currentVoice,
    onOpenDeck,
    onToggleLeftSidebar,
    onToggleRightHistory,
    onOpenAuthModal,
    historyItems,
    onSelectHistoryItem,
    onClose,
    theme,
    onSelectPreset,
    onToggleTheme,
  ]);

  const filteredCommands = useMemo(() => {
    if (!query.trim()) return commands;
    const lower = query.toLowerCase();
    return commands.filter(
      (cmd) =>
        cmd.title.toLowerCase().includes(lower) ||
        cmd.subtitle.toLowerCase().includes(lower) ||
        cmd.category.toLowerCase().includes(lower)
    );
  }, [commands, query]);

  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('[data-selected="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (filteredCommands.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + (filteredCommands.length || 1)) % (filteredCommands.length || 1));
    } else if (e.key === 'Enter') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        filteredCommands[selectedIndex].action();
      }
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-label="Paleta de Comandos e Busca Rápida"
      onKeyDown={handleDialogKeyDown}
      className="mx-auto mt-16 sm:mt-24 mb-auto w-[calc(100%-2rem)] max-w-2xl p-0 glass-layer overflow-hidden"
    >
      {isOpen && (
        <div className="relative w-full flex flex-col max-h-[80vh]">
          {/* Barra de Busca Sunken */}
          <div className="p-4 border-b border-[var(--glass-rim)] flex items-center gap-3 glass-scrim rounded-none">
            <GoogleIcon name="search" size={22} className="text-amber-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              className="glass-recessed w-full px-3.5 py-2 text-base sm:text-lg font-medium"
              placeholder="Digite para navegar, trocar tema ou escolher voz... (Ctrl+K)"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
            />
            <kbd className="hidden sm:inline-block px-2 py-1 text-xs font-mono rounded-md">
              ESC
            </kbd>
          </div>

          {/* Lista de Resultados */}
          <div ref={listRef} className="overflow-y-auto ui-scroller p-2 pb-3 space-y-0.5">
            {filteredCommands.length === 0 ? (
              <div className="py-12 text-center text-secondary flex flex-col items-center gap-2">
                <GoogleIcon name="search_off" size={32} className="text-secondary" />
                <p className="text-sm font-medium">Nenhum comando ou voz encontrado para &quot;{query}&quot;</p>
              </div>
            ) : (
              filteredCommands.map((cmd, idx) => {
                const isSelected = idx === selectedIndex;
                const showCategoryHeader = idx === 0 || cmd.category !== filteredCommands[idx - 1].category;
                return (
                  <React.Fragment key={cmd.id}>
                    {showCategoryHeader && (
                      <div className="px-3 pt-2.5 pb-1 text-[10px] font-mono font-bold uppercase tracking-wider text-secondary">
                        {cmd.category}
                      </div>
                    )}
                    <button
                      type="button"
                      data-selected={isSelected}
                      onClick={() => cmd.action()}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={
                        'w-full text-left px-4 py-3 rounded-xl flex items-center justify-between cursor-pointer transition-[background-color,border-color,box-shadow] ' +
                        (isSelected
                          ? 'card-matte-active text-primary shadow-md'
                          : 'hover:bg-slate-800/15 text-secondary border border-transparent')
                      }
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'btn-matte-amber text-white font-bold'
                              : 'surface-inset text-secondary'
                          }`}
                        >
                          <GoogleIcon name={cmd.icon} size={20} />
                        </div>
                        <div className="truncate">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm truncate text-primary">{cmd.title}</span>
                          </div>
                          <p className="text-xs text-secondary truncate mt-0.5">{cmd.subtitle}</p>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2 ml-3">
                        {cmd.shortcut && (
                          <kbd
                            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                              cmd.shortcut === 'Ativa'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 font-semibold'
                                : ''
                            }`}
                          >
                            {cmd.shortcut}
                          </kbd>
                        )}
                        {isSelected && (
                          <GoogleIcon name="keyboard_return" size={16} className="text-amber-500 dark:text-amber-400" />
                        )}
                      </div>
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>

          {/* Rodapé de Instrução Tátil */}
          <div className="px-4 py-2.5 glass-scrim rounded-none border-t border-[var(--glass-rim)] flex items-center justify-between text-[11px] text-secondary">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-mono rounded">↑↓</kbd>
                <span>Navegar</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-mono rounded">↵</kbd>
                <span>Executar</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-mono rounded">ESC</kbd>
                <span>Fechar</span>
              </span>
            </div>
            <span className="font-mono text-amber-400 font-semibold">MyTTS Studio · v9.0</span>
          </div>
        </div>
      )}
    </dialog>
  );
};
