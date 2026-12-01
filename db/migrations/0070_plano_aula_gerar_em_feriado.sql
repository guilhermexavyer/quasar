-- Quasar: Plano de Aula — os checkboxes de feriado do "Gerar plano de aula" passam a ser
-- "Gerar plano em feriado municipal / estadual / nacional": marcado ('S') = o plano de aula É
-- gerado nos feriados desse tipo; desmarcado ('N', o normal) = esses dias ficam sem aula.
-- Antes (0068), 'S' significava o contrário (feriado sem aula): os valores já gravados são
-- invertidos para manter o mesmo resultado com o novo significado.

update plano_aula
   set ie_feriado_municipal = case ie_feriado_municipal when 'S' then 'N' when 'N' then 'S' end,
       ie_feriado_estadual  = case ie_feriado_estadual  when 'S' then 'N' when 'N' then 'S' end,
       ie_feriado_nacional  = case ie_feriado_nacional  when 'S' then 'N' when 'N' then 'S' end
 where ie_feriado_municipal is not null or ie_feriado_estadual is not null or ie_feriado_nacional is not null;

comment on column plano_aula.ie_feriado_municipal is 'Gerar plano em feriado municipal: S = gerado também nos feriados municipais; N = esses dias ficaram sem aula.';
comment on column plano_aula.ie_feriado_estadual is 'Gerar plano em feriado estadual: S = gerado também nos feriados estaduais; N = esses dias ficaram sem aula.';
comment on column plano_aula.ie_feriado_nacional is 'Gerar plano em feriado nacional: S = gerado também nos feriados nacionais; N = esses dias ficaram sem aula.';
