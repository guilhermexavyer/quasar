"use client";

import LoadingModal from "@/components/ui/LoadingModal";
import { useState, useRef, useCallback, useEffect } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import type { ContextMenuState } from "@/types/contextMenu";
import type { Relatorio } from "@/types/relatorio";
import { DATA_SOURCES } from "@/lib/relatorioDataSources";
import ResizableTable from "@/components/ui/ResizableTable";
import EmptySelectionMessage from "@/components/ui/EmptySelectionMessage";
import Select from "@/components/ui/Select";
import { formatDate } from "@/lib/pessoaFisicaUtils";
import { formatarMedida } from "@/lib/cadastroGeralUtils";
import PaginationFooter, { usePagination } from "@/components/ui/PaginationFooter";
import FiltrosAplicados, { type FiltroAplicado } from "@/components/ui/FiltrosAplicados";

const RELATORIO_SELECT_OPTIONS = [
  { value: 'relatorio', label: 'Relatórios' },
  { value: 'importarRelatorio', label: 'Importar relatório' },
];

interface RelatorioListViewProps {
  loading: boolean;
  relatorios: Relatorio[];
  openNewForm: () => void;
  openEditForm: (relatorio: Relatorio) => void;
  openBandas: (relatorio: Relatorio) => void;
  handleDelete: (id: string) => void;
  setContextMenu: React.Dispatch<React.SetStateAction<ContextMenuState | null>>;
  sortColumn: number | null;
  sortAsc: boolean | null;
  onSortChange: (logicalIndex: number) => void;
  manageSelection: string;
  onManageSelectionChange: (v: string) => void;
  allowedSubmodulos?: string[];
  userId?: string;
  initialColumns?: { order: string[]; widths: Record<string, number> } | null;
  onColumnsChange?: (order: string[], widths: Record<string, number>) => void;
  /** ID do registro selecionado (controlado pelo pai). */
  selectedRecordId?: string | null;
  /** Abre o modal de filtro. */
  openFilter?: () => void;
  /** Cards dos filtros aplicados (ao lado do dropdown Pai). */
  filtrosAplicados?: FiltroAplicado[];
  /** Formatos do papel (coluna Formato do papel: a descrição). */
  formatosPapel?: FormatoPapelDaLista[];
}

/** Formato do papel (para a coluna da lista: a descrição no lugar da sequência). */
export interface FormatoPapelDaLista {
  nr_sequencia: number;
  ds_formato_papel?: string | null;
}

const ORIENTACAO: Record<string, string> = { P: "Padrão", I: "Invertido" };
const BORDA: Record<string, string> = {
  solid_fina: "Sólida fina",
  solid_grossa: "Sólida grossa",
  dupla: "Dupla",
  tracejada: "Tracejada",
  pontilhada: "Pontilhada",
};
/** Colunas numéricas (ordenadas como número). */
const COLUNAS_NUMERICAS = new Set(["nr_sequencia", "nr_margem_superior", "nr_margem_inferior", "nr_margem_esquerda", "nr_margem_direita"]);

/**
 * Texto da coluna para o relatório, como na tela (os campos da Saída como no formulário).
 * Os campos da Saída só valem para o PDF: no XLS, ficam vazios.
 */
