-- Quasar: Estrutura Acadêmica > Horários ganha o Status (ie_status: A = Ativo, I = Inativo),
-- ao lado do Horário final, e as opções Ativar/Inativar no menu de contexto.
-- Os horários já cadastrados ficam ativos.

alter table horario add column if not exists ie_status text not null default 'A';
alter table horario drop constraint if exists horario_ie_status_check;
alter table horario add constraint horario_ie_status_check check (ie_status in ('A', 'I'));

comment on column horario.ie_status is 'Status do horário: A = Ativo, I = Inativo.';
