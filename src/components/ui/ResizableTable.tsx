"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { prepararStringColunasSalvas, CSS_CABECALHO_SEQUENCIA, larguraColunaSequencia, medirCabecalhoColuna, medirCelulas } from "@/lib/colunasUtils";
import { elementoVisivel, useVersaoVisivel } from "@/lib/visibilidade";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";

export interface ResizableTableColumn<T = unknown> {
  key: string;
  label: string;
  headerClassName?: string;
  cellClassName?: string;
  align?: "left" | "center";
  render?: (row: T) => ReactNode;
  /** Largura desejada em px. Usada como valor inicial quando não há largura salva. */
  width?: number;
  /** Coluna fixa: não pode ser reordenada, redimensionada ou ordenada. */
  fixed?: boolean;
  /**
   * Coluna Status (bolinha), como nas listas de registros: sempre a primeira à
   * esquerda, largura fixa, sem nome no cabeçalho (só o ícone de ordenação) e
   * sem arrastar/redimensionar — só ordena.
   */
  status?: boolean;
}

/** Largura fixa da coluna Status (ícone + padding), igual às listas de registros. */
export const LARGURA_COLUNA_STATUS = 28;

/**
 * Próxima ordenação ao clicar no cabeçalho (três cliques, como nas listas):
 * crescente → decrescente → padrão (coluna null).
 */
export function proximaOrdenacao(
  atual: { coluna: string | null; asc: boolean },
  key: string
): { coluna: string | null; asc: boolean } {
  if (atual.coluna !== key) return { coluna: key, asc: true };
  return atual.asc ? { coluna: key, asc: false } : { coluna: null, asc: true };
}

/** Valor vazio na ordenação: fica sempre no fim, crescente ou decrescente. */
const vazioNaOrdenacao = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/** Compara dois valores de coluna: números como números; o resto como texto (pt-BR, "2" antes de "10"). */
export function compararValoresColuna(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "pt-BR", { numeric: true, sensitivity: "base" });
}

/**
 * Ordenação pelo clique no cabeçalho para as listas que não guardam a ordenação em outro
 * lugar: devolve as linhas ordenadas e as props sortColumn, sortAsc e onSortChange da
 * ResizableTable. `id` identifica a tabela na função: a ordenação fica guardada até fechar a
 * função ou sair (ver useOrdenacaoPersistida). Sem coluna escolhida, as linhas ficam na ordem recebida (a padrão).
 * `valorDe` dá o valor de uma coluna (padrão: o campo de mesmo nome da linha); use-o
 * quando a célula mostra outra coisa (o nome em vez do código, por exemplo).
 */
export function useOrdenacaoTabela<T>(id: string, rows: T[], valorDe?: (row: T, coluna: string) => unknown) {
  const [ordem, setOrdem] = useOrdenacaoPersistida<{ coluna: string | null; asc: boolean }>(id, { coluna: null, asc: true });
  let ordenados = rows;
  const coluna = ordem.coluna;
  if (coluna) {
    const valor = (row: T) => (valorDe ? valorDe(row, coluna) : (row as Record<string, unknown>)[coluna]);
    ordenados = [...rows].sort((x, y) => {
      const a = valor(x);
      const b = valor(y);
      const va = vazioNaOrdenacao(a);
      const vb = vazioNaOrdenacao(b);
      if (va || vb) return va === vb ? 0 : va ? 1 : -1;
      const cmp = compararValoresColuna(a, b);
      return ordem.asc ? cmp : -cmp;
    });
  }
  return {
    ordenados,
    props: {
      sortColumn: ordem.coluna,
      sortAsc: ordem.asc,
      onSortChange: (key: string) => setOrdem((atual) => proximaOrdenacao(atual, key)),
    },
  };
}

/** Persistência de ordem/largura das colunas (configuração do usuário). */
export interface ConfigColunasTabela {
  initialColumns?: { order: string[]; widths: Record<string, number> } | null;
  onColumnsChange?: (order: string[], widths: Record<string, number>) => void;
  storageKeySuffix?: string;
}

