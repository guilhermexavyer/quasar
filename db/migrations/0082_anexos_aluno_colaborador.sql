-- Quasar: Pessoas e Relacionamentos > Alunos e Colaboradores — a aba "Documentos" passa a
-- se chamar "Anexos" (duplo clique no registro).
--   aluno_documento       → aluno_anexo;
--   colaborador_documento → colaborador_anexo;
--   ds_documento          → ds_anexo (Descrição).
-- Os arquivos continuam no bucket privado "documentos" do Storage (ie_arquivo não muda).
-- As referências gravadas pelo nome da tabela ou da coluna acompanham: auditoria, exclusões
-- (inclusive os dados guardados), colunas da lista por usuário, Campos x Formulários e o SQL
-- dos relatórios.

do $$
declare
  r record;
  v_seq text;
begin
  for r in select * from (values ('aluno_documento', 'aluno_anexo', 'nr_seq_aluno'),
                                 ('colaborador_documento', 'colaborador_anexo', 'nr_seq_colaborador')) as t(antigo, novo, dono) loop
    execute format('alter table %I rename to %I', r.antigo, r.novo);
    execute format('alter table %I rename column ds_documento to ds_anexo', r.novo);
    execute format('alter table %I rename constraint %I to %I', r.novo, r.antigo || '_pkey', r.novo || '_pkey');
    execute format('alter table %I rename constraint %I to %I', r.novo, r.antigo || '_' || r.dono || '_fkey', r.novo || '_' || r.dono || '_fkey');
    execute format('alter index %I rename to %I', r.antigo || '_' || r.dono || '_idx', r.novo || '_' || r.dono || '_idx');
    v_seq := pg_get_serial_sequence(format('public.%I', r.novo), 'nr_sequencia');
    if v_seq is not null then
      execute format('alter sequence %s rename to %I', v_seq, r.novo || '_nr_sequencia_seq');
    end if;

    update log_auditoria
       set ds_colecao = r.novo,
           detalhes = case when detalhes is null then null else replace(detalhes::text, '"ds_documento"', '"ds_anexo"')::jsonb end
     where ds_colecao = r.antigo;
    update log_exclusao
       set ds_tabela = r.novo,
           dados = replace(dados::text, '"ds_documento"', '"ds_anexo"')::jsonb
     where ds_tabela = r.antigo;
    update usuario_coluna set ie_tabela = r.novo, config_colunas = replace(config_colunas::text, '"ds_documento"', '"ds_anexo"')::jsonb
     where ie_tabela = r.antigo
       and not exists (select 1 from usuario_coluna u2 where u2.nr_seq_usuario = usuario_coluna.nr_seq_usuario and u2.ie_tabela = r.novo);

    update relatorio set ds_sql = regexp_replace(regexp_replace(ds_sql, '\m' || r.antigo || '\M', r.novo, 'gi'), '\mds_documento\M', 'ds_anexo', 'gi')
     where ds_sql ~* ('\m' || r.antigo || '\M');
    update relatorio_banda set ds_sql = regexp_replace(regexp_replace(ds_sql, '\m' || r.antigo || '\M', r.novo, 'gi'), '\mds_documento\M', 'ds_anexo', 'gi')
     where ds_sql ~* ('\m' || r.antigo || '\M');
  end loop;
end
$$;

comment on table aluno_anexo is 'Anexos do aluno (Pessoas e Relacionamentos > Alunos > Anexos).';
comment on table colaborador_anexo is 'Anexos do colaborador (Pessoas e Relacionamentos > Colaboradores > Anexos).';

-- Campos x Formulários: aluno_documento.ds_documento → aluno_anexo.ds_anexo (e ie_arquivo).
update perfil
   set config_campos = (
     select coalesce(jsonb_object_agg(
              case
                when k like 'aluno_documento.%' then 'aluno_anexo.' || replace(substr(k, 17), 'ds_documento', 'ds_anexo')
                when k like 'colaborador_documento.%' then 'colaborador_anexo.' || replace(substr(k, 23), 'ds_documento', 'ds_anexo')
                else k
              end, v), '{}'::jsonb)
       from jsonb_each(config_campos) as e(k, v)
   )
 where jsonb_typeof(config_campos) = 'object';
