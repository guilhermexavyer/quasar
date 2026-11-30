-- Quasar: Controle de Cópias > Cópias ganha o campo Descrição (ds_copia), ao lado do Status no
-- formulário. Configurável em Administração do Sistema > Campos x Formulários (copia.ds_copia).

alter table copia add column if not exists ds_copia text;

comment on column copia.ds_copia is 'Descrição da cópia.';
