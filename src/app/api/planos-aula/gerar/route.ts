import { NextResponse, type NextRequest } from "next/server";
import { query } from "@/lib/db";
import { ErroValidacao, dataParaBanco, dataParaTela } from "@/lib/server/esquema";
import { corpo, rota } from "@/lib/server/http";
import { exigirPermissaoDaFuncao, perfilEmUso } from "@/lib/server/acesso";
import { substituirEmLote } from "@/lib/server/repositorio";
import { aulasDoPeriodo, dataIso, horariosSeSobrepoem, type HorarioDaAula } from "@/lib/planoAulaGeracao";

/** Resultado da geração de uma Turma x Disciplina. */
interface ResultadoTurmaDisciplina {
  nr_seq_turma_disciplina: number;
  /** Planos de aula novos gravados. */
  gerados: number;
  /** Planos de aula do período excluídos (substituídos pelos novos). */
  substituidos: number;
  /** Motivo de nada ter sido gerado. */
  motivo?: string;
}

/** Maior período aceito (dias), para uma geração não ficar enorme por engano. */
const MAX_DIAS = 731;

const numeros = (valor: unknown) =>
  [...new Set((Array.isArray(valor) ? valor : []).map((v) => Number(v)))].filter((n) => Number.isSafeInteger(n) && n > 0);

/**
 * Estrutura Acadêmica > Turmas x Disciplinas > "Gerar plano de aula".
 * Corpo: { turmasDisciplinas: number[], horarios: number[], dtInicial: "DD/MM/AAAA",
 *          dtFinal: "DD/MM/AAAA", tiposFeriadoComAula: ("E" | "M" | "N")[], perfil?: number }.
 *
 * Para cada Turma x Disciplina: grava um plano de aula (plano_aula) para cada dia de dtInicial a
 * dtFinal que cai no dia da semana de um dos horários escolhidos, menos os dias dos feriados do
 * período letivo da turma — só os feriados dos tipos em tiposFeriadoComAula ("Gerar plano em
 * feriado ...") têm plano. Os planos de aula que a Turma x Disciplina já tinha nesse período são
 * substituídos (excluídos, com cópia em Exclusões); se algum deles tiver registro dependente, nada
 * é gerado e a mensagem lista esses planos. Os de fora do período não mudam. Tudo numa só
 * transação, com auditoria.
 */
