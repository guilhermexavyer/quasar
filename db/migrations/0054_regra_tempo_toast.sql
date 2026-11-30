-- Quasar: Administração do Sistema > Regras do Sistema ganha a regra "Tempo de duração de toasts":
-- quantos segundos as mensagens (toasts) ficam visíveis na tela. Fica no mesmo registro das
-- demais regras (regra_sistema, nr_sequencia = 1). Vazio = padrão de 5 segundos (o seeder grava 5).

alter table regra_sistema add column if not exists qt_segundos_toast integer;

alter table regra_sistema drop constraint if exists regra_sistema_qt_segundos_toast_check;
alter table regra_sistema add constraint regra_sistema_qt_segundos_toast_check check (qt_segundos_toast is null or qt_segundos_toast > 0);

comment on column regra_sistema.qt_segundos_toast is 'Tempo de duração de toasts: segundos que as mensagens ficam visíveis (vazio = 5).';
