import type { HorarioAula } from "@/types/horarioAula";
import { formatCadastroGeralCellValue } from "@/lib/cadastroGeralUtils";

export interface ColDef {
  key: keyof HorarioAula;
  label: string;
  dataClass?: string;
  headerClass?: string;
}

export const HORARIO_AULA_COLUMNS: ColDef[] = [
  { key: "nr_sequencia", label: "#", dataClass: "text-right" },
  { key: "nr_seq_turma_disciplina", label: "Turma x Disciplina" },
  { key: "ie_dia_semana", label: "Dia da semana" },
  { key: "nr_seq_horario", label: "Horário" },
  { key: "ie_status", label: "Status" },
  { key: "dt_criacao", label: "Criação" },
  { key: "dt_alteracao", label: "Alteração" },
  { key: "ds_usuario_criacao", label: "Usuário criação" },
  { key: "ds_usuario_alteracao", label: "Usuário alteração" },
];

export const HORARIO_AULA_FIELD_INFOS = {
  nr_sequencia: { type: "int64", field: "nr_sequencia", collection: "horario_aula" },
  nr_seq_turma_disciplina: { type: "int64", field: "nr_seq_turma_disciplina", collection: "horario_aula" },
  ie_dia_semana: { type: "string", field: "ie_dia_semana", collection: "horario_aula" },
  nr_seq_horario: { type: "int64", field: "nr_seq_horario", collection: "horario_aula" },
  ie_status: { type: "string", field: "ie_status", collection: "horario_aula" },
  dt_criacao: { type: "string", field: "dt_criacao", collection: "horario_aula" },
  dt_alteracao: { type: "string", field: "dt_alteracao", collection: "horario_aula" },
} as const;

/** Colunas de referência (sequência → descrição exibida na lista). */
export const HORARIO_AULA_COLUNAS_REFERENCIA = ["nr_seq_turma_disciplina", "nr_seq_horario"] as const;

/** Opções do Dia da semana (valor gravado no banco → rótulo), na ordem da semana. */
export const DIAS_SEMANA_OPCOES = [
  { value: "DOM", label: "Domingo" },
  { value: "SEG", label: "Segunda-feira" },
  { value: "TER", label: "Terça-feira" },
  { value: "QUA", label: "Quarta-feira" },
  { value: "QUI", label: "Quinta-feira" },
  { value: "SEX", label: "Sexta-feira" },
  { value: "SAB", label: "Sábado" },
] as const;

/** Rótulo do dia da semana ('SEG' → 'Segunda-feira'); vazio se não reconhecido. */
export function rotuloDiaSemana(valor: unknown): string {
  return DIAS_SEMANA_OPCOES.find((o) => o.value === String(valor ?? ""))?.label ?? "";
}

/** Posição do dia na semana (domingo = 0), para ordenar pela ordem da semana. */
export function ordemDiaSemana(valor: unknown): number {
  const i = DIAS_SEMANA_OPCOES.findIndex((o) => o.value === String(valor ?? ""));
  return i < 0 ? 99 : i;
}

/** Célula sem as referências: Dia da semana pelo rótulo; o resto como nos Cadastros Gerais. */
export function formatHorarioAulaCellValue(key: string, value: unknown): string {
  if (key === "ie_dia_semana") return rotuloDiaSemana(value) || String(value ?? "");
  return formatCadastroGeralCellValue(key, value);
}
