"use client";

import { useRegistroAbertoPersistido } from "@/lib/registroAbertoPersistido";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import LoadingModal from "@/components/ui/LoadingModal";
import ResizableTable, { proximaOrdenacao, type ConfigColunasTabela, type ResizableTableColumn } from "@/components/ui/ResizableTable";
import PaginationFooter, { usePagination } from "@/components/ui/PaginationFooter";
import RotuloCampo from "@/components/ui/RotuloCampo";
import RequiredAsterisk from "@/components/ui/RequiredAsterisk";
import BotaoSalvarEAdicionar from "@/components/ui/BotaoSalvarEAdicionar";
import VisualizadorArquivoModal from "@/components/ui/VisualizadorArquivoModal";
import type { ItemNavegacao } from "@/components/ui/NavegacaoRegistros";
import { formatDate } from "@/lib/pessoaFisicaUtils";
import { elementoVisivel } from "@/lib/visibilidade";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";
import { manterNaTela } from "@/lib/posicaoNaTela";
import { setasDoDetalhe, type SetasDetalhe } from "@/lib/setasDetalhe";
import {
  PARAMETRO_TIPOS_ARQUIVO_DOCUMENTO, COLECAO_DOCUMENTO, TAMANHO_MAXIMO_DOCUMENTO, extensaoDocumentoPermitida, nomeDoDocumento, urlDeVisualizacaoDoDocumento, urlDoDocumento,
  type TipoDocumento,
} from "@/lib/documentoUtils";
import {
  atualizarDocumento, criarDocumento, enviarArquivoDocumento, excluirDocumento, observarDocumentos,
} from "@/services/documentoService";
import type { Documento } from "@/types/documento";
import type { CampoStatus } from "@/lib/camposConfigUtils";
import { api } from "@/lib/apiCliente";
import { acceptDoArquivoCopia, extensoesPermitidasCopia, EXTENSOES_COPIA_PADRAO } from "@/lib/copiaArquivoUtils";
import { obterParametro } from "@/services/parametroFuncaoService";

interface FormDocumento {
  /** Registro em edição; ausente = novo documento. */
  id?: string;
  ds_documento: string;
  /** Caminho do arquivo já salvo (edição) ou nome do arquivo escolhido (novo). */
  ie_arquivo: string;
  arquivo?: File;
}

/** Partes da barra superior que a aba Documentos define (o resto é da tela de detalhe). */
export interface BarraDocumentos {
  /** Níveis extras do menu de navegação (ex.: "Documento: 3 RG"). */
  navegacao: ItemNavegacao[];
  /** Botões à direita das abas (Adicionar ou Fechar). */
  acoes: ReactNode;
  /** Formulário aberto: a tela esconde as abas. */
  emFormulario: boolean;
  /** Com o formulário aberto, as setas navegam entre os documentos (sem ele, a tela usa as do registro pai). */
  setas?: SetasDetalhe;
}

interface DocumentosPessoaProps {
  tipo: TipoDocumento;
  /** nr_sequencia do aluno/colaborador. */
  nrDono: number;
  /** Barra superior da tela de detalhe (dropdown, setas, navegação e abas). */
  barra: (partes: BarraDocumentos) => ReactNode;
  onOpenAudit?: (colecao: string, id: string) => void;
  resolverNomeAutor?: (nome: string) => string;
  onMessage: (mensagem: string) => void;
  onSavingChange?: (saving: boolean) => void;
  confirmar: (titulo: string, mensagem: string, acao: () => void) => void;
  colunas?: ConfigColunasTabela;
  /** Regras de campos do perfil ativo (Campos x Formulários: aluno_documento / colaborador_documento). */
  campoRegras?: Record<string, CampoStatus>;
}

const CLASSE_INPUT = "w-full rounded-[3px] border border-slate-300 bg-white px-2 py-1.5 text-sm transition focus:border-[#003056] focus:outline-none";
const CLASSE_LINK = "inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2";

/**
 * Aba Documentos de Alunos e Colaboradores (duplo clique no registro): lista e formulário no
 * mesmo molde de Administração do Sistema > Imagens (Sequência, Descrição e Arquivo; o clipe
 * abre a pré-visualização, que aqui também mostra PDF, Word, planilhas e texto).
 */
