/**
 * Fluxo de Controle de Cópias: Solicitações (solicitacao_copia) → Cópias (copia).
 * Usado pela tela (opções do menu de contexto) e pelo servidor (rota /api/copias/acao), para
 * as duas pontas seguirem as mesmas regras.
 *
 *   Solicitações: Cancelar (S → C) · Negar (S → N) · Assumir (S → A, gera a cópia em Aguardando)
 *                 · Confirmar recebimento (CR → R; a cópia vai de Aguardando confirmação para Entregue).
 *   Cópias:       Em andamento (A → EA) · Impresso (A/EA → I) · Entregar (I → AC, ou E sem
 *                 confirmação de recebimento) · Cancelar (A/EA → C). A solicitação de origem
 *                 acompanha: EA, I, CR (ou R) e C.
 *   No menu de contexto as opções ficam dentro de "Status" (submenu, como em Patrimônio > Ativos).
 */

/** Status da solicitação. */
export const STATUS_SOLICITACAO_COPIA = [
  { value: "S", label: "Solicitado" },
  { value: "C", label: "Cancelado" },
  { value: "N", label: "Negado" },
  { value: "A", label: "Aguardando" },
  { value: "EA", label: "Em andamento" },
  { value: "I", label: "Impresso" },
  { value: "CR", label: "Confirmar recebimento" },
  { value: "R", label: "Recebido" },
] as const;

/** Status da cópia. */
export const STATUS_COPIA = [
  { value: "A", label: "Aguardando" },
  { value: "EA", label: "Em andamento" },
  { value: "I", label: "Impresso" },
  { value: "AC", label: "Aguardando confirmação" },
  { value: "E", label: "Entregue" },
  { value: "C", label: "Cancelado" },
] as const;

export type AcaoSolicitacao = "cancelar" | "negar" | "assumir" | "confirmar_recebimento";
export type AcaoCopia = "andamento" | "impresso" | "entregar" | "cancelar_copia";

export interface DefAcao<A extends string> {
  acao: A;
  /** Rótulo da opção no menu de contexto. */
  label: string;
  /** Permissão (função controleCopias) que libera a opção. */
  permissao: string;
  /** Status em que a opção vale. */
  de: readonly string[];
}

export const ACOES_SOLICITACAO: DefAcao<AcaoSolicitacao>[] = [
  { acao: "assumir", label: "Assumir", permissao: "assumir_solicitacao", de: ["S"] },
  { acao: "negar", label: "Negar", permissao: "negar_solicitacao", de: ["S"] },
  { acao: "cancelar", label: "Cancelar", permissao: "cancelar_solicitacao", de: ["S"] },
  { acao: "confirmar_recebimento", label: "Confirmar recebimento", permissao: "confirmar_recebimento_solicitacao", de: ["CR"] },
];

export const ACOES_COPIA: DefAcao<AcaoCopia>[] = [
  { acao: "andamento", label: "Em andamento", permissao: "andamento_copia", de: ["A"] },
  { acao: "impresso", label: "Impresso", permissao: "impresso_copia", de: ["A", "EA"] },
  { acao: "entregar", label: "Entregar", permissao: "entregar_copia", de: ["I"] },
  { acao: "cancelar_copia", label: "Cancelar", permissao: "cancelar_copia", de: ["A", "EA"] },
];

/** Mensagem de sucesso de cada ação. */
export const MENSAGEM_ACAO: Record<AcaoSolicitacao | AcaoCopia, string> = {
  cancelar: "Solicitação cancelada com sucesso!",
  negar: "Solicitação negada com sucesso!",
  assumir: "Solicitação assumida com sucesso! A cópia foi gerada em Cópias.",
  confirmar_recebimento: "Recebimento confirmado com sucesso!",
  andamento: "Cópia em andamento!",
  impresso: "Cópia marcada como impressa!",
  entregar: "Cópia entregue com sucesso!",
  cancelar_copia: "Cópia cancelada com sucesso!",
};

/** Campos da solicitação copiados para a cópia ao assumir (e exibidos, desabilitados, na cópia). */
export const CAMPOS_SOLICITACAO_NA_COPIA = [
  "nr_seq_solicitante", "nr_seq_turma_disciplina", "ie_arquivo", "qt_copias", "qt_folhas",
  "nr_seq_formato_papel", "nr_seq_tipo_papel", "ie_frente_verso", "ie_grampear", "ie_guilhotinar", "ds_observacao",
] as const;

/** Campos que só o sistema grava na solicitação (status, datas e colaboradores preenchidos sozinhos). */
export const CAMPOS_SISTEMA_SOLICITACAO = [
  "ie_status", "dt_solicitacao", "dt_cancelamento", "dt_negado", "dt_andamento", "dt_impressao", "dt_recebimento", "nr_seq_solicitante", "nr_seq_encarregado",
] as const;

/** Campos que só o sistema grava na cópia. */
export const CAMPOS_SISTEMA_COPIA = [
  "ie_status", "nr_seq_solicitacao", "nr_seq_encarregado", "dt_recebimento", "dt_andamento", "dt_impressao", "dt_entrega", "dt_cancelamento",
] as const;

export function rotuloStatusSolicitacaoCopia(valor: unknown): string {
  return STATUS_SOLICITACAO_COPIA.find((o) => o.value === String(valor ?? ""))?.label ?? "";
}

export function rotuloStatusCopiaFluxo(valor: unknown): string {
  return STATUS_COPIA.find((o) => o.value === String(valor ?? ""))?.label ?? "";
}
