#!/usr/bin/env node
/**
 * Seeder — o que já vem com o sistema (PostgreSQL + Storage)
 *
 * Numa transação só:
 *   - perfil  → 'Quasar': todas as funções, sempre (o sistema ignora o config_funcoes dele e
 *               libera tudo, inclusive funções criadas no futuro). Ninguém o altera nem exclui.
 *   - usuario → 'quasar' (usuário alternativo 'quasar', senha 'quasarquasar' em SHA-256, o
 *               formato do login), com o perfil 'Quasar' (também como ativo), Base de
 *               Conhecimento, Central de Suporte, Parâmetros da Função e Ver auditoria.
 *               Ninguém o altera nem exclui.
 *   - aviso   → "Esqueceu sua senha?" e "Política de Privacidade"
 *               (scripts/dados/aviso-*.html).
 *   - imagem  → 'Logo Quasar - Colorida' (scripts/dados/logo-quasar-colorida.png, enviada ao
 *               Storage). Não pode ser alterada nem excluída.
 *   - Cadastros Gerais → scripts/dados/cadastros-gerais.json.
 *   - Parâmetros (Administração do Sistema > Parâmetros) → cores dos status de Cópias,
 *               Períodos letivos, Ativos e Manutenções, e os tipos de arquivo para anexo das Cópias,
 *               dos Alunos e dos Colaboradores.
 *   - Regras do Sistema → "Tempo de duração de toasts" = 5 segundos (só se estiver vazio).
 * Os nomes protegidos ('quasar', 'Quasar' e o caminho da logo) são os mesmos de
 * src/lib/registrosProtegidos.ts.
 *
 * IDEMPOTENTE: o que já existe não é recriado (perfil, usuário e imagem pelo nome/caminho;
 * aviso se já houver; cada tabela de Cadastros Gerais e cada parâmetro só se estiver vazio).
 *
 * Uso:
 *   npm run seed                      → homologação (.env.local)
 *   npm run seed:producao             → produção (.env.producao)
 *   node --env-file=.env.local scripts/seed.mjs --dry-run   → só mostra o que seria feito (desfaz no fim; não envia a imagem)
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { ajustarSequencia, auditarCriacao, conectar, encerrarComErro, storage, textoDoErro } from "./lib/conexao.mjs";

const DRY_RUN = process.argv.includes("--dry-run");

/* Implantação: usuário e data de criação dos registros do seeder */
const USUARIO_IMPLANTACAO = "implantacao";
/** Data fixa dos registros da implantação: 01/01/2026 às 00:00:00 (horário de Brasília). */
const DATA_IMPLANTACAO = new Date("2026-01-01T00:00:00-03:00").toISOString();
const controle = {
  dt_criacao: DATA_IMPLANTACAO,
  dt_alteracao: DATA_IMPLANTACAO,
  ds_usuario_criacao: USUARIO_IMPLANTACAO,
  ds_usuario_alteracao: USUARIO_IMPLANTACAO,
};

const PERFIL_QUASAR = "Quasar";
const USUARIO_QUASAR = { ds_usuario: "quasar", ds_usuario_alternativo: "quasar", senha: "quasarquasar" };
const IMAGEM_LOGO = {
  ds_imagem: "Logo Quasar - Colorida",
  arquivoLocal: "scripts/dados/logo-quasar-colorida.png",
  caminho: "images/logo-quasar-colorida.png",
  mime: "image/png",
};
/* Funções do sistema (SectionType em src/app/page.tsx). O perfil Quasar tem todas, mesmo as futuras. */
const TODAS_FUNCOES = ["pessoaFisica", "administracaoSistema", "cadastrosGerais", "estruturaAcademica", "patrimonio", "relatorio", "logs", "controleCopias"];

/* Cadastros Gerais: tabelas e colunas aceitas no arquivo (as de controle o seeder preenche). */
const ARQUIVO_CG = "scripts/dados/cadastros-gerais.json";
const COLUNAS_CG = /^(nr_sequencia|ds_[a-z_]+|sg_[a-z_]+|qt_[a-z_]+|nr_cbo|ie_status)$/;
const TABELAS_CG = new Set([
  "cargo", "combustivel", "cor_raca", "estado_civil", "formato_papel", "grau_parentesco", "localizacao",
  "logradouro", "marca", "modalidade_ensino", "orgao_emissor", "profissao", "sexo", "sistema_operacional",
  "tipo_papel", "vinculo_contratual",
]);

