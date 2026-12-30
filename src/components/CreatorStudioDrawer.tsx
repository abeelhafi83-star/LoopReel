import React, { useEffect } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Calendar,
  Crown,
  FolderOpen,
  ImagePlus,
  LayoutGrid,
  Link2,
  LogIn,
  LogOut,
  Play,
  Rocket,
  Settings,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { UserProfileDoc } from '../data/autopilotFirestore';
import { PWAInstallButton } from './PWAInstallButton';
import { useAppLanguage } from '../data/i18n';

export type DrawerNavTarget =
  | 'creator'
  | 'series'
  | 'transform'
  | 'dashboard'
  | 'autopilot'
  | 'analytics'
  | 'pricing'
  | 'connections'
  | 'settings'
  | 'owner';

interface CreatorStudioDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTarget: DrawerNavTarget;
  projectTitle: string;
  onProjectTitleChange: (nextTitle: string) => void;
  isVerifiedOwner: boolean;
  ownerUnlimited?: boolean;
  authReady: boolean;
  authUser: User | null;
  userProfile: UserProfileDoc | null;
  availableVideoPasses: number;
  onNavigate: (target: DrawerNavTarget) => void;
  onOpenVipModal: () => void;
  onOpenLogoModal: () => void;
  onOpenProjectsModal: () => void;
  onOpenAiGuide: () => void;
  onOpenCinemaView: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onPwaInstalled: () => void;
}

