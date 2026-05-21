"use client";

import { useEffect, useRef, useState, useCallback } from "react";

type SaveStatus = "idle" | "saving" | "saved" | "error";
type AppState = "loading" | "login" | "editor";

// ── Theme helpers ────────────────────────────────────────
function getStoredTheme(): "dark" | "light" {
  if (typeof window === "undefined") return "light";
  return (localStorage.getItem("reviewer-theme") as "dark" | "light") ?? "light";
}

function applyTheme(theme: "dark" | "light") {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

// ── Component ────────────────────────────────────────────
export default function ReviewerPage() {
  const [appState, setAppState] = useState<AppState>("loading");
  const [content, setContent] = useState("");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [lineCount, setLineCount] = useState(1);
  const [fontSize, setFontSize] = useState(15);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("light");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedContent = useRef("");

  // Initialise theme from localStorage on first render
  useEffect(() => {
    const stored = getStoredTheme();
    setTheme(stored);
    applyTheme(stored);
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === "dark" ? "light" : "dark";
      applyTheme(next);
      localStorage.setItem("reviewer-theme", next);
      return next;
    });
  };

  // ── Notes loading ────────────────────────────────────────
  const loadNotes = useCallback(async () => {
    try {
      const res = await fetch("/api/notes");
      if (res.status === 401) { setAppState("login"); return; }
      const data = await res.json();
      setContent(data.content || "");
      lastSavedContent.current = data.content || "";
      if (data.lastModified) setLastSaved(new Date(data.lastModified));
      updateCounts(data.content || "");
      setAppState("editor");
      setTimeout(() => textareaRef.current?.focus(), 100);
    } catch {
      setAppState("login");
    }
  }, []);

  useEffect(() => { loadNotes(); }, [loadNotes]);

  useEffect(() => {
    if (appState === "login") setTimeout(() => passwordRef.current?.focus(), 100);
  }, [appState]);

  const updateCounts = (text: string) => {
    setCharCount(text.length);
    setLineCount(text ? text.split("\n").length : 1);
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
  };

  // ── Auth ─────────────────────────────────────────────────
  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!password.trim()) return;
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        setPassword("");
        await loadNotes();
      } else {
        setLoginError("wrong password");
        setPassword("");
        setTimeout(() => passwordRef.current?.focus(), 50);
      }
    } catch {
      setLoginError("connection error");
    }
    setLoginLoading(false);
  };

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setContent("");
    lastSavedContent.current = "";
    setAppState("login");
  };

  // ── Save ─────────────────────────────────────────────────
  const save = useCallback(async (text: string) => {
    if (text === lastSavedContent.current) return;
    setSaveStatus("saving");
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      if (res.status === 401) { setAppState("login"); return; }
      const data = await res.json();
      lastSavedContent.current = text;
      if (data.lastModified) setLastSaved(new Date(data.lastModified));
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2500);
    } catch {
      setSaveStatus("error");
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);
    updateCounts(val);
    setSaveStatus("idle");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => save(val), 900);
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        if (appState === "editor") {
          if (saveTimer.current) clearTimeout(saveTimer.current);
          save(content);
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [content, save, appState]);

  // ── Helpers ──────────────────────────────────────────────
  const formatTime = (d: Date) =>
    d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  const getStatus = () => {
    if (saveStatus === "saving") return { dot: "var(--accent)", label: "saving..." };
    if (saveStatus === "saved") return { dot: "var(--green)", label: `saved at ${lastSaved ? formatTime(lastSaved) : ""}` };
    if (saveStatus === "error") return { dot: "var(--red)", label: "save failed — check connection" };
    if (content !== lastSavedContent.current) return { dot: "var(--accent-dim)", label: "unsaved changes" };
    return { dot: "var(--text-faint)", label: lastSaved ? `last saved ${formatTime(lastSaved)}` : "no changes" };
  };

  const status = getStatus();

  // ── Theme toggle button (shared) ─────────────────────────
  const ThemeToggle = ({ style }: { style?: React.CSSProperties }) => (
    <button
      className="toolbar-btn"
      onClick={toggleTheme}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      style={style}
    >
      {theme === "dark" ? "☀" : "◑"}
    </button>
  );

  // ── LOADING ──────────────────────────────────────────────
  if (appState === "loading") {
    return (
      <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", transition: "background 0.2s ease" }}>
        <div style={{ display: "flex", gap: "6px" }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{
              width: 6, height: 6,
              borderRadius: "50%",
              background: "var(--text-faint)",
              animation: "pulse 1.2s ease-in-out infinite",
              animationDelay: `${i * 0.2}s`,
            }} />
          ))}
        </div>
        <style>{`@keyframes pulse { 0%,100%{opacity:0.2;transform:scale(0.8)} 50%{opacity:1;transform:scale(1)} }`}</style>
      </div>
    );
  }

  // ── LOGIN ────────────────────────────────────────────────
  if (appState === "login") {
    return (
      <div style={{
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg)",
        flexDirection: "column",
        gap: 0,
        transition: "background 0.2s ease",
        position: "relative",
      }}>
        <style>{`
          @keyframes fadeUp { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
          @keyframes pulse { 0%,100%{opacity:0.2;transform:scale(0.8)} 50%{opacity:1;transform:scale(1)} }
          .login-box { animation: fadeUp 0.4s ease forwards; }
          .login-input { outline: none; background: var(--surface2); border: 1px solid var(--border-bright); color: var(--text); font-family: 'Inconsolata', monospace; font-size: 16px; padding: 11px 16px; width: 100%; letter-spacing: 2px; border-radius: 3px; transition: border-color 0.2s, background 0.2s; }
          .login-input:focus { border-color: var(--accent-dim); }
          .login-input::placeholder { letter-spacing: 0; color: var(--text-faint); }
          .login-btn { cursor: pointer; background: var(--accent); color: var(--bg); border: none; font-family: 'Inconsolata', monospace; font-size: 14px; font-weight: 700; padding: 11px 28px; border-radius: 3px; letter-spacing: 1px; transition: opacity 0.15s, transform 0.1s; }
          .login-btn:hover { opacity: 0.85; }
          .login-btn:active { transform: scale(0.98); }
          .login-btn:disabled { opacity: 0.4; cursor: default; }
          .show-btn { cursor: pointer; background: none; border: none; color: var(--text-faint); font-family: 'Inconsolata', monospace; font-size: 12px; padding: 4px 0; letter-spacing: 0.5px; transition: color 0.15s; }
          .show-btn:hover { color: var(--text-dim); }
          .toolbar-btn { cursor: pointer; background: none; border: none; color: var(--text-faint); font-family: 'Inconsolata', monospace; font-size: 12px; letter-spacing: 0.5px; padding: 4px 8px; border-radius: 2px; transition: color 0.15s, background 0.15s; }
          .toolbar-btn:hover { color: var(--text); background: var(--surface2); }
        `}</style>

        {/* Theme toggle — top-right corner */}
        <div style={{ position: "absolute", top: 12, right: 16 }}>
          <ThemeToggle />
        </div>

        <div className="login-box" style={{
          width: "100%",
          maxWidth: 360,
          padding: "0 24px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
        }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 11, letterSpacing: "4px", color: "var(--text-faint)", textTransform: "uppercase", marginBottom: 8 }}>
              ▸ reviewer
            </div>
            <div style={{ fontSize: 13, color: "var(--text-dim)", letterSpacing: "0.5px" }}>
              enter password to continue
            </div>
          </div>

          <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ position: "relative" }}>
              <input
                ref={passwordRef}
                className="login-input"
                type={showPassword ? "text" : "password"}
                placeholder="password"
                value={password}
                onChange={e => { setPassword(e.target.value); setLoginError(""); }}
                autoComplete="current-password"
                spellCheck={false}
              />
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <button type="button" className="show-btn" onClick={() => setShowPassword(v => !v)}>
                {showPassword ? "hide" : "show"} password
              </button>
              {loginError && (
                <span style={{ fontSize: 12, color: "var(--red)", letterSpacing: "0.5px" }}>
                  ✕ {loginError}
                </span>
              )}
            </div>

            <button className="login-btn" type="submit" disabled={loginLoading || !password.trim()}>
              {loginLoading ? "checking..." : "unlock →"}
            </button>
          </form>

          <div style={{ textAlign: "center", fontSize: 11, color: "var(--text-faint)", letterSpacing: "0.5px" }}>
            session stays active for 30 days
          </div>
        </div>
      </div>
    );
  }

  // ── EDITOR ───────────────────────────────────────────────
  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "var(--bg)", transition: "background 0.2s ease" }}>
      <style>{`
        @keyframes fadeIn { from{opacity:0} to{opacity:1} }
        @keyframes pulse { 0%,100%{opacity:0.2;transform:scale(0.8)} 50%{opacity:1;transform:scale(1)} }
        .editor-wrap { animation: fadeIn 0.3s ease; }
        .toolbar-btn { cursor: pointer; background: none; border: none; color: var(--text-faint); font-family: 'Inconsolata', monospace; font-size: 12px; letter-spacing: 0.5px; padding: 4px 8px; border-radius: 2px; transition: color 0.15s, background 0.15s; }
        .toolbar-btn:hover { color: var(--text); background: var(--surface2); }
        .toolbar-btn.active { color: var(--accent); }
        .textarea { resize: none; outline: none; border: none; background: transparent; color: var(--text); font-family: 'Inconsolata', monospace; line-height: 1.75; width: 100%; flex: 1; padding: 40px 48px; caret-color: var(--accent); transition: color 0.2s ease; }
        .textarea::placeholder { color: var(--text-faint); }
        @media (max-width: 600px) { .textarea { padding: 24px 20px; } }
      `}</style>

      {/* Top bar */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 16px", height: 42,
        borderBottom: "1px solid var(--border)",
        background: "var(--surface)",
        flexShrink: 0,
        transition: "background 0.2s ease, border-color 0.2s ease",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 11, letterSpacing: "3px", color: "var(--text-faint)", textTransform: "uppercase" }}>▸ reviewer</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {/* Font size */}
          <button className="toolbar-btn" onClick={() => setFontSize(s => Math.max(11, s - 1))} title="Decrease font size">A−</button>
          <span style={{ fontSize: 11, color: "var(--text-faint)", minWidth: 22, textAlign: "center" }}>{fontSize}</span>
          <button className="toolbar-btn" onClick={() => setFontSize(s => Math.min(26, s + 1))} title="Increase font size">A+</button>

          <div style={{ width: 1, height: 16, background: "var(--border)", margin: "0 4px" }} />

          {/* Theme toggle */}
          <ThemeToggle />

          <div style={{ width: 1, height: 16, background: "var(--border)", margin: "0 4px" }} />

          {/* Logout */}
          <button className="toolbar-btn" onClick={handleLogout} title="Lock and logout">
            lock
          </button>
        </div>
      </div>

      {/* Editor */}
      <div className="editor-wrap" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <textarea
          ref={textareaRef}
          className="textarea"
          value={content}
          onChange={handleChange}
          placeholder="start typing — autosaves to notes.txt"
          spellCheck={false}
          style={{ fontSize: `${fontSize}px` }}
        />
      </div>

      {/* Status bar */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 16px", height: 28,
        borderTop: "1px solid var(--border)",
        background: "var(--surface)",
        flexShrink: 0,
        transition: "background 0.2s ease, border-color 0.2s ease",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{
            width: 6, height: 6, borderRadius: "50%",
            background: status.dot,
            transition: "background 0.3s",
            flexShrink: 0,
          }} />
          <span style={{ fontSize: 11, color: "var(--text-faint)", letterSpacing: "0.3px" }}>{status.label}</span>
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          {[
            { label: "ln", value: lineCount },
            { label: "wd", value: wordCount },
            { label: "ch", value: charCount },
          ].map(({ label, value }) => (
            <span key={label} style={{ fontSize: 11, color: "var(--text-faint)" }}>
              <span style={{ color: "var(--text-dim)" }}>{value}</span> {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}