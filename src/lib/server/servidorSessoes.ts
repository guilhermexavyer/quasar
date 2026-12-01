import "server-only";
import { hostname } from "node:os";
import { query } from "@/lib/db";

/**
 * Encerramento do servidor → encerra as sessões e registra em Logs > Acessos
 * (dt_logout e Tipo de logout "Servidor", ie_tipo_logout = 'S').
 *
 * Cada sessão guarda o servidor em que foi criada (sessao.ds_servidor):
 *
 * - Servidor local (npm run dev / next start), 'local:<computador>':
 *   ao parar (Ctrl+C, SIGTERM, janela fechada) tenta encerrar as próprias sessões na hora.
 *   Como o `next dev` derruba o processo ~100 ms depois do Ctrl+C (e uma queda ou kill
 *   não avisa), o servidor também dá um sinal de vida por minuto; ao subir de novo,
 *   as sessões que ficaram abertas são encerradas com o horário desse último sinal.
 *
 * - Vercel, 'vercel:<deploy>': não há "o servidor" (instâncias sobem e caem o tempo todo,
 *   e encerrar a cada uma derrubaria os usuários à toa). O encerramento é o deploy:
 *   quando um deploy novo entra no ar (primeira instância), as sessões dos deploys
 *   anteriores (e as antigas, sem servidor) são encerradas. Um deploy antigo que
 *   ainda receba acessos nunca encerra as sessões de um mais novo.
 */

/** Sinal de vida do servidor local. */
const INTERVALO_SINAL_MS = 60_000;

const naVercel = () => Boolean(process.env.VERCEL);

/** Servidor desta instância: 'vercel:<deploy>' ou 'local:<computador>'. */
export function identificadorServidor(): string {
  if (naVercel()) {
    return `vercel:${process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || "desconhecido"}`;
  }
  return `local:${hostname()}`;
}

/**
 * Encerra as sessões escolhidas por `filtro` (condição sobre `s`, a tabela sessao) e
 * completa o login delas em Logs > Acessos. O horário do logout é `$1` (nunca antes do login).
 */
async function encerrarSessoes(filtro: string, valores: unknown[]): Promise<number> {
  const { rows } = await query<{ qt: number }>(
    `with encerradas as (
       delete from sessao s where ${filtro} returning s.nr_sequencia
     ), registradas as (
       update log_acesso l set dt_logout = greatest(l.dt_login, $1::timestamptz), ie_tipo_logout = 'S'
        where l.nr_seq_sessao in (select nr_sequencia from encerradas) and l.dt_logout is null
       returning 1
     )
     select (select count(*) from encerradas)::int as qt`,
    valores
  );
  return rows[0]?.qt ?? 0;
}

/** Servidor local: encerra as sessões que uma execução anterior deixou abertas e passa a dar sinal de vida. */
async function iniciarServidorLocal(servidor: string): Promise<void> {
  const { rows } = await query<{ dt_ultimo_sinal: string | null }>(
    "select dt_ultimo_sinal from servidor where ds_servidor = $1",
    [servidor]
  );
  // Sem sinal registrado (primeira vez): usa agora.
  const fimAnterior = rows[0]?.dt_ultimo_sinal ?? new Date().toISOString();
  const qt = await encerrarSessoes("s.ds_servidor = $2", [fimAnterior, servidor]);
  if (qt > 0) console.log(`[servidor] ${qt} sessão(ões) da execução anterior encerrada(s) (Tipo de logout: Servidor).`);
  await query(
    `insert into servidor (ds_servidor, dt_inicio, dt_ultimo_sinal) values ($1, now(), now())
     on conflict (ds_servidor) do update set dt_inicio = now(), dt_ultimo_sinal = now()`,
    [servidor]
  );

  const sinal = setInterval(() => {
    query("update servidor set dt_ultimo_sinal = now() where ds_servidor = $1", [servidor])
      .catch((e) => console.error("[servidor] não foi possível registrar o sinal de vida:", e));
  }, INTERVALO_SINAL_MS);
  sinal.unref(); // não segura o processo aberto

  let encerrando = false;
  const aoParar = (sinalRecebido: NodeJS.Signals) => {
    if (encerrando) return;
    encerrando = true;
    clearInterval(sinal);
    // O Next encerra o processo por conta própria (SIGINT/SIGTERM): isto corre em paralelo.
    // Se não der tempo, a próxima subida encerra com o horário do último sinal.
    encerrarSessoes("s.ds_servidor = $2", [new Date().toISOString(), servidor])
      .then((qt) => { if (qt > 0) console.log(`[servidor] ${qt} sessão(ões) encerrada(s) (Tipo de logout: Servidor).`); })
      .catch((e) => console.error("[servidor] não foi possível encerrar as sessões:", e))
      .finally(() => {
        // SIGHUP (janela do terminal fechada) não é tratado pelo Next: o processo sai aqui.
        if (sinalRecebido === "SIGHUP") process.exit(129);
      });
  };
  process.once("SIGINT", aoParar);
  process.once("SIGTERM", aoParar);
  process.once("SIGHUP", aoParar);
}

/** Vercel: registra o deploy e encerra as sessões dos deploys anteriores a ele. */
async function iniciarDeployVercel(servidor: string): Promise<void> {
  await query("insert into servidor (ds_servidor) values ($1) on conflict (ds_servidor) do nothing", [servidor]);
  const qt = await encerrarSessoes(
    `s.ds_servidor is null
       or (s.ds_servidor like 'vercel:%' and s.ds_servidor <> $2 and (
             not exists (select 1 from servidor o where o.ds_servidor = s.ds_servidor)
             or (select o.dt_inicio from servidor o where o.ds_servidor = s.ds_servidor)
                < (select a.dt_inicio from servidor a where a.ds_servidor = $2)))`,
    [new Date().toISOString(), servidor]
  );
  if (qt > 0) console.log(`[servidor] ${qt} sessão(ões) de deploys anteriores encerrada(s) (Tipo de logout: Servidor).`);
}

/** Chamado uma vez quando o servidor (ou a instância da Vercel) sobe. Falha aqui nunca impede a subida. */
export async function iniciarControleDeSessoesDoServidor(): Promise<void> {
  const servidor = identificadorServidor();
  try {
    if (naVercel()) await iniciarDeployVercel(servidor);
    else await iniciarServidorLocal(servidor);
  } catch (e) {
    console.error("[servidor] não foi possível verificar as sessões do servidor:", e);
  }
}
