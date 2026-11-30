-- Quasar: Estrutura Acadêmica > Horários de Aula ganha o Status (ie_status: A = Ativo, I = Inativo).
-- Horário de aula inativo não é levado em conta ao gerar o plano de aula (Turmas x Disciplinas >
-- "Gerar plano de aula"). Os horários de aula já cadastrados ficam ativos.

alter table horario_aula add column if not exists ie_status text not null default 'A';
alter table horario_aula drop constraint if exists horario_aula_ie_status_check;
alter table horario_aula add constraint horario_aula_ie_status_check check (ie_status in ('A', 'I'));

comment on column horario_aula.ie_status is 'Status do horário de aula: A = Ativo, I = Inativo (inativo fica de fora da geração do plano de aula).';
