/** O que um colaborador coordenador lidera (Colaboradores > duplo clique > Coordenador): um curso ou uma equipe. */
export interface ColaboradorCoordenador {
  id?: string;
  nr_sequencia: number;
  nr_seq_colaborador: number;
  /** Curso liderado (vazio quando o registro é de uma equipe). */
  nr_seq_curso?: number | null;
  /** Equipe liderada (vazio quando o registro é de um curso). */
  nr_seq_equipe?: number | null;
  dt_criacao?: string;
  dt_alteracao?: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
