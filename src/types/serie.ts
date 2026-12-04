/** Série (Estrutura Acadêmica > Série): ano/etapa de um curso, como 1º ano do Ensino Médio. */
export interface Serie {
  id?: string;
  nr_sequencia: number;
  ds_serie: string;
  /** Curso da série (lookup). */
  nr_seq_curso?: number | null;
  /** Status: 'A' (Ativo) / 'I' (Inativo). */
  ie_status?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