export async function POST(request: NextRequest) {
  return rota(request, async (sessao) => {
    await exigirPermissaoDaFuncao(sessao, "estruturaAcademica", "gerar_plano_aula");
    const dados = await corpo(request);
    const turmasDisciplinas = numeros(dados.turmasDisciplinas);
    if (turmasDisciplinas.length === 0) throw new ErroValidacao("Informe ao menos uma turma x disciplina.");
    const nrHorarios = numeros(dados.horarios);
    if (nrHorarios.length === 0) throw new ErroValidacao("Selecione ao menos um horário.");
    const tiposFeriadoComAula = (Array.isArray(dados.tiposFeriadoComAula) ? dados.tiposFeriadoComAula : [])
      .map((t) => String(t))
      .filter((t) => t === "E" || t === "M" || t === "N");

    // Datas não são obrigatórias (só se Campos x Formulários mandar): a vazia vem do período
    // letivo da turma (início; término ou, sem ele, previsão de término).
    const isoInicialInformada = dataParaBanco(dados.dtInicial, "Data inicial");
    const isoFinalInformada = dataParaBanco(dados.dtFinal, "Data final");
    const validarPeriodo = (inicio: Date, fim: Date) => {
      if (fim.getTime() < inicio.getTime()) throw new ErroValidacao("A data final deve ser igual ou posterior à data inicial.");
      if ((fim.getTime() - inicio.getTime()) / 86_400_000 + 1 > MAX_DIAS) throw new ErroValidacao("O período não pode passar de dois anos.");
    };
    const inicioInformado = dataIso(isoInicialInformada);
    const fimInformado = dataIso(isoFinalInformada);
    if (inicioInformado && fimInformado) validarPeriodo(inicioInformado, fimInformado);

    // Horários escolhidos: precisam existir, estar ativos e ter dia da semana.
    const { rows: linhasHorario } = await query<{ nr_sequencia: number; ds_horario: string | null; ie_dia_semana: string | null; ie_status: string | null; hr_inicial: string | null; hr_final: string | null }>(
      `select nr_sequencia, ds_horario, ie_dia_semana, ie_status, hr_inicial::text as hr_inicial, hr_final::text as hr_final
         from curso_horario where nr_sequencia = any($1::bigint[])`,
      [nrHorarios]
    );
    if (linhasHorario.length !== nrHorarios.length) throw new ErroValidacao("Algum horário selecionado não existe mais.");
    const semDia = linhasHorario.filter((h) => !h.ie_dia_semana);
    if (semDia.length > 0) {
      throw new ErroValidacao(`Informe o dia da semana do(s) horário(s): ${semDia.map((h) => `${h.nr_sequencia} ${h.ds_horario ?? ""}`.trim()).join(", ")}.`);
    }
    const inativos = linhasHorario.filter((h) => h.ie_status === "I");
    if (inativos.length > 0) {
      throw new ErroValidacao(`Horário(s) inativo(s): ${inativos.map((h) => `${h.nr_sequencia} ${h.ds_horario ?? ""}`.trim()).join(", ")}.`);
    }
    // Parâmetro "Permitir gerar plano de aula em horário já ocupado na turma" (--- ou Não = não
    // permite): o horário em que outra turma x disciplina da mesma turma já tem plano de aula
    // (o mesmo horário, ou outro no mesmo dia com faixa que se sobrepõe) não pode ser usado.
    const { rows: parametro } = await query<{ ie_regra: string | null }>(
      `select ie_regra from turma_disciplina_param_conflito_horario where nr_sequencia = 1`
    );
    if (parametro[0]?.ie_regra !== "S") {
      const { rows: ocupados } = await query<{ nr_sequencia: number; ie_dia_semana: string | null; hr_inicial: string | null; hr_final: string | null }>(
        `select distinct h.nr_sequencia, h.ie_dia_semana, h.hr_inicial::text as hr_inicial, h.hr_final::text as hr_final
           from turma_disciplina td
           join turma_disciplina outra on outra.nr_seq_turma = td.nr_seq_turma and outra.nr_sequencia <> td.nr_sequencia
           join plano_aula p on p.nr_seq_turma_disciplina = outra.nr_sequencia
           join curso_horario h on h.nr_sequencia = p.nr_seq_horario
          where td.nr_sequencia = any($1::bigint[])`,
        [turmasDisciplinas]
      );
      const emConflito = linhasHorario.filter((h) => ocupados.some((o) => horariosSeSobrepoem({ ...h, nr_sequencia: Number(h.nr_sequencia) }, { ...o, nr_sequencia: Number(o.nr_sequencia) })));
      if (emConflito.length > 0) {
        throw new ErroValidacao(`Horário(s) já ocupado(s) por outra turma x disciplina da turma: ${emConflito.map((h) => `${h.nr_sequencia} ${h.ds_horario ?? ""}`.trim()).join(", ")}.`);
      }
    }

    const horarios: HorarioDaAula[] = linhasHorario.map((h) => ({ nr_sequencia: Number(h.nr_sequencia), ie_dia_semana: String(h.ie_dia_semana) }));

    const feriadosDaGeracao = {
      ie_feriado_municipal: tiposFeriadoComAula.includes("M") ? "S" : "N",
      ie_feriado_estadual: tiposFeriadoComAula.includes("E") ? "S" : "N",
      ie_feriado_nacional: tiposFeriadoComAula.includes("N") ? "S" : "N",
    };

    const resultados: ResultadoTurmaDisciplina[] = [];
    const aExcluir: number[] = [];
    /** Plano existente → aula (turma x disciplina | horário | data), para não gerar de novo o que ficou. */
    const aulaDoExistente = new Map<number, string>();
    const candidatos: { chave: string; registro: Record<string, unknown>; resultado: ResultadoTurmaDisciplina }[] = [];

    for (const nrTd of turmasDisciplinas) {
      const resultado: ResultadoTurmaDisciplina = { nr_seq_turma_disciplina: nrTd, gerados: 0, substituidos: 0 };
      resultados.push(resultado);

      const { rows: tds } = await query<{ nr_seq_periodo_letivo: number | null; dt_inicio: string | null; dt_fim: string | null }>(
        `select t.nr_seq_periodo_letivo, pl.dt_inicio::text as dt_inicio,
                coalesce(pl.dt_termino, pl.dt_previsao_termino)::text as dt_fim
           from turma_disciplina td
           left join turma t on t.nr_sequencia = td.nr_seq_turma
           left join periodo_letivo pl on pl.nr_sequencia = t.nr_seq_periodo_letivo
          where td.nr_sequencia = $1`,
        [nrTd]
      );
      if (tds.length === 0) {
        resultado.motivo = "a turma x disciplina não existe mais";
        continue;
      }
      const isoInicial = isoInicialInformada ?? (tds[0].dt_inicio ? String(tds[0].dt_inicio).slice(0, 10) : null);
      const isoFinal = isoFinalInformada ?? (tds[0].dt_fim ? String(tds[0].dt_fim).slice(0, 10) : null);
      const inicio = dataIso(isoInicial);
      const fim = dataIso(isoFinal);
      if (!isoInicial || !isoFinal || !inicio || !fim) {
        resultado.motivo = "sem data inicial ou final (informe-as ou preencha as datas do período letivo da turma)";
        continue;
      }
      validarPeriodo(inicio, fim);

      const feriados = new Set<string>();
      const nrPeriodo = tds[0].nr_seq_periodo_letivo;
      if (nrPeriodo != null) {
        // Feriados sem aula: os dos tipos não marcados em "Gerar plano em feriado ...".
        const { rows } = await query<{ dt_feriado: string }>(
          `select dt_feriado from periodo_letivo_feriado
            where nr_seq_periodo_letivo = $1 and dt_feriado is not null
              and (ie_tipo_feriado is null or not (ie_tipo_feriado = any($2::text[])))`,
          [nrPeriodo, tiposFeriadoComAula]
        );
        // Dia e mês (DD/MM): vale para todo dia do período com o mesmo dia e mês.
        rows.forEach((r) => feriados.add(String(r.dt_feriado).trim()));
      }

      const { rows: existentes } = await query<{ nr_sequencia: number; nr_seq_horario: number | null; dt_aula: string }>(
        `select nr_sequencia, nr_seq_horario, dt_aula::text as dt_aula
           from plano_aula
          where nr_seq_turma_disciplina = $1 and dt_aula between $2::date and $3::date`,
        [nrTd, isoInicial, isoFinal]
      );
      for (const p of existentes) {
        const nr = Number(p.nr_sequencia);
        aExcluir.push(nr);
        aulaDoExistente.set(nr, `${nrTd}|${p.nr_seq_horario ?? ""}|${String(p.dt_aula).slice(0, 10)}`);
      }

      for (const aula of aulasDoPeriodo(inicio, fim, horarios, feriados)) {
        candidatos.push({
          chave: `${nrTd}|${aula.nr_seq_horario}|${aula.dt_aula}`,
          registro: { nr_seq_turma_disciplina: nrTd, ...aula, ...feriadosDaGeracao },
          resultado,
        });
      }
      if (!candidatos.some((c) => c.resultado === resultado)) {
        resultado.motivo = "nenhum dia do período cai nos dias da semana dos horários selecionados";
      }
    }

    const perfilBruto = Number(dados.perfil);
    const perfil = await perfilEmUso(sessao, Number.isSafeInteger(perfilBruto) && perfilBruto > 0 ? perfilBruto : null);

    await substituirEmLote(
      "plano_aula",
      aExcluir,
      () => candidatos.map((c) => {
        c.resultado.gerados += 1;
        return c.registro;
      }),
      sessao,
      perfil,
      // Plano de aula com registro dependente (ex.: frequência) não é substituído: nada é gerado.
      (nrs) => {
        const lista = nrs.map((nr) => {
          const data = (aulaDoExistente.get(nr) ?? "").split("|")[2] ?? "";
          return data ? `${nr} (${dataParaTela(data)})` : String(nr);
        });
        return `Não é possível gerar: o(s) plano(s) de aula ${lista.join(", ")} deste período tem(têm) registros dependentes. Exclua-os um por um ou gere em um período diferente.`;
      }
    );

    for (const aula of aulaDoExistente.values()) {
      const resultado = resultados.find((r) => aula.startsWith(`${r.nr_seq_turma_disciplina}|`));
      if (resultado) resultado.substituidos += 1;
    }

    const gerados = resultados.reduce((soma, r) => soma + r.gerados, 0);
    return NextResponse.json({ gerados, resultados });
  });
}
