"use client";

import CampoLookupReferencia from "@/components/ui/CampoLookupReferencia";
import Select from "@/components/ui/Select";
import type { CadastroGeralCamposAux } from "@/components/cadastrosGerais/CadastroGeralFormView";
import { DIAS_SEMANA_OPCOES } from "@/lib/horarioAulaUtils";

/** Campos próprios do horário de aula no formulário (texto; vazio = sem valor). */
export interface HorarioAulaCamposValores {
  nr_seq_turma_disciplina: string;
  ie_dia_semana: string;
  nr_seq_horario: string;
  /** A = Ativo, I = Inativo. */
  ie_status: string;
}

export const HORARIO_AULA_CAMPOS_VAZIOS: HorarioAulaCamposValores = { nr_seq_turma_disciplina: '', ie_dia_semana: '', nr_seq_horario: '', ie_status: 'A' };

interface Props {
  aux: CadastroGeralCamposAux;
  valores: HorarioAulaCamposValores;
  /** Descrições das referências (Turma x Disciplina e Horário). */
  descricaoTurmaDisciplina: string;
  descricaoHorario: string;
  onChange?: (campo: keyof HorarioAulaCamposValores, valor: string) => void;
  onLocalizarTurmaDisciplina?: () => void;
  onLocalizarHorario?: () => void;
  /** Campos com erro no último salvar (borda vermelha do dropdown). */
  campoErros?: string[];
  /** Só exibição (ex.: registro em Logs > Exclusões). */
  somenteLeitura?: boolean;
}

/**
 * Campos de Estrutura Acadêmica > Horários de Aula, na linha da Sequência (1):
 * Turma x Disciplina (5), Horário (4) e Dia da semana (2); na linha de baixo, o Status
 * (radio, como nos Cadastros Gerais).
 */
export default function HorarioAulaCamposForm({
  aux,
  valores,
  descricaoTurmaDisciplina,
  descricaoHorario,
  onChange,
  onLocalizarTurmaDisciplina,
  onLocalizarHorario,
  campoErros = [],
  somenteLeitura = false,
}: Props) {
  const { renderFieldLabel, inputClass, statusDe } = aux;
  const desabilitado = (campo: string) => somenteLeitura || statusDe(campo) === 'D';
  const nada = () => {};

  return (
    <>
      <CampoLookupReferencia
        className="sm:col-span-5"
        rotulo={renderFieldLabel('nr_seq_turma_disciplina', 'Turma x Disciplina')}
        ariaLocalizar="Localizar turma x disciplina"
        inputClass={inputClass('nr_seq_turma_disciplina')}
        valor={valores.nr_seq_turma_disciplina}
        descricao={descricaoTurmaDisciplina}
        desabilitado={desabilitado('nr_seq_turma_disciplina')}
        onChange={(v) => onChange?.('nr_seq_turma_disciplina', v)}
        onLocalizar={onLocalizarTurmaDisciplina ?? nada}
      />
      <CampoLookupReferencia
        className="sm:col-span-4"
        rotulo={renderFieldLabel('nr_seq_horario', 'Horário')}
        ariaLocalizar="Localizar horário"
        inputClass={inputClass('nr_seq_horario')}
        valor={valores.nr_seq_horario}
        descricao={descricaoHorario}
        desabilitado={desabilitado('nr_seq_horario')}
        onChange={(v) => onChange?.('nr_seq_horario', v)}
        onLocalizar={onLocalizarHorario ?? nada}
      />
      <div className="sm:col-span-2 group">
        {renderFieldLabel('ie_dia_semana', 'Dia da semana')}
        <Select
          value={valores.ie_dia_semana}
          onChange={(v) => onChange?.('ie_dia_semana', v)}
          options={DIAS_SEMANA_OPCOES.map((o) => ({ value: o.value, label: o.label }))}
          disabled={desabilitado('ie_dia_semana')}
          error={campoErros.includes('ie_dia_semana')}
        />
      </div>
      <div className="sm:col-span-12 sm:col-start-1 group">
        {renderFieldLabel('ie_status', 'Status')}
        <div className="flex items-center gap-4 mb-3">
          {([['A', 'Ativo'], ['I', 'Inativo']] as const).map(([valor, rotulo]) => (
            <label key={valor} className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="radio"
                name="horario_aula_ie_status"
                value={valor}
                disabled={desabilitado('ie_status')}
                checked={valor === 'A' ? valores.ie_status !== 'I' : valores.ie_status === 'I'}
                onChange={() => onChange?.('ie_status', valor)}
              />
              <span>{rotulo}</span>
            </label>
          ))}
        </div>
      </div>
    </>
  );
}
