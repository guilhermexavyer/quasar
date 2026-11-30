"use client";

import LoadingModal from "@/components/ui/LoadingModal";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Dispatch, MouseEvent as ReactMouseEvent, SetStateAction } from "react";
import type { ContextMenuState } from "@/types/contextMenu";
import { isValidOrder, prepararColunasSalvas, CSS_CABECALHO_SEQUENCIA, larguraColunaSequencia, type ColunasConfig, medirCabecalhoColuna, medirCelulas } from "@/lib/colunasUtils";
import Select from "@/components/ui/Select";
import { usePaginacaoPersistida } from "@/lib/paginacaoPersistida";
import EmptySelectionMessage from "@/components/ui/EmptySelectionMessage";
import { elementoVisivel, useVersaoVisivel } from "@/lib/visibilidade";
import FiltrosAplicados, { type FiltroAplicado } from "@/components/ui/FiltrosAplicados";

/** Largura da coluna de seleção (checkbox), quando a lista tem seleção de vários registros. */
const LARGURA_COLUNA_SELECAO = 32;
/** Cabeçalhos das colunas de dados (sem o da seleção). */
const SELETOR_TH_DADOS = 'thead tr th:not(.col-selecao)';

export interface CadastroGeralColumn {
  key: string;
  label: string;
  dataClass?: string;
}

interface ListViewProps<T extends { id?: string }> {
  /** Cards dos filtros aplicados (entre o dropdown e a tabela), cada um com o "x" para tirá-lo. */
  filtrosAplicados?: FiltroAplicado[];
  loading: boolean;
  items: T[];
  columns: CadastroGeralColumn[];
  formatCellValue: (key: string, value: unknown) => string;
  emptyMessage: string;
  selectOptions: { value: string; label: string }[];
  manageSelection: string;
  onManageSelectionChange: (v: string) => void;
  /** Submódulos permitidos do dropdown PAI (tipos de cadastro) conforme permissões. */
  allowedSubmodulos?: string[];
  openNewForm: () => void;
  openEditForm: (item: T) => void;
  openFilter: () => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  sortColumn: number | null;
  sortAsc: boolean | null;
  onSortChange: (logicalIndex: number) => void;
  initialColumns?: ColunasConfig | null;
  onColumnsChange?: (config: ColunasConfig) => void;
  /** Função dona da lista (menu de contexto). Padrão: Cadastros Gerais. */
  contextMenuSection?: ContextMenuState['section'];
  /**
   * Seleção de vários registros (coluna de checkbox e "X registro(s) selecionado(s)" no rodapé),
   * como em Alunos. Sem `onSelecionadosChange`, a lista não tem seleção.
   */
  selecionados?: string[];
  onSelecionadosChange?: (ids: string[]) => void;
  /** "Adicionar" visível, mas desabilitado (telas só de consulta, ex.: Plano de Aula). */
  adicionarDesabilitado?: boolean;
  /** Duplo clique na linha (ex.: Turmas x Disciplinas abre os Planos de Aula). */
  onOpenDetalhe?: (item: T) => void;
}

