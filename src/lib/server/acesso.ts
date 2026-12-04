import "server-only";
import { query } from "@/lib/db";
import { parsePermissoesConfigMigrada, temPermissao, type PermissoesConfig } from "@/lib/permissoesUtils";
import type { Registro } from "@/lib/server/esquema";
import { ErroAcesso } from "@/lib/server/http";
import type { PerfilEmUso } from "@/lib/server/repositorio";
import type { Sessao } from "@/lib/server/sessao";
import { ehImagemProtegida, ehPerfilQuasar, ehUsuarioQuasar } from "@/lib/registrosProtegidos";
import { PERMISSAO_DOCUMENTO } from "@/lib/documentoUtils";
import { tipoDoCaminho } from "@/lib/server/storageDocumentos";
import { prepararEscritaCopia, prepararEscritaSolicitacao } from "@/lib/server/regrasCopia";

/**
 * Regras de acesso aplicadas no servidor nesta etapa (as mesmas que a tela já
 * aplicava, agora sem depender do navegador):
 *   - o usuário 'quasar', o perfil 'Quasar' e a logo do sistema (registros que já vêm
 *     com o sistema, src/lib/registrosProtegidos.ts) não podem ser alterados nem excluídos;
 *   - o perfil 'Quasar' libera todas as permissões, sempre;
 *   - gerir usuários e perfis exige a permissão correspondente do perfil ativo.
 * PENDÊNCIA: checagem por função/permissão nas demais tabelas.
 */

/** Usuário 'quasar': acesso total sem perfis e o único que usa o perfil 'Quasar'. */
export function ehAdministrador(usuario: Registro | null | undefined): boolean {
  return ehUsuarioQuasar(usuario);
}

function ehPerfilAdministrador(perfil: Registro | null | undefined): boolean {
  return ehPerfilQuasar(perfil);
}

/** nr_sequencia dos perfis delegados ao usuário (config_perfis). */
export function perfisDoUsuario(usuario: Registro): number[] {
  let bruto: unknown = usuario.config_perfis;
  if (typeof bruto === "string") {
    try {
      bruto = JSON.parse(bruto);
    } catch {
      return [];
    }
  }
  return Array.isArray(bruto) ? bruto.filter((v) => typeof v === "number") : [];
}

/** Perfis vinculados e ativos do usuário, na mesma ordem que a tela usa (alfabética). */
async function perfisVinculados(sessao: Sessao): Promise<Registro[]> {
  const ids = perfisDoUsuario(sessao.usuario);
  if (ids.length === 0) return [];
  const { rows } = await query<Registro>("select * from perfil where nr_sequencia = any($1::bigint[])", [ids]);
  const admin = ehAdministrador(sessao.usuario);
  return rows
    .filter((p) => String(p.ie_status ?? "").toUpperCase() === "A" && (admin || !ehPerfilAdministrador(p)))
    .sort((a, b) => String(a.ds_perfil ?? "").localeCompare(String(b.ds_perfil ?? ""), "pt-BR"));
}

/** Permissões do perfil ativo (config_perfil_ativo, ou o primeiro vinculado). null = administrador sem perfis: tudo liberado. */
async function permissoesAtivas(sessao: Sessao): Promise<PermissoesConfig | null> {
  const perfis = await perfisVinculados(sessao);
  if (perfis.length === 0) return ehAdministrador(sessao.usuario) ? null : {};
  const nrAtivo = Number(sessao.usuario.config_perfil_ativo);
  const ativo = perfis.find((p) => Number(p.nr_sequencia) === nrAtivo) ?? perfis[0];
  // Perfil Quasar: tudo liberado, inclusive permissões criadas no futuro.
  if (ehPerfilAdministrador(ativo)) return null;
  const bruto = ativo.config_permissoes;
  const texto = bruto == null ? null : typeof bruto === "string" ? bruto : JSON.stringify(bruto);
  const versao = ativo.config_permissoes_v == null ? undefined : Number(ativo.config_permissoes_v);
  return parsePermissoesConfigMigrada(texto, versao);
}

/**
 * Exige que a função esteja liberada no perfil ativo (config_funcoes) e que a
 * permissão esteja concedida nela — as mesmas regras da tela. Sem perfis
 * vinculados, a tela libera tudo, e aqui também.
 */