/**
 * Parâmetros da função (uma linha, nr_sequencia 1): cor do status em cd_cor; listas em ds_regra.
 * Tipos de arquivo das Cópias na ordem de EXTENSOES_ARQUIVO_COPIA (src/lib/copiaArquivoUtils.ts).
 */
const PARAMETROS = [
  { tabela: "copia_param_cor_aguardando", cd_cor: "#ffab00", rotulo: "Cópias: cor do status Aguardando" },
  { tabela: "copia_param_cor_cancelado", cd_cor: "#d50000", rotulo: "Cópias: cor do status Cancelado" },
  { tabela: "copia_param_cor_andamento", cd_cor: "#ea80fc", rotulo: "Cópias: cor do status Em andamento" },
  { tabela: "copia_param_cor_impresso", cd_cor: "#2979ff", rotulo: "Cópias: cor do status Impresso" },
  { tabela: "copia_param_cor_aguardando_confirmacao", cd_cor: "#06b6d4", rotulo: "Cópias: cor do status Aguardando confirmação" },
  { tabela: "copia_param_cor_entregue", cd_cor: "#00c853", rotulo: "Cópias: cor do status Entregue" },
  { tabela: "solicitacao_copia_param_cor_solicitado", cd_cor: "#a6a6a6", rotulo: "Solicitações: cor do status Solicitado" },
  { tabela: "solicitacao_copia_param_cor_negado", cd_cor: "#000000", rotulo: "Solicitações: cor do status Negado" },
  { tabela: "solicitacao_copia_param_cor_cancelado", cd_cor: "#d50000", rotulo: "Solicitações: cor do status Cancelado" },
  { tabela: "solicitacao_copia_param_cor_aguardando", cd_cor: "#ffab00", rotulo: "Solicitações: cor do status Aguardando" },
  { tabela: "solicitacao_copia_param_cor_andamento", cd_cor: "#ea80fc", rotulo: "Solicitações: cor do status Em andamento" },
  { tabela: "solicitacao_copia_param_cor_impresso", cd_cor: "#2979ff", rotulo: "Solicitações: cor do status Impresso" },
  { tabela: "solicitacao_copia_param_cor_confirmar_recebimento", cd_cor: "#06b6d4", rotulo: "Solicitações: cor do status Confirmar recebimento" },
  { tabela: "solicitacao_copia_param_cor_recebido", cd_cor: "#00c853", rotulo: "Solicitações: cor do status Recebido" },
  { tabela: "copia_param_tipos_arquivo", ds_regra: "pdf,doc,docx,txt,xls,xlsx,csv,ppt,pptx,jpg,jpeg,png", rotulo: "Cópias: tipos de arquivo para anexo" },
  { tabela: "aluno_param_tipos_arquivo", ds_regra: "pdf,doc,docx,txt,xls,xlsx,csv,ppt,pptx,jpg,jpeg,png", rotulo: "Alunos: tipos de arquivo para anexo" },
  { tabela: "colaborador_param_tipos_arquivo", ds_regra: "pdf,doc,docx,txt,xls,xlsx,csv,ppt,pptx,jpg,jpeg,png", rotulo: "Colaboradores: tipos de arquivo para anexo" },
  { tabela: "periodo_letivo_param_cor_andamento", cd_cor: "#00c853", rotulo: "Período letivo: cor do status Em andamento" },
  { tabela: "periodo_letivo_param_cor_encerrado", cd_cor: "#d50000", rotulo: "Período letivo: cor do status Encerrado" },
  { tabela: "ativo_param_cor_descartado", cd_cor: "#000000", rotulo: "Ativo: cor do status Descartado" },
  { tabela: "ativo_param_cor_estoque", cd_cor: "#448aff", rotulo: "Ativo: cor do status Estoque" },
  { tabela: "ativo_param_cor_manutencao", cd_cor: "#ffab00", rotulo: "Ativo: cor do status Manutenção" },
  { tabela: "ativo_param_cor_operacional", cd_cor: "#00c853", rotulo: "Ativo: cor do status Operacional" },
  { tabela: "manutencao_param_cor_cancelada", cd_cor: "#d50000", rotulo: "Manutenção: cor do status Cancelada" },
  { tabela: "manutencao_param_cor_concluida", cd_cor: "#00c853", rotulo: "Manutenção: cor do status Concluída" },
  { tabela: "manutencao_param_cor_andamento", cd_cor: "#ffab00", rotulo: "Manutenção: cor do status Em andamento" },
];

