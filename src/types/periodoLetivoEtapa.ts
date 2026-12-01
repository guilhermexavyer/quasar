/** Etapa de um período letivo (Estrutura Acadêmica > Período letivo > Etapas). */
export interface PeriodoLetivoEtapa {
  id?: string;
  nr_sequencia: number;
  /** Período letivo ao qual a etapa pertence (nr_sequencia do período). */
  nr_seq_periodo_letivo: number;
  ds_etapa?: string;
  /** Dia e mês (DD/MM); o ano é o do período letivo. */
  dt_inicial?: string;
  dt_final?: string;
  /** Etapa de frequência: 'S' / 'N'. */
  ie_frequencia?: string;
  /** Etapa de notas: 'S' / 'N'. */
  ie_notas?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
