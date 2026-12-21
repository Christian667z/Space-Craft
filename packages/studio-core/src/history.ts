import type { Project } from "./types.js";

export type History = {
  past: Project[];
  future: Project[];
};

const MAX_HISTORY = 50;

export const emptyHistory: History = { past: [], future: [] };

/** Empile l'état courant avant une mutation. */
export function pushHistory(history: History, project: Project): History {
  return {
    past: [...history.past.slice(-(MAX_HISTORY - 1)), project],
    future: [],
  };
}

export function undo(
  history: History,
  current: Project,
): { project: Project; history: History } | null {
  const previous = history.past[history.past.length - 1];
  if (!previous) return null;
  return {
    project: previous,
    history: {
      past: history.past.slice(0, -1),
      future: [current, ...history.future].slice(0, MAX_HISTORY),
    },
  };
}

export function redo(
  history: History,
  current: Project,
): { project: Project; history: History } | null {
  const next = history.future[0];
  if (!next) return null;
  return {
    project: next,
    history: {
      past: [...history.past.slice(-(MAX_HISTORY - 1)), current],
      future: history.future.slice(1),
    },
  };
}