const fazer = (verbo) => (DRY_RUN ? `${verbo.endsWith("s") ? "seriam" : "seria"} ${verbo}` : verbo);

/**
 * Próximo número da tabela, calculado aqui (e não pela sequência do banco): uma
 * sequência não volta atrás quando o --dry-run desfaz a transação, então usá-la
 * faria a gravação real pular números.
 */
async function proximoNumero(db, tabela) {
  const { rows } = await db.query(`select coalesce(max(nr_sequencia), 0) + 1 as n from ${tabela}`);
  return Number(rows[0].n);
}

/** Insere um registro (com as colunas de controle), grava a auditoria e devolve o nr_sequencia. */
async function inserir(db, tabela, dados, { auditoria = dados } = {}) {
  const linha = { nr_sequencia: dados.nr_sequencia ?? (await proximoNumero(db, tabela)), ...dados, ...controle };
  const nomes = Object.keys(linha);
  const { rows } = await db.query(
    `insert into ${tabela} (${nomes.join(", ")}) values (${nomes.map((_, i) => `$${i + 1}`).join(", ")}) returning nr_sequencia`,
    nomes.map((n) => linha[n])
  );
  const nr = Number(rows[0].nr_sequencia);
  await auditarCriacao(db, tabela, nr, USUARIO_IMPLANTACAO, DATA_IMPLANTACAO, { nr_sequencia: nr, ...auditoria, ...controle });
  return nr;
}

async function semearPerfil(db) {
  const { rows } = await db.query("select nr_sequencia from perfil where lower(btrim(ds_perfil)) = lower($1) order by nr_sequencia limit 1", [PERFIL_QUASAR]);
  if (rows[0]) {
    console.log(`ℹ️  perfil: ${PERFIL_QUASAR} já existe (${rows[0].nr_sequencia})`);
    return Number(rows[0].nr_sequencia);
  }
  const nr = await inserir(db, "perfil", {
    ds_perfil: PERFIL_QUASAR,
    ds_observacao: "Perfil do sistema: acesso a todas as funções. Não pode ser alterado.",
    ie_status: "A",
    config_funcoes: JSON.stringify(TODAS_FUNCOES),
  });
  console.log(`✅ perfil: ${PERFIL_QUASAR} ${fazer("inserido")} (${nr})`);
  return nr;
}

async function semearUsuario(db, perfilSeq) {
  const { rows } = await db.query("select nr_sequencia from usuario where lower(btrim(ds_usuario)) = $1 limit 1", [USUARIO_QUASAR.ds_usuario]);
  if (rows[0]) {
    console.log(`ℹ️  usuario: ${USUARIO_QUASAR.ds_usuario} já existe (${rows[0].nr_sequencia})`);
    return;
  }
  const dados = {
    ds_usuario: USUARIO_QUASAR.ds_usuario,
    ds_usuario_alternativo: USUARIO_QUASAR.ds_usuario_alternativo,
    ds_observacao: "Usuário do sistema. Não pode ser alterado.",
    ie_status: "A",
    ie_base_conhecimento: "S",
    ie_central_suporte: "S",
    ie_parametros_funcao: "S",
    ie_ver_auditoria: "S",
    config_perfis: JSON.stringify([perfilSeq]),
    config_perfil_ativo: String(perfilSeq),
  };
  // SHA-256 em hexadecimal — mesmo formato conferido no login (src/lib/server/senha.ts).
  const ds_senha = createHash("sha256").update(USUARIO_QUASAR.senha).digest("hex");
  // A auditoria nunca guarda a senha.
  const nr = await inserir(db, "usuario", { ...dados, ds_senha }, { auditoria: dados });
  console.log(`✅ usuario: ${USUARIO_QUASAR.ds_usuario} ${fazer("inserido")} (${nr}) com o perfil ${PERFIL_QUASAR} (${perfilSeq})`);
}

