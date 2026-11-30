"use client";

import { useEffect } from "react";

import { pageKey, type Click } from "@/lib/clicks/clicks";

const SEND_EVERY_MS = 10_000;
const MAX_BATCH = 100;

/**
 * Un seul écouteur pour toute l'appli de l'enseignante : note l'action (`data-action`) et la page,
 * puis envoie par lots. Ne bloque jamais le clic ; un lot perdu n'est pas renvoyé.
 */
export function ClickTracker() {
  useEffect(() => {
    let queue: Click[] = [];
    const send = () => {
      if (queue.length === 0) return;
      const body = JSON.stringify(queue.slice(0, MAX_BATCH));
      queue = queue.slice(MAX_BATCH);
      void fetch("/api/clicks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        // L'envoi se termine même si la page se ferme.
        keepalive: true,
      }).catch(() => undefined);
    };
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      // Un clic sur le fond d'une zone marquée n'est pas une action.
      if (!e.target.closest("a, button, summary, label, select, input, textarea")) return;
      const action = e.target.closest<HTMLElement>("[data-action]")?.dataset.action;
      const page = pageKey(window.location.pathname);
      if (action && page) queue.push({ action, page, at: new Date().toISOString() });
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") send();
    };
    // En capture : la page est encore celle du clic, même si le lien change de page.
    document.addEventListener("click", onClick, { capture: true, passive: true });
    document.addEventListener("visibilitychange", onHide);
    const timer = window.setInterval(send, SEND_EVERY_MS);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      document.removeEventListener("visibilitychange", onHide);
      window.clearInterval(timer);
      send();
    };
  }, []);
  return null;
}
