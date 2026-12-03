"use client";

import { useRef } from "react";
import CampoLookupReferencia from "@/components/ui/CampoLookupReferencia";
import Select from "@/components/ui/Select";
import type { CadastroGeralCamposAux } from "@/components/cadastrosGerais/CadastroGeralFormView";
import {
  acceptDoArquivoCopia,
  extensaoDoArquivo,
  nomeDoArquivoCopia,
} from "@/lib/copiaArquivoUtils";
import { STATUS_COPIA_OPTIONS, STATUS_SOLICITACAO_COPIA_OPTIONS, formatarDataHoraCopia } from "@/lib/copiaUtils";

/**
 * Campos próprios de Cópias e de Solicitações no formulário (texto; vazio = sem valor). Os dois
 * formulários usam o mesmo estado: cada um lê só os seus campos. A Observação fica no formulário
 * padrão (mesmo estilo das demais observações do sistema).
 */
export interface CopiaCamposForm {
  /** Descrição: da cópia / da solicitação. */
  ds_copia: string;
  ds_solicitacao: string;
  /** Cópia: solicitação de origem (vazio = adicionada direto em Cópias). */
  nr_seq_solicitacao: string;
  ie_status: string;
  /** Datas e horas (ISO), preenchidas pelo sistema. */
  dt_solicitacao: string;
  dt_cancelamento: string;
  dt_negado: string;
  dt_recebimento: string;
  dt_andamento: string;
  dt_impressao: string;
  dt_entrega: string;
  nr_seq_solicitante: string;
  nr_seq_encarregado: string;
  nr_seq_turma_disciplina: string;
  qt_copias: string;
  qt_folhas: string;
  ie_frente_verso: string;
  ie_grampear: string;
  ie_guilhotinar: string;
  nr_seq_formato_papel: string;
  nr_seq_tipo_papel: string;
  /** Caminho do arquivo já salvo (ie_arquivo). */
  ie_arquivo: string;
}

export const COPIA_CAMPOS_VAZIOS: CopiaCamposForm = {
  ds_copia: '',
  ds_solicitacao: '',
  nr_seq_solicitacao: '',
  ie_status: '',
  dt_solicitacao: '',
  dt_cancelamento: '',
  dt_negado: '',
  dt_recebimento: '',
  dt_andamento: '',
  dt_impressao: '',
  dt_entrega: '',
  nr_seq_solicitante: '',
  nr_seq_encarregado: '',
  nr_seq_turma_disciplina: '',
  qt_copias: '',
  qt_folhas: '',
  ie_frente_verso: 'N',
  ie_grampear: 'N',
  ie_guilhotinar: 'N',
  nr_seq_formato_papel: '',
  nr_seq_tipo_papel: '',
  ie_arquivo: '',
};

/** Valores do formulário a partir de um registro (cópia ou solicitação). */
export function camposDoRegistroCopia(r: Record<string, unknown>): CopiaCamposForm {
  const v = Object.fromEntries(
    Object.keys(COPIA_CAMPOS_VAZIOS).map((k) => [k, r[k] != null ? String(r[k]) : ''])
  ) as unknown as CopiaCamposForm;
  return {
    ...v,
    ie_frente_verso: v.ie_frente_verso === 'S' ? 'S' : 'N',
    ie_grampear: v.ie_grampear === 'S' ? 'S' : 'N',
    ie_guilhotinar: v.ie_guilhotinar === 'S' ? 'S' : 'N',
  };
}

