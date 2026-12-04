"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ColaboradorCoordenador } from "@/types/colaboradorCoordenador";
import type { CampoStatus } from "@/lib/camposConfigUtils";
import { formatDate } from "@/lib/pessoaFisicaUtils";
import {
  COLECAO_COLABORADOR_COORDENADOR, atualizarCoordenacao, criarCoordenacao, excluirCoordenacao, observarCoordenacoesDoColaborador,
} from "@/services/colaboradorCoordenadorService";
import LoadingModal from "@/components/ui/LoadingModal";
import RotuloCampo from "@/components/ui/RotuloCampo";
import RequiredAsterisk from "@/components/ui/RequiredAsterisk";
import BotaoSalvarEAdicionar from "@/components/ui/BotaoSalvarEAdicionar";
import CampoLookupReferencia from "@/components/ui/CampoLookupReferencia";
import type { ItemNavegacao } from "@/components/ui/NavegacaoRegistros";
import ResizableTable, { proximaOrdenacao, type ConfigColunasTabela, type ResizableTableColumn } from "@/components/ui/ResizableTable";
import PaginationFooter, { usePagination } from "@/components/ui/PaginationFooter";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";
import { elementoVisivel } from "@/lib/visibilidade";
import { manterNaTela } from "@/lib/posicaoNaTela";
import { setasDoDetalhe, type SetasDetalhe } from "@/lib/setasDetalhe";

type Campo = "nr_seq_curso" | "nr_seq_equipe";

interface FormCoordenacao {
  /** Registro em edição; ausente = novo. */
  id?: string;
  /** Sequências como texto (vazio = sem valor). */
  nr_seq_curso: string;
  nr_seq_equipe: string;
}

const FORM_VAZIO: FormCoordenacao = { nr_seq_curso: "", nr_seq_equipe: "" };

const CLASSE_LINK = "inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2 disabled:cursor-default disabled:opacity-40 disabled:active:outline-none";
const CLASSE_ITEM_MENU = "w-full text-[0.8rem] text-[#222] hover:bg-[#eee] text-left bg-transparent cursor-pointer";
const ESTILO_ITEM_MENU = { padding: "0.2rem 0.4rem" };

/** Partes da barra superior que a aba define (o resto é da tela de detalhe do colaborador). */
export interface BarraCoordenador {
  navegacao: ItemNavegacao[];
  acoes: ReactNode;
  emFormulario: boolean;
  setas?: SetasDetalhe;
}

interface Props {
  /** nr_sequencia do colaborador coordenador. */
  nrColaborador: number;
  /** Barra superior da tela de detalhe (dropdown, setas, navegação e abas). */
  barra: (partes: BarraCoordenador) => ReactNode;
  /** Descrições dos registros liderados. */
  descricaoCurso: (nr: unknown) => string;
  descricaoEquipe: (nr: unknown) => string;
  /** Abre o lookup de Curso ou Equipe; o escolhido volta por aoSelecionar. */
  abrirLookup: (entidade: "curso" | "equipe", aoSelecionar: (nr: number) => void) => void;
  /** Regras de campos do perfil ativo (coleção colaborador_coordenador). */
  campoRegras?: Record<string, CampoStatus>;
  onOpenAudit?: (colecao: string, id: string) => void;
  resolverNomeAutor?: (nome: string) => string;
  onMessage: (mensagem: string) => void;
  onSavingChange?: (salvando: boolean) => void;
  confirmar: (titulo: string, mensagem: string, acao: () => void) => void;
  colunas?: ConfigColunasTabela;
}

/**
 * Aba Coordenador do colaborador (duplo clique em Colaboradores, com "Coordenador" marcado):
 * o que ele lidera, um curso ou uma equipe por registro. No formulário, preenchido um dos
 * campos, o outro fica desabilitado.
 */
