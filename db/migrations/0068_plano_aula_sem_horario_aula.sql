-- Quasar: Estrutura Acadêmica — "Horários de Aula" deixa de existir.
--
-- O dia da semana passa a ser do próprio Horário (horario.ie_dia_semana) e o "Gerar plano de
-- aula" (menu de contexto de Turmas x Disciplinas) recebe, no modal, os horários, o período
-- (Data inicial e Data final) e os tipos de feriado. Gerar de novo num período substitui os
-- planos de aula da Turma x Disciplina que estão nele (os que têm registro dependente ficam).
--
--   horario.ie_dia_semana        → Dia da semana (DOM, SEG, TER, QUA, QUI, SEX, SAB). Preenchido
--                                  a partir dos horários de aula quando o horário era usado num
--                                  dia da semana só; nos demais, fica vazio (informar na tela).
--   plano_aula.ie_feriado_municipal / ie_feriado_estadual / ie_feriado_nacional
--                                → 'S' se o tipo de feriado estava marcado no modal ao gerar
--                                  (os dias desses feriados ficam sem plano de aula), 'N' se não.
--   plano_aula.nr_seq_horario_aula → removida (com a tabela horario_aula).
--
-- Uma aula é única por Turma x Disciplina + Horário + Data.

/* ── Horário: dia da semana ── */
alter table horario add column if not exists ie_dia_semana text;
alter table horario drop constraint if exists horario_ie_dia_semana_check;
alter table horario add constraint horario_ie_dia_semana_check
  check (ie_dia_semana in ('DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'));
comment on column horario.ie_dia_semana is 'Dia da semana: DOM, SEG, TER, QUA, QUI, SEX, SAB.';

do $$
begin
  if to_regclass('public.horario_aula') is not null then
    update horario h
       set ie_dia_semana = d.ie_dia_semana
      from (
        select nr_seq_horario, min(ie_dia_semana) as ie_dia_semana
          from horario_aula
         where nr_seq_horario is not null and ie_dia_semana is not null
         group by nr_seq_horario
        having count(distinct ie_dia_semana) = 1
      ) d
     where d.nr_seq_horario = h.nr_sequencia
       and h.ie_dia_semana is null;
  end if;
end $$;

/* ── Plano de aula: tipos de feriado da geração; sem o horário de aula ── */
alter table plano_aula add column if not exists ie_feriado_municipal text;
alter table plano_aula add column if not exists ie_feriado_estadual text;
alter table plano_aula add column if not exists ie_feriado_nacional text;
alter table plano_aula drop constraint if exists plano_aula_ie_feriado_municipal_check;
alter table plano_aula drop constraint if exists plano_aula_ie_feriado_estadual_check;
alter table plano_aula drop constraint if exists plano_aula_ie_feriado_nacional_check;
alter table plano_aula add constraint plano_aula_ie_feriado_municipal_check check (ie_feriado_municipal in ('S', 'N'));
alter table plano_aula add constraint plano_aula_ie_feriado_estadual_check check (ie_feriado_estadual in ('S', 'N'));
alter table plano_aula add constraint plano_aula_ie_feriado_nacional_check check (ie_feriado_nacional in ('S', 'N'));
comment on column plano_aula.ie_feriado_municipal is 'S = feriados municipais marcados na geração (sem plano de aula nesses dias); N = não marcados.';
comment on column plano_aula.ie_feriado_estadual is 'S = feriados estaduais marcados na geração (sem plano de aula nesses dias); N = não marcados.';
comment on column plano_aula.ie_feriado_nacional is 'S = feriados nacionais marcados na geração (sem plano de aula nesses dias); N = não marcados.';

drop index if exists plano_aula_unico_idx;
alter table plano_aula drop column if exists nr_seq_horario_aula;
create unique index if not exists plano_aula_aula_unica_idx on plano_aula (nr_seq_turma_disciplina, nr_seq_horario, dt_aula);
create index if not exists plano_aula_dt_aula_idx on plano_aula (nr_seq_turma_disciplina, dt_aula);

/* ── Horários de Aula: tabela e resíduos ── */
drop table if exists horario_aula;

-- Cópias em Exclusões (a opção não existe mais para consultá-las).
delete from log_exclusao where ds_tabela = 'horario_aula';

-- Regras de campos (Campos x Formulários) da opção removida.
update perfil
   set config_campos = config_campos - 'horario_aula.nr_seq_turma_disciplina' - 'horario_aula.ie_dia_semana' - 'horario_aula.nr_seq_horario'
 where jsonb_typeof(config_campos) = 'object';
update perfil
   set config_campos_alteracao = config_campos_alteracao - 'horario_aula.nr_seq_turma_disciplina' - 'horario_aula.ie_dia_semana' - 'horario_aula.nr_seq_horario'
 where jsonb_typeof(config_campos_alteracao) = 'object';
