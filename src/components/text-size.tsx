"use client";

import { useEffect, useState } from "react";

export function TextSize() {
  const [large, setLarge] = useState(false);
  useEffect(() => {
    try {
      const value = localStorage.getItem("kinshield-text-size") === "large";
      if (value) document.documentElement.dataset.textSize = "large";
      setLarge(value);
    } catch {}
  }, []);

  function change() {
    const next = !large;
    setLarge(next);
    document.documentElement.dataset.textSize = next ? "large" : "standard";
    try { localStorage.setItem("kinshield-text-size", next ? "large" : "standard"); } catch {}
  }

  return <button type="button" className="text-button text-size" onClick={change} aria-pressed={large}>Large text</button>;
}
