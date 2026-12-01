"use client";

import { useEffect, useState } from "react";
import CampoPesquisa from "@/components/ui/CampoPesquisa";
import ResizableTable, { useOrdenacaoTabela, type ResizableTableColumn } from "@/components/ui/ResizableTable";
import { filtrarPesquisa } from "@/lib/pesquisaUtils";

interface Atalho {
  id: string;
  /** Função do menu lateral em que o atalho vale ("Todas" = o sistema inteiro). */
  ds_funcao: string;
  /** Opção do dropdown da função em que o atalho vale ("Todos" = qualquer uma). */
  ds_dropdown: string;
  /** O que o atalho faz. */
  ds_acao: string;
  /** Teclas (Ctrl vale também como Cmd no Mac). */
  ds_atalho: string;
}

/**
 * Atalhos de teclado do sistema (pop-up do usuário > Atalhos). Ao criar um atalho novo,
 * inclua-o aqui. Onde cada um é tratado:
 * - Ctrl+S / Ctrl+Shift+S: formulários e abas de detalhe (cada view) e modais (useAtalhoSalvarModal);
 *   o "continuar no formulário" é ligado em page.tsx (continuarNoFormularioRef).
 * - Ctrl+E: ExportarListaAtalho.
 * - Enter nos filtros e lookups: useAtalhoFiltrarModal; na paginação: PaginationFooter e listas.
 * - Enter / Esc / Ctrl+S nas tabelas editáveis do construtor de relatórios: RelatorioBuilder e *RelatorioTable.
 * - Esc: AvisoModal, VisualizadorArquivoModal, confirmação do Ctrl+E, Select e este modal.
 */
/** Atalho que vale no sistema inteiro (qualquer função e qualquer opção do dropdown). */
const TODAS = { ds_funcao: "Todas", ds_dropdown: "Todos" };
/** Construtor de relatórios: duplo clique em um relatório (abas Bandas e Parâmetros). */
const RELATORIOS = { ds_funcao: "Gerenciador de Relatórios", ds_dropdown: "Relatórios" };

const ATALHOS: Atalho[] = [
  { id: "salvar", ...TODAS, ds_acao: "Salvar o formulário e voltar para a lista", ds_atalho: "Ctrl+S" },
  { id: "salvar-continuar", ...TODAS, ds_acao: "Salvar o formulário e continuar nele", ds_atalho: "Ctrl+Shift+S" },
  { id: "salvar-modal", ...TODAS, ds_acao: "Confirmar o modal (Salvar, Filtrar ou Confirmar)", ds_atalho: "Ctrl+S" },
  { id: "exportar", ...TODAS, ds_acao: "Exportar a lista para planilha", ds_atalho: "Ctrl+E" },
  { id: "filtrar", ...TODAS, ds_acao: "Filtrar (foco em um campo do filtro ou do lookup)", ds_atalho: "Enter" },
  { id: "pagina", ...TODAS, ds_acao: "Ir para a página digitada no rodapé da lista", ds_atalho: "Enter" },
  { id: "fechar", ...TODAS, ds_acao: "Fechar o aviso, o visualizador de arquivo ou este modal", ds_atalho: "Esc" },
  { id: "dropdown", ...TODAS, ds_acao: "Fechar a lista de opções do campo de seleção", ds_atalho: "Esc" },
  { id: "dropdown-navegar", ...TODAS, ds_acao: "Percorrer as opções do campo de seleção", ds_atalho: "Seta para cima / Seta para baixo" },
  { id: "dropdown-escolher", ...TODAS, ds_acao: "Abrir o campo de seleção ou escolher a opção destacada", ds_atalho: "Enter / Espaço" },
  { id: "relatorio-linha", ...RELATORIOS, ds_acao: "Gravar a linha em edição e ir para a próxima", ds_atalho: "Enter" },
  { id: "relatorio-sair", ...RELATORIOS, ds_acao: "Gravar a linha em edição e sair da edição", ds_atalho: "Ctrl+S" },
  { id: "relatorio-cancelar", ...RELATORIOS, ds_acao: "Descartar a edição da linha", ds_atalho: "Esc" },
];

const COLUNAS: ResizableTableColumn<Atalho>[] = [
  { key: "ds_funcao", label: "Função", width: 230, render: (a) => <span className="text-sm">{a.ds_funcao}</span> },
  { key: "ds_dropdown", label: "Dropdown", width: 150, render: (a) => <span className="text-sm">{a.ds_dropdown}</span> },
  { key: "ds_acao", label: "Ação", width: 480, render: (a) => <span className="text-sm text-black">{a.ds_acao}</span> },
  { key: "ds_atalho", label: "Atalho", width: 240, render: (a) => <span className="text-sm">{a.ds_atalho}</span> },
];

/** Modal "Atalhos" (pop-up do usuário): lista dos atalhos de teclado, com pesquisa e ordenação. */
export default function AtalhosModal({ onClose }: { onClose: () => void }) {
  const [pesquisa, setPesquisa] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const { ordenados, props: ordenacao } = useOrdenacaoTabela(
    "atalhos",
    filtrarPesquisa(ATALHOS, pesquisa, (a) => [a.ds_funcao, a.ds_dropdown, a.ds_acao, a.ds_atalho])
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.defaultPrevented) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const bordaPainel = { borderStyle: "solid", borderWidth: "1px", borderTopColor: "#999", borderLeftColor: "#999", borderBottomColor: "#ccc", borderRightColor: "#ccc" } as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="atalhos-titulo"
        className="relative w-full max-w-[1200px] h-[800px] max-h-[90vh] bg-white modal-dark p-0 shadow-xl shadow-black/20 flex flex-col"
      >
        <div className="flex-shrink-0 flex items-center justify-between bg-[#ccc] px-[15px]">
          <h2 id="atalhos-titulo" className="text-base font-semibold" style={{ color: "#000" }}>Atalhos</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-[3px] text-slate-700 transition cursor-pointer p-0"
            aria-label="Fechar"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18" />
              <path d="M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col p-[15px]">
          <div className="flex flex-1 min-h-0 flex-col overflow-hidden border p-[5px]" style={bordaPainel}>
            <CampoPesquisa valor={pesquisa} onChange={setPesquisa} ariaLabel="Pesquisar atalho" />
            <div className="overflow-auto flex-1 min-h-0">
              <ResizableTable
                {...ordenacao}
                storageKeySuffix="atalhos_modal_maior"
                columns={COLUNAS}
                rows={ordenados}
                rowKey={(a) => a.id}
                rowClassName={(a) => (a.id === selecionado ? "row-selected" : "")}
                onRowClick={(a) => setSelecionado(a.id)}
              />
              {ordenados.length === 0 && (
                <div className="p-4 text-center text-sm text-slate-500">Nenhum atalho encontrado.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