interface ResizableTableProps<T> {
  columns: ResizableTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  sortColumn?: string | null;
  sortAsc?: boolean;
  onSortChange?: (key: string) => void;
  onRowClick?: (row: T) => void;
  onRowDoubleClick?: (row: T) => void;
  onRowContextMenu?: (row: T, e: ReactMouseEvent<HTMLTableRowElement>) => void;
  rowClassName?: (row: T) => string;
  /**
   * Linhas cujo duplo clique abre itens relacionados (ex.: bandas do relatório):
   * ficam com cursor de mãozinha. Sem esta função, toda linha com duplo clique
   * (onRowDoubleClick) tem a mãozinha; as demais, o cursor de menu de contexto.
   */
  rowPointer?: (row: T) => boolean;
  /**
   * Conteúdo sobreposto à 1ª coluna exibida, alinhado à esquerda, numa camada acima
   * do texto e com fundo desfocado (ex.: o lápis de editar na lista). Aparece só com
   * o cursor sobre a linha; null = nada naquela linha.
   */
  rowOverlay?: (row: T) => ReactNode;
  /** Colunas fixas que ficam sempre à esquerda e não podem ser reordenadas/redimensionadas. */
  pinnedColumns?: string[];
  /** Sufixo para a chave de persistência no localStorage (ex.: userId). */
  storageKeySuffix?: string;
  /** Callback chamado quando a ordem ou largura das colunas é alterada. */
  onColumnsChange?: (order: string[], widths: Record<string, number>) => void;
  /** Configuração inicial de colunas salva por usuário (quando fornecida, ignora localStorage). */
  initialColumns?: { order: string[]; widths: Record<string, number> } | null;
}

/**
 * Tabela genérica no padrão das tabelas de registro do sistema:
 * colunas com largura ajustável (arrastar a borda do cabeçalho ou dar
 * duplo clique para auto-ajustar), reordenação por arrastar o cabeçalho,
 * ordenação por clique, cabeçalho fixo (sticky) e scroll vertical/horizontal.
 */