export default function DocumentosPessoa({
  tipo,
  nrDono,
  barra,
  onOpenAudit,
  resolverNomeAutor = (nome) => nome,
  onMessage,
  onSavingChange,
  confirmar,
  colunas,
  campoRegras = {},
}: DocumentosPessoaProps) {
  const statusDescricao: CampoStatus = campoRegras.ds_documento ?? "N";
  const statusArquivo: CampoStatus = campoRegras.ie_arquivo ?? "N";
  const colecao = COLECAO_DOCUMENTO[tipo];
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  /** Menu de contexto (`noVer`: aberto no formulário do documento, sem a opção Ver). */
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; noVer?: boolean } | null>(null);
  const [ordem, setOrdem] = useOrdenacaoPersistida<{ coluna: string | null; asc: boolean }>(`${colecao}.lista`, { coluna: null, asc: true });
  const [form, setForm] = useState<FormDocumento | null>(null);
  // F5: o formulário aberto é reaberto depois da recarga, com o registro atualizado.
  useRegistroAbertoPersistido<Documento>({
    chave: `${colecao}.aberto`,
    escopo: String(nrDono),
    paiFixo: true,
    abertoId: form ? (form.id ?? null) : undefined,
    registros: documentos,
    pronto: !carregando,
    reabrir: (d) => (d ? abrir(d) : novo()),
  });
  const [erros, setErros] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [preview, setPreview] = useState<Documento | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  /** "Salvar e adicionar": depois de gravar, abre um documento novo. */
  const novoAposSalvarRef = useRef(false);
  /** Ctrl+Shift+S: grava e continua no formulário do registro. */
  const continuarAposSalvarRef = useRef(false);

  useEffect(() => {
    return observarDocumentos(
      tipo,
      nrDono,
      (lista) => { setDocumentos(lista); setCarregando(false); },
      () => { setCarregando(false); onMessage("Erro ao carregar registros."); }
    );
    // Recarrega só ao trocar de registro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo, nrDono]);

  useEffect(() => { onSavingChange?.(salvando); }, [salvando, onSavingChange]);

  // Parâmetro "Tipos de arquivo para anexo" (Pessoas e Relacionamentos > Parâmetros).
  const [extensoes, setExtensoes] = useState<string[]>(EXTENSOES_COPIA_PADRAO);
  useEffect(() => {
    let cancelado = false;
    obterParametro(PARAMETRO_TIPOS_ARQUIVO_DOCUMENTO[tipo])
      .then((doc) => { if (!cancelado) setExtensoes(extensoesPermitidasCopia(doc?.id ? (doc.ds_regra ?? "") : null)); })
      .catch((e) => console.error("Erro ao carregar os tipos de arquivo", e));
    return () => { cancelado = true; };
  }, [tipo]);

  // Ctrl+S salva o documento aberto (só o que está visível); Ctrl+Shift+S continua no formulário.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "s") return;
      const f = formRef.current;
      if (!f || !elementoVisivel(f)) return;
      e.preventDefault();
      if (salvando) return;
      continuarAposSalvarRef.current = e.shiftKey;
      f.requestSubmit();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [salvando]);

  const aberto = form?.id ? documentos.find((d) => d.id === form.id) : undefined;

  const ordenados = useMemo(() => {
    const coluna = ordem.coluna ?? "nr_sequencia";
    const asc = ordem.coluna ? ordem.asc : false; // padrão: mais recente primeiro
    const valor = (d: Documento): string | number => {
      if (coluna === "nr_sequencia") return d.nr_sequencia ?? 0;
      if (coluna === "ie_arquivo") return nomeDoDocumento(d.ie_arquivo);
      return String((d as unknown as Record<string, unknown>)[coluna] ?? "");
    };
    return [...documentos].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return asc ? cmp : -cmp;
    });
  }, [documentos, ordem]);

  const paginacao = usePagination(ordenados.length, `${colecao}:${nrDono}`);

  const colunasTabela: ResizableTableColumn<Documento>[] = useMemo(() => [
    // Sem largura fixa: a coluna fixa é medida pelo ícone (ResizableTable).
    { key: "preview", label: "", fixed: true, render: (d) => (
      d.ie_arquivo ? (
        <button type="button" onClick={(e) => { e.stopPropagation(); setPreview(d); }} className="cursor-pointer p-0 bg-transparent border-none flex items-center justify-center" title="Pré-visualizar documento">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
        </button>
      ) : null
    ) },
    { key: "nr_sequencia", label: "#", cellClassName: "text-right" },
    { key: "ds_documento", label: "Descrição", width: 250 },
    { key: "ie_arquivo", label: "Arquivo", width: 200, render: (d) => <span className="truncate">{nomeDoDocumento(d.ie_arquivo)}</span> },
    { key: "dt_criacao", label: "Criação", width: 160, render: (d) => (d.dt_criacao ? formatDate(d.dt_criacao) : "") },
    { key: "dt_alteracao", label: "Alteração", width: 160, render: (d) => (d.dt_alteracao ? formatDate(d.dt_alteracao) : "") },
    { key: "ds_usuario_criacao", label: "Usuário criação", width: 130 },
    { key: "ds_usuario_alteracao", label: "Usuário alteração", width: 130 },
  ], []);

  function abrir(d: Documento) {
    setSelecionadoId(d.id ?? null);
    setErros([]);
    setForm({ id: d.id, ds_documento: d.ds_documento ?? "", ie_arquivo: d.ie_arquivo ?? "" });
  }

  function novo() {
    setErros([]);
    setForm({ ds_documento: "", ie_arquivo: "" });
  }

  function fechar() {
    setErros([]);
    setForm(null);
  }

  function pedirExclusao(d: Documento) {
    confirmar("Excluir registro", `Deseja mesmo excluir o documento ${d.nr_sequencia ?? ""}?`, async () => {
      if (!d.id) return;
      try {
        await excluirDocumento(tipo, d.id);
        if (form?.id === d.id) fechar();
        onMessage("Excluído com sucesso!");
      } catch {
        onMessage("Erro ao excluir.");
      }
    });
  }

  function escolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !form) return;
    if (!extensaoDocumentoPermitida(arquivo.name, extensoes)) {
      onMessage(extensoes.length === 0
        ? "Nenhum tipo de arquivo está liberado em Pessoas e Relacionamentos > Parâmetros."
        : `Tipo de arquivo não permitido. Aceitos: ${extensoes.map((e) => `.${e}`).join(", ")}`);
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_DOCUMENTO) {
      onMessage(`O arquivo deve ter no máximo ${TAMANHO_MAXIMO_DOCUMENTO / 1024 / 1024} MB.`);
      return;
    }
    setErros((atual) => atual.filter((c) => c !== "ie_arquivo"));
    setForm({ ...form, arquivo, ie_arquivo: arquivo.name });
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Lido e zerado já no início: se a validação barrar, o próximo Salvar não abre um novo.
    const novoAposSalvar = novoAposSalvarRef.current;
    novoAposSalvarRef.current = false;
    const continuar = continuarAposSalvarRef.current;
    continuarAposSalvarRef.current = false;
    if (!form || salvando) return;
    const descricao = form.ds_documento.trim();
    // Obrigatoriedade configurada em Administração do Sistema > Campos x Formulários.
    const faltando = [
      ...(statusDescricao === "O" && !descricao ? ["ds_documento"] : []),
      ...(statusArquivo === "O" && !form.arquivo && !form.ie_arquivo ? ["ie_arquivo"] : []),
    ];
    if (faltando.length > 0) {
      setErros(faltando);
      onMessage("Preencha os campos obrigatórios.");
      return;
    }
    setErros([]);
    setSalvando(true);
    try {
      if (form.id) {
        // Documento salvo sem arquivo: o arquivo pode ser escolhido depois.
        const caminhoNovo = form.arquivo ? await enviarArquivoDocumento(tipo, form.arquivo) : undefined;
        await atualizarDocumento(tipo, form.id, { ds_documento: descricao, ...(caminhoNovo ? { ie_arquivo: caminhoNovo } : {}) });
        if (caminhoNovo && continuar) setForm({ id: form.id, ds_documento: descricao, ie_arquivo: caminhoNovo });
        onMessage("Registro alterado com sucesso!");
      } else {
        const caminho = form.arquivo ? await enviarArquivoDocumento(tipo, form.arquivo) : "";
        const id = await criarDocumento(tipo, nrDono, { ds_documento: descricao, ie_arquivo: caminho });
        setSelecionadoId(id);
        if (continuar) setForm({ id, ds_documento: descricao, ie_arquivo: caminho });
        onMessage("Registro criado com sucesso!");
      }
      if (novoAposSalvar) novo();
      else if (!continuar) fechar();
    } catch (erro) {
      console.error("Erro ao salvar documento", erro);
      onMessage(erro instanceof Error && erro.message && !/^Erro \d+$/.test(erro.message) ? `Erro ao salvar: ${erro.message}` : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const semPai = { anterior: () => {}, proxima: () => {}, temAnterior: false, temProxima: false };
  const barraSuperior = barra({
    emFormulario: !!form,
    setas: form ? setasDoDetalhe({ ordenados, emFormulario: true, abertoId: form.id, abrir, pai: semPai }) : undefined,
    navegacao: form
      ? [{ chave: "documento", texto: aberto ? `Documento: ${aberto.nr_sequencia ?? ""} ${aberto.ds_documento ?? ""}` : "Documento", onClick: fechar }]
      : [],
    acoes: form ? (
      <button type="button" onClick={fechar} className={CLASSE_LINK}>Fechar</button>
    ) : (
      <button type="button" onClick={novo} className={CLASSE_LINK}>Adicionar</button>
    ),
  });

  const nomeArquivoForm = form ? (form.arquivo ? form.arquivo.name : nomeDoDocumento(form.ie_arquivo)) : "";
  const arquivoBloqueado = statusArquivo === "D" || (!!form?.id && !!aberto?.ie_arquivo);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {barraSuperior}

      {form ? (
        /* ── Formulário do documento (igual ao de Imagens) ── */
        <form
          ref={formRef}
          onSubmit={salvar}
          className="mt-4 flex-1 flex flex-col min-h-0"
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (aberto?.id) setMenu({ id: aberto.id, x: e.clientX, y: e.clientY, noVer: true });
          }}
        >
          <div className="grid gap-[15px] sm:grid-cols-12 pt-2">
            <div className="sm:col-span-1">
              <RotuloCampo texto="Sequência" colecao={colecao} campo="nr_sequencia" />
              <input type="text" disabled value={String(aberto?.nr_sequencia ?? "")} className={`${CLASSE_INPUT} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`} />
            </div>
            <div className="sm:col-span-11">
              <RotuloCampo texto="Descrição" colecao={colecao} campo="ds_documento" prefixo={statusDescricao === "O" ? <RequiredAsterisk /> : undefined} />
              <input
                type="text"
                maxLength={255}
                value={form.ds_documento}
                disabled={statusDescricao === "D"}
                onChange={(e) => { setForm({ ...form, ds_documento: e.target.value }); setErros((a) => a.filter((c) => c !== "ds_documento")); }}
                className={`${CLASSE_INPUT} ${erros.includes("ds_documento") ? "!border-red-500" : ""} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`}
              />
            </div>
            <div className="sm:col-span-12">
              <RotuloCampo texto="Arquivo" colecao={colecao} campo="ie_arquivo" prefixo={statusArquivo === "O" ? <RequiredAsterisk /> : undefined} />
              <input type="file" ref={arquivoRef} accept={acceptDoArquivoCopia(extensoes)} className="hidden" onChange={escolherArquivo} />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => arquivoRef.current?.click()}
                  // Como em Imagens: o arquivo não é trocado depois de salvo (sem arquivo, pode ser escolhido depois).
                  disabled={arquivoBloqueado}
                  className={arquivoBloqueado
                    ? "inline-flex items-center justify-center rounded-[3px] bg-[#ddd] px-[5px] py-[5px] text-sm text-black opacity-40 cursor-pointer whitespace-nowrap"
                    : "inline-flex items-center justify-center rounded-[3px] bg-[#ddd] px-[5px] py-[5px] text-sm text-black cursor-pointer hover:bg-slate-300 whitespace-nowrap"}
                  style={{ borderTop: "1px solid transparent", borderLeft: "1px solid transparent", borderRight: "1px solid transparent", borderBottom: "1px solid #000" }}
                  aria-label="Selecionar arquivo"
                >
                  Selecionar arquivo
                </button>
                <input
                  type="text"
                  value={nomeArquivoForm}
                  disabled
                  className={`${CLASSE_INPUT} ${erros.includes("ie_arquivo") ? "!border-red-500" : ""} disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500 flex-1 min-w-0`}
                />
              </div>
            </div>
          </div>

          <div className="mt-auto pt-4">
            <div className="flex items-center justify-between gap-3">
              {aberto && (
                <div className="text-[13px] text-slate-500">
                  {([
                    ["Criado", aberto.ds_usuario_criacao, aberto.dt_criacao],
                    ["Alterado", aberto.ds_usuario_alteracao, aberto.dt_alteracao],
                  ] as const).map(([acao, autor, data], i) => (
                    <div key={acao} className={`relative group flex items-center gap-2 ${i > 0 ? "mt-1" : ""}`}>
                      <span>{acao} por {resolverNomeAutor(autor ?? "") || "-"} em {data ? formatDate(data) : "-"}</span>
                      <button
                        type="button"
                        aria-hidden="true"
                        onClick={() => aberto.id && onOpenAudit?.(colecao, aberto.id)}
                        className="botao-auditoria inline-flex h-5 w-5 items-center justify-center rounded text-[#777] bg-transparent cursor-pointer opacity-0 group-hover:opacity-100 transition-none"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10" />
                          <path d="M12 8v4" />
                          <circle cx="12" cy="16" r="0.5" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-end gap-3 ml-auto">
                <BotaoSalvarEAdicionar
                  disabled={salvando}
                  onClick={() => {
                    novoAposSalvarRef.current = true;
                    formRef.current?.requestSubmit();
                  }}
                />
                <button type="button" onClick={fechar} className="px-4 py-2.5 text-sm text-black transition rounded-[3px] border-b button-cancel cursor-pointer min-w-[96px] justify-center" style={{ backgroundColor: "#bdbdbd", borderBottomColor: "#000" }}>
                  Cancelar
                </button>
                <button type="submit" disabled={salvando} className="px-4 py-2.5 text-sm text-white transition rounded-[3px] border-b button-save cursor-pointer min-w-[96px] justify-center disabled:cursor-default disabled:opacity-40" style={{ backgroundColor: "#003056", borderBottomColor: "#000" }}>
                  Salvar
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* ── Lista de documentos (igual à de Imagens) ── */
        <div className="mt-6 flex-1 flex flex-col min-h-0">
          {carregando && <LoadingModal open message="Carregando..." />}
          {!carregando && documentos.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
              <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">Clique em &quot;Adicionar&quot; para cadastrar um documento.</p>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <ResizableTable
                  key="documentos"
                  columns={colunasTabela}
                  rows={paginacao.slice(ordenados)}
                  rowKey={(d) => d.id ?? String(d.nr_sequencia)}
                  sortColumn={ordem.coluna}
                  sortAsc={ordem.asc}
                  onSortChange={(key) => setOrdem((atual) => proximaOrdenacao(atual, key))}
                  onRowClick={(d) => setSelecionadoId((atual) => (atual === d.id ? null : d.id ?? null))}
                  onRowDoubleClick={abrir}
                  onRowContextMenu={(d, e) => {
                    e.preventDefault();
                    setSelecionadoId(d.id ?? null);
                    setMenu({ id: d.id ?? "", x: e.clientX, y: e.clientY });
                  }}
                  rowClassName={(d) => (selecionadoId === d.id ? "row-selected" : "")}
                  pinnedColumns={["preview"]}
                  {...colunas}
                />
              </div>
              <PaginationFooter
                totalRecords={ordenados.length}
                currentPage={paginacao.currentPage}
                pageSize={paginacao.pageSize}
                onPageChange={paginacao.setCurrentPage}
                onPageSizeChange={paginacao.setPageSize}
              />
            </>
          )}
        </div>
      )}

      {preview && preview.ie_arquivo && (
        <VisualizadorArquivoModal
          titulo={preview.ds_documento || nomeDoDocumento(preview.ie_arquivo)}
          nome={nomeDoDocumento(preview.ie_arquivo)}
          obterUrlPublica={async () => (await api.get<{ url: string }>(urlDeVisualizacaoDoDocumento(preview.ie_arquivo as string))).url}
          urlArquivo={urlDoDocumento(preview.ie_arquivo)}
          urlBaixar={urlDoDocumento(preview.ie_arquivo, true)}
          onClose={() => setPreview(null)}
        />
      )}

      {menu && (() => {
        const itemClasse = "w-full text-[0.8rem] text-[#222] hover:bg-[#eee] text-left bg-transparent cursor-pointer";
        const itemEstilo = { padding: "0.2rem 0.4rem" };
        const doc = documentos.find((d) => d.id === menu.id);
        if (!doc) return null;
        return (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
            <div ref={(el) => manterNaTela(el)} className="fixed z-50 min-w-[120px] border border-slate-200 bg-white p-[3px] flex flex-col gap-[3px]" style={{ left: menu.x, top: menu.y, boxShadow: "0 4px 10px rgba(0,0,0,0.18)" }}>
              {!menu.noVer && <button type="button" className={itemClasse} style={itemEstilo} onClick={() => { abrir(doc); setMenu(null); }}>Ver</button>}
              <button type="button" className={itemClasse} style={itemEstilo} onClick={() => { setMenu(null); setPreview(doc); }}>Visualizar arquivo</button>
              <button type="button" className={itemClasse} style={itemEstilo} onClick={() => { setMenu(null); pedirExclusao(doc); }}>Excluir</button>
            </div>
          </>
        );
      })()}
    </div>
  );
}
