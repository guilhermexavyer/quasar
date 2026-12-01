"use client";

import CampoLookupReferencia from "@/components/ui/CampoLookupReferencia";
import type { CadastroGeralCamposAux } from "@/components/cadastrosGerais/CadastroGeralFormView";
import { rotuloDiaSemana } from "@/lib/diaSemanaUtils";
import type { PlanoAula } from "@/types/planoAula";

interface Props {
  aux: CadastroGeralCamposAux;
  /** Plano de aula, com o Horário inicial e o Horário final do horário vinculado. */
  plano: Partial<PlanoAula>;
  /** Descrições das referências (Turma x Disciplina e Horário). */
  descricaoTurmaDisciplina: string;
  descricaoHorario: string;
}

/**
 * Campos de Estrutura Acadêmica > Plano de Aula ("Ver"), sempre desabilitados: o plano de
 * aula é gerado em Turmas x Disciplinas e não é alterado aqui.
 * Linha 1: Sequência (1) e, do mesmo tamanho, Turma x Disciplina e Horário (11, metade cada).
 * Linha 2: Horário inicial, Horário final, Data da aula e Dia da semana, do mesmo tamanho e
 * ocupando a linha toda (3 cada).
 */
export default function PlanoAulaCamposForm({ aux, plano, descricaoTurmaDisciplina, descricaoHorario }: Props) {
  const { renderFieldLabel, inputClass } = aux;
  const nada = () => {};
  const classe = (campo: string) => `${inputClass(campo)} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`;

  return (
    <>
      <div className="sm:col-span-11 grid gap-[15px] sm:grid-cols-2">
        <CampoLookupReferencia
          rotulo={renderFieldLabel('nr_seq_turma_disciplina', 'Turma x Disciplina')}
          ariaLocalizar="Localizar turma x disciplina"
          inputClass={inputClass('nr_seq_turma_disciplina')}
          valor={plano.nr_seq_turma_disciplina != null ? String(plano.nr_seq_turma_disciplina) : ''}
          descricao={descricaoTurmaDisciplina}
          desabilitado
          onChange={nada}
          onLocalizar={nada}
        />
        <CampoLookupReferencia
          rotulo={renderFieldLabel('nr_seq_horario', 'Horário')}
          ariaLocalizar="Localizar horário"
          inputClass={inputClass('nr_seq_horario')}
          valor={plano.nr_seq_horario != null ? String(plano.nr_seq_horario) : ''}
          descricao={descricaoHorario}
          desabilitado
          onChange={nada}
          onLocalizar={nada}
        />
      </div>
      {([
        ['hr_inicial', 'Horário inicial', plano.hr_inicial ?? ''],
        ['hr_final', 'Horário final', plano.hr_final ?? ''],
        ['dt_aula', 'Data da aula', plano.dt_aula ?? ''],
        ['ie_dia_semana', 'Dia da semana', rotuloDiaSemana(plano.ie_dia_semana)],
      ] as const).map(([campo, rotulo, valor], i) => (
        <div key={campo} className={`sm:col-span-3 group ${i === 0 ? 'sm:col-start-1' : ''}`}>
          {renderFieldLabel(campo, rotulo)}
          <input disabled readOnly className={classe(campo)} value={valor} />
        </div>
      ))}
    </>
  );
}