export const CreatorStudioDrawer: React.FC<CreatorStudioDrawerProps> = ({
  isOpen,
  onClose,
  activeTarget,
  projectTitle,
  onProjectTitleChange,
  isVerifiedOwner,
  ownerUnlimited = false,
  authReady,
  authUser,
  userProfile,
  availableVideoPasses,
  onNavigate,
  onOpenVipModal,
  onOpenLogoModal,
  onOpenProjectsModal,
  onOpenAiGuide,
  onOpenCinemaView,
  onSignIn,
  onSignOut,
  onPwaInstalled,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const navItems: { id: DrawerNavTarget; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'creator', label: isEs ? 'Creador (6 pasos)' : '6-Step Creator', icon: Wand2 },
    { id: 'transform', label: isEs ? 'Foto a Video' : 'Photo to Video', icon: ImagePlus },
    { id: 'series', label: isEs ? 'Crear Serie' : 'Create Series', icon: Calendar },
    { id: 'dashboard', label: isEs ? 'Panel y Biblioteca' : 'Dashboard', icon: LayoutGrid },
    ...(isVerifiedOwner
      ? [{ id: 'autopilot' as const, label: isEs ? 'Piloto Automático' : 'Autopilot', icon: Rocket }]
      : []),
    { id: 'analytics', label: isEs ? 'Bucle Ganador' : 'Winning Loop', icon: BarChart3 },
    { id: 'pricing', label: isEs ? 'Planes y Pases' : 'Plans & Passes', icon: Crown },
    ...(isVerifiedOwner
      ? [{ id: 'connections' as const, label: isEs ? 'Conexiones' : 'Connections', icon: Link2 }]
      : []),
    { id: 'settings', label: isEs ? 'Configuración' : 'Settings', icon: Settings },
    ...(isVerifiedOwner
      ? [{ id: 'owner' as const, label: isEs ? 'Actividad del Dueño' : 'Owner Activity', icon: Activity }]
      : []),
  ];

  const creditsLeft = userProfile
    ? Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Menu"
      data-testid="studio-hamburger-drawer"
    >
      {/* Dimmed Backdrop */}
      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm cursor-pointer backdrop-fade-in"
      />

      {/* Native Slide-Up Bottom Sheet */}
      <aside className="relative z-10 w-full max-w-[540px] max-h-[86dvh] bg-[#171920] border-t border-x border-[#262934] rounded-t-3xl shadow-2xl flex flex-col lr-sheet-up">
        {/* Drag Handle */}
        <div
          aria-hidden="true"
          data-testid="drawer-drag-handle"
          className="w-10 h-1 rounded-full bg-[#262934] mx-auto mt-3 mb-1 shrink-0"
        />

        {/* Sheet Header */}
        <div className="px-5 py-3.5 border-b border-[#262934] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/branding/app_icon_192.jpg"
              alt="LoopReel Studio"
              className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-[#E06D53]/50"
            />
            <span className="text-base font-bold tracking-tight text-[#F5F5F7] whitespace-nowrap">
              Loop<span className="text-[#E06D53]">Reel</span> Account
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-hamburger-drawer-btn"
            aria-label="Close menu"
            className="w-10 h-10 rounded-full bg-[#0D0E12] border border-[#262934] hover:border-[#E06D53]/50 text-[#9CA3AF] hover:text-[#F5F5F7] flex items-center justify-center cursor-pointer shrink-0 active:scale-95 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-5">
          {/* Project Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="drawer-project-title"
              className="block text-[11px] font-semibold text-slate-400"
            >
              {isEs ? 'Título del proyecto' : 'Project Title'}
            </label>
            <input
              id="drawer-project-title"
              type="text"
              value={projectTitle}
              onChange={(e) => onProjectTitleChange(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2.5 text-sm font-semibold text-white outline-none"
              placeholder={isEs ? 'Historia sin título' : 'Untitled story'}
            />
          </div>

          {/* Primary Studio Views */}
          <nav className="space-y-1" aria-label="Studio sections">
            <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500">
              {isEs ? 'Espacio de trabajo' : 'Workspace'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTarget === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`drawer-nav-${item.id}`}
                    onClick={() => {
                      onNavigate(item.id);
                      onClose();
                    }}
                    className={`w-full min-h-[48px] px-3.5 py-2 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-all active:scale-95 cursor-pointer ${
                      isActive
                        ? 'bg-[#E06D53]/15 text-[#F5F5F7] border border-[#E06D53]/45'
                        : 'text-[#9CA3AF] hover:text-[#F5F5F7] hover:bg-[#0D0E12] border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#E06D53]' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Secondary Tools */}
          <div className="space-y-1 pt-2 border-t border-slate-800/80">
            <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500">
              {isEs ? 'Herramientas' : 'Secondary Tools'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProjectsModal();
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm text-slate-300 hover:text-white hover:bg-slate-900 active:scale-95 transition-transform cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{isEs ? 'Proyectos y Borradores' : 'Projects & Drafts'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVipModal();
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm text-slate-300 hover:text-white hover:bg-slate-900 active:scale-95 transition-transform cursor-pointer"
              >
                <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{isEs ? 'Planes VIP (Desde $14.99)' : 'VIP Plans (From $14.99)'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLogoModal();
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm text-slate-300 hover:text-white hover:bg-slate-900 active:scale-95 transition-transform cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{isEs ? 'Logo del Canal' : 'Channel Logo'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAiGuide();
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm text-slate-300 hover:text-white hover:bg-slate-900 active:scale-95 transition-transform cursor-pointer"
              >
                <Bot className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{isEs ? 'Guía IA' : 'AI Guide'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCinemaView();
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm text-slate-300 hover:text-white hover:bg-slate-900 active:scale-95 transition-transform cursor-pointer"
              >
                <Play className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{isEs ? 'Vista de Cine' : 'Cinema View'}</span>
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2">
            <PWAInstallButton onInstalled={onPwaInstalled} />
          </div>
        </div>

        {/* Account Footer */}
        {authReady && (
          <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#262934] bg-[#0D0E12]/80 shrink-0 space-y-2.5">
            {authUser ? (
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#F5F5F7] font-semibold truncate">
                    {authUser.displayName || authUser.email}
                  </span>
                  {ownerUnlimited ? (
                    <span className="font-mono text-[#E06D53] font-bold shrink-0">
                      {isEs ? '∞ Dueño Ilimitado' : '∞ Owner Unlimited'}
                    </span>
                  ) : userProfile ? (
                    <span className="font-mono text-[#E06D53] font-bold tabular-nums shrink-0">
                      {creditsLeft} {isEs ? 'cr disp.' : 'cr left'} ({userProfile.creditsUsed || 0}{' '}
                      {isEs ? 'usados' : 'used'})
                      {availableVideoPasses > 0
                        ? ` · ${availableVideoPasses} ${isEs ? 'pase' : 'pass'}`
                        : ''}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-[#171920] hover:border-[#E06D53]/50 text-[#F5F5F7] border border-[#262934] text-sm font-semibold flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[#9CA3AF]" />
                  <span>{isEs ? 'Cerrar sesión' : 'Sign Out'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] text-[#F5F5F7] text-sm font-semibold flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{isEs ? 'Entrar con Google' : 'Sign In with Google'}</span>
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
