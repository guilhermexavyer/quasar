/** Documento de um aluno ou colaborador (Pessoas e Relacionamentos > Alunos/Colaboradores > Documentos). */
export interface Documento {
  id?: string;
  nr_sequencia: number;
  /** Aluno dono do documento (aluno_documento). */
  nr_seq_aluno?: number;
  /** Colaborador dono do documento (colaborador_documento). */
  nr_seq_colaborador?: number;
  ds_documento?: string;
  /** Caminho do arquivo no bucket "documentos" do Storage. */
  ie_arquivo?: string;
  dt_criacao?: string;
  dt_alteracao?: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
