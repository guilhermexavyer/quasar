/** Horário de Aula (Estrutura Acadêmica > Horários de Aula). */
export interface HorarioAula {
  id?: string;
  nr_sequencia: number;
  nr_seq_turma_disciplina?: number;
  /** DOM, SEG, TER, QUA, QUI, SEX ou SAB. */
  ie_dia_semana?: string;
  nr_seq_horario?: number;
  /** A = Ativo, I = Inativo (inativo fica de fora da geração do plano de aula). */
  ie_status?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