export default function ColaboradorCoordenadorView({
  nrColaborador,
  barra,
  descricaoCurso,
  descricaoEquipe,
  abrirLookup,
  campoRegras = {},
  onOpenAudit,
  resolverNomeAutor = (nome) => nome,
  onMessage,
  onSavingChange,
  confirmar,
  colunas,
}: Props) {
  const [registros, setRegistros] = useState<ColaboradorCoordenador[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; noVer?: boolean } | null>(null);
  const [sortColumn, setSortColumn] = useOrdenacaoPersistida<string | null>("coordenador.coluna", null);
  const [sortAsc, setSortAsc] = useOrdenacaoPersistida<boolean>("coordenador.asc", true);
  const [form, setForm] = useState<FormCoordenacao | null>(null);
  const [erros, setErros] = useState<Campo[]>([]);
  const [salvando, setSalvando] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const novoAposSalvarRef = useRef(false);
  const continuarAposSalvarRef = useRef(false);

  useEffect(() => {
    return observarCoordenacoesDoColaborador(
      nrColaborador,
      (lista) => { setRegistros(lista); setCarregando(false); },
      () => { setCarregando(false); onMessage("Erro ao carregar registros."); }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nrColaborador]);

  useEffect(() => { onSavingChange?.(salvando); }, [salvando, onSavingChange]);

  // Ctrl+S salva o registro aberto (só o que está visível na tela); Ctrl+Shift+S continua no formulário.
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

  const statusDe = (campo: Campo): CampoStatus => campoRegras[campo] ?? "N";
  const asterisco = (campo: Campo) => (statusDe(campo) === "O" ? <RequiredAsterisk /> : undefined);
  const classeCampo = (campo: Campo) =>
    `w-full rounded-[3px] border ${erros.includes(campo) ? "border-red-500" : "border-slate-300"} bg-white px-2 py-1.5 text-sm transition focus:border-[#003056] focus:outline-none placeholder:text-[#aaa]`;

  const aberto = form?.id ? registros.find((r) => r.id === form.id) : undefined;
  /** Texto do registro (o curso ou a equipe liderada). */
  const descricaoDe = (r: ColaboradorCoordenador) =>
    r.nr_seq_curso != null ? descricaoCurso(r.nr_seq_curso) : r.nr_seq_equipe != null ? descricaoEquipe(r.nr_seq_equipe) : "";

  const ordenados = useMemo(() => {
    const coluna = sortColumn ?? "nr_sequencia";
    const asc = sortColumn ? sortAsc : false;
    const valor = (r: ColaboradorCoordenador): number | string => {
      if (coluna === "nr_sequencia") return r.nr_sequencia ?? 0;
      if (coluna === "nr_seq_curso") return descricaoCurso(r.nr_seq_curso).toLowerCase();
      if (coluna === "nr_seq_equipe") return descricaoEquipe(r.nr_seq_equipe).toLowerCase();
      return String(r[coluna as keyof ColaboradorCoordenador] ?? "").toLowerCase();
    };
    return [...registros].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return asc ? cmp : -cmp;
    });
    // As descrições vêm das listas da tela (cursos e equipes).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registros, sortColumn, sortAsc]);

  const paginacao = usePagination(ordenados.length, `coordenador:${nrColaborador}`);

  const columns: ResizableTableColumn<ColaboradorCoordenador>[] = useMemo(() => [
    { key: "nr_sequencia", label: "#", cellClassName: "text-right", render: (r) => <span className="text-sm">{r.nr_sequencia}</span> },
    { key: "nr_seq_curso", label: "Curso", width: 260, render: (r) => <span className="text-sm text-black">{r.nr_seq_curso != null ? `${r.nr_seq_curso} - ${descricaoCurso(r.nr_seq_curso)}` : ""}</span> },
    { key: "nr_seq_equipe", label: "Equipe", width: 260, render: (r) => <span className="text-sm text-black">{r.nr_seq_equipe != null ? `${r.nr_seq_equipe} - ${descricaoEquipe(r.nr_seq_equipe)}` : ""}</span> },
    { key: "dt_criacao", label: "Criação", render: (r) => <span className="text-sm">{formatDate(String(r.dt_criacao ?? ""))}</span> },
    { key: "dt_alteracao", label: "Alteração", render: (r) => <span className="text-sm">{formatDate(String(r.dt_alteracao ?? ""))}</span> },
    { key: "ds_usuario_criacao", label: "Usuário criação", render: (r) => <span className="text-sm">{r.ds_usuario_criacao ?? ""}</span> },
    { key: "ds_usuario_alteracao", label: "Usuário alteração", render: (r) => <span className="text-sm">{r.ds_usuario_alteracao ?? ""}</span> },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], []);

  function abrir(r: ColaboradorCoordenador) {
    setSelecionadoId(r.id ?? null);
    setErros([]);
    setForm({ id: r.id, nr_seq_curso: r.nr_seq_curso != null ? String(r.nr_seq_curso) : "", nr_seq_equipe: r.nr_seq_equipe != null ? String(r.nr_seq_equipe) : "" });
  }

  function novo() {
    setErros([]);
    setForm({ ...FORM_VAZIO });
  }

  function fechar() {
    setErros([]);
    setForm(null);
  }

  function pedirExclusao(r: ColaboradorCoordenador) {
    confirmar("Excluir registro", `Deseja mesmo excluir o registro ${r.nr_sequencia ?? ""}?`, async () => {
      if (!r.id) return;
      try {
        await excluirCoordenacao(r.id);
        if (form?.id === r.id) fechar();
        onMessage("Excluído com sucesso!");
      } catch (err) {
        onMessage(err instanceof Error && err.message ? err.message : "Erro ao excluir.");
      }
    });
  }

  async function salvar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const novoAposSalvar = novoAposSalvarRef.current;
    novoAposSalvarRef.current = false;
    const continuar = continuarAposSalvarRef.current;
    continuarAposSalvarRef.current = false;
    if (!form || salvando) return;
    const curso = form.nr_seq_curso.trim();
    const equipe = form.nr_seq_equipe.trim();
    // Um dos dois é obrigatório (o registro é o curso ou a equipe liderada).
    if (!curso && !equipe) {
      setErros(["nr_seq_curso", "nr_seq_equipe"]);
      onMessage("Informe o curso ou a equipe.");
      return;
    }
    if (curso && !descricaoCurso(curso)) {
      setErros(["nr_seq_curso"]);
      onMessage("Curso não encontrado.");
      return;
    }
    if (equipe && !descricaoEquipe(equipe)) {
      setErros(["nr_seq_equipe"]);
      onMessage("Equipe não encontrada.");
      return;
    }
    const repetido = registros.some((r) => r.id !== form.id && (curso ? String(r.nr_seq_curso ?? "") === curso : String(r.nr_seq_equipe ?? "") === equipe));
    if (repetido) {
      setErros([curso ? "nr_seq_curso" : "nr_seq_equipe"]);
      onMessage(curso ? "Este curso já está cadastrado para o coordenador." : "Esta equipe já está cadastrada para o coordenador.");
      return;
    }
    setErros([]);
    const dados = { nr_seq_curso: curso ? Number(curso) : null, nr_seq_equipe: equipe ? Number(equipe) : null };
    if (aberto && String(aberto.nr_seq_curso ?? "") === curso && String(aberto.nr_seq_equipe ?? "") === equipe) {
      onMessage("Nenhuma alteração detectada.");
      if (novoAposSalvar) novo();
      else if (!continuar) fechar();
      return;
    }
    setSalvando(true);
    try {
      if (form.id) {
        await atualizarCoordenacao(form.id, dados);
        onMessage("Registro alterado com sucesso!");
      } else {
        const criado = await criarCoordenacao(nrColaborador, dados);
        setSelecionadoId(criado.id ?? null);
        if (continuar) setForm((f) => (f ? { ...f, id: criado.id } : f));
        onMessage("Registro criado com sucesso!");
      }
      if (novoAposSalvar) novo();
      else if (!continuar) fechar();
    } catch (err) {
      onMessage(err instanceof Error && err.message ? `Erro ao salvar: ${err.message}` : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const semPai = { anterior: () => {}, proxima: () => {}, temAnterior: false, temProxima: false };
  const barraSuperior = barra({
    emFormulario: !!form,
    setas: form ? setasDoDetalhe({ ordenados, emFormulario: true, abertoId: form.id, abrir, pai: semPai }) : undefined,
    navegacao: form
      ? [{ chave: "coordenador", texto: aberto ? `Coordenador: ${aberto.nr_sequencia ?? ""} ${descricaoDe(aberto)}` : "Coordenador", onClick: fechar }]
      : [],
    acoes: form ? (
      <button type="button" onClick={fechar} className={CLASSE_LINK}>Fechar</button>
    ) : (
      <button type="button" onClick={novo} className={CLASSE_LINK}>Adicionar</button>
    ),
  });

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {barraSuperior}

      {form ? (
        /* ── Formulário: Curso ou Equipe ── */
        <form
          ref={formRef}
          onSubmit={salvar}
          className="mt-6 flex-1 flex flex-col min-h-0"
          onContextMenu={(e) => {
            if (!aberto?.id) return;
            e.preventDefault();
            e.stopPropagation();
            setMenu({ id: aberto.id, x: e.clientX, y: e.clientY, noVer: true });
          }}
        >
          <div className="grid gap-[15px] sm:grid-cols-12 pt-2">
            <div className="sm:col-span-1">
              <RotuloCampo texto="Sequência" colecao={COLECAO_COLABORADOR_COORDENADOR} campo="nr_sequencia" />
              <input disabled value={String(aberto?.nr_sequencia ?? "")} className="w-full rounded-[3px] border border-slate-300 px-2 py-1.5 text-sm transition focus:outline-none" />
            </div>
            {/* Preenchido um dos campos, o outro fica desabilitado (um registro é um curso ou uma equipe). */}
            <CampoLookupReferencia
              className="sm:col-span-5"
              rotulo={<RotuloCampo texto="Curso" colecao={COLECAO_COLABORADOR_COORDENADOR} campo="nr_seq_curso" prefixo={asterisco("nr_seq_curso")} />}
              ariaLocalizar="Localizar curso"
              inputClass={classeCampo("nr_seq_curso")}
              valor={form.nr_seq_curso}
              descricao={descricaoCurso(form.nr_seq_curso)}
              desabilitado={statusDe("nr_seq_curso") === "D" || form.nr_seq_equipe.trim() !== ""}
              onChange={(v) => { setForm((f) => (f ? { ...f, nr_seq_curso: v } : f)); setErros([]); }}
              onLocalizar={() => abrirLookup("curso", (nr) => { setForm((f) => (f ? { ...f, nr_seq_curso: String(nr) } : f)); setErros([]); })}
            />
            <CampoLookupReferencia
              className="sm:col-span-6"
              rotulo={<RotuloCampo texto="Equipe" colecao={COLECAO_COLABORADOR_COORDENADOR} campo="nr_seq_equipe" prefixo={asterisco("nr_seq_equipe")} />}
              ariaLocalizar="Localizar equipe"
              inputClass={classeCampo("nr_seq_equipe")}
              valor={form.nr_seq_equipe}
              descricao={descricaoEquipe(form.nr_seq_equipe)}
              desabilitado={statusDe("nr_seq_equipe") === "D" || form.nr_seq_curso.trim() !== ""}
              onChange={(v) => { setForm((f) => (f ? { ...f, nr_seq_equipe: v } : f)); setErros([]); }}
              onLocalizar={() => abrirLookup("equipe", (nr) => { setForm((f) => (f ? { ...f, nr_seq_equipe: String(nr) } : f)); setErros([]); })}
            />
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
                        onClick={() => aberto.id && onOpenAudit?.(COLECAO_COLABORADOR_COORDENADOR, aberto.id)}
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
                <button
                  type="button"
                  onClick={fechar}
                  className="px-4 py-2.5 text-sm text-black transition rounded-[3px] border-b button-cancel cursor-pointer min-w-[96px] justify-center"
                  style={{ backgroundColor: "#bdbdbd", borderBottomColor: "#000" }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="px-4 py-2.5 text-sm text-white transition rounded-[3px] border-b button-save cursor-pointer min-w-[96px] justify-center disabled:cursor-default disabled:opacity-60"
                  style={{ backgroundColor: "#003056", borderBottomColor: "#000" }}
                >
                  Salvar
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* ── Lista: cursos e equipes liderados ── */
        <div className="mt-6 flex-1 flex flex-col min-h-0">
          {carregando && <LoadingModal open message="Carregando..." />}
          {!carregando && registros.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
              <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">Clique em &quot;Adicionar&quot; para cadastrar um curso ou uma equipe.</p>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <ResizableTable
                  columns={columns}
                  rows={paginacao.slice(ordenados)}
                  rowKey={(e) => e.id ?? String(e.nr_sequencia)}
                  sortColumn={sortColumn}
                  sortAsc={sortAsc}
                  onSortChange={(key) => {
                    const proxima = proximaOrdenacao({ coluna: sortColumn, asc: sortAsc }, key);
                    setSortColumn(proxima.coluna);
                    setSortAsc(proxima.asc);
                  }}
                  onRowClick={(e) => setSelecionadoId((atual) => (atual === e.id ? null : e.id ?? null))}
                  onRowDoubleClick={abrir}
                  onRowContextMenu={(e, ev) => {
                    ev.preventDefault();
                    setSelecionadoId(e.id ?? null);
                    setMenu({ id: e.id ?? "", x: ev.clientX, y: ev.clientY });
                  }}
                  rowClassName={(e) => (selecionadoId === e.id ? "row-selected" : "")}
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

      {menu && (() => {
        const alvo = registros.find((r) => r.id === menu.id);
        if (!alvo) return null;
        return (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
            <div
              ref={(el) => manterNaTela(el)} className="fixed z-50 min-w-[120px] border border-slate-200 bg-white p-[3px] flex flex-col gap-[3px]"
              style={{ left: menu.x, top: menu.y, boxShadow: "0 4px 10px rgba(0,0,0,0.18)" }}
            >
              {!menu.noVer && (
                <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); abrir(alvo); }}>Ver</button>
              )}
              <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); pedirExclusao(alvo); }}>Excluir</button>
            </div>
          </>
        );
      })()}
    </div>
  );
}
