import { formatCadastroGeralCellValue } from "@/lib/cadastroGeralUtils";
import { nomeDoArquivoCopia } from "@/lib/copiaArquivoUtils";
import { STATUS_COPIA, STATUS_SOLICITACAO_COPIA, rotuloStatusCopiaFluxo, rotuloStatusSolicitacaoCopia } from "@/lib/copiaFluxo";

export interface ColDef {
  /** Coluna do registro (cópia ou solicitação). */
  key: string;
  label: string;
  dataClass?: string;
  headerClass?: string;
  /** Coluna fixa do clipe (abre o arquivo), como em Administração do Sistema > Imagens. */
  clipe?: boolean;
}

/** Status da cópia: muda só pelo menu de contexto (Em andamento, Impresso, Entregar). */
export const STATUS_COPIA_OPTIONS: { value: string; label: string }[] = STATUS_COPIA.map(({ value, label }) => ({ value, label }));

/** Status da solicitação: muda só pelo menu de contexto (Cancelar, Negar, Assumir, Confirmar recebimento) e pela cópia. */
export const STATUS_SOLICITACAO_COPIA_OPTIONS: { value: string; label: string }[] = STATUS_SOLICITACAO_COPIA.map(({ value, label }) => ({ value, label }));

/** Cores padrão das bolinhas de status (enquanto não forem configuradas nos parâmetros de Controle de Cópias); as mesmas do seeder. */
export const CORES_STATUS_COPIA_PADRAO: Record<"A" | "EA" | "I" | "AC" | "E" | "C", string> = {
  A: "#ffab00",
  EA: "#ea80fc",
  I: "#2979ff",
  AC: "#06b6d4",
  E: "#00c853",
  C: "#d50000",
};

/** Mesmas cores do seeder (scripts/seed.mjs). */
export const CORES_STATUS_SOLICITACAO_COPIA_PADRAO: Record<"S" | "C" | "N" | "A" | "EA" | "I" | "CR" | "R", string> = {
  S: "#a6a6a6",
  C: "#d50000",
  N: "#000000",
  A: "#ffab00",
  EA: "#ea80fc",
  I: "#2979ff",
  CR: "#06b6d4",
  R: "#00c853",
};

const COLUNAS_PEDIDO: ColDef[] = [
  { key: "nr_seq_solicitante", label: "Solicitante" },
  { key: "nr_seq_encarregado", label: "Encarregado" },
  { key: "nr_seq_turma_disciplina", label: "Turma x Disciplina" },
  { key: "qt_copias", label: "Cópias", dataClass: "text-right" },
  { key: "qt_folhas", label: "Folhas", dataClass: "text-right" },
  { key: "ie_frente_verso", label: "Frente e verso" },
  { key: "ie_grampear", label: "Grampear" },
  { key: "ie_guilhotinar", label: "Guilhotinar" },
  { key: "nr_seq_formato_papel", label: "Formato do papel" },
  { key: "nr_seq_tipo_papel", label: "Tipo de papel" },
  { key: "ie_arquivo", label: "Arquivo" },
  { key: "dt_criacao", label: "Criação" },
  { key: "dt_alteracao", label: "Alteração" },
  { key: "ds_usuario_criacao", label: "Usuário criação" },
  { key: "ds_usuario_alteracao", label: "Usuário alteração" },
];

/** A coluna Status (bolinha) fica fixa como a primeira da lista; o clipe, logo depois. */
export const COPIA_COLUMNS: ColDef[] = [
  { key: "ie_status", label: "Status" },
  { key: "ie_arquivo", label: "", clipe: true },
  { key: "nr_sequencia", label: "#", dataClass: "text-right" },
  { key: "ds_copia", label: "Descrição" },
  { key: "nr_seq_solicitacao", label: "Solicitação", dataClass: "text-right" },
  { key: "dt_recebimento", label: "Recebimento" },
  { key: "dt_andamento", label: "Em andamento" },
  { key: "dt_impressao", label: "Impressão" },
  { key: "dt_entrega", label: "Entrega" },
  { key: "dt_cancelamento", label: "Cancelamento" },
  ...COLUNAS_PEDIDO,
];

