-- Quasar: Estrutura Acadêmica > Período letivo sem o campo "Dias letivos".
--
-- A coluna qt_dias_letivos sai de periodo_letivo (formulário, lista, lookup, Campos x
-- Formulários e fonte de dados de relatórios já não a usam). Antes da remoção não havia
-- valor preenchido, view dependente nem relatório usando a coluna.

alter table periodo_letivo drop column if exists qt_dias_letivos;
