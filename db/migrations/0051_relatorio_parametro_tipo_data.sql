-- Quasar: Gerenciador de Relatórios > Relatórios > Parâmetros — o campo Tipo (ie_tipo)
-- ganha a opção Data (DT): no modal ao gerar, o campo vem com a máscara DD/MM/AAAA,
-- como os outros campos de data do sistema, e o valor entra no SQL do relatório como
-- 'AAAA-MM-DD' (funciona com :nome::date e em comparações com colunas date/timestamp).

alter table relatorio_parametro drop constraint if exists relatorio_parametro_ie_tipo_check;
alter table relatorio_parametro add constraint relatorio_parametro_ie_tipo_check check (ie_tipo in ('I', 'D', 'DT'));

comment on column relatorio_parametro.ie_tipo is 'Tipo do campo no modal ao gerar: I = Input; D = Dropdown (opções do ds_sql); DT = Data (DD/MM/AAAA; vai ao SQL como AAAA-MM-DD).';
