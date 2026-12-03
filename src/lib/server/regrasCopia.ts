import "server-only";
import { query } from "@/lib/db";
import {
  ACOES_COPIA, ACOES_SOLICITACAO, CAMPOS_SISTEMA_COPIA, CAMPOS_SISTEMA_SOLICITACAO, CAMPOS_SOLICITACAO_NA_COPIA,
  type AcaoCopia, type AcaoSolicitacao,
} from "@/lib/copiaFluxo";
import { ErroValidacao, type Registro } from "@/lib/server/esquema";
import { ErroAcesso } from "@/lib/server/http";
import { emTransacao } from "@/lib/server/repositorio";
import type { Sessao } from "@/lib/server/sessao";

/**
 * Regras de Controle de Cópias no servidor:
 *   - Solicitações: nascem como Solicitado, com a data e o solicitante (colaborador da pessoa
 *     física do usuário) preenchidos aqui; só podem ser alteradas enquanto Solicitado; o status
 *     e as datas mudam só pelas ações do menu de contexto (executarAcaoCopia).
 *   - Cópias: as adicionadas direto em Cópias nascem como Aguardando, com o Recebimento e o
 *     Encarregado preenchidos aqui; as geradas por uma solicitação não podem ser alteradas nem
 *     excluídas (só o status, pelo menu de contexto). O arquivo de uma cópia fora de Aguardando só
 *     muda com o parâmetro "Permitir alterar o arquivo fora do status 'Aguardando'" = Sim.
 */

/** Parâmetro Sim/Não (--- ou sem registro = Não). */
async function parametroSim(tabela: string): Promise<boolean> {
  const { rows } = await query<{ ie_regra: string | null }>(`select ie_regra from ${tabela} where nr_sequencia = 1`);
  return String(rows[0]?.ie_regra ?? "").toUpperCase() === "S";
}

/** Colaborador da mesma pessoa física do usuário logado (o primeiro não desligado), ou null. */
export async function colaboradorDaSessao(sessao: Sessao): Promise<number | null> {
  const pf = sessao.usuario.nr_seq_pessoa_fisica;
  if (pf === null || pf === undefined || pf === "") return null;
  const { rows } = await query<{ nr_sequencia: string }>(
    `select nr_sequencia from colaborador where nr_seq_pessoa_fisica = $1
      order by (coalesce(ie_status, '') = 'D'), nr_sequencia limit 1`,
    [Number(pf)]
  );
  return rows[0] ? Number(rows[0].nr_sequencia) : null;
}

/** Tira dos dados enviados pela tela os campos que só o sistema grava. */
function semCamposDoSistema(dados: Registro, campos: readonly string[]) {
  for (const c of campos) delete dados[c];
}

/** Regras de escrita das solicitações pelas rotas genéricas (/api/dados/solicitacao_copia). Ajusta `dados` no lugar. */
export async function prepararEscritaSolicitacao(
  sessao: Sessao, operacao: "criar" | "atualizar" | "excluir", atual: Registro | null, dados?: Registro
): Promise<void> {
  if (operacao === "excluir") {
    // Assumida (já tem cópia): sai só pelo fluxo; antes disso (Solicitado, Cancelado, Negado) pode ser excluída.
    if (!["S", "C", "N"].includes(String(atual?.ie_status ?? ""))) {
      throw new ErroAcesso("A solicitação assumida não pode ser excluída.");
    }
    return;
  }
  if (!dados) return;
  semCamposDoSistema(dados, CAMPOS_SISTEMA_SOLICITACAO);
  if (operacao === "criar") {
    dados.ie_status = "S";
    dados.dt_solicitacao = new Date().toISOString();
    dados.nr_seq_solicitante = await colaboradorDaSessao(sessao);
    return;
  }
  // Depois de cadastrada, só com o parâmetro "Permitir alterar a solicitação com o status 'Solicitado'" = Sim.
  if (!(await parametroSim("solicitacao_copia_param_alterar_solicitado"))) {
    throw new ErroAcesso("A solicitação não pode ser alterada depois de cadastrada.");
  }
  if (String(atual?.ie_status ?? "") !== "S") {
    throw new ErroAcesso("A solicitação só pode ser alterada enquanto estiver com o status Solicitado.");
  }
}

/** Regras de escrita das cópias pelas rotas genéricas (/api/dados/copia). Ajusta `dados` no lugar. */
export async function prepararEscritaCopia(
  sessao: Sessao, operacao: "criar" | "atualizar" | "excluir", atual: Registro | null, dados?: Registro
): Promise<void> {
  if (operacao === "excluir") {
    if (atual?.nr_seq_solicitacao != null) throw new ErroAcesso("A cópia gerada por uma solicitação não pode ser excluída.");
    return;
  }
  if (!dados) return;
  semCamposDoSistema(dados, CAMPOS_SISTEMA_COPIA);
  if (operacao === "criar") {
    dados.ie_status = "A";
    dados.dt_recebimento = new Date().toISOString();
    dados.nr_seq_encarregado = await colaboradorDaSessao(sessao);
    return;
  }
  if (atual?.nr_seq_solicitacao != null) {
    if (Object.keys(dados).length > 0) {
      throw new ErroAcesso("A cópia gerada por uma solicitação não pode ser alterada: o status muda pelo menu de contexto.");
    }
    return;
  }
  const arquivoNovo = "ie_arquivo" in dados ? String(dados.ie_arquivo ?? "") : null;
  if (arquivoNovo !== null && arquivoNovo !== String(atual?.ie_arquivo ?? "") && String(atual?.ie_status ?? "") !== "A") {
    if (!(await parametroSim("copia_param_alterar_arquivo"))) {
      throw new ErroAcesso("O arquivo só pode ser alterado enquanto a cópia estiver Aguardando.");
    }
  }
}