export async function exigirPermissaoDaFuncao(sessao: Sessao, funcao: string, permissao: string): Promise<void> {
  const perfis = await perfisVinculados(sessao);
  if (perfis.length > 0) {
    const nrAtivo = Number(sessao.usuario.config_perfil_ativo);
    const ativo = perfis.find((p) => Number(p.nr_sequencia) === nrAtivo) ?? perfis[0];
    let funcoes: unknown = ativo.config_funcoes;
    if (typeof funcoes === "string") {
      try { funcoes = JSON.parse(funcoes); } catch { funcoes = []; }
    }
    if (!Array.isArray(funcoes) || !funcoes.includes(funcao)) {
      throw new ErroAcesso("Você não tem permissão para esta operação.");
    }
  }
  const config = await permissoesAtivas(sessao);
  if (config !== null && !temPermissao(config, funcao, permissao)) {
    throw new ErroAcesso("Você não tem permissão para esta operação.");
  }
}

/** Como exigirPermissaoDaFuncao, mas responde em vez de recusar. */
export async function temPermissaoDaFuncao(sessao: Sessao, funcao: string, permissao: string): Promise<boolean> {
  try {
    await exigirPermissaoDaFuncao(sessao, funcao, permissao);
    return true;
  } catch (e) {
    if (e instanceof ErroAcesso) return false;
    throw e;
  }
}

async function exigirPermissao(sessao: Sessao, permissao: string) {
  const config = await permissoesAtivas(sessao);
  if (config !== null && !temPermissao(config, "administracaoSistema", permissao)) {
    throw new ErroAcesso("Você não tem permissão para esta operação.");
  }
}

/** Tabelas com regra própria de escrita (exigirAcessoEscrita); nas demais, basta a sessão. */
export const TABELAS_COM_REGRA_DE_ESCRITA = new Set(["usuario", "perfil", "imagem", "relatorio", "relatorio_banda", "relatorio_banda_elemento", "relatorio_parametro", "aluno_anexo", "colaborador_anexo", "colaborador_coordenador", "copia", "solicitacao_copia"]);

/**
 * Relatório de origem Quasar ('Q'): desenvolvido pela equipe do Quasar, não pode ser
 * alterado nem excluído — nem as bandas, os elementos e os parâmetros dele. Pela tela,
 * ninguém cria um relatório com essa origem.
 */
async function exigirRelatorioAlteravel(tabela: string, operacao: "criar" | "atualizar" | "excluir", atual: Registro | null, dados?: Registro): Promise<void> {
  if (tabela === "relatorio") {
    if (operacao !== "criar" && String(atual?.ie_origem ?? "") === "Q") {
      throw new ErroAcesso(`Relatório de origem Quasar não pode ser ${operacao === "excluir" ? "excluído" : "alterado"}.`);
    }
    if (operacao !== "excluir" && dados && "ie_origem" in dados && String(dados.ie_origem ?? "") === "Q") {
      throw new ErroAcesso("A origem Quasar é reservada aos relatórios do Quasar.");
    }
    return;
  }
  // Banda, elemento e parâmetro: vale a origem do relatório deles.
  const nrRelatorio = atual?.nr_seq_relatorio ?? dados?.nr_seq_relatorio;
  if (nrRelatorio === null || nrRelatorio === undefined || nrRelatorio === "") return;
  const { rows } = await query<{ ie_origem: string | null }>("select ie_origem from relatorio where nr_sequencia = $1", [Number(nrRelatorio)]);
  if (rows[0]?.ie_origem === "Q") {
    throw new ErroAcesso("Os itens de um relatório de origem Quasar não podem ser alterados nem excluídos.");
  }
}

