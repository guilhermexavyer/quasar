/** Solicitação de cópia (Controle de Cópias > Solicitações): o pedido que, assumido, vira uma Cópia. */
export interface SolicitacaoCopia {
  id?: string;
  nr_sequencia: number;
  /**
   * Status: Solicitado (S), Cancelado (C), Negado (N), Aguardando (A), Em andamento (EA),
   * Impresso (I), Confirmar recebimento (CR), Recebido (R). Muda só pelo menu de contexto.
   */
  ie_status?: string;
  /** Descrição (atividade) da cópia. */
  ds_solicitacao?: string;
  /** Datas e horas (ISO), preenchidas pelo sistema. */
  dt_solicitacao?: string;
  dt_cancelamento?: string;
  dt_negado?: string;
  dt_andamento?: string;
  dt_impressao?: string;
  dt_recebimento?: string;
  /** Colaborador da pessoa física do usuário que solicitou (preenchido pelo sistema). */
  nr_seq_solicitante?: number;
  nr_seq_turma_disciplina?: number;
  /** Colaborador da pessoa física do usuário que assumiu (preenchido pelo sistema). */
  nr_seq_encarregado?: number;
  /** Caminho do arquivo no bucket "copias". */
  ie_arquivo?: string;
  qt_copias?: number;
  qt_folhas?: number;
  nr_seq_formato_papel?: number;
  nr_seq_tipo_papel?: number;
  ie_frente_verso?: string;
  ie_grampear?: string;
  ie_guilhotinar?: string;
  ds_observacao?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
