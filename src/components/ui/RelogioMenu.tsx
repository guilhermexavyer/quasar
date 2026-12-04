"use client";

import { useSyncExternalStore } from "react";

/** Hora atual no formato HH:MM. */
function horaAtual(): string {
  const agora = new Date();
  return `${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`;
}

/** Avisa a cada virada de minuto (o primeiro aviso fica alinhado ao próximo minuto cheio). */
function assinarMinuto(aviso: () => void): () => void {
  let intervalo: number | undefined;
  const primeiro = window.setTimeout(() => {
    aviso();
    intervalo = window.setInterval(aviso, 60_000);
  }, 60_000 - (Date.now() % 60_000));
  // Volta da aba em segundo plano (os timers podem atrasar): atualiza na hora.
  document.addEventListener("visibilitychange", aviso);
  return () => {
    window.clearTimeout(primeiro);
    if (intervalo !== undefined) window.clearInterval(intervalo);
    document.removeEventListener("visibilitychange", aviso);
  };
}

/**
 * Horário atual (HH:MM) exibido no menu lateral, logo acima do botão do usuário.
 * Componente próprio para só ele renderizar a cada minuto.
 */
export default function RelogioMenu() {
  // No servidor não há hora do usuário: fica vazio até hidratar.
  const hora = useSyncExternalStore(assinarMinuto, horaAtual, () => "");
  return (
    <div
      className="flex w-full items-center justify-start px-1.5 pb-1"
      aria-label={hora ? `Horário atual: ${hora}` : undefined}
    >
      {/* Centralizado na coluna dos ícones (28px), na mesma posição com o menu aberto ou fechado. */}
      <span className="flex w-7 flex-shrink-0 justify-center">
        <span className="whitespace-nowrap text-sm leading-none tabular-nums text-white">{hora}</span>
      </span>
    </div>
  );
}
