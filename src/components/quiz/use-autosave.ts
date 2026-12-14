"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type SaveStatus = "idle" | "saving" | "saved" | "retrying" | "offline" | "locked";

const INDEX_DEBOUNCE_MS = 600;
const MAX_RETRY_MS = 30_000;

/**
 * Saves answers and the current position of a quiz attempt as they change.
 *
 * - Answers are queued per question (latest choice wins) and sent in one
 *   upsert; failed saves are retried with backoff and when the browser
 *   comes back online.
 * - The current position is debounced.
 * - `flush()` resolves once everything is stored (used before submitting).
 */
export function useQuizAutosave(attemptId: string) {
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  const answers = useRef(new Map<string, string>());
  const index = useRef<number | null>(null);
  const running = useRef(false);
  const retryDelay = useRef(1000);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const indexTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiters = useRef<{ resolve: () => void; reject: (e: Error) => void }[]>([]);
  const [status, setStatus] = useState<SaveStatus>("idle");
  // lets a scheduled retry call the latest `run`
  const runRef = useRef<() => void>(() => {});

  const hasPending = () => answers.current.size > 0 || index.current !== null;

  const run = useCallback(async () => {
    if (running.current || !hasPending()) return;
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    running.current = true;
    setStatus("saving");
    const supabase = (supabaseRef.current ??= createClient());
    try {
      while (hasPending()) {
        if (answers.current.size > 0) {
          const batch = [...answers.current.entries()];
          const { error } = await supabase.from("attempt_answers").upsert(
            batch.map(([question_id, selected_choice]) => ({ attempt_id: attemptId, question_id, selected_choice })),
            { onConflict: "attempt_id,question_id" },
          );
          if (error) throw error;
          // keep entries that changed again while we were saving
          for (const [q, c] of batch) if (answers.current.get(q) === c) answers.current.delete(q);
        }
        if (index.current !== null) {
          const value = index.current;
          const { error } = await supabase.from("quiz_attempts").update({ current_index: value }).eq("id", attemptId);
          if (error) throw error;
          if (index.current === value) index.current = null;
        }
      }
      retryDelay.current = 1000;
      setStatus("saved");
      for (const w of waiters.current.splice(0)) w.resolve();
    } catch (err) {
      const message = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
      if (/no longer in progress/i.test(message)) {
        // submitted or discarded in another tab: nothing more can be saved
        answers.current.clear();
        index.current = null;
        setStatus("locked");
        for (const w of waiters.current.splice(0)) w.reject(new Error("This quiz is no longer in progress."));
      } else {
        setStatus(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "retrying");
        retryTimer.current = setTimeout(() => runRef.current(), retryDelay.current);
        retryDelay.current = Math.min(retryDelay.current * 2, MAX_RETRY_MS);
      }
    } finally {
      running.current = false;
    }
  }, [attemptId]);

  useEffect(() => {
    runRef.current = () => void run();
  }, [run]);

  const saveAnswer = useCallback(
    (questionId: string, choice: string) => {
      answers.current.set(questionId, choice);
      void run();
    },
    [run],
  );

  const savePosition = useCallback(
    (value: number) => {
      index.current = value;
      if (indexTimer.current) clearTimeout(indexTimer.current);
      indexTimer.current = setTimeout(() => void run(), INDEX_DEBOUNCE_MS);
    },
    [run],
  );

  const flush = useCallback(
    (timeoutMs = 15_000) =>
      new Promise<void>((resolve, reject) => {
        if (!hasPending() && !running.current) return resolve();
        const timer = setTimeout(() => reject(new Error("Your latest answers could not be saved yet.")), timeoutMs);
        waiters.current.push({
          resolve: () => {
            clearTimeout(timer);
            resolve();
          },
          reject: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        });
        if (indexTimer.current) clearTimeout(indexTimer.current);
        void run();
      }),
    [run],
  );

  useEffect(() => {
    const onOnline = () => void run();
    const onHidden = () => {
      if (document.visibilityState === "hidden") void run();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasPending()) {
        void run();
        e.preventDefault();
      }
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("beforeunload", onBeforeUnload);
      // leaving the page (or it being hidden by the router): save what is left
      if (indexTimer.current) clearTimeout(indexTimer.current);
      void run();
    };
  }, [run]);

  return { status, saveAnswer, savePosition, flush };
}
