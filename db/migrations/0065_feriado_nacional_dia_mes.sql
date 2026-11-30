-- Quasar: Estrutura Acadêmica > Período letivo > Feriados.
--   * Tipo: "Federal" (F) passa a "Nacional" (N); os feriados federais já cadastrados viram nacionais.
--   * Data: só o dia e o mês (DD/MM), sem o ano — o ano já está no período letivo. A coluna
--     dt_feriado deixa de ser date e passa a texto 'DD/MM' (as datas cadastradas mantêm o dia e o mês).
--     A geração do plano de aula deixa de fora todo dia do período letivo com o mesmo dia e mês.

alter table periodo_letivo_feriado drop constraint if exists periodo_letivo_feriado_ie_tipo_feriado_check;
update periodo_letivo_feriado set ie_tipo_feriado = 'N' where ie_tipo_feriado = 'F';
alter table periodo_letivo_feriado
  add constraint periodo_letivo_feriado_ie_tipo_feriado_check check (ie_tipo_feriado in ('E', 'M', 'N'));

alter table periodo_letivo_feriado
  alter column dt_feriado type text using to_char(dt_feriado, 'DD/MM');
alter table periodo_letivo_feriado drop constraint if exists periodo_letivo_feriado_dt_feriado_check;
alter table periodo_letivo_feriado
  add constraint periodo_letivo_feriado_dt_feriado_check check (dt_feriado is null or dt_feriado ~ '^(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[0-2])$');

comment on column periodo_letivo_feriado.dt_feriado is 'Dia e mês do feriado (DD/MM); o ano é o do período letivo.';
comment on column periodo_letivo_feriado.ie_tipo_feriado is 'Tipo do feriado: E = Estadual, M = Municipal, N = Nacional.';
