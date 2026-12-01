/**
 * Roda uma vez quando o servidor do Next sobe (e em cada instância nova da Vercel).
 * Encerramento do servidor → sessões encerradas em Logs > Acessos (Tipo de logout "Servidor"):
 * ver src/lib/server/servidorSessoes.ts.
 */
export async function register() {
  // Só no runtime Node (o Edge não tem banco nem sinais do processo).
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // `next build` também carrega este arquivo: nada a fazer na compilação.
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { iniciarControleDeSessoesDoServidor } = await import("@/lib/server/servidorSessoes");
  await iniciarControleDeSessoesDoServidor();
}
