-- Quasar: Período letivo > Etapas.
--   * Data inicial e Data final passam a ser só dia e mês (DD/MM), como a data dos feriados:
--     o ano é o do período letivo (o dia/mês cai dentro do período).
--   * O Tipo (dropdown F/N) vira dois checkboxes, um por coluna:
--       ie_frequencia → Frequência ('S' marcado / 'N' desmarcado);
--       ie_notas      → Notas ('S' marcado / 'N' desmarcado).
--     Os registros existentes são convertidos (F → Frequência, N → Notas) e ie_tipo sai.

/* ── Datas: date → texto DD/MM ── */
alter table periodo_letivo_etapa drop constraint if exists periodo_letivo_etapa_periodo_check;
alter table periodo_letivo_etapa alter column dt_inicial type text using to_char(dt_inicial, 'DD/MM');
alter table periodo_letivo_etapa alter column dt_final type text using to_char(dt_final, 'DD/MM');
alter table periodo_letivo_etapa drop constraint if exists periodo_letivo_etapa_dt_inicial_check;
alter table periodo_letivo_etapa drop constraint if exists periodo_letivo_etapa_dt_final_check;
alter table periodo_letivo_etapa add constraint periodo_letivo_etapa_dt_inicial_check check (dt_inicial ~ '^\d{2}/\d{2}$');
alter table periodo_letivo_etapa add constraint periodo_letivo_etapa_dt_final_check check (dt_final ~ '^\d{2}/\d{2}$');
comment on column periodo_letivo_etapa.dt_inicial is 'Dia e mês iniciais da etapa (DD/MM); o ano é o do período letivo.';
comment on column periodo_letivo_etapa.dt_final is 'Dia e mês finais da etapa (DD/MM); o ano é o do período letivo.';

/* ── Tipo: dois checkboxes ── */
alter table periodo_letivo_etapa add column if not exists ie_frequencia text;
alter table periodo_letivo_etapa add column if not exists ie_notas text;
do $$
begin
  if exists (select 1 from information_schema.columns where table_name = 'periodo_letivo_etapa' and column_name = 'ie_tipo') then
    update periodo_letivo_etapa
       set ie_frequencia = case when ie_tipo = 'F' then 'S' else 'N' end,
           ie_notas      = case when ie_tipo = 'N' then 'S' else 'N' end;
  end if;
end $$;
alter table periodo_letivo_etapa drop column if exists ie_tipo;
update periodo_letivo_etapa set ie_frequencia = coalesce(ie_frequencia, 'N'), ie_notas = coalesce(ie_notas, 'N');
alter table periodo_letivo_etapa alter column ie_frequencia set default 'N';
alter table periodo_letivo_etapa alter column ie_notas set default 'N';
alter table periodo_letivo_etapa drop constraint if exists periodo_letivo_etapa_ie_frequencia_check;
alter table periodo_letivo_etapa drop constraint if exists periodo_letivo_etapa_ie_notas_check;
alter table periodo_letivo_etapa add constraint periodo_letivo_etapa_ie_frequencia_check check (ie_frequencia in ('S', 'N'));
alter table periodo_letivo_etapa add constraint periodo_letivo_etapa_ie_notas_check check (ie_notas in ('S', 'N'));
comment on column periodo_letivo_etapa.ie_frequencia is 'Etapa de frequência: S = marcado, N = desmarcado.';
comment on column periodo_letivo_etapa.ie_notas is 'Etapa de notas: S = marcado, N = desmarcado.';

-- Regra de campo (Campos x Formulários) do Tipo, que não existe mais.
update perfil
   set config_campos = config_campos - 'periodo_letivo_etapa.ie_tipo'
 where jsonb_typeof(config_campos) = 'object';
update perfil
   set config_campos_alteracao = config_campos_alteracao - 'periodo_letivo_etapa.ie_tipo'
 where jsonb_typeof(config_campos_alteracao) = 'object';