/** Confere se o usuário logado pode gravar/excluir em `usuario`, `perfil` e nas bandas/parâmetros dos relatórios. Demais tabelas: basta a sessão. */
export async function exigirAcessoEscrita(
  sessao: Sessao, tabela: string, operacao: "criar" | "atualizar" | "excluir",
  atual: Registro | null, dados?: Registro
): Promise<void> {
  // O usuário 'quasar', o perfil 'Quasar' e a logo do sistema já vêm com o sistema:
  // ninguém os altera nem exclui, nem o próprio usuário 'quasar'.
  if (tabela === "imagem") {
    if (ehImagemProtegida(atual)) throw new ErroAcesso("A imagem do sistema não pode ser alterada nem excluída.");
  } else if (tabela === "usuario") {
    const ehProprio = atual != null && Number(atual.nr_sequencia) === sessao.nrUsuario;
    const chaves = Object.keys(dados ?? {});
    // Trocar a própria senha (menu do usuário) é sempre permitido, inclusive ao administrador.
    if (operacao === "atualizar" && ehProprio && chaves.length === 1 && chaves[0] === "ds_senha") return;
    if (ehAdministrador(atual)) throw new ErroAcesso("O usuário quasar não pode ser alterado.");
    if (operacao !== "excluir" && ehAdministrador(dados)) throw new ErroAcesso("Nome de usuário reservado.");
    await exigirPermissao(sessao, "acessar_usuarios");
  } else if (tabela === "perfil") {
    // Migração automática da versão das permissões, feita pela tela de qualquer usuário.
    const chaves = Object.keys(dados ?? {}).sort().join(",");
    if (operacao === "atualizar" && chaves === "config_permissoes,config_permissoes_v" && !ehPerfilAdministrador(atual)) return;
    if (ehPerfilAdministrador(atual)) throw new ErroAcesso("O perfil Quasar não pode ser alterado.");
    if (operacao !== "excluir" && ehPerfilAdministrador(dados)) throw new ErroAcesso("Nome de perfil reservado.");
    await exigirPermissao(sessao, "acessar_perfis");
  } else if (tabela === "aluno_anexo" || tabela === "colaborador_anexo") {
    // Anexos (Alunos/Colaboradores > Anexos): exige a permissão e, se houver arquivo,
    // que ele tenha sido enviado pela rota /api/documentos/arquivo, na pasta do mesmo tipo.
    const tipo = tabela === "aluno_anexo" ? "aluno" : "colaborador";
    await exigirPermissaoDaFuncao(sessao, "pessoaFisica", PERMISSAO_DOCUMENTO[tipo]);
    const arquivo = dados && "ie_arquivo" in dados ? String(dados.ie_arquivo ?? "") : "";
    if (operacao !== "excluir" && arquivo !== "" && tipoDoCaminho(arquivo) !== tipo) {
      throw new ErroAcesso("Arquivo do documento inválido. Envie o arquivo novamente.");
    }
  } else if (tabela === "colaborador_coordenador") {
    // Colaboradores > Coordenador: o que o coordenador lidera (curso ou equipe).
    await exigirPermissaoDaFuncao(sessao, "pessoaFisica", "coordenador_colaborador");
  } else if (tabela === "solicitacao_copia") {
    // Controle de Cópias > Solicitações: status, datas e solicitante são do sistema (src/lib/server/regrasCopia.ts).
    await prepararEscritaSolicitacao(sessao, operacao, atual, dados);
  } else if (tabela === "copia") {
    await prepararEscritaCopia(sessao, operacao, atual, dados);
  } else if (tabela === "relatorio") {
    await exigirRelatorioAlteravel(tabela, operacao, atual, dados);
  } else if (tabela === "relatorio_banda" || tabela === "relatorio_banda_elemento" || tabela === "relatorio_parametro") {
    // A banda guarda o SQL executado pelo relatório: só quem configura bandas grava.
    await exigirPermissaoDaFuncao(sessao, "relatorio", "bandas_relatorio");
    await exigirRelatorioAlteravel(tabela, operacao, atual, dados);
  }
}

/** Perfil em uso informado pela tela ao excluir: só vale se for um perfil do próprio usuário. */
export async function perfilEmUso(sessao: Sessao, nrPerfil: number | null): Promise<PerfilEmUso | undefined> {
  if (nrPerfil == null) return undefined;
  const perfil = (await perfisVinculados(sessao)).find((p) => Number(p.nr_sequencia) === nrPerfil);
  return perfil ? { nr_sequencia: Number(perfil.nr_sequencia), ds_perfil: String(perfil.ds_perfil ?? "") } : undefined;
}
