-- Quasar: Administração do Sistema > Campos x Formulários deixa de listar os campos Status
-- (<coleção>.ie_status): o status é sempre preenchido (tem valor padrão ou é escolhido),
-- então não há o que configurar. As regras de Status já salvas nos perfis são removidas
-- (config_campos e o histórico config_campos_alteracao): uma regra "Desabilitado" antiga
-- travaria o campo sem que desse para desfazê-la pela tela.

update perfil
   set config_campos = (
         select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb)
           from jsonb_each(config_campos) as c(chave, valor)
          where chave not like '%.ie\_status'
       )
 where jsonb_typeof(config_campos) = 'object'
   and exists (select 1 from jsonb_object_keys(config_campos) as k(chave) where chave like '%.ie\_status');

update perfil
   set config_campos_alteracao = (
         select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb)
           from jsonb_each(config_campos_alteracao) as c(chave, valor)
          where chave not like '%.ie\_status'
       )
 where jsonb_typeof(config_campos_alteracao) = 'object'
   and exists (select 1 from jsonb_object_keys(config_campos_alteracao) as k(chave) where chave like '%.ie\_status');
