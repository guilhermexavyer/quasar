"use client";

import type { CadastroGeralCamposAux } from "@/components/cadastrosGerais/CadastroGeralFormView";
import Select from "@/components/ui/Select";
import { DIAS_SEMANA_OPCOES } from "@/lib/diaSemanaUtils";
import { mascararHorario, TURNOS_OPCOES } from "@/lib/horarioUtils";

/** Campos próprios do horário no formulário (texto; vazio = sem valor). */
export interface HorarioCamposValores {
  /** DOM, SEG, TER, QUA, QUI, SEX ou SAB. */
  ie_dia_semana: string;
  /** M, V, N ou I (vazio = ---). */
  ie_turno: string;
  hr_inicial: string;
  hr_final: string;
  /** A = Ativo, I = Inativo. */
  ie_status: string;
}

export const HORARIO_CAMPOS_VAZIOS: HorarioCamposValores = { ie_dia_semana: '', ie_turno: '', hr_inicial: '', hr_final: '', ie_status: 'A' };

interface Props {
  aux: CadastroGeralCamposAux;
  valores: HorarioCamposValores;
  onChange?: (campo: keyof HorarioCamposValores, valor: string) => void;
  /** Campos com erro de validação (borda vermelha no Dia da semana). */
  campoErros?: string[];
  /** Só exibição (ex.: registro em Logs > Exclusões). */
  somenteLeitura?: boolean;
}

/**
 * Campos de Estrutura Acadêmica > Horários depois da Descrição:
 * Dia da semana, Turno, Horário inicial e Horário final (na linha da Descrição) e, na linha de baixo,
 * Status (radio, como nos Cadastros Gerais).
 */
export default function HorarioCamposForm({ aux, valores, onChange, campoErros = [], somenteLeitura = false }: Props) {
  const { renderFieldLabel, inputClass, statusDe } = aux;
  const desabilitado = (campo: string) => somenteLeitura || statusDe(campo) === 'D';
  const classe = (campo: string) => `${inputClass(campo)} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`;

  return (
    <>
      {/* Na mesma linha da Sequência (1) e da Descrição (3): 1 + 3 + 2 + 2 + 2 + 2 = 12. */}
      <div className="sm:col-span-2 group">
        {renderFieldLabel('ie_dia_semana', 'Dia da semana')}
        <Select
          value={valores.ie_dia_semana}
          onChange={(v) => onChange?.('ie_dia_semana', v)}
          options={DIAS_SEMANA_OPCOES.map((o) => ({ value: o.value, label: o.label }))}
          disabled={desabilitado('ie_dia_semana')}
          error={campoErros.includes('ie_dia_semana')}
          showPlaceholder
        />
      </div>
      <div className="sm:col-span-2 group">
        {renderFieldLabel('ie_turno', 'Turno')}
        <Select
          value={valores.ie_turno}
          onChange={(v) => onChange?.('ie_turno', v)}
          options={TURNOS_OPCOES.map((o) => ({ value: o.value, label: o.label }))}
          disabled={desabilitado('ie_turno')}
          error={campoErros.includes('ie_turno')}
          showPlaceholder
        />
      </div>
      {([
        ['hr_inicial', 'Horário inicial'],
        ['hr_final', 'Horário final'],
      ] as const).map(([campo, rotulo]) => (
        <div key={campo} className="sm:col-span-2 group">
          {renderFieldLabel(campo, rotulo)}
          <input
            inputMode="numeric"
            placeholder="HH:MM"
            maxLength={5}
            disabled={desabilitado(campo)}
            readOnly={somenteLeitura}
            className={classe(campo)}
            value={valores[campo]}
            onChange={(e) => onChange?.(campo, mascararHorario(e.target.value))}
          />
        </div>
      ))}

      <div className="sm:col-span-12 sm:col-start-1 group">
        {renderFieldLabel('ie_status', 'Status')}
        <div className="flex items-center gap-4 mb-3">
          {([['A', 'Ativo'], ['I', 'Inativo']] as const).map(([valor, rotulo]) => (
            <label key={valor} className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="radio"
                name="horario_ie_status"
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
