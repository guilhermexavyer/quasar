-- Quasar: encerramento do servidor encerra as sessões (Logs > Acessos, Tipo de logout "Servidor").
--
-- 1. log_acesso.ie_tipo_logout ganha 'S' = Servidor (além de 'M' = Manual e 'A' = Automático).
-- 2. sessao.ds_servidor: o servidor em que a sessão foi criada:
--      'local:<computador>'  → servidor local (npm run dev / next start);
--      'vercel:<deploy>'     → deploy da Vercel.
--    Sessões antigas ficam vazias (encerradas no próximo deploy da Vercel).
-- 3. servidor: um registro por servidor (local) ou deploy (Vercel).
--      dt_inicio       → quando entrou no ar (na Vercel, a primeira instância do deploy);
--      dt_ultimo_sinal → último "ainda no ar" do servidor local (a cada minuto). Se ele
--                        parar sem conseguir encerrar as sessões (Ctrl+C rápido demais,
--                        queda, kill), na volta elas são encerradas com esse horário.

alter table log_acesso drop constraint if exists log_acesso_ie_tipo_logout_check;
alter table log_acesso add constraint log_acesso_ie_tipo_logout_check check (ie_tipo_logout in ('M', 'A', 'S'));
comment on column log_acesso.ie_tipo_logout is 'Tipo de logout: M = Manual (botão Sair), A = Automático (regra de logout), S = Servidor (servidor encerrado ou novo deploy).';

alter table sessao add column if not exists ds_servidor text;
create index if not exists sessao_ds_servidor_idx on sessao (ds_servidor);
comment on column sessao.ds_servidor is 'Servidor em que a sessão foi criada: local:<computador> ou vercel:<deploy>.';

create table if not exists servidor (
  ds_servidor     text primary key,
  dt_inicio       timestamptz not null default now(),
  dt_ultimo_sinal timestamptz
);
comment on table servidor is 'Servidores (locais) e deploys (Vercel) que já rodaram: usado para encerrar as sessões quando o servidor para ou um novo deploy entra no ar.';

-- Acesso: só o servidor (driver pg), como as demais tabelas.
alter table servidor enable row level security;
revoke all on servidor from anon, authenticated;
