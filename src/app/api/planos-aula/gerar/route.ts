import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/db";
import { ErroValidacao, dataParaTela } from "@/lib/server/esquema";
import { corpo, rota } from "@/lib/server/http";
import { exigirPermissaoDaFuncao } from "@/lib/server/acesso";
import { criarEmLote } from "@/lib/server/repositorio";
import { aulasDoPeriodo, dataIso, paraIso, type HorarioDaAula } from "@/lib/planoAulaGeracao";

/** Resultado da geração de uma Turma x Disciplina. */
interface ResultadoTurmaDisciplina {
  nr_seq_turma_disciplina: number;
  /** Planos de aula novos gravados. */
  gerados: number;
  /** Aulas que já tinham plano de aula (não são geradas de novo). */
  existentes: number;
  /** Motivo de nada ter sido gerado (sem período letivo, sem datas, sem horários de aula). */
  motivo?: string;
}

/**
 * Estrutura Acadêmica > Turmas x Disciplinas > "Gerar plano de aula".
 * Corpo: { turmasDisciplinas: number[], tiposFeriadoSemAula: ("E" | "M" | "N")[] }.
 *
 * Para cada Turma x Disciplina: lê os horários de aula ativos dela e o período letivo da turma e
 * grava um plano de aula (plano_aula) para cada dia do período (Data de início até a Data de
 * término, ou a Previsão de término) cujo dia da semana tem horário de aula. Os dias dos
 * feriados do período letivo cujo tipo (Municipal, Estadual, Nacional) está em
 * tiposFeriadoSemAula ficam de fora. Aula que já tem plano de aula (mesmo
 * horário de aula e data) não é gerada de novo. Tudo numa só transação, com auditoria.
 */
export async function POST(request: NextRequest) {
  return rota(request, async (sessao) => {
    await exigirPermissaoDaFuncao(sessao, "estruturaAcademica", "gerar_plano_aula");
    const dados = await corpo(request);
    const lista = Array.isArray(dados.turmasDisciplinas) ? dados.turmasDisciplinas : [];
    const numeros = [...new Set(lista.map((v) => Number(v)))].filter((n) => Number.isSafeInteger(n) && n > 0);
    if (numeros.length === 0) throw new ErroValidacao("Informe ao menos uma turma x disciplina.");
    const tiposFeriadoSemAula = (Array.isArray(dados.tiposFeriadoSemAula) ? dados.tiposFeriadoSemAula : [])
      .map((t) => String(t))
      .filter((t) => t === "E" || t === "M" || t === "N");

    const resultados: ResultadoTurmaDisciplina[] = [];
    const novos: Record<string, unknown>[] = [];

    for (const nrTd of numeros) {
      const resultado: ResultadoTurmaDisciplina = { nr_seq_turma_disciplina: nrTd, gerados: 0, existentes: 0 };
      resultados.push(resultado);

      const { rows: periodos } = await query<{ nr_sequencia: number; dt_inicio: string | null; dt_termino: string | null; dt_previsao_termino: string | null }>(
        `select p.nr_sequencia, p.dt_inicio::text as dt_inicio, p.dt_termino::text as dt_termino, p.dt_previsao_termino::text as dt_previsao_termino
           from turma_disciplina td
           join turma t on t.nr_sequencia = td.nr_seq_turma
           join periodo_letivo p on p.nr_sequencia = t.nr_seq_periodo_letivo
          where td.nr_sequencia = $1`,
        [nrTd]
      );
      const periodo = periodos[0];
      if (!periodo) {
        resultado.motivo = "a turma não tem período letivo";
        continue;
      }
      const inicio = dataIso(periodo.dt_inicio);
      const fim = dataIso(periodo.dt_termino ?? periodo.dt_previsao_termino);
      if (!inicio || !fim) {
        resultado.motivo = "o período letivo não tem data de início e de término (ou previsão de término)";
        continue;
      }
      if (fim.getTime() < inicio.getTime()) {
        resultado.motivo = "a data de término do período letivo é anterior à de início";
        continue;
      }

      const { rows: horarios } = await query<{ nr_sequencia: number; ie_dia_semana: string; nr_seq_horario: number | null }>(
        `select nr_sequencia, ie_dia_semana, nr_seq_horario
           from horario_aula
          where nr_seq_turma_disciplina = $1 and ie_dia_semana is not null and coalesce(ie_status, 'A') <> 'I'`,
        [nrTd]
      );
      if (horarios.length === 0) {
        resultado.motivo = "não tem horários de aula ativos";
        continue;
      }

      const feriados = new Set<string>();
      if (tiposFeriadoSemAula.length > 0) {
        const { rows } = await query<{ dt_feriado: string }>(
          `select dt_feriado from periodo_letivo_feriado
            where nr_seq_periodo_letivo = $1 and dt_feriado is not null and ie_tipo_feriado = any($2::text[])`,
          [periodo.nr_sequencia, tiposFeriadoSemAula]
        );
        // Dia e mês (DD/MM): vale para todo dia do período com o mesmo dia e mês.
        rows.forEach((r) => feriados.add(String(r.dt_feriado).trim()));
      }

      const { rows: jaGerados } = await query<{ nr_seq_horario_aula: number; dt_aula: string }>(
        `select nr_seq_horario_aula, dt_aula::text as dt_aula from plano_aula where nr_seq_turma_disciplina = $1`,
        [nrTd]
      );
      const existentes = new Set(jaGerados.map((r) => `${r.nr_seq_horario_aula}|${String(r.dt_aula).slice(0, 10)}`));

      const horariosDaAula: HorarioDaAula[] = horarios.map((h) => ({
        nr_sequencia: Number(h.nr_sequencia),
        ie_dia_semana: h.ie_dia_semana,
        nr_seq_horario: h.nr_seq_horario == null ? null : Number(h.nr_seq_horario),
      }));
      for (const aula of aulasDoPeriodo(inicio, fim, horariosDaAula, feriados)) {
        if (existentes.has(`${aula.nr_seq_horario_aula}|${aula.dt_aula}`)) {
          resultado.existentes += 1;
          continue;
        }
        resultado.gerados += 1;
        novos.push({ nr_seq_turma_disciplina: nrTd, ...aula });
      }
      if (resultado.gerados === 0 && resultado.existentes === 0) {
        resultado.motivo = `nenhum dia do período letivo (${dataParaTela(paraIso(inicio))} a ${dataParaTela(paraIso(fim))}) cai nos dias dos horários de aula`;
      }
    }

    const gerados = await criarEmLote("plano_aula", novos, sessao);
    return NextResponse.json({ gerados, resultados });
  });
}