export default function CadastroGeralListView<T extends { id?: string }>({
  filtrosAplicados,
  loading,
  items,
  columns,
  formatCellValue,
  emptyMessage,
  selectOptions,
  manageSelection,
  onManageSelectionChange,
  allowedSubmodulos = ['sexo', 'estadoCivil', 'corRaca', 'profissao', 'orgaoEmissor', 'logradouro'],
  contextMenuSection = 'cadastrosGerais',
  openNewForm,
  openEditForm,
  openFilter,
  setContextMenu,
  sortColumn,
  sortAsc,
  onSortChange,
  initialColumns,
  onColumnsChange,
  selecionados = [],
  onSelecionadosChange,
  adicionarDesabilitado = false,
  onOpenDetalhe,
}: ListViewProps<T>) {
  const tableRef = useRef<HTMLTableElement>(null);
  // Com seleção, a 1ª coluna da tabela é a do checkbox: as de dados começam uma depois.
  const comSelecao = !!onSelecionadosChange;
  const deslocamento = comSelecao ? 1 : 0;
  const larguraSelecao = comSelecao ? LARGURA_COLUNA_SELECAO : 0;
  // Refaz as larguras quando a função volta a aparecer (montada escondida, ex.: após o F5).
  const versaoVisivel = useVersaoVisivel(tableRef);
  const savedColumns = prepararColunasSalvas(initialColumns, columns);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [frozenWidth, setFrozenWidth] = useState<string | null>(null);
  const [columnOrder, setColumnOrder] = useState<number[]>(() =>
    savedColumns && isValidOrder(savedColumns.order, columns.length)
      ? [...savedColumns.order]
      : columns.map((_, i) => i)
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
    savedColumns?.widths && savedColumns.widths.length === columns.length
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

    const widths = new Array(columns.length).fill(0);
    ths.forEach((th, domIdx) => {
      const logicalIdx = columnOrder[domIdx];
      widths[logicalIdx] = measureHeaderMinWidth(th);
    });

    minWidthsRef.current = widths;
    return widths;
  }

  function measureColumnContentWidth(table: HTMLTableElement, domIdx: number): number {
    // Todas as células da coluna medidas de uma vez (uma só recalculada da tabela).
    return Math.max(0, ...medirCelulas(Array.from(table.querySelectorAll<HTMLElement>(`tbody tr td:nth-child(${domIdx + 1 + deslocamento})`))));
  }

  /** Larguras ajustadas pelo usuário, por coluna lógica (0 = automática). */
  function largurasAjustadas(): number[] {
    return Array.from({ length: columns.length }, (_, i) => currentWidthsRef.current[i] || 0);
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
      const contentW = Math.max(measureColumnContentWidth(table, domIdx), larguraColunaSequencia(table, domIdx + deslocamento, items));
      // Largura ajustada pelo usuário (salva) ou automática (maior conteúdo / cabeçalho).
      const finalWidth = savedW && savedW > 0 ? savedW : Math.max(minW, contentW);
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

  const totalRecords = items.length;
  const pageCount = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(totalRecords / pageSize));
  const currentPageSafe = Math.min(currentPage, pageCount);
  const firstRecord = totalRecords === 0 ? 0 : (pageSize === 'all' ? 1 : (currentPageSafe - 1) * pageSize + 1);
  const lastRecord = totalRecords === 0 ? 0 : (pageSize === 'all' ? totalRecords : Math.min(totalRecords, currentPageSafe * pageSize));
  const paginatedItems = pageSize === 'all'
    ? items
    : items.slice((currentPageSafe - 1) * pageSize, currentPageSafe * pageSize);

  // Seleção: o checkbox do cabeçalho marca todos os registros da página exibida
  // (conforme o dropdown do rodapé) e, ao desmarcar, desmarca todos.
  const idsDaPagina = paginatedItems.map((r) => r.id).filter((id): id is string => !!id);
  const todosDaPaginaMarcados = idsDaPagina.length > 0 && idsDaPagina.every((id) => selecionados.includes(id));
  function alternarTodosDaPagina(marcar: boolean) {
    if (!onSelecionadosChange) return;
    onSelecionadosChange(marcar ? [...new Set([...selecionados, ...idsDaPagina])] : []);
  }
  function alternarRegistro(id: string | undefined, marcar: boolean) {
    if (!id || !onSelecionadosChange) return;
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
  }, [columnOrder, loading, items.length, versaoVisivel]);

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

    const totalWidth = larguraSelecao + Array.from(ths).reduce((sum, th) => sum + th.offsetWidth, 0);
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
      `tbody tr td:nth-child(${domIdx + 1 + deslocamento})`
    ).forEach((td) => {
      td.style.width = `${width}px`;
      td.style.maxWidth = `${width}px`;
      td.style.minWidth = "0px";
    });

    const totalWidth = Array.from(ths).reduce((sum, thEl, i) => {
      if (i === domIdx) return sum + width;
      return sum + (parseFloat(thEl.style.width) || thEl.offsetWidth);
    }, larguraSelecao);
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
    const finalWidth = Math.max(minW, Math.ceil(maxWidth), larguraColunaSequencia(table, domIdx + deslocamento, items));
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
              disabled={adicionarDesabilitado}
              className="inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer disabled:cursor-default disabled:opacity-40 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2"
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
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
              <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">
                {emptyMessage}
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="overflow-x-auto overflow-y-auto relative flex-1 min-h-0 h-full">
                <table ref={tableRef} data-lista-registros="" className="text-sm" style={{ tableLayout: "fixed", width: frozenWidth || "100%", borderCollapse: "separate", borderSpacing: 0 }}>
                  <thead>
                    <tr className="bg-[#bbb]">
                      {comSelecao && (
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
                      )}
                      {columnOrder.map((logicalIdx, visualIdx) => {
                        const col = columns[logicalIdx];
                        const isDragSource = dragCol === logicalIdx;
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
                    {paginatedItems.map((item) => {
                      const marcado = !!item.id && selecionados.includes(item.id);
                      return (
                      <tr
                        key={item.id}
                        // Linha do clique (as marcadas na caixa também ficam destacadas): menu de contexto fora das linhas.
                        data-registro-clicado={comSelecao && selectedId === item.id ? 'true' : undefined}
                        className={`${onOpenDetalhe ? 'cursor-pointer' : 'cursor-[context-menu]'} hover:bg-[#eee] ${selectedId === item.id || marcado ? 'row-selected' : ''} ${(item as { ie_status?: string }).ie_status === 'I' ? 'registro-desligado' : ''}`}
                        onClick={() => setSelectedId((prev) => (prev === item.id ? null : item.id ?? null))}
                        onDoubleClick={onOpenDetalhe ? () => { setSelectedId(item.id ?? null); onOpenDetalhe(item); } : undefined}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setSelectedId(item.id ?? null);
                          setContextMenu({ x: e.clientX, y: e.clientY, section: contextMenuSection, item: item as unknown as ContextMenuState['item'] });
                        }}
                      >
                        {comSelecao && (
                          <td
                            className="col-selecao px-[8px] py-[3px] min-w-0 align-middle"
                            style={{ width: LARGURA_COLUNA_SELECAO, maxWidth: LARGURA_COLUNA_SELECAO, borderBottom: '0.5px solid rgba(0,0,0,0.06)' }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="flex items-center justify-center">
                              <input
                                type="checkbox"
                                className="cg-checkbox"
                                aria-label={`Selecionar o registro ${(item as { nr_sequencia?: unknown }).nr_sequencia ?? ''}`}
                                checked={marcado}
                                onChange={(e) => alternarRegistro(item.id, e.target.checked)}
                              />
                            </span>
                          </td>
                        )}
                        {columnOrder.map((logicalIdx) => {
                          const col = columns[logicalIdx];
                          const value = (item as unknown as Record<string, unknown>)[col.key];
                          const displayValue = formatCellValue(col.key, value);
                          const baseClass = `px-[10px] py-[3px] min-w-0 align-middle font-normal ${col.dataClass || ''}`;
                          return (
                            <td key={logicalIdx} className={baseClass} style={{ color: '#333', borderBottom: '0.5px solid rgba(0,0,0,0.06)' }}>
                              <span className="cell-content">{displayValue}</span>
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
                      {comSelecao && (
                        <span className="text-sm text-slate-600 whitespace-nowrap">{selecionados.length} registro(s) selecionado(s)</span>
                      )}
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
    </>
  );
}
