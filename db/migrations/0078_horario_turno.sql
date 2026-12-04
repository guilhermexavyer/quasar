-- Quasar: Estrutura Acadêmica > Horários ganha o campo "Turno" (à direita do Dia da semana).
--
--   horario.ie_turno → M = Matutino, V = Vespertino, N = Noturno, I = Integral; vazio (null) = "---".

alter table horario add column if not exists ie_turno text;
alter table horario drop constraint if exists horario_ie_turno_check;
alter table horario add constraint horario_ie_turno_check check (ie_turno in ('M', 'V', 'N', 'I'));
comment on column horario.ie_turno is 'Turno: M = Matutino, V = Vespertino, N = Noturno, I = Integral.';
