"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";

export function Voice({ text }: { text: string }) {
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const [state, setState] = useState<"idle" | "playing" | "played">("idle");
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const speech = window.speechSynthesis;
    if (!speech) { setChecked(true); return; }
    const refresh = () => {
      setVoice(speech.getVoices().find(item => item.localService && item.lang.startsWith("en")));
      setChecked(true);
    };
    refresh();
    speech.addEventListener("voiceschanged", refresh);
    return () => speech.removeEventListener("voiceschanged", refresh);
  }, []);

  useEffect(() => () => {
    if (utterance.current) {
      utterance.current.onend = null;
      utterance.current.onerror = null;
      window.speechSynthesis?.cancel();
      utterance.current = null;
    }
  }, [text]);

  function play() {
    if (!voice) return;
    const speech = window.speechSynthesis;
    if (state === "playing") {
      speech.cancel();
      setState("played");
      return;
    }
    speech.cancel();
    const phrase = new SpeechSynthesisUtterance(text);
    utterance.current = phrase;
    phrase.voice = voice;
    phrase.rate = 0.92;
    const finish = () => { if (utterance.current === phrase) utterance.current = null; setState("played"); };
    phrase.onend = finish;
    phrase.onerror = finish;
    setState("playing");
    speech.speak(phrase);
  }

  if (!checked) return null;
  if (!voice) return <small className="request-help">Voice playback needs a local English voice on this device.</small>;
  return <button type="button" className="text-button" onClick={play}>
    {state === "playing" ? <Square size={16} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
    {state === "playing" ? "Stop playback" : state === "played" ? "Replay explanation" : "Listen to explanation"}
  </button>;
}
