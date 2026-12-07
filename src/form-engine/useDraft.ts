import { useMemo, useRef } from "react";
import type { Params } from "@shared/form-schema";

export interface DraftData {
  params: Params;
  note: string;
  savedAt: string;
}

/**
 * Rozepsaný formulář přežije výpadek signálu / zavření prohlížeče.
 * Klíč per zakázka+typ (nová položka) nebo per položka (editace).
 */
const DRAFT_PREFIX = "anse-draft:";

/** Klíče všech rozepsaných položek v tomhle prohlížeči (i cizích účtů). */
export function rozepsanePolozky(): string[] {
  try {
    const klice: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(DRAFT_PREFIX)) klice.push(k);
    }
    return klice;
  } catch {
    return [];
  }
}

/** Odhlášení (H01 #9): rozepsaná data zákazníka nesmí zůstat dalšímu na telefonu. */
export function smazRozepsane(): void {
  for (const k of rozepsanePolozky()) {
    try {
      localStorage.removeItem(k);
    } catch {
      // úložiště nedostupné — není co mazat
    }
  }
}

export function useDraft(key: string | null) {
  const storageKey = key ? `${DRAFT_PREFIX}${key}` : null;
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();

  return useMemo(
    () => ({
      read(): DraftData | null {
        if (!storageKey) return null;
        try {
          const raw = localStorage.getItem(storageKey);
          if (!raw) return null;
          const parsed = JSON.parse(raw) as DraftData;
          if (!parsed || typeof parsed !== "object" || !parsed.params) return null;
          return parsed;
        } catch {
          return null;
        }
      },
      save(params: Params, note: string): void {
        if (!storageKey) return;
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => {
          try {
            localStorage.setItem(
              storageKey,
              JSON.stringify({ params, note, savedAt: new Date().toISOString() } satisfies DraftData),
            );
          } catch {
            // plné úložiště — draft je jen pojistka, pokračujeme bez něj
          }
        }, 400);
      },
      clear(): void {
        if (!storageKey) return;
        clearTimeout(saveTimer.current);
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignorovat
        }
      },
    }),
    [storageKey],
  );
}
