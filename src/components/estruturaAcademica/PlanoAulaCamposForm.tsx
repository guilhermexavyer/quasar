"use client";

import CampoLookupReferencia from "@/components/ui/CampoLookupReferencia";
import type { CadastroGeralCamposAux } from "@/components/cadastrosGerais/CadastroGeralFormView";
import { rotuloDiaSemana } from "@/lib/horarioAulaUtils";
import type { PlanoAula } from "@/types/planoAula";

interface Props {
  aux: CadastroGeralCamposAux;
  plano: Partial<PlanoAula>;
  /** Descrições das referências (Turma x Disciplina e Horário). */
  descricaoTurmaDisciplina: string;
  descricaoHorario: string;
}

/**
 * Campos de Estrutura Acadêmica > Plano de Aula ("Ver"), sempre desabilitados: o plano de
 * aula é gerado em Turmas x Disciplinas e não é alterado aqui.
 * Linha 1: Sequência (1), Turma x Disciplina (6) e Horário (5).
 * Linha 2: Data da aula (2) e Dia da semana (2).
 */
export default function PlanoAulaCamposForm({ aux, plano, descricaoTurmaDisciplina, descricaoHorario }: Props) {
  const { renderFieldLabel, inputClass } = aux;
  const nada = () => {};
  const classe = (campo: string) => `${inputClass(campo)} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`;

  return (
    <>
      <CampoLookupReferencia
        className="sm:col-span-6"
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
        className="sm:col-span-5"
        rotulo={renderFieldLabel('nr_seq_horario', 'Horário')}
        ariaLocalizar="Localizar horário"
        inputClass={inputClass('nr_seq_horario')}
        valor={plano.nr_seq_horario != null ? String(plano.nr_seq_horario) : ''}
        descricao={descricaoHorario}
        desabilitado
        onChange={nada}
        onLocalizar={nada}
      />
      <div className="sm:col-span-2 sm:col-start-1 group">
        {renderFieldLabel('dt_aula', 'Data da aula')}
        <input disabled readOnly className={classe('dt_aula')} value={plano.dt_aula ?? ''} />
      </div>
      <div className="sm:col-span-2 group">
        {renderFieldLabel('ie_dia_semana', 'Dia da semana')}
        <input disabled readOnly className={classe('ie_dia_semana')} value={rotuloDiaSemana(plano.ie_dia_semana)} />
      </div>
    </>
  );
}