interface CopiaCamposFormViewProps {
  /** Formulário de Cópias ou de Solicitações. */
  tipo: 'copia' | 'solicitacao';
  aux: CadastroGeralCamposAux;
  valores: CopiaCamposForm;
  onChange?: (campo: keyof CopiaCamposForm, valor: string) => void;
  /** Descrições das referências. */
  descricaoSolicitante: string;
  descricaoEncarregado: string;
  descricaoTurmaDisciplina: string;
  /** Cópia: "Descrição" da solicitação de origem. */
  descricaoSolicitacao?: string;
  opcoesFormatoPapel: { value: string; label: string }[];
  opcoesTipoPapel: { value: string; label: string }[];
  onLocalizarSolicitante?: () => void;
  onLocalizarTurmaDisciplina?: () => void;
  /** Arquivo escolhido e ainda não enviado (vai no Salvar). */
  arquivoNovo?: File | null;
  onArquivoNovoChange?: (arquivo: File | null) => void;
  /** Extensões permitidas pelo parâmetro de Controle de Cópias. */
  extensoesPermitidas: string[];
  onArquivoInvalido?: (mensagem: string) => void;
  /**
   * Tudo desabilitado (registro excluído; cópia gerada por uma solicitação; solicitação fora do
   * status Solicitado).
   */
  somenteLeitura?: boolean;
  /** O arquivo não pode ser trocado (ex.: cópia fora de Aguardando sem o parâmetro). */
  arquivoBloqueado?: boolean;
}

/** Botão cinza do sistema (mesmo de "Selecionar arquivo" em Administração do Sistema > Imagens). */
const CLASSE_BOTAO = 'inline-flex items-center justify-center rounded-[3px] bg-[#ddd] px-[5px] py-[5px] text-sm text-black cursor-pointer whitespace-nowrap';
const ESTILO_BOTAO = { borderTop: '1px solid transparent', borderLeft: '1px solid transparent', borderRight: '1px solid transparent', borderBottom: '1px solid #000' };
const CLASSE_DESABILITADO = 'w-full rounded-[3px] border border-slate-300 bg-slate-100 px-2 py-1.5 text-sm text-slate-500 transition focus:outline-none disabled:cursor-default';

/**
 * Campos de Controle de Cópias > Cópias / Solicitações dentro do formulário padrão de cadastro.
 * Status, datas, Solicitante (na solicitação), Encarregado e Solicitação (na cópia) são do
 * sistema: sempre desabilitados.
 */
