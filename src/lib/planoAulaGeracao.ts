/**
 * Datas das aulas de um plano de aula (Turmas x Disciplinas > "Gerar plano de aula"):
 * cada dia do período escolhido no modal (Data inicial a Data final) que cai no dia da semana
 * de um dos horários escolhidos vira uma aula, menos os feriados do período letivo dos tipos
 * marcados no modal (Municipal, Estadual, Nacional). O feriado é só dia e mês (DD/MM): vale
 * para todo dia do período com o mesmo dia e mês.
 * Funções puras (sem banco), usadas pela rota que grava os planos.
 */

/** Dia da semana gravado no banco (domingo = 0, como Date.getUTCDay()). */
export const CODIGOS_DIA_SEMANA = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SAB"] as const;

/** 'AAAA-MM-DD' → instante UTC à meia-noite (null se inválida). */
export function dataIso(valor: unknown): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(valor ?? ""));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Instante UTC → 'AAAA-MM-DD'. */
export function paraIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Horário escolhido para a geração (Estrutura Acadêmica > Horários). */
export interface HorarioDaAula {
  nr_sequencia: number;
  ie_dia_semana: string;
}

export interface AulaGerada {
  nr_seq_horario: number;
  ie_dia_semana: string;
  /** 'AAAA-MM-DD'. */
  dt_aula: string;
}

/**
 * Aulas de `inicio` a `fim` (inclusive) para os horários informados.
 * `feriados`: dias e meses 'DD/MM' que não têm aula (vazio = gera também nos feriados).
 */
export function aulasDoPeriodo(inicio: Date, fim: Date, horarios: HorarioDaAula[], feriados: Set<string>): AulaGerada[] {
  const porDia = new Map<string, HorarioDaAula[]>();
  for (const h of horarios) {
    const lista = porDia.get(h.ie_dia_semana) ?? [];
    lista.push(h);
    porDia.set(h.ie_dia_semana, lista);
  }
  const aulas: AulaGerada[] = [];
  for (let d = new Date(inicio); d.getTime() <= fim.getTime(); d.setUTCDate(d.getUTCDate() + 1)) {
    const doDia = porDia.get(CODIGOS_DIA_SEMANA[d.getUTCDay()]);
    if (!doDia) continue;
    const iso = paraIso(d);
    if (feriados.has(`${iso.slice(8, 10)}/${iso.slice(5, 7)}`)) continue;
    for (const h of doDia) {
      aulas.push({ nr_seq_horario: h.nr_sequencia, ie_dia_semana: h.ie_dia_semana, dt_aula: iso });
    }
  }
  return aulas;
}

/** Horário com dia e faixa (para saber se dois horários ocupam o mesmo tempo). */
export interface FaixaHorario {
  nr_sequencia: number;
  ie_dia_semana?: string | null;
  /** 'HH:MM'. */
  hr_inicial?: string | null;
  hr_final?: string | null;
}

/**
 * Dois horários ocupam o mesmo tempo? O mesmo horário, sim; outro horário, só no mesmo dia da
 * semana e com as faixas (horário inicial a final) se sobrepondo. Sem faixa, só o mesmo horário.
 */
export function horariosSeSobrepoem(a: FaixaHorario, b: FaixaHorario): boolean {
  if (a.nr_sequencia === b.nr_sequencia) return true;
  if (!a.ie_dia_semana || a.ie_dia_semana !== b.ie_dia_semana) return false;
  const ai = String(a.hr_inicial ?? "").slice(0, 5);
  const af = String(a.hr_final ?? "").slice(0, 5);
  const bi = String(b.hr_inicial ?? "").slice(0, 5);
  const bf = String(b.hr_final ?? "").slice(0, 5);
  if (!ai || !af || !bi || !bf) return false;
  return ai < bf && bi < af;
}
