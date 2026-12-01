/** Plano de Aula (Estrutura Acadêmica > Plano de Aula), gerado em Turmas x Disciplinas. */
export interface PlanoAula {
  id?: string;
  nr_sequencia: number;
  nr_seq_turma_disciplina?: number;
  nr_seq_horario?: number;
  /** DOM, SEG, TER, QUA, QUI, SEX ou SAB (o do horário, ao gerar). */
  ie_dia_semana?: string;
  /** Data da aula (DD/MM/AAAA). */
  dt_aula?: string;
  /** Gerar plano em feriado (municipal, estadual, nacional): 'S' = gerado também nesses feriados; 'N' = sem aula neles. */
  ie_feriado_municipal?: string;
  ie_feriado_estadual?: string;
  ie_feriado_nacional?: string;
  /*
   * Horário inicial e final do horário vinculado (nr_seq_horario): preenchidos só na tela,
   * para exibição. Não são colunas de plano_aula.
   */
  hr_inicial?: string;
  hr_final?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
