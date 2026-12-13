"use client";

import { useEffect, useState } from "react";

export function TextSize() {
  const [large, setLarge] = useState<boolean | null>(null);
  useEffect(() => {
    let value = false;
    try {
      value = localStorage.getItem("kinshield-text-size") === "large";
    } catch {}
    if (value) document.documentElement.dataset.textSize = "large";
    setLarge(value);
  }, []);

  function change() {
    const next = !large;
    setLarge(next);
    document.documentElement.dataset.textSize = next ? "large" : "standard";
    try { localStorage.setItem("kinshield-text-size", next ? "large" : "standard"); } catch {}
  }

  return <button type="button" className="text-button text-size" onClick={change}
    disabled={large === null} aria-pressed={large === true}>Large text</button>;
}
