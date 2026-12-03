"use client";

import LoadingModal from "@/components/ui/LoadingModal";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, MouseEvent as ReactMouseEvent, SetStateAction } from "react";
import type { ContextMenuState } from "@/types/contextMenu";
import { COPIA_COLUMNS, type ColDef } from "@/lib/copiaUtils";
import { nomeDoArquivoCopia, urlDoArquivoCopia } from "@/lib/copiaArquivoUtils";
import VisualizadorArquivoModal from "@/components/ui/VisualizadorArquivoModal";
import { api } from "@/lib/apiCliente";
import { isValidOrder, prepararColunasSalvas, CSS_CABECALHO_SEQUENCIA, larguraColunaSequencia, type ColunasConfig, medirCabecalhoColuna, medirCelulas } from "@/lib/colunasUtils";
import Select from "@/components/ui/Select";
import { usePaginacaoPersistida } from "@/lib/paginacaoPersistida";
import EmptySelectionMessage from "@/components/ui/EmptySelectionMessage";
import { elementoVisivel, useVersaoVisivel } from "@/lib/visibilidade";
import FiltrosAplicados, { type FiltroAplicado } from "@/components/ui/FiltrosAplicados";

/**
 * Coluna Status (bolinha): fixa como a primeira da tabela, com largura fixa
 * (a do ícone + padding) e sem redimensionar/arrastar — só ordena.
 */
const LARGURA_COLUNA_STATUS = 28;

/**
 * Coluna do clipe (arquivo): fixa logo depois do Status, com largura fixa e sem
 * redimensionar/arrastar/ordenar. O clipe abre a pré-visualização do arquivo,
 * como em Administração do Sistema > Imagens.
 */
const LARGURA_COLUNA_CLIPE = 30;
/** Largura da coluna de seleção (checkbox), fixa à esquerda de tudo (antes do Status). */
const LARGURA_COLUNA_SELECAO = 32;
/** Cabeçalhos das colunas de dados (sem o da seleção). */
const SELETOR_TH_DADOS = 'thead tr th:not(.col-selecao)';
/** Células de uma coluna de dados (a 1ª célula da linha é a do checkbox). */
const seletorTdsDaColuna = (domIdx: number) => `tbody tr td:nth-child(${domIdx + 2})`;
/** Quantas colunas de dados ficam fixas no início (Status e clipe). */
const COLUNAS_FIXAS = 2;
/** Imagens abrem na pré-visualização; PDF abre num visualizador; os demais tipos só baixam. */

/** Garante Status e clipe nas primeiras posições (inclusive em ordens salvas antes). */
function comStatusPrimeiro(order: number[], idxStatus: number, idxClipe: number): number[] {
  return [idxStatus, idxClipe, ...order.filter((i) => i !== idxStatus && i !== idxClipe)];
}

/** Registro da lista (cópia ou solicitação). */
export interface RegistroListaCopia {
  id?: string;
  nr_sequencia: number;
  ie_arquivo?: string;
  [campo: string]: unknown;
}

interface ListViewProps {
  /** Cards dos filtros aplicados (entre o dropdown e a tabela), cada um com o "x" para tirá-lo. */
  filtrosAplicados?: FiltroAplicado[];
  message: string;
  loading: boolean;
  /** Registros da lista (cópias ou solicitações). */
  copias: RegistroListaCopia[];
  /** Colunas da lista (padrão: as de Cópias). Status e clipe ficam fixos no início. */
  colunas?: ColDef[];
  /** Complemento do texto da lista vazia: 'Clique em "Adicionar" para cadastrar uma ...'. */
  nomeRegistro?: string;
  openNewForm: () => void;
  openEditForm: (registro: RegistroListaCopia) => void;
  openFilter: () => void;
  handleDelete: (id: string) => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  selectOptions: { value: string; label: string }[];
  manageSelection: string;
  onManageSelectionChange: (v: string) => void;
  /** Submódulos permitidos do dropdown PAI (Cópias/Parâmetros) conforme permissões. */
  allowedSubmodulos?: string[];
  sortColumn: number | null;
  sortAsc: boolean | null;
  onSortChange: (logicalIndex: number) => void;
  initialColumns?: ColunasConfig | null;
  onColumnsChange?: (config: ColunasConfig) => void;
  /** Texto de cada célula (as referências dependem dos cadastros carregados na tela). */
  formatCellValue: (key: string, value: unknown) => string;
  /** Cor da bolinha da coluna Status, por código do status (Controle de Cópias > Parâmetros). */
  coresStatus?: Record<string, string>;
  /** Registros marcados na coluna de checkbox (ids), como em Patrimônio > Ativos. */
  selecionados: string[];
  onSelecionadosChange: (ids: string[]) => void;
}

