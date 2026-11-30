-- Quasar: Estrutura Acadêmica > Horários deixa de ter o campo Observações (ds_observacao).
-- A coluna sai da tabela horario, e as regras do campo já salvas nos perfis em
-- Administração do Sistema > Campos x Formulários (horario.ds_observacao) são removidas
-- (config_campos e o histórico config_campos_alteracao).

alter table horario drop column if exists ds_observacao;

update perfil
   set config_campos = config_campos - 'horario.ds_observacao'
 where jsonb_typeof(config_campos) = 'object'
   and config_campos ? 'horario.ds_observacao';

update perfil
   set config_campos_alteracao = config_campos_alteracao - 'horario.ds_observacao'
 where jsonb_typeof(config_campos_alteracao) = 'object'
   and config_campos_alteracao ? 'horario.ds_observacao';