export const SOLICITACAO_COPIA_COLUMNS: ColDef[] = [
  { key: "ie_status", label: "Status" },
  { key: "ie_arquivo", label: "", clipe: true },
  { key: "nr_sequencia", label: "#", dataClass: "text-right" },
  { key: "ds_solicitacao", label: "Descrição" },
  { key: "dt_solicitacao", label: "Solicitação" },
  { key: "dt_cancelamento", label: "Cancelamento" },
  { key: "dt_negado", label: "Negado" },
  { key: "dt_andamento", label: "Em andamento" },
  { key: "dt_impressao", label: "Impressão" },
  { key: "dt_recebimento", label: "Recebimento" },
  ...COLUNAS_PEDIDO,
];

function infos<C extends string>(collection: C, campos: Record<string, "int64" | "string">) {
  return Object.fromEntries(Object.entries(campos).map(([field, type]) => [field, { type, field, collection }])) as Record<string, { type: string; field: string; collection: C }>;
}

const CAMPOS_PEDIDO = {
  nr_seq_solicitante: "int64", nr_seq_encarregado: "int64", nr_seq_turma_disciplina: "int64", qt_copias: "int64", qt_folhas: "int64",
  ie_frente_verso: "string", ie_grampear: "string", ie_guilhotinar: "string", nr_seq_formato_papel: "int64", nr_seq_tipo_papel: "int64",
  ie_arquivo: "string", ds_observacao: "string", dt_criacao: "string", dt_alteracao: "string",
} as const;

export const COPIA_FIELD_INFOS = infos("copia", {
  nr_sequencia: "int64", nr_seq_solicitacao: "int64", ds_copia: "string", ie_status: "string",
  dt_recebimento: "string", dt_andamento: "string", dt_impressao: "string", dt_entrega: "string", dt_cancelamento: "string",
  ...CAMPOS_PEDIDO,
});

export const SOLICITACAO_COPIA_FIELD_INFOS = infos("solicitacao_copia", {
  nr_sequencia: "int64", ds_solicitacao: "string", ie_status: "string",
  dt_solicitacao: "string", dt_cancelamento: "string", dt_negado: "string", dt_andamento: "string", dt_impressao: "string", dt_recebimento: "string",
  ...CAMPOS_PEDIDO,
});

/** Colunas de referência (sequência → descrição exibida na lista). */
export const COPIA_COLUNAS_REFERENCIA = ["nr_seq_solicitante", "nr_seq_encarregado", "nr_seq_turma_disciplina", "nr_seq_formato_papel", "nr_seq_tipo_papel"] as const;

/** Datas e horas preenchidas pelo sistema (exibidas como DD/MM/AAAA HH:MM). */
const COLUNAS_DATA_HORA = new Set([
  "dt_recebimento", "dt_andamento", "dt_impressao", "dt_entrega", "dt_solicitacao", "dt_cancelamento", "dt_negado",
]);

export function rotuloStatusCopia(valor: unknown): string {
  return rotuloStatusCopiaFluxo(valor);
}

/** Instante ISO (ou data DD/MM/AAAA) → "DD/MM/AAAA HH:MM" (vazio = sem valor). */
export function formatarDataHoraCopia(valor: unknown): string {
  const texto = String(valor ?? "").trim();
  if (!texto) return "";
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(texto)) return texto;
  const d = new Date(texto);
  if (Number.isNaN(d.getTime())) return texto;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Célula da lista (sem as referências, que dependem dos cadastros carregados na tela). */
function formatarCelula(key: string, value: unknown, rotuloStatus: (v: unknown) => string): string {
  if (key === "ie_status") return rotuloStatus(value);
  if (key === "ie_frente_verso" || key === "ie_grampear" || key === "ie_guilhotinar") return value === "S" ? "Sim" : value === "N" ? "Não" : "";
  if (key === "ie_arquivo") return nomeDoArquivoCopia(value as string | undefined);
  if (COLUNAS_DATA_HORA.has(key)) return formatarDataHoraCopia(value);
  return formatCadastroGeralCellValue(key, value);
}

export function formatCopiaCellValue(key: string, value: unknown): string {
  return formatarCelula(key, value, rotuloStatusCopiaFluxo);
}

export function formatSolicitacaoCopiaCellValue(key: string, value: unknown): string {
  return formatarCelula(key, value, rotuloStatusSolicitacaoCopia);
}