export function textoColunaRelatorio(rel: Relatorio, key: string, formatosPapel: FormatoPapelDaLista[] = []): string {
  const r = rel as unknown as Record<string, unknown>;
  const pdf = rel.ie_formato === "pdf";
  switch (key) {
    case "formato":
      return rel.ie_formato === "pdf" ? "PDF" : rel.ie_formato ? "XLS" : "";
    case "ie_origem":
      return r.ie_origem === "I" ? "Importação" : r.ie_origem === "Q" ? "Quasar" : "Criação";
    case "dt_criacao":
    case "dt_alteracao":
      return r[key] ? formatDate(String(r[key])) : "";
    case "nr_seq_formato_papel": {
      if (!pdf || r.nr_seq_formato_papel == null || r.nr_seq_formato_papel === "") return "";
      return formatosPapel.find((f) => String(f.nr_sequencia) === String(r.nr_seq_formato_papel))?.ds_formato_papel ?? "";
    }
    case "ie_orientacao":
      return pdf ? ORIENTACAO[String(r.ie_orientacao ?? "P")] ?? "" : "";
    case "ie_borda":
      return pdf ? BORDA[String(r.ie_borda ?? "")] ?? "" : "";
    case "nr_margem_superior":
    case "nr_margem_inferior":
    case "nr_margem_esquerda":
    case "nr_margem_direita":
      return pdf ? formatarMedida(r[key]) : "";
    default:
      return r[key] == null ? "" : String(r[key]);
  }
}

/** Compara dois relatórios por uma coluna da lista: números como número; datas pela data; o resto pelo texto exibido. */
export function compararRelatoriosPorColuna(a: Relatorio, b: Relatorio, key: string, formatosPapel: FormatoPapelDaLista[] = []): number {
  if (key === "dt_criacao" || key === "dt_alteracao") {
    return String((a as unknown as Record<string, unknown>)[key] ?? "").localeCompare(String((b as unknown as Record<string, unknown>)[key] ?? ""));
  }
  const ta = textoColunaRelatorio(a, key, formatosPapel);
  const tb = textoColunaRelatorio(b, key, formatosPapel);
  if (COLUNAS_NUMERICAS.has(key)) {
    const na = ta === "" ? Number.NEGATIVE_INFINITY : Number(ta.replace(",", "."));
    const nb = tb === "" ? Number.NEGATIVE_INFINITY : Number(tb.replace(",", "."));
    return na - nb;
  }
  return ta.localeCompare(tb, "pt-BR", { numeric: true, sensitivity: "base" });
}

/** Colunas da lista (a ordem e a largura salvas são pela chave da coluna). */
export const COLUNAS_RELATORIO = [
  { key: "nr_sequencia", label: "#" },
  { key: "ds_relatorio", label: "Descrição" },
  { key: "formato", label: "Formato" },
  { key: "dt_criacao", label: "Criação" },
  { key: "dt_alteracao", label: "Alteração" },
  { key: "ds_usuario_criacao", label: "Usuário criação" },
  { key: "ds_usuario_alteracao", label: "Usuário alteração" },
  { key: "ie_origem", label: "Origem" },
  // Saída (os mesmos campos do formulário).
  { key: "ds_nome_arquivo", label: "Nome do arquivo" },
  { key: "nr_seq_formato_papel", label: "Formato do papel" },
  { key: "ie_orientacao", label: "Orientação" },
  { key: "ie_borda", label: "Borda" },
  { key: "nr_margem_superior", label: "Margem superior" },
  { key: "nr_margem_inferior", label: "Margem inferior" },
  { key: "nr_margem_esquerda", label: "Margem esquerda" },
  { key: "nr_margem_direita", label: "Margem direita" },
];
const COLUMNS = COLUNAS_RELATORIO;

const COLUMN_KEYS = COLUMNS.map((c) => c.key);

