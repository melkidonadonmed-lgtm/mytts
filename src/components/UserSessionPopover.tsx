/**
 * Popover de Conta, Preferências de Tema e Diagnóstico de Sessão no Rodapé da Sidebar.
 * Desacopla os seletores de Tema Minimalista (Cinza, Ad Lucem, Moss, Terminal) da listagem principal,
 * liberando espaço vertical para os 6 módulos e operando tanto em 280px quanto em Rail Mode (68px).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronUp,
  Cloud,
  KeyRound,
  LogOut,
  UserPlus,
  Globe,
} from 'lucide-react';
import type { GoogleUserSession } from '../types/polyglot';
import type { SoftUIThemePreset } from '../types';
import type { VisualFxMode } from '../hooks/useThemeManager';
import { SOFT_UI_PRESETS } from '../config/tokens';
import { EXTERNAL_LINKS } from '../config/constants';
import {
  getActiveSession,
  signOutGoogle,
  subscribeAuthChanges,
} from '../services/authService';
import { fetchHealthSummary } from '../services/apiClient';
import { readPreferredTargetLanguage, savePreferredTargetLanguage } from '../services/polyglotClient';
import { GoogleIcon } from './GoogleIcon';

export interface UserSessionPopoverProps {
  isCollapsed?: boolean;
  theme: 'dark' | 'light';
  onToggleTheme?: () => void;
  activePreset: SoftUIThemePreset;
  onSelectPreset?: (preset: SoftUIThemePreset) => void;
  fxMode?: VisualFxMode;
  onSelectFxMode?: (mode: VisualFxMode) => void;
  onOpenAuthModal: () => void;
  onSelectArchitecture?: () => void;
}

interface HealthSummary {
  status: string;
  modelTts: string;
  storage: string;
  geminiKeyConfigured: boolean;
}

export const UserSessionPopover: React.FC<UserSessionPopoverProps> = ({
  isCollapsed = false,
  theme,
  onToggleTheme,
  activePreset,
  onSelectPreset,
  fxMode = 'full',
  onSelectFxMode,
  onOpenAuthModal,
  onSelectArchitecture,
}) => {
  const [session, setSession] = useState<GoogleUserSession>(() => getActiveSession());
  const [isOpen, setIsOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [preferredLang, setPreferredLang] = useState<'en' | 'it' | 'ja'>(() =>
    readPreferredTargetLanguage()
  );
  const [health, setHealth] = useState<HealthSummary>({
    status: 'online',
    modelTts: 'gemini-3.8-flash-tts',
    storage: 'firestore',
    geminiKeyConfigured: true,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeAuthChanges((next) => {
      setSession(next);
      setConfirmSignOut(false);
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void fetchHealthSummary().then((data) => {
      if (!active || !data) return;
      setHealth({
        status: data.status || 'online',
        modelTts: data.modelTts || 'gemini-3.8-flash-tts',
        storage: data.storage || 'firestore',
        geminiKeyConfigured: data.geminiKeyConfigured !== false,
      });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setConfirmSignOut(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setConfirmSignOut(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [isOpen]);

  const handleSelectTargetLang = (lang: 'en' | 'it' | 'ja') => {
    setPreferredLang(lang);
    savePreferredTargetLanguage(lang);
  };

  const handleConfirmSignOut = () => {
    if (!confirmSignOut) {
      setConfirmSignOut(true);
      return;
    }
    signOutGoogle();
    setConfirmSignOut(false);
    setIsOpen(false);
  };

  const initials = session.isGoogleAuthenticated
    ? (session.name || session.email || 'MD')
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'VS';

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Popover Flutuante de Conta e Preferências */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Preferências de Conta, Sincronização e Temas"
          className={`fixed lg:absolute bottom-16 z-50 w-[320px] max-w-[calc(100vw-1.5rem)] rounded-2xl glass-layer p-3.5 space-y-3 ${
            isCollapsed ? 'left-3 lg:left-[74px] lg:bottom-2' : 'left-3 right-3 lg:left-0 lg:bottom-16'
          }`}
        >
          {/* 1. Cabeçalho da Conta & Status Cloud southamerica-east1 */}
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-primary font-display truncate">
                  {session.name}
                </span>
                {session.isGoogleAuthenticated && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-[11px] font-mono text-secondary truncate">
                {session.isGoogleAuthenticated
                  ? session.email
                  : `Workspace Local · ${session.uid.slice(0, 10)}`}
              </p>
            </div>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-1 ${
                session.isGoogleAuthenticated
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
              }`}
            >
              <Cloud className="w-3 h-3" />
              <span>{session.isGoogleAuthenticated ? 'Sync Ativo' : 'Local'}</span>
            </span>
          </div>

          {/* 2. Status do Motor TTS & Região GCP */}
          <div className="p-2.5 rounded-xl surface-inset space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-secondary flex items-center gap-1 font-medium">
                <KeyRound className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                <span>Motor Neural TTS:</span>
              </span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 truncate">
                {health.modelTts}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-secondary">Região &amp; Banco:</span>
              <span className="font-mono text-primary">
                {health.storage === 'firestore' ? 'southamerica-east1 · Firestore' : 'Local · JSON'}
              </span>
            </div>
          </div>

          {/* 3. Idioma Alvo Rápido */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-secondary font-semibold flex items-center gap-1">
                <Globe className="w-3 h-3 text-amber-500 dark:text-amber-400" />
                <span>Idioma Alvo Preferencial</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300">
                {preferredLang.toUpperCase()}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl surface-inset">
              {(
                [
                  { id: 'en', label: 'EN Inglês' },
                  { id: 'it', label: 'IT Italiano' },
                  { id: 'ja', label: 'JA Japonês' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => handleSelectTargetLang(lang.id)}
                  className={`min-h-11 py-1 px-1.5 rounded-lg text-[10px] font-mono font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    preferredLang === lang.id
                      ? 'card-matte-active text-primary'
                      : 'text-secondary hover:text-primary'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Seletor Segmentado de Tema e Superfície */}
          {onSelectPreset ? (
            <div
              role="group"
              aria-label="Selecionar Tema do Sistema"
              className="p-1.5 rounded-xl surface-inset space-y-1.5"
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-secondary font-semibold">
                  Tema do Sistema
                </span>
                <span className="text-[10px] font-mono font-bold text-primary">
                  {SOFT_UI_PRESETS[activePreset]?.label ?? (theme === 'dark' ? 'Obsidian Studio' : 'Mineral Light')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 surface-inset border border-[var(--border-subtle)] p-1 rounded-lg">
                {(Object.keys(SOFT_UI_PRESETS) as SoftUIThemePreset[]).map((presetKey) => {
                  const presetObj = SOFT_UI_PRESETS[presetKey];
                  const isSelected = activePreset === presetKey;
                  const iconName = presetKey === 'obsidian' ? 'dark_mode' : 'light_mode';
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectPreset(presetKey)}
                      className={`min-h-11 px-2 py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                        isSelected
                          ? 'card-matte-active text-primary font-bold shadow-xs'
                          : 'text-secondary hover:text-primary hover:bg-white/5'
                      }`}
                      title={`Ativar ${presetObj.label}`}
                    >
                      <GoogleIcon
                        name={iconName}
                        size={15}
                        className={isSelected ? 'text-amber-500 dark:text-amber-400' : 'text-secondary'}
                      />
                      <span>{presetObj.label}</span>
                    </button>
                  );
                })}
              </div>

              {onSelectFxMode && (
                <div className="pt-1 flex items-center justify-between gap-2 px-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-secondary font-semibold">
                    Efeitos
                  </span>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--border-subtle)]">
                    {(
                      [
                        { id: 'full', label: 'Vidro' },
                        { id: 'reduced', label: 'Reduzido' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={fxMode === opt.id}
                        onClick={() => onSelectFxMode(opt.id)}
                        className={`min-h-8 px-2.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                          fxMode === opt.id
                            ? 'card-matte-active text-primary font-bold'
                            : 'text-secondary hover:text-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : onToggleTheme ? (
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full min-h-11 px-3 py-1.5 rounded-xl btn-matte-dark flex items-center justify-between text-xs font-semibold cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <GoogleIcon
                  name={theme === 'dark' ? 'light_mode' : 'dark_mode'}
                  size={16}
                  className="text-amber-400"
                />
                <span className="font-sans font-bold">
                  {theme === 'dark' ? SOFT_UI_PRESETS.slate.label : SOFT_UI_PRESETS.obsidian.label}
                </span>
              </div>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/10 text-secondary">
                {theme === 'dark' ? 'Claro' : 'Escuro'}
              </span>
            </button>
          ) : null}

          {/* 5. Ações de Conta / Login e Links de Governança */}
          <div className="pt-1 border-t border-[var(--border-subtle)] flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenAuthModal();
                }}
                className="flex-1 btn-matte btn-matte-amber min-h-11 px-3 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{session.isGoogleAuthenticated ? 'Trocar Conta' : 'Entrar com Google'}</span>
              </button>

              {session.isGoogleAuthenticated && (
                <button
                  type="button"
                  onClick={handleConfirmSignOut}
                  className={`min-h-11 px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    confirmSignOut
                      ? 'bg-rose-600 text-white border border-rose-400'
                      : 'btn-matte-dark text-secondary hover:text-rose-300'
                  }`}
                  title={confirmSignOut ? 'Clique novamente para confirmar saída' : 'Encerrar sessão Google'}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{confirmSignOut ? 'Confirmar' : 'Sair'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-secondary px-1 pt-1">
              {onSelectArchitecture && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onSelectArchitecture();
                  }}
                  className="min-h-11 px-2 hover:text-primary inline-flex items-center gap-1 cursor-pointer"
                >
                  <GoogleIcon name="terminal" size={14} />
                  <span>Arquitetura</span>
                </button>
              )}
              <a
                href={EXTERNAL_LINKS.GITHUB_REPO}
                target="_blank"
                rel="noreferrer"
                className="min-h-11 px-2 text-secondary hover:text-primary no-underline hover:no-underline inline-flex items-center gap-1 transition-colors"
              >
                <GoogleIcon name="code" size={14} />
                <span>GitHub</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Card Gatilho no Rodapé da Sidebar */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={
          isCollapsed
            ? `${session.name} (${session.email || 'Modo Local'}) — Preferências e Tema`
            : 'Abrir menu de conta, sincronização e temas'
        }
        className={`rail-tooltip-host w-full min-h-11 rounded-2xl card-matte transition-[transform,box-shadow,border-color,background-color] cursor-pointer flex items-center ${
          isCollapsed ? 'justify-center p-2' : 'justify-between gap-2 px-3 py-2'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            {session.picture && failedAvatarUrl !== session.picture ? (
              <img
                src={session.picture}
                alt={session.name}
                width={32}
                height={32}
                loading="lazy"
                decoding="async"
                onError={() => setFailedAvatarUrl(session.picture ?? null)}
                className="w-8 h-8 rounded-full border border-amber-500/40 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 font-extrabold text-xs flex items-center justify-center shadow-sm">
                {initials}
              </div>
            )}
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--surface-flat)] ${
                session.isGoogleAuthenticated ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </div>

          {!isCollapsed && (
            <div className="min-w-0 text-left">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-primary truncate">{session.name}</span>
                {session.isGoogleAuthenticated && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-[10px] font-mono text-secondary truncate">
                {session.isGoogleAuthenticated
                  ? session.email
                  : `Modo Local · ${SOFT_UI_PRESETS[activePreset]?.label ?? (theme === 'dark' ? 'Obsidian Studio' : 'Mineral Light')}`}
              </p>
            </div>
          )}
        </div>

        {!isCollapsed && (
          <ChevronUp
            className={`w-4 h-4 text-secondary transition-transform shrink-0 ${
              isOpen ? 'rotate-180 text-amber-400' : ''
            }`}
          />
        )}

        {isCollapsed && (
          <span className="rail-tooltip px-2.5 py-1.5 rounded-xl card-matte text-xs font-bold text-primary shadow-xl">
            {session.name} · Conta &amp; Temas
          </span>
        )}
      </button>
    </div>
  );
};
