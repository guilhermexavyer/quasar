/** Horário de um curso (Estrutura Acadêmica > Cursos > duplo clique > Horários; tabela curso_horario). */
export interface Horario {
  id?: string;
  nr_sequencia: number;
  /** Curso dono do horário. */
  nr_seq_curso?: number;
  ds_horario: string;
  /** Dia da semana: DOM, SEG, TER, QUA, QUI, SEX ou SAB. */
  ie_dia_semana?: string | null;
  /** Turno: M = Matutino, V = Vespertino, N = Noturno, I = Integral (vazio = ---). */
  ie_turno?: string | null;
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
