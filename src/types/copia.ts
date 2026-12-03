/** Cópia (Controle de Cópias > Cópias): registro de uma cópia feita pelo departamento de Xerox. */
export interface Copia {
  id?: string;
  nr_sequencia: number;
  /** Solicitação que originou a cópia ("Assumir" em Solicitações); vazio = adicionada direto em Cópias. */
  nr_seq_solicitacao?: number;
  /** Descrição da cópia (a da solicitação, quando gerada por uma). */
  ds_copia?: string;
  /**
   * Datas e horas (ISO), preenchidas pelo sistema: Recebimento (cópia registrada / solicitação
   * assumida), Em andamento (também ao assumir), Impressão, Entrega e Cancelamento.
   */
  dt_recebimento?: string;
  dt_andamento?: string;
  dt_impressao?: string;
  dt_entrega?: string;
  dt_cancelamento?: string;
  /** Status: Aguardando (A), Em andamento (EA), Impresso (I), Aguardando confirmação (AC), Entregue (E), Cancelado (C). */
  ie_status?: string;
  /** Colaborador que solicitou a cópia. */
  nr_seq_solicitante?: number;
  /** Colaborador do usuário que registrou/assumiu a cópia (preenchido pelo sistema). */
  nr_seq_encarregado?: number;
  /** Turma x Disciplina (Estrutura Acadêmica) da atividade. */
  nr_seq_turma_disciplina?: number;
  /** Quantidade de cópias. */
  qt_copias?: number;
  /** Quantidade de folhas gastas na impressão. */
  qt_folhas?: number;
  /** Frente e verso (S/N). */
  ie_frente_verso?: string;
  /** Grampear (S/N). */
  ie_grampear?: string;
  /** Guilhotinar (S/N). */
  ie_guilhotinar?: string;
  /** Formato do papel (Cadastros Gerais > Formato do papel). */
  nr_seq_formato_papel?: number;
  /** Tipo de papel (Cadastros Gerais > Tipo de papel). */
  nr_seq_tipo_papel?: number;
  /** Caminho do arquivo no bucket "copias" (arquivos/<uuid>/<nome>). */
  ie_arquivo?: string;
  ds_observacao?: string;
  dt_criacao: string;
  dt_alteracao: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
}
