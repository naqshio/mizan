"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickVoice, speechChunks, speechLang } from "@/lib/speech/chunks";

type State = "idle" | "playing" | "paused";

/** Run id of the player currently speaking, shared by every player on the page. */
let activeRun = 0;

const LANG_NAMES: Record<string, string> = { en: "English", ur: "Urdu", ar: "Arabic", fr: "French", id: "Indonesian", tr: "Turkish" };

/**
 * "Listen / Read Aloud" using the browser's built-in Web Speech API (no server, no cost).
 * Renders nothing where speech synthesis is unavailable. Only one player speaks at a time.
 */
export function ReadAloudButton({ text, lang = "en", label = "Listen" }: { text: string; lang?: string; label?: string }) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<State>("idle");
  const [noVoice, setNoVoice] = useState(false);
  const runRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setSupported(true);
    const check = () => setNoVoice(window.speechSynthesis.getVoices().length > 0 && !pickVoice(window.speechSynthesis.getVoices(), lang));
    check();
    window.speechSynthesis.addEventListener("voiceschanged", check);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", check);
    };
  }, [lang]);

  // Stop speech if this player unmounts while it owns playback.
  useEffect(() => {
    const ownRun = runRef;
    return () => {
      if (ownRun.current > 0 && ownRun.current === activeRun && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const stop = useCallback(() => {
    runRef.current = 0;
    window.speechSynthesis.cancel();
    setState("idle");
  }, []);

  const play = useCallback(() => {
    const synth = window.speechSynthesis;
    if (state === "paused") {
      synth.resume();
      setState("playing");
      return;
    }
    synth.cancel(); // stop any other player on the page
    const run = Date.now();
    runRef.current = run;
    activeRun = run;
    const chunks = speechChunks(text);
    const voice = pickVoice(synth.getVoices(), lang);
    chunks.forEach((chunk, i) => {
      const u = new SpeechSynthesisUtterance(chunk);
      u.lang = speechLang(lang);
      if (voice) u.voice = voice;
      u.rate = 0.95;
      if (i === chunks.length - 1) {
        u.onend = () => {
          if (runRef.current === run) setState("idle");
        };
      } else {
        u.onend = () => {
          // Another player took over: reflect that this one stopped.
          if (activeRun !== run) setState("idle");
        };
      }
      u.onerror = () => {
        if (runRef.current === run) setState("idle");
      };
      synth.speak(u);
    });
    setState(chunks.length > 0 ? "playing" : "idle");
  }, [lang, state, text]);

  const pause = useCallback(() => {
    window.speechSynthesis.pause();
    setState("paused");
  }, []);

  if (!supported || !text.trim()) return null;

  const button = "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors";
  return (
    <div role="group" aria-label={`Read aloud in ${LANG_NAMES[lang] ?? lang}`} className="flex flex-wrap items-center gap-2">
      {state === "playing" ? (
        <button type="button" onClick={pause} className={`${button} border-gold text-gold`}>
          <span aria-hidden="true">❚❚</span> Pause
        </button>
      ) : (
        <button type="button" onClick={play} className={`${button} border-line text-ivory hover:border-gold`}>
          <span aria-hidden="true">▶</span> {state === "paused" ? "Resume" : label}
        </button>
      )}
      {state !== "idle" ? (
        <button type="button" onClick={stop} className={`${button} border-line text-mist hover:text-ivory`}>
          <span aria-hidden="true">■</span> Stop
        </button>
      ) : null}
      <span aria-live="polite" className="sr-only">
        {state === "playing" ? "Reading aloud" : state === "paused" ? "Paused" : ""}
      </span>
      {noVoice ? <span className="text-xs text-mist">No {LANG_NAMES[lang] ?? lang} voice on this device; the default voice is used.</span> : null}
    </div>
  );
}
