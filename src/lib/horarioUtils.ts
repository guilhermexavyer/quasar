import type { Horario } from "@/types/horario";

/** Tabela dos horários (por curso). */
export const COLECAO_CURSO_HORARIO = "curso_horario";

export interface ColDef {
  key: keyof Horario;
  label: string;
  dataClass?: string;
  headerClass?: string;
}

export const HORARIO_COLUMNS: ColDef[] = [
  { key: "nr_sequencia", label: "#", dataClass: "text-right" },
  { key: "ds_horario", label: "Descrição" },
  { key: "ie_dia_semana", label: "Dia da semana" },
  { key: "ie_turno", label: "Turno" },
  { key: "hr_inicial", label: "Horário inicial" },
  { key: "hr_final", label: "Horário final" },
  { key: "ie_status", label: "Status" },
  { key: "dt_criacao", label: "Criação" },
  { key: "dt_alteracao", label: "Alteração" },
  { key: "ds_usuario_criacao", label: "Usuário criação" },
  { key: "ds_usuario_alteracao", label: "Usuário alteração" },
];

export const HORARIO_FIELD_INFOS = {
  nr_sequencia: { type: "int64", field: "nr_sequencia", collection: "curso_horario" },
  ds_horario: { type: "string", field: "ds_horario", collection: "curso_horario" },
  ie_dia_semana: { type: "string", field: "ie_dia_semana", collection: "curso_horario" },
  ie_turno: { type: "string", field: "ie_turno", collection: "curso_horario" },
  hr_inicial: { type: "time", field: "hr_inicial", collection: "curso_horario" },
  hr_final: { type: "time", field: "hr_final", collection: "curso_horario" },
  ie_status: { type: "string", field: "ie_status", collection: "curso_horario" },
  dt_criacao: { type: "string", field: "dt_criacao", collection: "curso_horario" },
  dt_alteracao: { type: "string", field: "dt_alteracao", collection: "curso_horario" },
} as const;

/** Opções do Turno (valor gravado no banco → rótulo); vazio = "---". */
export const TURNOS_OPCOES = [
  { value: "M", label: "Matutino" },
  { value: "V", label: "Vespertino" },
  { value: "N", label: "Noturno" },
  { value: "I", label: "Integral" },
] as const;

/** Rótulo do turno ('M' → 'Matutino'); vazio se não reconhecido. */
export function rotuloTurno(valor: unknown): string {
  return TURNOS_OPCOES.find((o) => o.value === String(valor ?? ""))?.label ?? "";
}

/** Posição do turno (Matutino, Vespertino, Noturno, Integral), para ordenar; vazio por último. */
export function ordemTurno(valor: unknown): number {
  const i = TURNOS_OPCOES.findIndex((o) => o.value === String(valor ?? ""));
  return i < 0 ? 99 : i;
}

/** Máscara de horário enquanto digita: só números, "HH:MM". */
export function mascararHorario(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 4);
  return digitos.length > 2 ? `${digitos.slice(0, 2)}:${digitos.slice(2)}` : digitos;
}

/** "HH:MM" válido (00:00 a 23:59)? */
export function horarioValido(valor: string): boolean {
  const m = /^(\d{2}):(\d{2})$/.exec(valor);
  return !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59;
}
