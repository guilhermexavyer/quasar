-- Quasar: Controle de Cópias > Solicitações — parâmetros.
--
-- Novo: solicitacao_copia_param_alterar_solicitado → "Permitir alterar a solicitação com o status
-- 'Solicitado'" (Sim/Não). Sem ele (--- / Não), a solicitação não muda depois de cadastrada.
--
-- Sai: solicitacao_copia_param_somente_proprias ("Exibir somente as próprias solicitações"),
-- que passa a ser a permissão "Permite ver as solicitações de todos os usuários"
-- (Perfis > Delegar funções > Permissões da função), configurada por perfil.

create table if not exists solicitacao_copia_param_alterar_solicitado (like copia_param_entrega_sem_confirmacao including all);

alter table solicitacao_copia_param_alterar_solicitado enable row level security;
revoke all on solicitacao_copia_param_alterar_solicitado from anon, authenticated;
do $$
begin
  execute format('revoke all on sequence %s from anon, authenticated', pg_get_serial_sequence('solicitacao_copia_param_alterar_solicitado', 'nr_sequencia'));
end $$;

drop table if exists solicitacao_copia_param_somente_proprias;
