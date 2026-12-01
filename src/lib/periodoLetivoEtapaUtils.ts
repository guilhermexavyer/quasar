import { parseDateInput } from '@/lib/pessoaFisicaUtils';

export const COLECAO_PERIODO_LETIVO_ETAPA = 'periodo_letivo_etapa';

/** Checkboxes de tipo da etapa (colunas 'S'/'N'). */
export const TIPOS_ETAPA = [
  { campo: 'ie_frequencia', rotulo: 'Frequência' },
  { campo: 'ie_notas', rotulo: 'Notas' },
] as const;

/** Tipos marcados na etapa (ex.: "Frequência, Notas"). */
export function rotuloTiposEtapa(etapa: { ie_frequencia?: string | null; ie_notas?: string | null }): string {
  return TIPOS_ETAPA.filter((t) => etapa[t.campo] === 'S').map((t) => t.rotulo).join(', ');
}

/** Texto da etapa nos dropdowns: a descrição (sem descrição, "Etapa N"). */
export function rotuloEtapa(etapa: { nr_sequencia: number; ds_etapa?: string }): string {
  return etapa.ds_etapa?.trim() || `Etapa ${etapa.nr_sequencia}`;
}

/** Período letivo (só o que importa para as datas). */
interface PeriodoDasDatas {
  nr_ano?: number | null;
  dt_inicio?: string | null;
  dt_termino?: string | null;
  dt_previsao_termino?: string | null;
}

/**
 * Data completa (DD/MM/AAAA) do dia e mês (DD/MM) de uma etapa: o ano é o do período letivo.
 * Num período que atravessa o ano (ex.: ago/2026 a jun/2027), vale o ano em que o dia e mês
 * caem dentro do período. Vazio se o dia/mês ou o ano não puderem ser definidos.
 */
export function dataDaEtapa(diaMes: string | null | undefined, periodo: PeriodoDasDatas | null | undefined): string {
  const m = /^(\d{2})\/(\d{2})$/.exec(String(diaMes ?? '').trim());
  if (!m || !periodo) return '';
  const inicio = parseDateInput(String(periodo.dt_inicio ?? ''));
  const fim = parseDateInput(String(periodo.dt_termino || periodo.dt_previsao_termino || ''));
  const anoInicio = inicio ? Math.floor(inicio / 10000) : Number(periodo.nr_ano) || 0;
  const anoFim = fim ? Math.floor(fim / 10000) : anoInicio;
  if (!anoInicio) return '';
  for (let ano = anoInicio; ano <= Math.max(anoInicio, anoFim); ano++) {
    const data = parseDateInput(`${m[1]}/${m[2]}/${ano}`);
    if (data === null) continue; // ex.: 29/02 em ano não bissexto
    if ((!inicio || data >= inicio) && (!fim || data <= fim)) return `${m[1]}/${m[2]}/${ano}`;
  }
  // Fora do período: o ano de início (a tela de Etapas não deixa gravar assim).
  return parseDateInput(`${m[1]}/${m[2]}/${anoInicio}`) !== null ? `${m[1]}/${m[2]}/${anoInicio}` : '';
}
