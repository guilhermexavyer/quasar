-- Quasar: Controle de Cópias — "Em andamento" na solicitação e "Cancelamento" na cópia.
--
-- solicitacao_copia.dt_andamento: preenchida ao assumir a solicitação e na opção "Em andamento"
-- da cópia (o mesmo valor gravado na cópia). copia.dt_cancelamento: preenchida pela nova opção
-- "Cancelar" da cópia (Aguardando / Em andamento), que também cancela a solicitação de origem.

alter table solicitacao_copia add column if not exists dt_andamento timestamptz;
alter table copia add column if not exists dt_cancelamento timestamptz;