export default function RelatorioListView({
  loading,
  relatorios,
  openNewForm,
  openEditForm,
  openBandas,
  handleDelete,
  setContextMenu,
  sortColumn,
  sortAsc,
  onSortChange,
  manageSelection,
  onManageSelectionChange,
  allowedSubmodulos = ['relatorio'],
  userId,
  initialColumns,
  onColumnsChange,
  selectedRecordId,
  openFilter,
  filtrosAplicados,
  formatosPapel = [],
}: RelatorioListViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(selectedRecordId ?? null);
  useEffect(() => { if (selectedRecordId != null) setSelectedId(selectedRecordId); }, [selectedRecordId]);

  function handleRowClick(rel: Relatorio) {
    setSelectedId(rel.id ?? null);
  }

  function handleRowDoubleClick(rel: Relatorio) {
    openBandas(rel);
  }

  function handleContextMenu(rel: Relatorio, e: ReactMouseEvent<HTMLTableRowElement>) {
    e.preventDefault();
    setSelectedId(rel.id ?? null);
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      section: "relatorio",
      item: rel,
    } as ContextMenuState);
  }

  const rows = relatorios.map((rel) => ({
    ...rel,
    _id: rel.id ?? String(rel.nr_sequencia),
    formato: rel.ie_formato ?? '',
    colecaoLabel: DATA_SOURCES.find((ds) => ds.value === rel.colecao)?.label ?? rel.colecao,
    qtdCampos: rel.campos?.length ?? 0,
    qtdFiltros: rel.filtros?.length ?? 0,
    qtdOrdenacao: rel.ordenacao?.length ?? 0,
  }));

  const pagination = usePagination(rows.length, manageSelection);
  const paginatedRows = pagination.slice(rows);

  const showPlaceholder = !manageSelection;
  const selectOptions = RELATORIO_SELECT_OPTIONS.filter((o) => allowedSubmodulos.includes(o.value));

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-6">
      {/* ── Toolbar ── */}
      <div className="relative flex items-center justify-between gap-3 min-h-[42px]">
        {manageSelection && <FiltrosAplicados filtros={filtrosAplicados} />}
        <div className="flex items-center gap-2">
          <Select
            value={manageSelection}
            onChange={onManageSelectionChange}
            options={selectOptions}
            showPlaceholder={showPlaceholder}
            className="!w-[220px]"
          />
          {manageSelection && openFilter && (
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

      {/* ── Tabela ── */}
      <div className="bg-white flex-1 flex flex-col min-h-0 overflow-hidden">
        {!manageSelection ? (
          <EmptySelectionMessage />
        ) : loading ? (
          <div className="p-4 space-y-3 flex-1">
            {/* Enquanto os registros carregam, só o modal "Carregando..." (sem animação na lista). */}
              <LoadingModal open message="Carregando..." />
          </div>
        ) : relatorios.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
            <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
            <p className="mt-1 text-sm text-slate-500">
              Clique em "Adicionar" para cadastrar um relatório.
            </p>
          </div>
        ) : (
          <>
          <div className="flex-1 overflow-auto">
            <ResizableTable
              storageKeySuffix={userId}
              initialColumns={initialColumns}
              onColumnsChange={onColumnsChange}
              columns={COLUMNS.map((col) => ({
                key: col.key,
                label: col.label,
                // Margens: números alinhados à direita, como a coluna #.
                ...(col.key.startsWith("nr_margem_") ? { cellClassName: "text-right" } : {}),
                render: (row: any) => textoColunaRelatorio(row as Relatorio, col.key, formatosPapel),
              }))}
              rows={paginatedRows}
              rowKey={(row) => row._id}
              sortColumn={sortColumn != null ? COLUMN_KEYS[sortColumn] ?? null : null}
              sortAsc={sortAsc ?? true}
              onSortChange={(key) => {
                const idx = COLUMN_KEYS.indexOf(key);
                if (idx >= 0) onSortChange(idx);
              }}
              onRowClick={handleRowClick}
              onRowDoubleClick={handleRowDoubleClick}
              rowPointer={() => true}
              onRowContextMenu={handleContextMenu}
              // Inativo: mesmo estilo do colaborador Desligado.
              rowClassName={(row) =>
                `${row._id === selectedId ? "row-selected" : ""} ${row.ie_status === "I" ? "registro-desligado" : ""}`
              }
            />
          </div>
          <PaginationFooter
            totalRecords={rows.length}
            currentPage={pagination.currentPage}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setCurrentPage}
            onPageSizeChange={pagination.setPageSize}
          />
          </>
        )}
      </div>
    </div>
  );
}
