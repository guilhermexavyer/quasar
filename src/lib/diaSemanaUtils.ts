import { formatCadastroGeralCellValue } from "@/lib/cadastroGeralUtils";
import { rotuloTurno } from "@/lib/horarioUtils";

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

/** Célula: Dia da semana e Turno pelo rótulo; o resto como nos Cadastros Gerais. */
export function formatDiaSemanaCellValue(key: string, value: unknown): string {
  if (key === "ie_dia_semana") return rotuloDiaSemana(value) || String(value ?? "");
  if (key === "ie_turno") return rotuloTurno(value) || String(value ?? "");
  return formatCadastroGeralCellValue(key, value);
}
