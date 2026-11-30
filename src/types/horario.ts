/** Horário (Estrutura Acadêmica > Horários). */
export interface Horario {
  id?: string;
  nr_sequencia: number;
  ds_horario: string;
  /** Horário inicial ('HH:MM'). */
  hr_inicial?: string;
  /** Horário final ('HH:MM'). */
  hr_final?: string;
  /** A = Ativo, I = Inativo. */
  ie_status?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