export default function CopiaCamposFormView({
  tipo,
  aux,
  valores,
  onChange = () => {},
  descricaoSolicitante,
  descricaoEncarregado,
  descricaoTurmaDisciplina,
  descricaoSolicitacao = '',
  opcoesFormatoPapel,
  opcoesTipoPapel,
  onLocalizarSolicitante = () => {},
  onLocalizarTurmaDisciplina = () => {},
  arquivoNovo = null,
  onArquivoNovoChange = () => {},
  extensoesPermitidas,
  onArquivoInvalido = () => {},
  somenteLeitura = false,
  arquivoBloqueado = false,
}: CopiaCamposFormViewProps) {
  const { renderFieldLabel, inputClass, statusDe } = aux;
  const inputArquivoRef = useRef<HTMLInputElement | null>(null);
  const solicitacao = tipo === 'solicitacao';
  const desabilitado = (campo: string) => somenteLeitura || statusDe(campo) === 'D';
  const campoDescricao = solicitacao ? 'ds_solicitacao' : 'ds_copia';

  const numero = (campo: 'qt_copias' | 'qt_folhas', rotulo: string, colunas: string) => (
    <div className={`${colunas} group`}>
      {renderFieldLabel(campo, rotulo)}
      <input
        inputMode="numeric"
        maxLength={7}
        disabled={desabilitado(campo)}
        className={`${inputClass(campo)} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`}
        value={valores[campo]}
        onChange={(e) => onChange(campo, e.target.value.replace(/[^0-9]/g, '').slice(0, 7))}
      />
    </div>
  );

  // Mesmo checkbox de Estrutura Acadêmica > Colaboradores: marcado = 'S', desmarcado = 'N'.
  // O rótulo do formulário padrão é inline: flex-col deixa o rótulo em cima e o checkbox embaixo.
  const simNao = (campo: 'ie_frente_verso' | 'ie_grampear' | 'ie_guilhotinar', rotulo: string) => (
    <div className="group flex flex-col items-start">
      {renderFieldLabel(campo, rotulo)}
      <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          className="cg-checkbox"
          disabled={desabilitado(campo)}
          checked={valores[campo] === 'S'}
          onChange={() => onChange(campo, valores[campo] === 'S' ? 'N' : 'S')}
        />
        <span>Sim</span>
      </label>
    </div>
  );

  const dropdown = (campo: 'nr_seq_formato_papel' | 'nr_seq_tipo_papel', rotulo: string, opcoes: { value: string; label: string }[], colunas: string) => (
    <div className={`${colunas} group`}>
      {renderFieldLabel(campo, rotulo)}
      <Select
        value={valores[campo]}
        onChange={(v) => onChange(campo, v)}
        options={opcoes}
        disabled={desabilitado(campo)}
        error={inputClass(campo).includes('red')}
      />
    </div>
  );

  // Datas e horas do sistema (DD/MM/AAAA HH:MM), sempre desabilitadas.
  const dataHora = (campo: keyof CopiaCamposForm, rotulo: string, colunas: string) => (
    <div className={`${colunas} group`}>
      {renderFieldLabel(campo, rotulo)}
      <input disabled className={CLASSE_DESABILITADO} value={formatarDataHoraCopia(valores[campo])} />
    </div>
  );

  // Colaborador preenchido pelo sistema (Solicitante da solicitação, Encarregado): lookup desabilitado.
  const colaboradorDoSistema = (campo: 'nr_seq_solicitante' | 'nr_seq_encarregado', rotulo: string, descricao: string) => (
    <CampoLookupReferencia
      className="sm:col-span-6"
      rotulo={renderFieldLabel(campo, rotulo)}
      ariaLocalizar={`Localizar ${rotulo.toLowerCase()}`}
      inputClass={inputClass(campo)}
      valor={valores[campo]}
      descricao={descricao}
      desabilitado
      onChange={() => {}}
      onLocalizar={() => {}}
    />
  );

  const nomeArquivo = arquivoNovo ? arquivoNovo.name : nomeDoArquivoCopia(valores.ie_arquivo);
  const accept = acceptDoArquivoCopia(extensoesPermitidas);
  const semTipos = extensoesPermitidas.length === 0;
  const selecionarDesabilitado = desabilitado('ie_arquivo') || arquivoBloqueado || semTipos;

  function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    const ext = extensaoDoArquivo(arquivo.name);
    if (!extensoesPermitidas.includes(ext)) {
      onArquivoInvalido(
        semTipos
          ? "Nenhum tipo de arquivo está liberado em Controle de Cópias > Parâmetros."
          : `Tipo de arquivo não permitido. Aceitos: ${extensoesPermitidas.map((e) => `.${e}`).join(', ')}`
      );
      return;
    }
    onArquivoNovoChange(arquivo);
  }

  return (
    <>
      {/* Linha 1: Sequência (do formulário padrão), Status e Descrição. */}
      <div className="sm:col-span-3 group">
        {renderFieldLabel('ie_status', 'Status')}
        <Select
          value={valores.ie_status}
          onChange={() => {}}
          options={solicitacao ? STATUS_SOLICITACAO_COPIA_OPTIONS : STATUS_COPIA_OPTIONS}
          showPlaceholder={false}
          disabled
        />
      </div>
      <div className="sm:col-span-8 group">
        {renderFieldLabel(campoDescricao, 'Descrição')}
        <input
          type="text"
          disabled={desabilitado(campoDescricao)}
          className={`${inputClass(campoDescricao)} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`}
          value={valores[campoDescricao]}
          onChange={(e) => onChange(campoDescricao, e.target.value)}
        />
      </div>

      {solicitacao ? (
        <>
          {/* Linha 2: datas e horas do sistema, dividindo a linha inteira em partes iguais. */}
          <div className="sm:col-span-12 grid gap-[15px] sm:grid-cols-6">
            {dataHora('dt_solicitacao', 'Solicitação', '')}
            {dataHora('dt_cancelamento', 'Cancelamento', '')}
            {dataHora('dt_negado', 'Negado', '')}
            {dataHora('dt_andamento', 'Em andamento', '')}
            {dataHora('dt_impressao', 'Impressão', '')}
            {dataHora('dt_recebimento', 'Recebimento', '')}
          </div>
          {colaboradorDoSistema('nr_seq_solicitante', 'Solicitante', descricaoSolicitante)}
        </>
      ) : (
        <>
          {/* Linha 2: solicitação de origem (Sequência e Descrição). */}
          <CampoLookupReferencia
            className="sm:col-span-12"
            rotulo={renderFieldLabel('nr_seq_solicitacao', 'Solicitação')}
            ariaLocalizar="Localizar solicitação"
            inputClass={inputClass('nr_seq_solicitacao')}
            valor={valores.nr_seq_solicitacao}
            descricao={descricaoSolicitacao}
            desabilitado
            onChange={() => {}}
            onLocalizar={() => {}}
          />
          {/* Linha 3: datas e horas do sistema, dividindo a linha inteira em partes iguais. */}
          <div className="sm:col-span-12 grid gap-[15px] sm:grid-cols-5">
            {dataHora('dt_recebimento', 'Recebimento', '')}
            {dataHora('dt_andamento', 'Em andamento', '')}
            {dataHora('dt_impressao', 'Impressão', '')}
            {dataHora('dt_entrega', 'Entrega', '')}
            {dataHora('dt_cancelamento', 'Cancelamento', '')}
          </div>
          <CampoLookupReferencia
            className="sm:col-span-6"
            rotulo={renderFieldLabel('nr_seq_solicitante', 'Solicitante')}
            ariaLocalizar="Localizar solicitante"
            inputClass={inputClass('nr_seq_solicitante')}
            valor={valores.nr_seq_solicitante}
            descricao={descricaoSolicitante}
            desabilitado={desabilitado('nr_seq_solicitante')}
            onChange={(v) => onChange('nr_seq_solicitante', v)}
            onLocalizar={onLocalizarSolicitante}
          />
        </>
      )}
      {colaboradorDoSistema('nr_seq_encarregado', 'Encarregado', descricaoEncarregado)}

      <CampoLookupReferencia
        className="sm:col-span-6"
        rotulo={renderFieldLabel('nr_seq_turma_disciplina', 'Turma x Disciplina')}
        ariaLocalizar="Localizar turma x disciplina"
        inputClass={inputClass('nr_seq_turma_disciplina')}
        valor={valores.nr_seq_turma_disciplina}
        descricao={descricaoTurmaDisciplina}
        desabilitado={desabilitado('nr_seq_turma_disciplina')}
        onChange={(v) => onChange('nr_seq_turma_disciplina', v)}
        onLocalizar={onLocalizarTurmaDisciplina}
      />
      {/* Mesma linha da Turma x Disciplina (que mantém metade da largura): papel, Cópias e Folhas. */}
      {dropdown('nr_seq_formato_papel', 'Formato do papel', opcoesFormatoPapel, 'sm:col-span-2')}
      {dropdown('nr_seq_tipo_papel', 'Tipo de papel', opcoesTipoPapel, 'sm:col-span-2')}
      {numero('qt_copias', 'Cópias', 'sm:col-span-1')}
      {numero('qt_folhas', 'Folhas', 'sm:col-span-1')}

      {/* Arquivo: mesmo visual de Administração do Sistema > Imagens. */}
      <div className="sm:col-span-12 group">
        {renderFieldLabel('ie_arquivo', 'Arquivo')}
        <input
          ref={inputArquivoRef}
          type="file"
          accept={accept || undefined}
          className="hidden"
          tabIndex={-1}
          onChange={(e) => {
            escolherArquivo(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <div className="flex items-center gap-1">
          {!somenteLeitura && (
            <button
              type="button"
              onClick={() => inputArquivoRef.current?.click()}
              disabled={selecionarDesabilitado}
              className={`${CLASSE_BOTAO} ${selecionarDesabilitado ? 'opacity-40' : 'hover:bg-slate-300'}`}
              style={ESTILO_BOTAO}
              aria-label="Selecionar arquivo"
            >
              Selecionar arquivo
            </button>
          )}
          <input
            type="text"
            value={nomeArquivo}
            disabled
            className={`${inputClass('ie_arquivo')} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500 flex-1 min-w-0`}
          />
        </div>
      </div>

      <div className="sm:col-span-12">
        <div className="flex gap-8">
          {simNao('ie_frente_verso', 'Frente e verso')}
          {simNao('ie_grampear', 'Grampear')}
          {simNao('ie_guilhotinar', 'Guilhotinar')}
        </div>
      </div>
    </>
  );
}
