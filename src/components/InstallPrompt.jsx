import { useState, useEffect } from "react";
import { useTheme } from "../hooks/useTheme";
import { CloseIcon } from "./Icons";

const DISMISSED_KEY = "cleanfeed-install-dismissed";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true;
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
}

export function InstallPrompt() {
  const { theme } = useTheme();
  const [visible, setVisible] = useState(false);
  const [nativePrompt, setNativePrompt] = useState(null);

  const [engaged, setEngaged] = useState(false);

  useEffect(() => {
    // Already installed — never show
    if (isStandalone()) return;
    // Already dismissed
    try { if (localStorage.getItem(DISMISSED_KEY) === "1") return; } catch {}
    setVisible(true);

    const handler = (e) => { e.preventDefault(); setNativePrompt(e); };
    window.addEventListener("beforeinstallprompt", handler);
    // Ask only once someone is actually reading: about a screen and a half down.
    const onScroll = () => { if (window.scrollY > window.innerHeight * 1.5) setEngaged(true); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Phones and tablets get the home-screen hint; desktops only when the browser offers a real install.
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (!visible || !engaged || (!touch && !nativePrompt)) return null;

  function handleDismiss() {
    setVisible(false);
    try { localStorage.setItem(DISMISSED_KEY, "1"); } catch {}
  }

  async function handleNativeInstall() {
    if (!nativePrompt) return;
    nativePrompt.prompt();
    const result = await nativePrompt.userChoice;
    if (result.outcome === "accepted") handleDismiss();
  }

  return (
    <div style={{
      position: "fixed", bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", left: 12, right: 12,
      maxWidth: 380, margin: "0 auto", zIndex: 100,
      background: theme.colors.surface,
      border: `1px solid ${theme.colors.border}`,
      borderRadius: theme.radii.md,
      padding: "10px 14px",
      display: "flex", alignItems: "center", gap: 10,
      boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
    }}>
      <div style={{ flex: 1 }}>
        <p style={{
          fontFamily: theme.fonts.mono, fontSize: 11, fontWeight: 600,
          color: theme.colors.textStrong, marginBottom: 3,
        }}>
          Install Clean Feed
        </p>
        {nativePrompt ? (
          <button onClick={handleNativeInstall} style={{
            fontFamily: theme.fonts.mono, fontSize: 11, fontWeight: 600,
            padding: "4px 12px", background: theme.colors.textStrong,
            color: theme.colors.bg, border: "none", borderRadius: theme.radii.sm,
            cursor: "pointer", letterSpacing: "0",
          }}>
            Install
          </button>
        ) : (
          <p style={{
            fontFamily: theme.fonts.mono, fontSize: 11,
            color: theme.colors.textMuted, lineHeight: 1.4,
          }}>
            {isIOS()
              ? "Tap the share button \u23CE then \u201CAdd to Home Screen\u201D"
              : "Tap \u22EE menu \u2192 \u201CInstall app\u201D or \u201CAdd to Home Screen\u201D"
            }
          </p>
        )}
      </div>
      <button onClick={handleDismiss} aria-label="Dismiss" style={{
        width: 36, height: 36, display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: "none", border: "none", borderRadius: 999, color: theme.colors.textFaint,
        cursor: "pointer", flexShrink: 0, marginRight: -6,
      }}>
        <CloseIcon size={16} />
      </button>
    </div>
  );
}
