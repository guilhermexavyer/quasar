-- Quasar: Gerenciador de Relatórios > Bandas > Elementos — o campo Camada passa a se chamar
-- Ordem (nr_camada → nr_ordem). O comportamento não muda: quando elementos se sobrepõem, o de
-- menor Ordem sai por cima (visível); empate, ou sem Ordem (fica abaixo dos que têm), sai por
-- cima o de menor Sequência.
--
-- Junto com a coluna, a chave do campo nas regras de campo dos perfis (config_campos e
-- config_campos_alteracao) e nos registros guardados em Exclusões.

alter table relatorio_banda_elemento rename column nr_camada to nr_ordem;
alter table relatorio_banda_elemento rename constraint relatorio_banda_elemento_nr_camada_check to relatorio_banda_elemento_nr_ordem_check;
comment on column relatorio_banda_elemento.nr_ordem is 'Ordem do elemento (menor por cima; empate ou vazio: menor Sequência por cima).';

-- Regras de campo dos perfis.
update perfil
   set config_campos = (config_campos - 'relatorio_banda_elemento.nr_camada')
       || jsonb_build_object('relatorio_banda_elemento.nr_ordem', config_campos -> 'relatorio_banda_elemento.nr_camada')
 where jsonb_typeof(config_campos) = 'object'
   and config_campos ? 'relatorio_banda_elemento.nr_camada';

update perfil
   set config_campos_alteracao = (config_campos_alteracao - 'relatorio_banda_elemento.nr_camada')
       || jsonb_build_object('relatorio_banda_elemento.nr_ordem', config_campos_alteracao -> 'relatorio_banda_elemento.nr_camada')
 where jsonb_typeof(config_campos_alteracao) = 'object'
   and config_campos_alteracao ? 'relatorio_banda_elemento.nr_camada';

-- Elementos excluídos (Administração do Sistema > Exclusões).
update log_exclusao
   set dados = (dados - 'nr_camada') || jsonb_build_object('nr_ordem', dados -> 'nr_camada')
 where ds_tabela = 'relatorio_banda_elemento'
   and jsonb_typeof(dados) = 'object'
   and dados ? 'nr_camada';
