"use client";

import type { CadastroGeralCamposAux } from "@/components/cadastrosGerais/CadastroGeralFormView";
import { mascararHorario } from "@/lib/horarioUtils";

/** Campos próprios do horário no formulário (texto; vazio = sem valor). */
export interface HorarioCamposValores {
  hr_inicial: string;
  hr_final: string;
  /** A = Ativo, I = Inativo. */
  ie_status: string;
}

export const HORARIO_CAMPOS_VAZIOS: HorarioCamposValores = { hr_inicial: '', hr_final: '', ie_status: 'A' };

interface Props {
  aux: CadastroGeralCamposAux;
  valores: HorarioCamposValores;
  onChange?: (campo: keyof HorarioCamposValores, valor: string) => void;
  /** Só exibição (ex.: registro em Logs > Exclusões). */
  somenteLeitura?: boolean;
}

/**
 * Campos de Estrutura Acadêmica > Horários depois da Descrição:
 * Horário inicial e Horário final (na linha da Descrição) e, na linha de baixo,
 * Status (radio, como nos Cadastros Gerais).
 */
export default function HorarioCamposForm({ aux, valores, onChange, somenteLeitura = false }: Props) {
  const { renderFieldLabel, inputClass, statusDe } = aux;
  const desabilitado = (campo: string) => somenteLeitura || statusDe(campo) === 'D';
  const classe = (campo: string) => `${inputClass(campo)} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`;

  return (
    <>
      {([
        ['hr_inicial', 'Horário inicial'],
        ['hr_final', 'Horário final'],
      ] as const).map(([campo, rotulo]) => (
        // Na mesma linha da Sequência (1) e da Descrição (7): 1 + 7 + 2 + 2 = 12.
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