/**
 * Lista de Controle de Cópias > Cópias: mesma lista das demais funções, com a coluna
 * Status (bolinha colorida) fixa à esquerda, como em Patrimônio > Ativos.
 */
export default function CopiaListView({
  filtrosAplicados,
  message,
  loading,
  copias,
  openNewForm,
  openEditForm,
  openFilter,
  handleDelete,
  setContextMenu,
  selectOptions,
  manageSelection,
  onManageSelectionChange,
  allowedSubmodulos = ['copias'],
  sortColumn,
  sortAsc,
  onSortChange,
  initialColumns,
  onColumnsChange,
  formatCellValue,
  coresStatus = {},
  colunas: COLUMNS = COPIA_COLUMNS,
  nomeRegistro = 'uma cópia',
  selecionados,
  onSelecionadosChange,
}: ListViewProps) {
  const IDX_STATUS = COLUMNS.findIndex((c) => c.key === 'ie_status');
  const IDX_CLIPE = COLUMNS.findIndex((c) => c.clipe);
  const tableRef = useRef<HTMLTableElement>(null);
  // Refaz as larguras quando a função volta a aparecer (montada escondida, ex.: após o F5).
  const versaoVisivel = useVersaoVisivel(tableRef);
  const savedColumns = prepararColunasSalvas(initialColumns, COLUMNS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Legenda da bolinha de status (mesmo visual da legenda das funções no menu lateral),
  // exibida por cima do ícone. Fica em position: fixed para não ser cortada pelas células.
  const [legendaStatus, setLegendaStatus] = useState<{ texto: string; x: number; y: number } | null>(null);
  // Cópia cujo arquivo está na pré-visualização (clipe).
  const [previewCopia, setPreviewCopia] = useState<RegistroListaCopia | null>(null);
  const [frozenWidth, setFrozenWidth] = useState<string | null>(null);
  const [columnOrder, setColumnOrder] = useState<number[]>(() =>
    comStatusPrimeiro(
      savedColumns && isValidOrder(savedColumns.order, COLUMNS.length)
        ? [...savedColumns.order]
        : Array.from({ length: COLUMNS.length }, (_, i) => i),
      IDX_STATUS,
      IDX_CLIPE
    )
  );
  const [dragCol, setDragCol] = useState<number | null>(null);
  // Página e quantidade por página persistem até fechar a função (X no menu lateral).
  const { pageSize, setPageSize, currentPage, setCurrentPage } = usePaginacaoPersistida(manageSelection);
  const [pageInput, setPageInput] = useState<string>(() => String(currentPage));
  const minWidthsRef = useRef<number[]>([]);
  const dragStartXRef = useRef(0);
  const didDragRef = useRef(false);
  const dropLineRef = useRef<HTMLDivElement | null>(null);
  const currentWidthsRef = useRef<number[]>(
    savedColumns?.widths && savedColumns.widths.length === COLUMNS.length
      ? [...savedColumns.widths]
      : []
  );

  function measureHeaderMinWidth(th: HTMLElement): number {
    return medirCabecalhoColuna(th);
  }

  function measureAllMinWidths() {
    const table = tableRef.current;
    if (!table) return [];

    const ths = table.querySelectorAll<HTMLElement>(SELETOR_TH_DADOS);
    if (ths.length === 0) return [];

    const widths = new Array(COLUMNS.length).fill(0);
    ths.forEach((th, domIdx) => {
      const logicalIdx = columnOrder[domIdx];
      widths[logicalIdx] = measureHeaderMinWidth(th);
    });

    minWidthsRef.current = widths;
    return widths;
  }

  function measureColumnContentWidth(table: HTMLTableElement, domIdx: number): number {
    // Todas as células da coluna medidas de uma vez (uma só recalculada da tabela).
    return Math.max(0, ...medirCelulas(Array.from(table.querySelectorAll<HTMLElement>(seletorTdsDaColuna(domIdx)))));
  }

  /** Larguras ajustadas pelo usuário, por coluna lógica (0 = automática). */
  function largurasAjustadas(): number[] {
    return Array.from({ length: COLUMNS.length }, (_, i) => currentWidthsRef.current[i] || 0);
  }

  function setDefaultColumnWidths() {
    const table = tableRef.current;
    if (!table) return;

    if (minWidthsRef.current.length === 0) {
      measureAllMinWidths();
    }

    // Medição/ajuste de larguras altera estilos do DOM da tabela de propósito.
    // eslint-disable-next-line react-hooks/immutability
    const ths = freezeTableColumns(table);
    ths.forEach((th, domIdx) => {
      const logicalIdx = columnOrder[domIdx];
      const minW = minWidthsRef.current[logicalIdx] || 0;
      const savedW = currentWidthsRef.current[logicalIdx];
      const contentW = Math.max(measureColumnContentWidth(table, domIdx), larguraColunaSequencia(table, domIdx + 1, copias));
      // Largura ajustada pelo usuário (salva) ou automática (maior conteúdo / cabeçalho).
      // A coluna Status tem largura fixa.
      const finalWidth = logicalIdx === IDX_STATUS
        ? LARGURA_COLUNA_STATUS
        : logicalIdx === IDX_CLIPE
        ? LARGURA_COLUNA_CLIPE
        : savedW && savedW > 0 ? savedW : Math.max(minW, contentW);
      // eslint-disable-next-line react-hooks/immutability
      applyColumnWidth(table, ths, domIdx, finalWidth);
    });

    setFrozenWidth(table.style.width);
  }

  function handleSortClick(logicalIndex: number) {
    onSortChange(logicalIndex);
  }

  function handleHeaderClick(logicalIndex: number, e: ReactMouseEvent<HTMLTableCellElement>) {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest('.resizer-handle')) return;
    handleSortClick(logicalIndex);
  }

  function handleHeaderMouseDown(logicalIndex: number, e: ReactMouseEvent<HTMLTableCellElement>) {
    if ((e.target as HTMLElement).closest('.resizer-handle')) return;
    if (logicalIndex === IDX_STATUS || logicalIndex === IDX_CLIPE) return; // posição fixa
    dragStartXRef.current = e.clientX;
    didDragRef.current = false;
    let currentDropIdx: number | null = null;

    function onMouseMove(ev: globalThis.MouseEvent) {
      if (!tableRef.current) return;
      if (!didDragRef.current && Math.abs(ev.clientX - dragStartXRef.current) > 5) {
        didDragRef.current = true;
        setDragCol(logicalIndex);
      }
      if (!didDragRef.current) return;

      const wrapper = tableRef.current.closest<HTMLElement>('.overflow-x-auto');
      const ths = tableRef.current.querySelectorAll<HTMLElement>(SELETOR_TH_DADOS);
      let targetIdx = ths.length;
      for (let i = 0; i < ths.length; i++) {
        const rect = ths[i].getBoundingClientRect();
        const midX = rect.left + rect.width / 2;
        if (ev.clientX < midX) {
          targetIdx = i;
          break;
        }
      }
      // Nenhuma coluna pode ir antes do Status e do clipe (posições fixas).
      targetIdx = Math.max(COLUNAS_FIXAS, targetIdx);

      const curVisualPos = columnOrder.indexOf(logicalIndex);
      currentDropIdx = (targetIdx !== curVisualPos && targetIdx !== curVisualPos + 1) ? targetIdx : null;

      if (dropLineRef.current && currentDropIdx !== null && wrapper) {
        const wrapperRect = wrapper.getBoundingClientRect();
        const th = ths[Math.min(currentDropIdx, ths.length - 1)];
        const thRect = th.getBoundingClientRect();
        const isAfterLast = currentDropIdx >= ths.length;
        const lineX = (isAfterLast ? thRect.right - wrapperRect.left : thRect.left - wrapperRect.left) + wrapper.scrollLeft;
        dropLineRef.current.style.transform = `translateX(${lineX}px)`;
        dropLineRef.current.style.display = 'block';
      } else if (dropLineRef.current) {
        dropLineRef.current.style.display = 'none';
      }
    }

    function onMouseUp() {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);

      if (didDragRef.current && currentDropIdx !== null) {
        const newOrder = [...columnOrder];
        const curPos = newOrder.indexOf(logicalIndex);
        newOrder.splice(curPos, 1);
        const adjustedDrop = currentDropIdx > curPos ? currentDropIdx - 1 : currentDropIdx;
        newOrder.splice(adjustedDrop, 0, logicalIndex);
        setColumnOrder(newOrder);
        onColumnsChange?.({ order: newOrder, widths: largurasAjustadas() });
      }

      setDragCol(null);
      if (dropLineRef.current) dropLineRef.current.style.display = 'none';
    }

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  const totalRecords = copias.length;
  const pageCount = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(totalRecords / pageSize));
  const currentPageSafe = Math.min(currentPage, pageCount);
  const firstRecord = totalRecords === 0 ? 0 : (pageSize === 'all' ? 1 : (currentPageSafe - 1) * pageSize + 1);
  const lastRecord = totalRecords === 0 ? 0 : (pageSize === 'all' ? totalRecords : Math.min(totalRecords, currentPageSafe * pageSize));
  const paginatedCopias = pageSize === 'all'
    ? copias
    : copias.slice((currentPageSafe - 1) * pageSize, currentPageSafe * pageSize);

  // Seleção: o checkbox do cabeçalho marca todos os registros da página exibida
  // (conforme o dropdown do rodapé) e, ao desmarcar, desmarca todos.
  const idsDaPagina = paginatedCopias.map((r) => r.id).filter((id): id is string => !!id);
  const todosDaPaginaMarcados = idsDaPagina.length > 0 && idsDaPagina.every((id) => selecionados.includes(id));
  function alternarTodosDaPagina(marcar: boolean) {
    onSelecionadosChange(marcar ? [...new Set([...selecionados, ...idsDaPagina])] : []);
  }
  function alternarRegistro(id: string | undefined, marcar: boolean) {
    if (!id) return;
    onSelecionadosChange(marcar ? [...new Set([...selecionados, id])] : selecionados.filter((x) => x !== id));
  }

  // O campo de página acompanha a página exibida (já limitada ao total de páginas).
  useEffect(() => {
    setPageInput(String(currentPageSafe));
  }, [currentPageSafe]);

  useLayoutEffect(() => {
    const table = tableRef.current;
    // Escondida (função aberta em segundo plano): mantém as larguras atuais.
    if (!table || !elementoVisivel(table)) return;
    measureAllMinWidths();
    setDefaultColumnWidths();
  }, [columnOrder, loading, copias.length, versaoVisivel]);

  function SortIcon({ column }: { column: number }) {
    if (sortColumn !== column) {
      return (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 text-slate-600">
          <path d="m8 7 4-4 4 4" /><path d="m8 17 4 4 4-4" />
        </svg>
      );
    }
    if (sortAsc) {
      return (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="flex-shrink-0 text-[#001a30]">
          <path d="M12 4.5 20 20H4Z" />
        </svg>
      );
    }
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="flex-shrink-0 text-[#001a30]">
        <path d="M12 19.5 4 4h16Z" />
      </svg>
    );
  }

  function freezeTableColumns(table: HTMLTableElement) {
    const ths = table.querySelectorAll<HTMLElement>(SELETOR_TH_DADOS);
    ths.forEach((th) => {
      th.style.boxSizing = "border-box";
      th.style.width = `${th.offsetWidth}px`;
      th.style.maxWidth = `${th.offsetWidth}px`;
      th.style.minWidth = "0px";
    });

    const totalWidth = LARGURA_COLUNA_SELECAO + Array.from(ths).reduce((sum, th) => sum + th.offsetWidth, 0);
    table.style.width = `${totalWidth}px`;
    setFrozenWidth(`${totalWidth}px`);
    return ths;
  }

  function applyColumnWidth(
    table: HTMLTableElement,
    ths: NodeListOf<HTMLElement>,
    domIdx: number,
    width: number
  ) {
    const th = ths[domIdx];
    th.style.width = `${width}px`;
    th.style.maxWidth = `${width}px`;
    th.style.minWidth = "0px";

    table.querySelectorAll<HTMLElement>(
      seletorTdsDaColuna(domIdx)
    ).forEach((td) => {
      td.style.width = `${width}px`;
      td.style.maxWidth = `${width}px`;
      td.style.minWidth = "0px";
    });

    const totalWidth = Array.from(ths).reduce((sum, thEl, i) => {
      if (i === domIdx) return sum + width;
      return sum + (parseFloat(thEl.style.width) || thEl.offsetWidth);
    }, LARGURA_COLUNA_SELECAO);
    table.style.width = `${totalWidth}px`;
    return totalWidth;
  }

  function handleResizeDblClick(logicalIdx: number, e: ReactMouseEvent<HTMLDivElement>) {
    e.stopPropagation();
    const table = tableRef.current;
    if (!table) return;

    const domIdx = columnOrder.indexOf(logicalIdx);
    if (domIdx === -1) return;

    if (minWidthsRef.current.length === 0) measureAllMinWidths();

    const ths = freezeTableColumns(table);
    // Mesma medição do ajuste automático: clone medido dentro da própria linha da tabela.
    const maxWidth = measureColumnContentWidth(table, domIdx);

    // Cabeçalho medido na hora (nome + ícones de ordenação): o valor guardado pode ter sido
    // medido antes de a fonte carregar e sair menor, cortando o nome com "...".
    const minW = medirCabecalhoColuna(ths[domIdx]);
    minWidthsRef.current[logicalIdx] = minW;
    const finalWidth = Math.max(minW, Math.ceil(maxWidth), larguraColunaSequencia(table, domIdx + 1, copias));
    const totalWidth = applyColumnWidth(table, ths, domIdx, finalWidth);
    setFrozenWidth(`${totalWidth}px`);
    // O auto-ajuste (duplo clique) também é salvo, como o arrastar da borda.
    const larguras = largurasAjustadas();
    larguras[logicalIdx] = 0; // 0 = automática: continua acompanhando o conteúdo
    currentWidthsRef.current = larguras;
    onColumnsChange?.({ order: columnOrder, widths: larguras });
  }

  function handleResizeStart(logicalIdx: number, e: ReactMouseEvent<HTMLDivElement>) {
    e.preventDefault();
    const table = tableRef.current;
    if (!table) return;

    const domIdx = columnOrder.indexOf(logicalIdx);
    if (domIdx === -1) return;

    if (minWidthsRef.current.length === 0) measureAllMinWidths();

    const ths = freezeTableColumns(table);
    const th = ths[domIdx];
    const startWidth = th.offsetWidth;
    const startX = e.clientX;
    const minW = minWidthsRef.current[logicalIdx] || 0;

    function onMouseMove(ev: globalThis.MouseEvent) {
      if (!table) return;
      const newWidth = Math.max(minW, startWidth + (ev.clientX - startX));
      applyColumnWidth(table, ths, domIdx, newWidth);
    }

    function onMouseUp() {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (table) {
        setFrozenWidth(table.style.width);
        const larguras = largurasAjustadas();
        larguras[logicalIdx] = th.offsetWidth;
        currentWidthsRef.current = larguras;
        onColumnsChange?.({ order: columnOrder, widths: larguras });
      }
    }

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  return (
    <>
      <style>{`
        .resizer-handle { position: absolute; right: 0; top: 0; bottom: 0; width: 7px; cursor: col-resize; z-index: 10; }
        th, td { min-width: 0 !important; box-sizing: border-box; }
        th { white-space: nowrap; overflow: hidden; }
        th .header-content { display: flex; align-items: center; justify-content: space-between; gap: 4px; white-space: nowrap; overflow: hidden; width: 100%; }
        th .header-content > span { overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0; }
        th .header-content > svg { flex-shrink: 0; margin-left: auto; }
        td { max-width: 0; overflow: hidden; }
        .cell-content { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; min-width: 0; }
        ${CSS_CABECALHO_SEQUENCIA}
      `}</style>
      <div className="flex-1 flex flex-col min-h-0 space-y-6">
        <div className="relative flex min-h-[42px] items-center justify-between gap-3">
          {manageSelection && <FiltrosAplicados filtros={filtrosAplicados} />}
          <div className="flex items-center gap-2">
            <Select
              value={manageSelection}
              onChange={onManageSelectionChange}
              options={selectOptions.filter((o) => allowedSubmodulos.includes(o.value))}
              showPlaceholder={!manageSelection}
              className="!w-[220px]"
            />
            {manageSelection && (
              <button
                type="button"
                onClick={openFilter}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[3px] bg-transparent text-[#aaa] hover:text-[#777] cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2"
                aria-label="Abrir filtro"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 4h18l-7.5 9.5V20l-3-1.5v-5L3 4z" />
                </svg>
              </button>
            )}
          </div>
          {manageSelection && (
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2"
            >
              Adicionar
            </button>
          )}
        </div>

        <div className="bg-white flex-1 flex flex-col min-h-0 overflow-hidden">
          {!manageSelection ? (
            <EmptySelectionMessage />
          ) : loading ? (
            <div className="p-4 space-y-3 flex-1">
              {/* Enquanto os registros carregam, só o modal "Carregando..." (sem animação na lista). */}
              <LoadingModal open message="Carregando..." />
            </div>
          ) : copias.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
              <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">
                Clique em &quot;Adicionar&quot; para cadastrar {nomeRegistro}.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="overflow-x-auto overflow-y-auto relative flex-1 min-h-0 h-full">
                <table ref={tableRef} data-lista-registros="" className="text-sm" style={{ tableLayout: "fixed", width: frozenWidth || "100%", borderCollapse: "separate", borderSpacing: 0 }}>
                  <thead>
                    <tr className="bg-[#bbb]">
                      {/* Seleção: fixa à esquerda de tudo (não arrasta nem redimensiona). */}
                      <th
                        scope="col"
                        className="col-selecao sticky top-0 z-30 bg-[#bbb] px-[8px] py-[3px] min-w-0 align-middle border-r border-b border-[#666] select-none"
                        style={{ width: LARGURA_COLUNA_SELECAO, maxWidth: LARGURA_COLUNA_SELECAO, borderRightColor: '#666', borderBottomColor: '#999', backgroundClip: 'padding-box', boxShadow: 'inset 0 -1px 0 #999' }}
                        onDragStart={(e) => e.preventDefault()}
                      >
                        <div className="flex items-center justify-center">
                          <input
                            type="checkbox"
                            className="cg-checkbox"
                            aria-label="Selecionar todos os registros da página"
                            checked={todosDaPaginaMarcados}
                            onChange={(e) => alternarTodosDaPagina(e.target.checked)}
                          />
                        </div>
                      </th>
                      {columnOrder.map((logicalIdx, visualIdx) => {
                        const col = COLUMNS[logicalIdx];
                        const isDragSource = dragCol === logicalIdx;
                        if (logicalIdx === IDX_CLIPE) {
                          return (
                            <th
                              key={logicalIdx}
                              scope="col"
                              aria-label="Arquivo"
                              className="sticky top-0 z-30 bg-[#bbb] px-[8px] py-[3px] text-sm font-semibold text-slate-900 min-w-0 align-middle border-r border-b border-[#666] select-none"
                              style={{ borderRightColor: '#666', borderBottomColor: '#999', backgroundClip: 'padding-box', boxShadow: 'inset 0 -1px 0 #999' }}
                              onDragStart={(e) => e.preventDefault()}
                            />
                          );
                        }
                        if (logicalIdx === IDX_STATUS) {
                          return (
                            <th
                              key={logicalIdx}
                              scope="col"
                              aria-label="Status"
                              className="sticky top-0 z-30 bg-[#bbb] px-[8px] py-[3px] text-sm font-semibold text-slate-900 min-w-0 align-middle border-r border-b border-[#666] select-none cursor-pointer"
                              style={{ borderRightColor: '#666', borderBottomColor: '#999', backgroundClip: 'padding-box', boxShadow: 'inset 0 -1px 0 #999' }}
                              onClick={(e) => handleHeaderClick(logicalIdx, e)}
                              onDragStart={(e) => e.preventDefault()}
                            >
                              <div className="flex items-center justify-center">
                                <SortIcon column={logicalIdx} />
                              </div>
                            </th>
                          );
                        }
                        return (
                          <th
                            key={logicalIdx}
                            scope="col"
                            className={`sticky top-0 z-30 bg-[#bbb] px-[10px] py-[3px] text-left text-sm font-semibold text-slate-900 min-w-0 align-middle border-r border-b last:border-r-0 border-[#666] select-none cursor-pointer ${isDragSource ? 'opacity-50' : ''} ${col.key === 'nr_sequencia' ? 'th-seq' : ''}`}
                            style={{ borderRightColor: '#666', borderBottomColor: '#999', backgroundClip: 'padding-box', boxShadow: 'inset 0 -1px 0 #999' }}
                            onClick={(e) => handleHeaderClick(logicalIdx, e)}
                            onMouseDown={(e) => handleHeaderMouseDown(logicalIdx, e)}
                            onDragStart={(e) => e.preventDefault()}
                          >
                            <div className="header-content pr-1">
                              <span>{col.label}</span>
                              <SortIcon column={logicalIdx} />
                            </div>
                            <div className="resizer-handle" onMouseDown={(e) => { e.stopPropagation(); handleResizeStart(logicalIdx, e); }} onDoubleClick={(e) => handleResizeDblClick(logicalIdx, e)} />
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {paginatedCopias.map((copia) => {
                      const marcado = !!copia.id && selecionados.includes(copia.id);
                      return (
                      <tr
                        key={copia.id}
                        // Linha do clique (as marcadas na caixa também ficam destacadas).
                        data-registro-clicado={selectedId === copia.id ? 'true' : undefined}
                        className={`cursor-[context-menu] hover:bg-[#eee] ${selectedId === copia.id || marcado ? 'row-selected' : ''}`}
                        onClick={() => setSelectedId((prev) => (prev === copia.id ? null : copia.id ?? null))}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setSelectedId(copia.id ?? null);
                          setContextMenu({ x: e.clientX, y: e.clientY, section: 'controleCopias', item: copia as unknown as ContextMenuState['item'] });
                        }}
                      >
                        <td
                          className="col-selecao px-[8px] py-[3px] min-w-0 align-middle"
                          style={{ width: LARGURA_COLUNA_SELECAO, maxWidth: LARGURA_COLUNA_SELECAO, borderBottom: '0.5px solid rgba(0,0,0,0.06)' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="flex items-center justify-center">
                            <input
                              type="checkbox"
                              className="cg-checkbox"
                              aria-label={`Selecionar o registro ${copia.nr_sequencia}`}
                              checked={marcado}
                              onChange={(e) => alternarRegistro(copia.id, e.target.checked)}
                            />
                          </span>
                        </td>
                        {columnOrder.map((logicalIdx) => {
                          const col = COLUMNS[logicalIdx];
                          const value = copia[col.key];
                          const displayValue = formatCellValue(col.key, value);
                          const baseClass = `${col.key === 'ie_status' ? 'px-[8px]' : 'px-[10px]'} py-[3px] min-w-0 align-middle font-normal ${col.dataClass || ''}`;
                          // Status: bolinha colorida, com a descrição do status como legenda (ao passar o mouse).
                          const corStatus = col.key === 'ie_status' && value ? coresStatus[String(value)] : undefined;
                          return (
                            <td key={logicalIdx} className={logicalIdx === IDX_CLIPE ? 'px-[8px] py-[3px] min-w-0 align-middle' : baseClass} style={{ color: '#333', borderBottom: '0.5px solid rgba(0,0,0,0.06)' }}>
                              {logicalIdx === IDX_CLIPE ? (
                                copia.ie_arquivo ? (
                                  <button type="button" onClick={(e) => { e.stopPropagation(); setPreviewCopia(copia); }} className="cursor-pointer p-0 bg-transparent border-none flex items-center justify-center" title="Pré-visualizar arquivo">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                                  </button>
                                ) : null
                              ) : col.key === 'ie_status' ? (
                                <span className="cell-content inline-flex items-center justify-center">
                                  {value ? (
                                    <span
                                      aria-label={displayValue}
                                      className="inline-block h-[10px] w-[10px] rounded-full cursor-pointer"
                                      style={{ backgroundColor: corStatus ?? '#999999' }}
                                      onMouseEnter={(e) => {
                                        const r = e.currentTarget.getBoundingClientRect();
                                        setLegendaStatus({ texto: displayValue, x: r.left + r.width / 2, y: r.top });
                                      }}
                                      onMouseLeave={() => setLegendaStatus(null)}
                                    />
                                  ) : null}
                                </span>
                              ) : (
                                <span className="cell-content">{displayValue}</span>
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
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: '3px',
                    backgroundColor: '#9ca3af',
                    zIndex: 100,
                    pointerEvents: 'none',
                    display: 'none',
                    transform: 'translateX(0)',
                  }}
                />
              </div>
              <div className="bg-white/95 backdrop-blur-sm px-0 pt-3 pb-0 sticky bottom-0 z-10">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-0">
                      <input
                        type="text"
                        aria-label="Número da página"
                        value={pageInput}
                        onChange={(e) => setPageInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const targetPage = Number(pageInput);
                            if (!Number.isNaN(targetPage) && targetPage >= 1 && targetPage <= pageCount) {
                              setCurrentPage(targetPage);
                            } else {
                              setPageInput(String(currentPageSafe));
                            }
                          }
                        }}
                        className="w-16 rounded-[3px] border border-slate-300 bg-white px-2 py-1 text-center text-sm text-slate-900 outline-none transition focus:border-[#003056]"
                      />

                      <div className="flex h-10 w-8 flex-col items-center justify-between rounded-[3px] bg-transparent py-1 px-0">
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.min(pageCount, currentPageSafe + 1);
                            setCurrentPage(next);
                            setPageInput(String(next));
                          }}
                          className="flex h-5 w-full cursor-pointer items-center justify-center rounded-sm text-slate-600 transition focus:outline-none focus:ring-0"
                          aria-label="Próxima página"
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 4.5 20 20H4Z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const prevPage = Math.max(1, currentPageSafe - 1);
                            setCurrentPage(prevPage);
                            setPageInput(String(prevPage));
                          }}
                          className="flex h-5 w-full cursor-pointer items-center justify-center rounded-sm text-slate-600 transition focus:outline-none focus:ring-0"
                          aria-label="Página anterior"
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 19.5 4 4h16Z" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <Select
                        value={String(pageSize)}
                        onChange={(v) => setPageSize(v === 'all' ? 'all' : Number(v))}
                        options={[
                          { value: '50', label: '50 por página' },
                          { value: '100', label: '100 por página' },
                          { value: '200', label: '200 por página' },
                          { value: 'all', label: 'Todos' },
                        ]}
                        showPlaceholder={false}
                        className="min-w-[130px]"
                      />
                      <span className="text-sm text-slate-600 whitespace-nowrap">{selecionados.length} registro(s) selecionado(s)</span>
                    </div>
                  </div>

                  <div className="text-sm text-slate-600 text-right">
                    {firstRecord === 0
                      ? '0 de ' + totalRecords
                      : `${firstRecord}–${lastRecord} de ${totalRecords}`}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {/* Pré-visualização do arquivo (coluna do clipe): visualizador de documentos do Google, como em Imagens. */}
      {previewCopia && previewCopia.ie_arquivo && (
        <VisualizadorArquivoModal
          titulo={nomeDoArquivoCopia(previewCopia.ie_arquivo)}
          nome={nomeDoArquivoCopia(previewCopia.ie_arquivo)}
          obterUrlPublica={async () => (await api.get<{ url: string }>(`${urlDoArquivoCopia(previewCopia.ie_arquivo as string)}&visualizar=1`)).url}
          urlArquivo={urlDoArquivoCopia(previewCopia.ie_arquivo)}
          urlBaixar={`${urlDoArquivoCopia(previewCopia.ie_arquivo)}&baixar=1`}
          onClose={() => setPreviewCopia(null)}
        />
      )}
      {legendaStatus && (
        <span
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow-lg shadow-black/25 whitespace-nowrap"
          style={{ left: legendaStatus.x, top: legendaStatus.y - 8 }}
        >
          {legendaStatus.texto}
          <span className="absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 h-2 w-2 rotate-45 bg-slate-900" />
        </span>
      )}
    </>
  );
}
