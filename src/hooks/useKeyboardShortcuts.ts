import { useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";

interface Options {
  onCommandPalette: () => void;
  onNewTask: () => void;
  onNewProject: () => void;
  onShortcuts: () => void;
  isModalOpen: boolean;
}

export function useKeyboardShortcuts({
  onCommandPalette,
  onNewTask,
  onNewProject,
  onShortcuts,
  isModalOpen,
}: Options) {
  const navigate = useNavigate();
  const location = useLocation();
  const gPressedRef = useRef(false);
  const gTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isOnBoard = location.pathname.startsWith("/board");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      const isInput = tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement).isContentEditable;

      const cmd = e.metaKey || e.ctrlKey;

      // ── Cmd+K: Command Palette ──────────────────────────────────────
      if (cmd && e.key === "k") {
        e.preventDefault();
        onCommandPalette();
        return;
      }

      // ── Cmd+N: New task ─────────────────────────────────────────────
      if (cmd && !e.shiftKey && e.key === "n") {
        e.preventDefault();
        onNewTask();
        return;
      }

      // ── Cmd+Shift+N: New project ────────────────────────────────────
      if (cmd && e.shiftKey && e.key === "N") {
        e.preventDefault();
        onNewProject();
        return;
      }

      // Remaining shortcuts: skip if typing in an input or modal is open
      if (isInput || isModalOpen) return;

      // ── ? — shortcuts help ──────────────────────────────────────────
      if (e.key === "?") {
        onShortcuts();
        return;
      }

      // ── G-sequence navigation ───────────────────────────────────────
      if (e.key === "g" || e.key === "G") {
        gPressedRef.current = true;
        if (gTimerRef.current) clearTimeout(gTimerRef.current);
        gTimerRef.current = setTimeout(() => { gPressedRef.current = false; }, 1000);
        return;
      }

      if (gPressedRef.current) {
        gPressedRef.current = false;
        if (gTimerRef.current) clearTimeout(gTimerRef.current);
        switch (e.key.toLowerCase()) {
          case "d": navigate("/"); return;
          case "p": navigate("/projects"); return;
          case "b": navigate("/board"); return;
          case "a": navigate("/analytics"); return;
        }
      }

      // ── Board-only shortcuts ────────────────────────────────────────
      if (!isOnBoard) return;

      if (e.key === "n" || e.key === "N") {
        onNewTask();
        return;
      }

      if (e.key === "f" || e.key === "F") {
        const searchInput = document.querySelector<HTMLInputElement>(
          'input[placeholder="Search tasks..."]'
        );
        searchInput?.focus();
        return;
      }
    };

    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      if (gTimerRef.current) clearTimeout(gTimerRef.current);
    };
  }, [isOnBoard, isModalOpen, onCommandPalette, onNewTask, onNewProject, onShortcuts, navigate]);
}