export default function ResizableTable<T>({
  columns,
  rows,
  rowKey,
  sortColumn = null,
  sortAsc = true,
  onSortChange,
  onRowClick,
  onRowDoubleClick,
  onRowContextMenu,
  rowClassName,
  rowPointer,
  rowOverlay,
  pinnedColumns = [],
  storageKeySuffix = '',
  onColumnsChange,
  initialColumns,
}: ResizableTableProps<T>) {
  const tableRef = useRef<HTMLTableElement>(null);
  // Refaz as larguras quando a função volta a aparecer (montada escondida, ex.: após o F5).
  const versaoVisivel = useVersaoVisivel(tableRef);
  // Lápis da linha (rowOverlay) sempre na borda esquerda visível: acompanha a rolagem horizontal da lista.
  const comSobreposto = !!rowOverlay;
  useLayoutEffect(() => {
    const tabela = tableRef.current;
    if (!comSobreposto || !tabela) return;
    let rolagem: HTMLElement | null = tabela.parentElement;
    while (rolagem && !/(auto|scroll)/.test(getComputedStyle(rolagem).overflowX)) rolagem = rolagem.parentElement;
    if (!rolagem) return;
    const alvo = rolagem;
    const atualizar = () => tabela.style.setProperty("--rt-rolagem-x", `${alvo.scrollLeft}px`);
    atualizar();
    alvo.addEventListener("scroll", atualizar, { passive: true });
    return () => alvo.removeEventListener("scroll", atualizar);
  }, [comSobreposto, versaoVisivel]);
  const [columnOrder, setColumnOrder] = useState<string[]>(() => columns.map((c) => c.key));
  const [dragCol, setDragCol] = useState<string | null>(null);
  const minWidthsRef = useRef<Record<string, number>>({});
  const widthsRef = useRef<Record<string, number>>({});
  /** Larguras ajustadas pelo usuário (as únicas salvas); as demais são automáticas. */
  const ajustadasRef = useRef<Record<string, number>>({});
  const dragStartXRef = useRef(0);
  const didDragRef = useRef(false);
  const dropLineRef = useRef<HTMLDivElement | null>(null);

  const columnsKey = columns.map((c) => c.key).join("|");
  /** Colunas presas à esquerda: as informadas e as de Status. */
  const fixadas = [...columns.filter((c) => c.status).map((c) => c.key), ...pinnedColumns];
  const storageKey = `rt-cols:${columnsKey}${storageKeySuffix ? ':' + storageKeySuffix : ''}`;

  function loadSaved(): { order: string[]; widths: Record<string, number> } | null {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { order?: string[]; widths?: Record<string, number> };
      if (parsed && Array.isArray(parsed.order) && parsed.widths) {
        return { order: parsed.order, widths: parsed.widths };
      }
    } catch {
      /* ignora dados corrompidos */
    }
    return null;
  }

  function saveState(order: string[], widths: Record<string, number>) {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ order, widths }));
    } catch {
      /* armazenamento indisponível */
    }
    onColumnsChange?.(order, widths);
  }

  // Quando as colunas mudam (ex.: troca de função), carrega/reseta ordem e
  // larguras. Depende apenas de columnsKey: as props columns são recriadas a cada
  // render do pai (arrays inline), o que apagaria larguras ajustadas pelo usuário.
  // Larguras e ordem são persistidas em localStorage, então sobrevivem a
  // remontagens (ex.: trocar de perfil) e até a recarregar a página.
  useLayoutEffect(() => {
    const keys = columns.map((c) => c.key);
    const pinned = keys.filter((k) => fixadas.includes(k));
    const unpinned = keys.filter((k) => !fixadas.includes(k));
    const saved = prepararStringColunasSalvas(initialColumns ?? loadSaved());
    if (saved) {
      const savedOrder = saved.order.filter((k) => unpinned.includes(k));
      const extra = unpinned.filter((k) => !savedOrder.includes(k));
      setColumnOrder([...pinned, ...savedOrder, ...extra]);
      widthsRef.current = { ...saved.widths };
      ajustadasRef.current = { ...saved.widths };
    } else {
      setColumnOrder([...pinned, ...unpinned]);
      widthsRef.current = {};
      ajustadasRef.current = {};
    }
    minWidthsRef.current = {};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnsKey, fixadas.join(','), storageKeySuffix]);

  function measureColumnContentWidth(table: HTMLTableElement, domIdx: number): number {
    // Todas as células da coluna medidas de uma vez (uma só recalculada da tabela).
    return Math.max(0, ...medirCelulas(Array.from(table.querySelectorAll<HTMLElement>(`tbody tr td:nth-child(${domIdx + 1})`))));
  }

  function applyWidths(table: HTMLTableElement, widths: Record<string, number>) {
    const ths = table.querySelectorAll<HTMLElement>("thead tr th");
    ths.forEach((th, domIdx) => {
      const key = columnOrder[domIdx];
      const w = widths[key] || 0;
      th.style.width = `${w}px`;
      th.style.maxWidth = `${w}px`;
      th.style.minWidth = "0px";
      table.querySelectorAll<HTMLElement>(`tbody tr td:nth-child(${domIdx + 1})`).forEach((td) => {
        td.style.width = `${w}px`;
        td.style.maxWidth = `${w}px`;
        td.style.minWidth = "0px";
      });
    });
    const total = columnOrder.reduce((sum, k) => sum + (widths[k] || 0), 0);
    table.style.width = `${total}px`;
  }

  function setDefaultWidths() {
    const table = tableRef.current;
    if (!table) return;
    const ths = table.querySelectorAll<HTMLElement>("thead tr th");
    if (ths.length === 0) return;
    // Colunas acabaram de mudar e a ordem ainda é a das antigas: espera a ordem nova (o
    // efeito roda de novo). Medir agora gravaria a largura de uma coluna no nome de outra.
    if (ths.length !== columnOrder.length || columnOrder.some((k) => !columns.some((c) => c.key === k))) return;

    if (Object.keys(minWidthsRef.current).length === 0) {
      // Todos os cabeçalhos medidos de uma vez.
      const larguras = medirCelulas(Array.from(ths), (clone) => {
        clone.querySelectorAll(".resizer-handle, .rt-resizer-handle").forEach((el) => el.remove());
      });
      ths.forEach((_, domIdx) => {
        minWidthsRef.current[columnOrder[domIdx]] = larguras[domIdx];
      });
    }

    // Conteúdo: só das colunas que dependem dele (a largura salva pelo usuário dispensa a
    // medição), todas as células de uma vez — uma só recalculada da tabela, em vez de uma
    // por célula (lista com muitas linhas e colunas levava segundos para aparecer).
    const precisaConteudo = (key: string) => {
      const colDef = columns.find((c) => c.key === key);
      if (colDef?.status) return false;
      if (colDef?.fixed) return true;
      const savedW = ajustadasRef.current[key];
      return !(savedW && savedW > 0) && !((colDef?.width ?? 0) > 0);
    };
    const celulasPorColuna = Array.from(ths).map((_, domIdx) =>
      precisaConteudo(columnOrder[domIdx]) ? Array.from(table.querySelectorAll<HTMLElement>(`tbody tr td:nth-child(${domIdx + 1})`)) : []
    );
    const medidas = medirCelulas(celulasPorColuna.flat());
    const conteudoPorColuna: number[] = [];
    let posicao = 0;
    for (const celulas of celulasPorColuna) {
      conteudoPorColuna.push(Math.max(0, ...medidas.slice(posicao, posicao + celulas.length)));
      posicao += celulas.length;
    }

    const widths: Record<string, number> = {};
    ths.forEach((th, domIdx) => {
      const key = columnOrder[domIdx];
      const minW = minWidthsRef.current[key] || 0;
      const savedW = ajustadasRef.current[key];
      const contentW = Math.max(conteudoPorColuna[domIdx], larguraColunaSequencia(table, domIdx, rows));
      const colDef = columns.find((c) => c.key === key);
      const defW = colDef?.width ?? 0;
      // Coluna fixa (ex.: ícone de pré-visualização): o usuário não altera a
      // largura, então ela sempre acompanha o conteúdo e ignora a salva.
      widths[key] = colDef?.status
        ? LARGURA_COLUNA_STATUS
        : colDef?.fixed
        ? Math.max(minW, contentW, defW)
        : savedW && savedW > 0 ? savedW : (defW > 0 ? Math.max(defW, minW) : Math.max(minW, contentW));
    });
    widthsRef.current = widths;
    applyWidths(table, widths);
    // Larguras automáticas não são salvas: só ações do usuário gravam no banco.
  }

  useLayoutEffect(() => {
    const table = tableRef.current;
    // Escondida (função aberta em segundo plano): mantém as larguras atuais.
    if (!table || !elementoVisivel(table)) return;
    setDefaultWidths();
  }, [columnOrder, rows.length, columnsKey, versaoVisivel]);

  function handleResizeStart(key: string, e: ReactMouseEvent<HTMLDivElement>) {
    e.preventDefault();
    const table = tableRef.current;
    if (!table) return;
    const domIdx = columnOrder.indexOf(key);
    if (domIdx === -1) return;
    const ths = table.querySelectorAll<HTMLElement>("thead tr th");
    const th = ths[domIdx];
    const startWidth = th.offsetWidth;
    const startX = e.clientX;
    const minW = minWidthsRef.current[key] || 20;

    function onMouseMove(ev: globalThis.MouseEvent) {
      if (!table) return;
      const newWidth = Math.max(minW, startWidth + (ev.clientX - startX));
      widthsRef.current = { ...widthsRef.current, [key]: newWidth };
      applyWidths(table, widthsRef.current);
    }

    function onMouseUp() {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      ajustadasRef.current = { ...ajustadasRef.current, [key]: widthsRef.current[key] };
      saveState(columnOrder, ajustadasRef.current);
    }

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  function handleResizeDblClick(key: string) {
    const table = tableRef.current;
    if (!table) return;
    const domIdx = columnOrder.indexOf(key);
    if (domIdx === -1) return;
    // Cabeçalho medido na hora (nome + ícones de ordenação): o valor guardado pode ter sido
    // medido antes de a fonte carregar e sair menor, cortando o nome com "...".
    const th = table.querySelectorAll<HTMLElement>("thead tr th")[domIdx];
    const minW = th ? medirCabecalhoColuna(th) : minWidthsRef.current[key] || 0;
    minWidthsRef.current[key] = minW;
    const contentW = Math.max(measureColumnContentWidth(table, domIdx), larguraColunaSequencia(table, domIdx, rows));
    const finalWidth = Math.max(minW, contentW);
    widthsRef.current = { ...widthsRef.current, [key]: finalWidth };
    applyWidths(table, widthsRef.current);
    // Duplo clique = largura automática (acompanha o conteúdo).
    const { [key]: _removida, ...restantes } = ajustadasRef.current;
    ajustadasRef.current = restantes;
    saveState(columnOrder, ajustadasRef.current);
  }

  function handleHeaderMouseDown(key: string, e: ReactMouseEvent<HTMLTableCellElement>) {
    if ((e.target as HTMLElement).closest(".rt-resizer-handle")) return;
    const col = columns.find((c) => c.key === key);
    if (col?.fixed || col?.status) return;
    dragStartXRef.current = e.clientX;
    didDragRef.current = false;
    let currentDropIdx: number | null = null;

    function onMouseMove(ev: globalThis.MouseEvent) {
      const table = tableRef.current;
      if (!table) return;
      if (!didDragRef.current && Math.abs(ev.clientX - dragStartXRef.current) > 5) {
        didDragRef.current = true;
        setDragCol(key);
      }
      if (!didDragRef.current) return;

      const wrapper = table.parentElement;
      const ths = table.querySelectorAll<HTMLElement>("thead tr th");
      let targetIdx = ths.length;
      for (let i = 0; i < ths.length; i++) {
        const rect = ths[i].getBoundingClientRect();
        const midX = rect.left + rect.width / 2;
        if (ev.clientX < midX) {
          targetIdx = i;
          break;
        }
      }

      // Não permitir dropar colunas na seção de colunas fixas (pinned no início).
      const pinnedCount = columnOrder.filter((k) => fixadas.includes(k)).length;
      targetIdx = Math.max(targetIdx, pinnedCount);

      const curVisualPos = columnOrder.indexOf(key);
      currentDropIdx = targetIdx !== curVisualPos && targetIdx !== curVisualPos + 1 ? targetIdx : null;

      if (dropLineRef.current && currentDropIdx !== null && wrapper) {
        const wrapperRect = wrapper.getBoundingClientRect();
        const th = ths[Math.min(currentDropIdx, ths.length - 1)];
        const thRect = th.getBoundingClientRect();
        const isAfterLast = currentDropIdx >= ths.length;
        const lineX = (isAfterLast ? thRect.right - wrapperRect.left : thRect.left - wrapperRect.left) + (wrapper.scrollLeft || 0);
        dropLineRef.current.style.transform = `translateX(${lineX}px)`;
        dropLineRef.current.style.display = "block";
      } else if (dropLineRef.current) {
        dropLineRef.current.style.display = "none";
      }
    }

    function onMouseUp() {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);

      if (didDragRef.current && currentDropIdx !== null) {
        const newOrder = [...columnOrder];
        const curPos = newOrder.indexOf(key);
        newOrder.splice(curPos, 1);
        const adjustedDrop = currentDropIdx > curPos ? currentDropIdx - 1 : currentDropIdx;
        newOrder.splice(adjustedDrop, 0, key);
        setColumnOrder(newOrder);
        if (tableRef.current) {
          const ths = tableRef.current.querySelectorAll<HTMLElement>("thead tr th");
          const byLogical: Record<string, number> = {};
          ths.forEach((thEl, domIdx) => {
            byLogical[columnOrder[domIdx]] = thEl.offsetWidth;
          });
          widthsRef.current = byLogical;
          applyWidths(tableRef.current, byLogical);
          saveState(newOrder, ajustadasRef.current);
        }
      }

      setDragCol(null);
      if (dropLineRef.current) dropLineRef.current.style.display = "none";
    }

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  function handleHeaderClick(key: string, e: ReactMouseEvent<HTMLTableCellElement>) {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest(".rt-resizer-handle")) return;
    const col = columns.find((c) => c.key === key);
    if (col?.fixed) return;
    onSortChange?.(key);
  }

  function SortIcon({ active, asc }: { active: boolean; asc: boolean }) {
    if (!active) {
      return (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 text-slate-600">
          <path d="m8 7 4-4 4 4" />
          <path d="m8 17 4 4 4-4" />
        </svg>
      );
    }
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="flex-shrink-0 text-[#001a30]">
        <path d={asc ? "M12 4.5 20 20H4Z" : "M12 19.5 4 4h16Z"} />
      </svg>
    );
  }

  return (
    <>
      <style>{`
        .rt-resizer-handle { position: absolute; right: 0; top: 0; bottom: 0; width: 7px; cursor: col-resize; z-index: 10; }
        th, td { min-width: 0 !important; box-sizing: border-box; }
        th { white-space: nowrap; overflow: hidden; }
        td { overflow: visible !important; }
        th .rt-header-content { display: flex; align-items: center; justify-content: space-between; gap: 4px; white-space: nowrap; overflow: hidden; width: 100%; }
        th .rt-header-content > span { overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0; }
        th .rt-header-content > svg { flex-shrink: 0; margin-left: auto; }
        td { max-width: 0; }
        .rt-cell-content { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; min-width: 0; }
        ${CSS_CABECALHO_SEQUENCIA}
      `}</style>
      <div className="relative h-full w-full">
        <table ref={tableRef} data-lista-registros="" className="text-sm" style={{ tableLayout: "fixed", width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
          <thead>
            <tr className="bg-[#bbb]">
              {columnOrder.map((key) => {
                const col = columns.find((c) => c.key === key);
                if (!col) return null;
                const isDragSource = dragCol === key;
                if (col.status) {
                  return (
                    <th
                      key={key}
                      scope="col"
                      aria-label={col.label}
                      className="sticky top-0 z-30 bg-[#bbb] px-[8px] py-[3px] text-sm font-semibold text-slate-900 min-w-0 align-middle border-r border-b border-[#666] select-none cursor-pointer"
                      style={{ borderRightColor: "#666", borderBottomColor: "#999", backgroundClip: "padding-box", boxShadow: "inset 0 -1px 0 #999" }}
                      onClick={(e) => handleHeaderClick(key, e)}
                      onDragStart={(e) => e.preventDefault()}
                    >
                      <div className="flex items-center justify-center">
                        <SortIcon active={sortColumn === key} asc={sortAsc} />
                      </div>
                    </th>
                  );
                }
                return (
                  <th
                    key={key}
                    scope="col"
                    className={`sticky top-0 z-30 bg-[#bbb] px-[10px] py-[3px] text-left text-sm font-semibold text-slate-900 min-w-0 align-middle border-r border-b last:border-r-0 border-[#666] select-none cursor-pointer ${col.headerClassName || ""} ${isDragSource ? "opacity-50" : ""} ${col.key === "nr_sequencia" ? "th-seq" : ""}`}
                    style={{ borderRightColor: "#666", borderBottomColor: "#999", backgroundClip: "padding-box", boxShadow: "inset 0 -1px 0 #999" }}
                    onClick={(e) => handleHeaderClick(key, e)}
                    onMouseDown={(e) => handleHeaderMouseDown(key, e)}
                    onDragStart={(e) => e.preventDefault()}
                  >
                    <div className="rt-header-content pr-1">
                      <span>{col.label}</span>
                      {!col.fixed && <SortIcon active={sortColumn === key} asc={sortAsc} />}
                    </div>
                    {!col.fixed && (
                      <div
                        className="rt-resizer-handle"
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          handleResizeStart(key, e);
                        }}
                        onDoubleClick={() => handleResizeDblClick(key)}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {rows.map((row) => {
              const rk = rowKey(row);
              return (
                <tr
                  key={rk}
                  className={`group/linha ${(rowPointer ? rowPointer(row) : !!onRowDoubleClick) ? "cursor-pointer" : "cursor-[context-menu]"} hover:bg-[#eee] ${rowClassName ? rowClassName(row) : ""}`}
                  onClick={() => onRowClick?.(row)}
                  onDoubleClick={() => onRowDoubleClick?.(row)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onRowContextMenu?.(row, e);
                  }}
                >
                  {columnOrder.map((key, indiceColuna) => {
                    const col = columns.find((c) => c.key === key);
                    if (!col) return null;
                    const value = (row as Record<string, unknown>)[key];
                    const sobreposto = indiceColuna === 0 && rowOverlay ? rowOverlay(row) : null;
                    const content =
                      col.render !== undefined ? col.render(row) : value === undefined || value === null ? "" : String(value);
                    return (
                      <td
                        key={key}
                        className={`${col.status ? "px-[8px] text-center" : "px-[10px]"} py-[3px] min-w-0 align-middle font-normal ${col.cellClassName || ""} ${col.key === "nr_sequencia" ? "text-right" : col.align === "center" ? "text-center" : ""}`}
                        style={{ color: "#333", borderBottom: "0.5px solid rgba(0,0,0,0.06)", ...(sobreposto ? { position: "relative" } : {}) }}
                      >
                        <span className="rt-cell-content">{content}</span>
                        {sobreposto && (
                          <span
                            className="invisible group-hover/linha:visible absolute inset-y-0 z-[1] flex items-center pl-[6px] pr-[18px] rt-sobreposto"
                            style={{ left: "var(--rt-rolagem-x, 0px)" }}
                            onClick={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            {sobreposto}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        <div
          ref={dropLineRef}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: "2px",
            backgroundColor: "#003056",
            zIndex: 100,
            pointerEvents: "none",
            display: "none",
            transform: "translateX(0)",
            boxShadow: "0 0 4px rgba(0,48,86,0.4)",
          }}
        />
      </div>
    </>
  );
}
