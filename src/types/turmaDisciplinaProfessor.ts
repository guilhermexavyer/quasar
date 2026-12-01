/** Professor de uma Turma x Disciplina (Turmas x Disciplinas > Professores). */
export interface TurmaDisciplinaProfessor {
  id?: string;
  nr_sequencia: number;
  /** Turma x Disciplina (nr_sequencia). */
  nr_seq_turma_disciplina: number;
  /** Professor: colaborador marcado como Professor (nr_sequencia do colaborador). */
  nr_seq_professor?: number;
  /** Tipo: 'A' (Auxiliar) / 'E' (Efetivo) / 'S' (Substituto). */
  ie_tipo?: string;
  /** DD/MM/AAAA. */
  dt_inicial?: string;
  dt_final?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