/**
 * Sem a permissão "Permite ver as solicitações de todos os usuários" (ver_todas_solicitacoes),
 * o usuário vê só as suas (solicitante = seu colaborador, ou criadas por ele).
 */
export async function filtrarSolicitacoesVisiveis(
  sessao: Sessao, registros: Registro[], podeVerTodas: () => Promise<boolean>
): Promise<Registro[]> {
  if (await podeVerTodas()) return registros;
  const colaborador = await colaboradorDaSessao(sessao);
  return registros.filter((r) =>
    (colaborador !== null && Number(r.nr_seq_solicitante) === colaborador) || String(r.ds_usuario_criacao ?? "") === sessao.nomeUsuario
  );
}

/**
 * Executa uma ação do menu de contexto (Controle de Cópias), numa só transação: muda o status
 * (e a data do status) da solicitação e/ou da cópia. `exigirPermissao` confere a permissão da ação.
 */
export async function executarAcaoCopia(
  sessao: Sessao, colecao: "solicitacao_copia" | "copia", nr: number, acao: string,
  exigirPermissao: (permissao: string) => Promise<void>
): Promise<{ solicitacao?: Registro | null; copia?: Registro | null }> {
  const defs = colecao === "solicitacao_copia" ? ACOES_SOLICITACAO : ACOES_COPIA;
  const def = (defs as { acao: string; permissao: string; de: readonly string[] }[]).find((d) => d.acao === acao);
  if (!def) throw new ErroValidacao("Ação desconhecida.");
  await exigirPermissao(def.permissao);
  // Lidos fora da transação (não dependem dela).
  const entregaSemConfirmacao = acao === "entregar" ? await parametroSim("copia_param_entrega_sem_confirmacao") : false;
  const encarregado = acao === "assumir" ? await colaboradorDaSessao(sessao) : null;
  const agora = new Date().toISOString();

  return emTransacao(sessao, async (ops) => {
    const atual = await ops.linha(colecao, nr);
    if (!atual) throw new ErroValidacao("O registro não existe mais.");
    if (!def.de.includes(String(atual.ie_status ?? ""))) {
      throw new ErroValidacao("A ação não vale para o status atual do registro. Atualize a lista e tente de novo.");
    }

    if (colecao === "solicitacao_copia") {
      switch (acao as AcaoSolicitacao) {
        case "cancelar":
          return { solicitacao: await ops.atualizar(colecao, nr, { ie_status: "C", dt_cancelamento: agora }) };
        case "negar":
          return { solicitacao: await ops.atualizar(colecao, nr, { ie_status: "N", dt_negado: agora }) };
        case "assumir": {
          // "Em andamento" já é preenchido ao assumir, na solicitação e na cópia (mesmo valor).
          const solicitacao = await ops.atualizar(colecao, nr, { ie_status: "A", nr_seq_encarregado: encarregado, dt_andamento: agora });
          const copia: Registro = {
            nr_seq_solicitacao: nr,
            ie_status: "A",
            ds_copia: atual.ds_solicitacao ?? null,
            dt_recebimento: agora,
            dt_andamento: agora,
            nr_seq_encarregado: encarregado,
          };
          for (const c of CAMPOS_SOLICITACAO_NA_COPIA) copia[c] = atual[c] ?? null;
          return { solicitacao, copia: await ops.criar("copia", copia) };
        }
        case "confirmar_recebimento": {
          const solicitacao = await ops.atualizar(colecao, nr, { ie_status: "R", dt_recebimento: agora });
          const { rows } = await query<{ nr_sequencia: string; ie_status: string | null }>(
            "select nr_sequencia, ie_status from copia where nr_seq_solicitacao = $1", [nr]
          );
          const copia = rows[0] && rows[0].ie_status === "AC"
            ? await ops.atualizar("copia", Number(rows[0].nr_sequencia), { ie_status: "E" })
            : undefined;
          return { solicitacao, copia };
        }
      }
    }

    // Cópia: a solicitação de origem (se houver) acompanha o status.
    const nrSolicitacao = atual.nr_seq_solicitacao == null ? null : Number(atual.nr_seq_solicitacao);
    let dadosCopia: Registro;
    let dadosSolicitacao: Registro | null = null;
    switch (acao as AcaoCopia) {
      case "andamento":
        // A solicitação recebe o mesmo "Em andamento" da cópia.
        dadosCopia = { ie_status: "EA", dt_andamento: agora };
        dadosSolicitacao = { ie_status: "EA", dt_andamento: agora };
        break;
      case "cancelar_copia":
        dadosCopia = { ie_status: "C", dt_cancelamento: agora };
        dadosSolicitacao = { ie_status: "C", dt_cancelamento: agora };
        break;
      case "impresso":
        dadosCopia = { ie_status: "I", dt_impressao: agora };
        dadosSolicitacao = { ie_status: "I", dt_impressao: agora };
        break;
      default: {
        // Entregar: com confirmação de recebimento (padrão), a cópia aguarda a confirmação do
        // solicitante; sem ela (parâmetro) ou sem solicitação, já fica Entregue.
        const comConfirmacao = !entregaSemConfirmacao && nrSolicitacao !== null;
        dadosCopia = { ie_status: comConfirmacao ? "AC" : "E", dt_entrega: agora };
        dadosSolicitacao = comConfirmacao ? { ie_status: "CR" } : { ie_status: "R", dt_recebimento: agora };
      }
    }
    const copia = await ops.atualizar("copia", nr, dadosCopia);
    const solicitacao = nrSolicitacao !== null ? await ops.atualizar("solicitacao_copia", nrSolicitacao, dadosSolicitacao) : undefined;
    return { copia, solicitacao };
  });
}
