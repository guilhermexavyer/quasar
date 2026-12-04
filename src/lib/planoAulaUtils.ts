import type { PlanoAula } from "@/types/planoAula";
import { formatDiaSemanaCellValue } from "@/lib/diaSemanaUtils";

export interface ColDef {
  key: keyof PlanoAula;
  label: string;
  dataClass?: string;
  headerClass?: string;
}

export const PLANO_AULA_COLUMNS: ColDef[] = [
  { key: "nr_sequencia", label: "#", dataClass: "text-right" },
  { key: "nr_seq_turma_disciplina", label: "Turma x Disciplina" },
  { key: "dt_aula", label: "Data da aula" },
  { key: "ie_dia_semana", label: "Dia da semana" },
  { key: "nr_seq_horario", label: "Descrição horário" },
  { key: "hr_inicial", label: "Horário inicial" },
  { key: "hr_final", label: "Horário final" },
  { key: "dt_criacao", label: "Criação" },
  { key: "dt_alteracao", label: "Alteração" },
  { key: "ds_usuario_criacao", label: "Usuário criação" },
  { key: "ds_usuario_alteracao", label: "Usuário alteração" },
];

export const PLANO_AULA_FIELD_INFOS = {
  nr_sequencia: { type: "int64", field: "nr_sequencia", collection: "plano_aula" },
  nr_seq_turma_disciplina: { type: "int64", field: "nr_seq_turma_disciplina", collection: "plano_aula" },
  nr_seq_horario: { type: "int64", field: "nr_seq_horario", collection: "plano_aula" },
  ie_dia_semana: { type: "string", field: "ie_dia_semana", collection: "plano_aula" },
  dt_aula: { type: "date", field: "dt_aula", collection: "plano_aula" },
  ie_feriado_municipal: { type: "string", field: "ie_feriado_municipal", collection: "plano_aula" },
  ie_feriado_estadual: { type: "string", field: "ie_feriado_estadual", collection: "plano_aula" },
  ie_feriado_nacional: { type: "string", field: "ie_feriado_nacional", collection: "plano_aula" },
  // Horário inicial e final vêm do horário vinculado (somente exibição).
  hr_inicial: { type: "time", field: "hr_inicial", collection: "curso_horario" },
  hr_final: { type: "time", field: "hr_final", collection: "curso_horario" },
  dt_criacao: { type: "string", field: "dt_criacao", collection: "plano_aula" },
  dt_alteracao: { type: "string", field: "dt_alteracao", collection: "plano_aula" },
} as const;

/** Colunas da lista que não são de plano_aula (vêm do horário vinculado). */
export const PLANO_AULA_COLUNAS_DO_HORARIO = ["hr_inicial", "hr_final"] as const;

/** Colunas de referência (sequência → descrição exibida na lista). */
export const PLANO_AULA_COLUNAS_REFERENCIA = ["nr_seq_turma_disciplina", "nr_seq_horario"] as const;

/** 'DD/MM/AAAA' → número AAAAMMDD, para ordenar e comparar datas (0 se inválida). */
export function numeroDaData(valor: unknown): number {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(valor ?? ""));
  return m ? Number(`${m[3]}${m[2]}${m[1]}`) : 0;
}

/** Célula sem as referências: Dia da semana pelo rótulo; a data da aula como veio (DD/MM/AAAA). */
export function formatPlanoAulaCellValue(key: string, value: unknown): string {
  if (key === "dt_aula") return String(value ?? "");
  if (key === "ie_feriado_municipal" || key === "ie_feriado_estadual" || key === "ie_feriado_nacional") return value === "S" ? "Sim" : value === "N" ? "Não" : "";
  return formatDiaSemanaCellValue(key, value);
}