async function semearAviso(db) {
  const { rows } = await db.query("select count(*)::int as n from aviso");
  if (rows[0].n > 0) {
    console.log("ℹ️  aviso: já existe");
    return;
  }
  await inserir(db, "aviso", {
    nr_sequencia: 1,
    ds_esqueceu_senha: readFileSync("scripts/dados/aviso-esqueceu-senha.html", "utf8").replace(/\r\n/g, "\n").trim(),
    ds_politica_privacidade: readFileSync("scripts/dados/aviso-politica-privacidade.html", "utf8").replace(/\r\n/g, "\n").trim(),
  });
  console.log(`✅ aviso: Esqueceu sua senha? e Política de Privacidade ${fazer("inseridos")}`);
}

/** Cadastro da logo; o arquivo vai ao Storage antes do COMMIT (devolve o envio pendente). */
async function semearImagem(db) {
  const { rows } = await db.query("select nr_sequencia from imagem where ds_caminho_storage = $1", [IMAGEM_LOGO.caminho]);
  if (rows[0]) {
    console.log(`ℹ️  imagem: ${IMAGEM_LOGO.ds_imagem} já existe (${rows[0].nr_sequencia})`);
    return null;
  }
  const bytes = readFileSync(IMAGEM_LOGO.arquivoLocal);
  const nr = await inserir(db, "imagem", {
    ds_imagem: IMAGEM_LOGO.ds_imagem,
    ie_arquivo: IMAGEM_LOGO.caminho,
    ds_arquivo: IMAGEM_LOGO.caminho.split("/").pop(),
    ds_mime: IMAGEM_LOGO.mime,
    nr_tamanho: bytes.length,
    ds_caminho_storage: IMAGEM_LOGO.caminho,
  });
  console.log(`✅ imagem: ${IMAGEM_LOGO.ds_imagem} ${fazer("inserida")} (${nr})`);
  return bytes;
}

async function semearCadastrosGerais(db) {
  const { colecoes } = JSON.parse(readFileSync(ARQUIVO_CG, "utf8"));
  let total = 0;
  for (const [tabela, itens] of Object.entries(colecoes)) {
    if (!TABELAS_CG.has(tabela)) throw new Error(`Tabela não permitida em ${ARQUIVO_CG}: ${tabela}`);
    const { rows } = await db.query(`select count(*)::int as n from ${tabela}`);
    if (rows[0].n > 0) {
      console.log(`ℹ️  ${tabela.padEnd(20)} já tem ${rows[0].n} registro(s) — pulada`);
      continue;
    }
    // Inserção em lote: uma consulta para os registros e outra para a auditoria.
    const linhas = itens.map((item) => {
      const invalida = Object.keys(item).find((c) => !COLUNAS_CG.test(c));
      if (invalida) throw new Error(`${tabela}: coluna não permitida no arquivo: ${invalida}`);
      return { ...item, ...controle };
    });
    const nomes = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
    const valores = [];
    const tuplas = linhas.map((l) => `(${nomes.map((n) => { valores.push(l[n] ?? null); return "$" + valores.length; }).join(", ")})`);
    await db.query(`insert into ${tabela} (${nomes.join(", ")}) values ${tuplas.join(", ")}`, valores);
    await db.query(
      `insert into log_auditoria (ds_colecao, nr_seq_registro, nr_seq_usuario, usuario_nome, acao, "timestamp", detalhes)
       select $1, (d->>'nr_sequencia')::bigint, null, $2, 'create', $3, d from jsonb_array_elements($4::jsonb) as d`,
      [tabela, USUARIO_IMPLANTACAO, DATA_IMPLANTACAO, JSON.stringify(linhas)]
    );
    await ajustarSequencia(db, tabela);
    console.log(`✅ ${tabela.padEnd(20)} ${itens.length} registro(s) ${fazer("inseridos")}`);
    total += itens.length;
  }
  return total;
}

async function semearParametros(db) {
  for (const { tabela, rotulo, ...valores } of PARAMETROS) {
    const { rows } = await db.query(`select count(*)::int as n from ${tabela}`);
    if (rows[0].n > 0) {
      console.log(`ℹ️  parâmetro: ${rotulo} já existe`);
      continue;
    }
    await inserir(db, tabela, { nr_sequencia: 1, ...valores });
    await ajustarSequencia(db, tabela);
    console.log(`✅ parâmetro: ${rotulo} ${fazer("inserido")} (${valores.cd_cor ?? valores.ds_regra})`);
  }
}

