import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall, type InstallTarget } from '../hooks/usePWAInstall';
import { logActivityEvent } from '../data/activityTracker';
import { trackInstallPromptClicked, trackInstallPromptShown } from '../utils/metaPixel';

const ANDROID_INSTALL_URL =
  'https://tryloopreel.com/?install=android';
const IOS_INSTALL_URL =
  'https://tryloopreel.com/?install=ios';

const AppleIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.68-.82 1.13-1.97 1.01-3.12-.98.04-2.16.65-2.86 1.47-.62.72-1.17 1.89-1.02 3.01 1.09.08 2.2-.55 2.87-1.36Z" />
  </svg>
);

const AndroidIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.463 11.463 0 00-8.94 0L5.65 5.67c-.19-.28-.54-.37-.83-.22-.3.16-.42.54-.26.85l1.84 3.18C4.07 10.94 2.5 13.4 2.5 16.25h19c0-2.85-1.57-5.31-3.9-6.77zM8.5 13.75a1 1 0 110-2 1 1 0 010 2zm7 0a1 1 0 110-2 1 1 0 010 2z" />
  </svg>
);

interface PWAInstallButtonProps {
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onInstalled }) => {
  const {
    isInstallable,
    isInstalled,
    isInIframe,
    installTarget,
    clearInstallQuery,
    install,
  } = usePWAInstall();
  const [activeModal, setActiveModal] = useState<InstallTarget>(null);

  // If the user arrived via the Android or iOS direct install link, open that platform's card ready to tap
  useEffect(() => {
    if (installTarget && !isInstalled && !isInIframe) {
      setActiveModal(installTarget);
    }
  }, [installTarget, isInstalled, isInIframe]);

  // Track InstallPromptShown when the iOS or Android install dialog is displayed
  useEffect(() => {
    if (activeModal === 'android' || activeModal === 'ios') {
      trackInstallPromptShown(activeModal);
    }
  }, [activeModal]);

  // Suppress buttons automatically when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const closeModal = () => {
    setActiveModal(null);
    clearInstallQuery();
  };

  const handleNativeInstall = async () => {
    void logActivityEvent('install_click_android');
    trackInstallPromptClicked('android');
    const accepted = await install();
    if (accepted) {
      void logActivityEvent('app_installed');
      setActiveModal(null);
      onInstalled?.();
    }
  };

  const handleAndroidClick = async () => {
    void logActivityEvent('install_click_android');
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        void logActivityEvent('app_installed');
        setActiveModal(null);
        onInstalled?.();
      }
      return;
    }
    setActiveModal('android');
  };

  const handleIOSClick = () => {
    void logActivityEvent('install_click_ios');
    setActiveModal('ios');
  };

  return (
    <>
      <div className="flex items-center gap-1.5 shrink-0">
        {isInIframe ? (
          <>
            <a
              href={ANDROID_INSTALL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void logActivityEvent('install_click_android')}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition-all shrink-0"
              title="Install LoopReel Studio on Android"
            >
              <AndroidIcon className="w-3.5 h-3.5 text-emerald-400" />
              <span>Android</span>
              <ExternalLink className="w-3 h-3 text-emerald-400/80" />
            </a>

            <a
              href={IOS_INSTALL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void logActivityEvent('install_click_ios')}
              className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition-all shrink-0"
              title="Install LoopReel Studio on iPhone & iPad (iOS)"
            >
              <AppleIcon className="w-3.5 h-3.5 text-sky-300" />
              <span>iOS</span>
              <ExternalLink className="w-3 h-3 text-sky-300/80" />
            </a>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleAndroidClick}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition-all shrink-0"
              title="Install LoopReel Studio on Android"
            >
              <AndroidIcon className="w-3.5 h-3.5 text-emerald-400" />
              <span>Android</span>
            </button>

            <button
              type="button"
              onClick={handleIOSClick}
              className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition-all shrink-0"
              title="Install LoopReel Studio on iPhone & iPad (iOS)"
            >
              <AppleIcon className="w-3.5 h-3.5 text-sky-300" />
              <span>iOS</span>
            </button>
          </>
        )}
      </div>

      {activeModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-900 border border-amber-500/40 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="LoopReel Studio"
                  className="w-10 h-10 rounded-xl border border-amber-500/40 shadow"
                />
                <div>
                  <h3 className="text-sm font-black text-white">
                    {activeModal === 'ios' ? 'Get LoopReel for iOS' : 'Get LoopReel for Android'}
                  </h3>
                  <p className="text-[11px] text-amber-300 font-medium">
                    {activeModal === 'ios'
                      ? 'iPhone & iPad • Full-Screen App'
                      : 'Android & Chrome • Full-Screen App'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close install dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeModal === 'android' ? (
              isInstallable ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Ready to install on your Android device—one tap puts LoopReel Studio straight
                    onto your home screen.
                  </p>
                  <button
                    type="button"
                    onClick={handleNativeInstall}
                    className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg shadow-emerald-500/20"
                  >
                    <Download className="w-4 h-4" />
                    <span>Install Android App Now</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-2.5 text-xs text-slate-300 bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                    <p className="font-bold text-white flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                      Install on Android (Chrome):
                    </p>
                    <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
                      <li>Tap the green button below to open LoopReel directly in Chrome.</li>
                      <li>
                        Tap the <strong className="text-white">⋮ menu</strong> in the top-right
                        corner and tap <strong className="text-white">Install app</strong> or{' '}
                        <strong className="text-white">Add to Home screen</strong>.
                      </li>
                    </ol>
                  </div>

                  <a
                    href={ANDROID_INSTALL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      trackInstallPromptClicked('android');
                    }}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-emerald-500/20"
                  >
                    <AndroidIcon className="w-4 h-4" />
                    <span>Open Android Install Link</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )
            ) : (
              <div className="space-y-3">
                <div className="space-y-2.5 text-xs text-slate-300 bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                  <p className="font-bold text-white flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 text-sky-400" />
                    Install on iPhone / iPad (Safari):
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
                    <li>
                      Tap the <strong className="text-white">Share</strong> button at the bottom of
                      Safari.
                    </li>
                    <li>
                      Scroll down and tap{' '}
                      <strong className="text-white">Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong className="text-sky-300">Add</strong>—LoopReel launches full
                      screen like a native iOS app!
                    </li>
                  </ol>
                </div>

                <a
                  href={IOS_INSTALL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    trackInstallPromptClicked('ios');
                  }}
                  className="w-full py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-sky-500/20"
                >
                  <AppleIcon className="w-4 h-4" />
                  <span>Open iOS Install Link in Safari</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={closeModal}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
