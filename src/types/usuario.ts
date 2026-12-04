export interface Usuario {
  id?: string;
  nr_sequencia: number;
  nr_seq_pessoa_fisica?: number;
  ie_status?: string;
  ds_usuario: string;
  ds_usuario_alternativo: string;
  ds_email?: string;
  ds_senha: string;
  ds_observacao: string;
  /** Data e horário do último login (gravada só pelo servidor, no login). */
  dt_ultimo_login?: string;
  /*
   * Preferências personalizadas do usuário (nomes padronizados).
   * config_colunas_* (largura e ordem das colunas de cada lista) ficam na tabela
   * usuario_coluna, e config_paineis_* (largura dos painéis lado a lado) na tabela
   * usuario_painel (uma linha por lista/tela); a API as entrega aqui com o mesmo nome.
   */
  config_tema?: string;
  config_colunas_pessoa_fisica?: string;
  config_colunas_pessoa_juridica?: string;
  config_colunas_aluno?: string;
  config_colunas_colaborador?: string;
  config_colunas_periodo_letivo?: string;
  config_colunas_curso?: string;
  config_colunas_serie?: string;
  config_colunas_disciplina?: string;
  /** Cursos > duplo clique > Horários. */
  config_colunas_curso_horario?: string;
  config_colunas_plano_aula?: string;
  /** Turmas x Disciplinas > duplo clique > Planos de Aula. */
  config_colunas_turma_disciplina_plano_aula?: string;
  /** Turmas x Disciplinas > duplo clique > Professores. */
  config_colunas_turma_disciplina_professor?: string;
  /** Período letivo > duplo clique > Etapas. */
  config_colunas_periodo_letivo_etapa?: string;
  config_colunas_turma?: string;
  config_colunas_turma_disciplina?: string;
  /* Controle de Cópias */
  config_colunas_copia?: string;
  config_colunas_solicitacao_copia?: string;
  config_colunas_parametros_funcao_cc?: string;
  config_paineis_parametros_funcao_cc?: string;
  config_colunas_periodo_letivo_feriado?: string;
  /* Pessoas e Relacionamentos > Fornecedores, Prestadores de Serviço, Equipes (e Membros) */
  config_colunas_fornecedor?: string;
  config_colunas_prestador_servico?: string;
  config_colunas_equipe?: string;
  config_colunas_equipe_membro?: string;
  /* Pessoas e Relacionamentos > Alunos > duplo clique (Responsáveis) */
  config_colunas_aluno_responsavel?: string;
  config_colunas_aluno_anexo?: string;
  config_colunas_colaborador_anexo?: string;
  /** Colaboradores > duplo clique > Coordenador. */
  config_colunas_colaborador_coordenador?: string;
  /* Patrimônio > Ativos > duplo clique (Responsáveis / Manutenções) */
  config_colunas_ativo_responsavel?: string;
  config_colunas_ativo_manutencao?: string;
  config_colunas_ativo_transferencia?: string;
  config_colunas_exclusoes_funcao?: string;
  config_colunas_exclusoes_dropdown?: string;
  /** Colunas da lista de registros excluídos: JSON { colecao: config serializada }. */
  config_colunas_exclusoes_registro?: string;
  /* Janelas de busca (lookups) */
  config_colunas_lookup_pessoa_fisica?: string;
  config_colunas_lookup_pessoa_juridica?: string;
  config_colunas_lookup_ativo?: string;
  config_colunas_lookup_turma_disciplina?: string;
  config_colunas_lookup_prestador?: string;
  config_colunas_lookup_cidade?: string;
  config_colunas_lookup_colaborador?: string;
  config_colunas_lookup_fornecedor?: string;
  config_colunas_lookup_prestador_servico?: string;
  config_colunas_lookup_curso?: string;
  config_colunas_lookup_serie?: string;
  config_colunas_lookup_disciplina?: string;
  config_colunas_lookup_horario?: string;
  config_colunas_lookup_turma?: string;
  config_colunas_lookup_periodo_letivo?: string;
  config_colunas_lookup_localizacao?: string;
  config_colunas_lookup_usuario?: string;
  config_colunas_lookup_perfil?: string;
  config_colunas_lookup_funcao?: string;
  config_colunas_lookup_equipe?: string;
  /* Administração do Sistema > Campos (painéis) e Patrimônio > Parâmetros */
  config_colunas_campos_perfil?: string;
  config_colunas_campos_funcao?: string;
  config_colunas_campos_campo?: string;
  config_colunas_campos_modais_perfil?: string;
  config_colunas_campos_modais_funcao?: string;
  config_colunas_campos_modais_campo?: string;
  config_colunas_parametros_funcao?: string;
  config_colunas_parametros_funcao_ea?: string;
  /* Largura dos painéis (containers lado a lado), em proporções (JSON) */
  config_paineis_parametros_funcao?: string;
  config_paineis_parametros_funcao_ea?: string;
  config_paineis_avisos?: string;
  config_paineis_regras?: string;
  config_paineis_campos?: string;
  config_paineis_campos_modais?: string;
  config_paineis_parametros_funcao_as?: string;
  config_colunas_parametros_funcao_as?: string;
  config_colunas_logs_acessos?: string;
  config_paineis_exclusoes?: string;
  config_colunas_avisos?: string;
  config_colunas_regras?: string;
  config_colunas_as_usuario?: string;
  config_colunas_as_perfil?: string;
  config_colunas_as_imagem?: string;
  /* Perfis delegados ao usuário (JSON de nr_sequencia dos perfis) */
  config_perfis?: string;
  /* Perfil ativo do usuário (nr_sequencia do perfil selecionado na pop-up) */
  config_perfil_ativo?: string;
  config_colunas_sexo?: string;
  config_colunas_estado_civil?: string;
  config_colunas_cor_raca?: string;
  config_colunas_profissao?: string;
  config_colunas_orgao_emissor?: string;
  config_colunas_logradouro?: string;
  config_colunas_grau_parentesco?: string;
  config_colunas_cargo?: string;
  config_colunas_vinculo_contratual?: string;
  config_colunas_localizacao?: string;
  config_colunas_marca?: string;
  config_colunas_categoria?: string;
  config_colunas_sistema_operacional?: string;
  config_colunas_combustivel?: string;
  config_colunas_modalidade_ensino?: string;
  config_colunas_formato_papel?: string;
  config_colunas_tipo_papel?: string;
  config_colunas_ativo?: string;
  config_colunas_manutencao?: string;
  config_colunas_relatorio?: string;
  config_colunas_relatorio_bandas?: string;
  config_colunas_relatorio_lista?: string;
  config_colunas_relatorio_dados?: string;
  config_colunas_relatorio_filtros?: string;
  config_colunas_relatorio_ordenacao?: string;
  config_ordem_menu_lateral?: string;
  /** Filtro salvo de cada tela de registros ("Salvar filtro"), em JSON: tabela usuario_filtro. */
  [filtroSalvo: `config_filtro_${string}`]: string | undefined;
  ie_base_conhecimento?: string;
  ie_central_suporte?: string;
  /** Ver auditoria: S mostra os infobuttons dos logs do rodapé (histórico de auditoria). */
  ie_ver_auditoria?: string;
  /** 'S' = opção "Parâmetros da Função" na pop-up do usuário. */
  ie_parametros_funcao?: string;
  ds_usuario_criacao?: string;
  ds_usuario_alteracao?: string;
  dt_criacao: string;
  dt_alteracao: string;
}
