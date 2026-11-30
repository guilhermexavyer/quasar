export const COLECAO_PERIODO_LETIVO_FERIADO = 'periodo_letivo_feriado';

export const FIELD_INFOS = {
  nr_sequencia: { type: 'int64', field: 'nr_sequencia', collection: COLECAO_PERIODO_LETIVO_FERIADO },
  nr_seq_periodo_letivo: { type: 'int64', field: 'nr_seq_periodo_letivo', collection: COLECAO_PERIODO_LETIVO_FERIADO },
  dt_feriado: { type: 'string', field: 'dt_feriado', collection: COLECAO_PERIODO_LETIVO_FERIADO },
  ds_feriado: { type: 'string', field: 'ds_feriado', collection: COLECAO_PERIODO_LETIVO_FERIADO },
  ie_tipo_feriado: { type: 'string', field: 'ie_tipo_feriado', collection: COLECAO_PERIODO_LETIVO_FERIADO },
  dt_criacao: { type: 'string', field: 'dt_criacao', collection: COLECAO_PERIODO_LETIVO_FERIADO },
  dt_alteracao: { type: 'string', field: 'dt_alteracao', collection: COLECAO_PERIODO_LETIVO_FERIADO },
} as const;

/** Tipos de feriado (dropdown Tipo). */
export const TIPO_FERIADO_OPTIONS = [
  { value: 'E', label: 'Estadual' },
  { value: 'M', label: 'Municipal' },
  { value: 'N', label: 'Nacional' },
];

export function rotuloTipoFeriado(valor?: string | null): string {
  // 'F' (Federal) virou 'N' (Nacional): logs antigos continuam legíveis.
  if (valor === 'F') return 'Nacional';
  return TIPO_FERIADO_OPTIONS.find((o) => o.value === valor)?.label ?? '';
}

/* ── Data do feriado: só dia e mês (DD/MM); o ano é o do período letivo ── */

/** Máscara do dia e mês enquanto digita: só números, "DD/MM". */
export function mascararDiaMes(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 4);
  return digitos.length > 2 ? `${digitos.slice(0, 2)}/${digitos.slice(2)}` : digitos;
}

/** Dias de cada mês (fevereiro com 29: o feriado vale para qualquer ano do período). */
const DIAS_DO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** "DD/MM" válido (dia existente no mês)? */
export function diaMesValido(valor: string): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(valor);
  if (!m) return false;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= DIAS_DO_MES[mes - 1];
}

/** "DD/MM" → número MMDD, para ordenar pela data no ano (0 se inválido). */
export function chaveDiaMes(valor?: string | null): number {
  const m = /^(\d{2})\/(\d{2})/.exec(String(valor ?? ''));
  return m ? Number(m[2]) * 100 + Number(m[1]) : 0;
}