/** Regras do Sistema (registro único de configuracao_sistema): valores que já vêm com o sistema. */
const REGRAS = [{ regra: "tempo_toast", coluna: "qt_segundos_toast", valor: 5, rotulo: "Tempo de duração de toasts (segundos)" }];

/**
 * Cada regra só é gravada se estiver vazia. O log de auditoria leva a regra (coluna regra),
 * como os gravados pela tela, para aparecer no histórico dela.
 */
async function semearRegras(db) {
  for (const { regra, coluna, valor, rotulo } of REGRAS) {
    const { rows } = await db.query("select * from configuracao_sistema where nr_sequencia = 1");
    const atual = rows[0];
    if (atual && atual[coluna] !== null && atual[coluna] !== undefined) {
      console.log(`ℹ️  regra: ${rotulo} já configurada (${atual[coluna]})`);
      continue;
    }
    let detalhes;
    if (!atual) {
      const linha = { nr_sequencia: 1, [coluna]: valor, ...controle };
      const nomes = Object.keys(linha);
      await db.query(`insert into configuracao_sistema (${nomes.join(", ")}) values (${nomes.map((_, i) => `$${i + 1}`).join(", ")})`, nomes.map((n) => linha[n]));
      await ajustarSequencia(db, "configuracao_sistema");
      detalhes = linha;
    } else {
      const { rows: alterado } = await db.query(
        `update configuracao_sistema set ${coluna} = $1, dt_alteracao = $2, ds_usuario_alteracao = $3 where nr_sequencia = 1 returning *`,
        [valor, DATA_IMPLANTACAO, USUARIO_IMPLANTACAO]
      );
      detalhes = alterado[0];
    }
    await db.query(
      `insert into log_auditoria (ds_colecao, nr_seq_registro, nr_seq_usuario, usuario_nome, acao, "timestamp", detalhes, regra)
       values ('configuracao_sistema', 1, null, $1, $2, $3, $4::jsonb, $5)`,
      [USUARIO_IMPLANTACAO, atual ? "update" : "create", DATA_IMPLANTACAO, JSON.stringify(detalhes), regra]
    );
    console.log(`✅ regra: ${rotulo} ${fazer("gravada")} (${valor})`);
  }
}

console.log(`🌱 Seeder — o que já vem com o sistema${DRY_RUN ? " (dry-run)" : ""}`);
// Chave do Storage conferida antes de qualquer gravação (a logo vai para lá).
const st = DRY_RUN ? null : storage(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, "o arquivo .env usado");
const db = await conectar();
try {
  await db.query("BEGIN");
  const perfilSeq = await semearPerfil(db);
  await semearUsuario(db, perfilSeq);
  await semearAviso(db);
  const logo = await semearImagem(db);
  const totalCg = await semearCadastrosGerais(db);
  await semearParametros(db);
  await semearRegras(db);
  for (const t of ["perfil", "usuario", "aviso", "imagem"]) await ajustarSequencia(db, t);
  if (DRY_RUN) {
    await db.query("ROLLBACK");
    console.log(`\n👀 Dry-run concluído (${totalCg} registro(s) de Cadastros Gerais). Nada foi gravado nem enviado.`);
  } else {
    // A logo vai ao Storage antes do COMMIT: se o envio falhar, nada é gravado.
    if (logo) {
      await st.enviar(IMAGEM_LOGO.caminho, logo, IMAGEM_LOGO.mime);
      console.log(`☁️  Storage: ${IMAGEM_LOGO.caminho} enviada`);
    }
    await db.query("COMMIT");
    console.log(`\n🎉 Concluído! Entre com o usuário ${USUARIO_QUASAR.ds_usuario}.`);
  }
} catch (erro) {
  await db.query("ROLLBACK").catch(() => undefined);
  encerrarComErro(`Erro ao executar o seeder (${erro?.code ?? "sem código"}): ${textoDoErro(erro)}. Nada foi gravado.`);
} finally {
  await db.end().catch(() => undefined);
}
