-- Quasar: Administração do Sistema > "Configurações" (antes "Configurações do sistema").
--
-- A tabela regra_sistema passa a se chamar configuracao_sistema (mesmas colunas e o mesmo
-- registro único). As referências gravadas pelo nome da tabela acompanham: auditoria
-- (log_auditoria.ds_colecao), exclusões (log_exclusao.ds_tabela), imagens (ds_colecao_dono),
-- Campos x Formulários do perfil (chaves "tabela.coluna") e o SQL dos relatórios.

alter table regra_sistema rename to configuracao_sistema;
alter table configuracao_sistema rename constraint regra_sistema_pkey to configuracao_sistema_pkey;
alter table configuracao_sistema rename constraint regra_sistema_nr_sequencia_check to configuracao_sistema_nr_sequencia_check;

do $$
declare
  v_seq text;
begin
  v_seq := pg_get_serial_sequence('public.configuracao_sistema', 'nr_sequencia');
  if v_seq is not null then
    execute format('alter sequence %s rename to %I', v_seq, 'configuracao_sistema_nr_sequencia_seq');
  end if;
end
$$;

comment on table configuracao_sistema is 'Configurações do sistema (Administração do Sistema > Configurações): registro único.';

update log_auditoria set ds_colecao = 'configuracao_sistema' where ds_colecao = 'regra_sistema';
update log_exclusao set ds_tabela = 'configuracao_sistema' where ds_tabela = 'regra_sistema';
update imagem set ds_colecao_dono = 'configuracao_sistema' where ds_colecao_dono = 'regra_sistema';

update perfil
   set config_campos = (
     select coalesce(jsonb_object_agg(case when k like 'regra_sistema.%' then 'configuracao_sistema.' || substr(k, 15) else k end, v), '{}'::jsonb)
       from jsonb_each(config_campos) as e(k, v)
   )
 where jsonb_typeof(config_campos) = 'object';

update relatorio set ds_sql = regexp_replace(ds_sql, '\mregra_sistema\M', 'configuracao_sistema', 'gi') where ds_sql ~* '\mregra_sistema\M';
update relatorio_banda set ds_sql = regexp_replace(ds_sql, '\mregra_sistema\M', 'configuracao_sistema', 'gi') where ds_sql ~* '\mregra_sistema\M';
