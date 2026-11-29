import type { MouseEvent as ReactMouseEvent } from "react";
import { elementoVisivel } from "@/lib/visibilidade";

/**
 * Menu de contexto em qualquer lugar da tela (fora das linhas).
 *
 * As linhas das tabelas abrem o menu do registro no próprio onContextMenu. Clicando com o
 * botão direito fora delas (espaço vazio, cabeçalho, rodapé...), o menu é o do registro
 * selecionado (o último clicado): o evento é repassado à linha dele, então cada tela usa o
 * mesmo menu de sempre, com o "Ver". Sem registro selecionado, quem chamou mostra só as
 * opções que não dependem de registro (se houver).
 *
 * Linha selecionada = a do clique (data-registro-clicado, nas listas em que as linhas
 * marcadas na caixa de seleção também ficam destacadas) ou, sem essa marca, a única com
 * a classe row-selected. Vale a tabela mais próxima do clique.
 */

/** Evento repassado à linha: ao subir pela tela, não deve ser tratado de novo. */
let repassando = false;

/** Campos de texto ficam com o menu do navegador (copiar, colar...). */
export function cliqueEmCampoEditavel(alvo: EventTarget | null): boolean {
  return alvo instanceof HTMLElement && !!alvo.closest('input:not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]');
}

function linhaSelecionadaEm(area: Element): HTMLElement | null | undefined {
  const visiveis = (seletor: string) => Array.from(area.querySelectorAll<HTMLElement>(seletor)).filter((l) => elementoVisivel(l));
  const clicadas = visiveis('tbody tr[data-registro-clicado="true"]');
  if (clicadas.length === 1) return clicadas[0];
  const selecionadas = visiveis("tbody tr.row-selected");
  if (selecionadas.length === 0 && clicadas.length === 0) return undefined; // nada nesta área: sobe mais
  return selecionadas.length === 1 ? selecionadas[0] : null; // várias destacadas: não dá para saber qual
}

/**
 * Abre o menu do registro selecionado mais próximo do clique (dentro de `limite`).
 * Devolve true se o menu abriu (o menu do navegador já fica bloqueado).
 */
export function abrirMenuDoRegistroSelecionado(e: ReactMouseEvent, limite: Element | null): boolean {
  if (repassando || e.defaultPrevented || !limite) return false;
  let linha: HTMLElement | null | undefined;
  for (let el = e.target instanceof Element ? e.target : null; el && limite.contains(el); el = el.parentElement) {
    linha = linhaSelecionadaEm(el);
    if (linha !== undefined) break;
  }
  if (!linha) return false;
  const repassado = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, view: window });
  repassando = true;
  try {
    linha.dispatchEvent(repassado);
  } finally {
    repassando = false;
  }
  if (!repassado.defaultPrevented) return false; // a linha não tem menu
  e.preventDefault();
  e.stopPropagation();
  return true;
}

/** Durante o repasse, os handlers das áreas devem ignorar o evento (ele já é o da linha). */
export function repassandoMenu(): boolean {
  return repassando;
}
