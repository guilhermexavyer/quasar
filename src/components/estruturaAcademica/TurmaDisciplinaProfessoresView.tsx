"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TurmaDisciplinaProfessor } from "@/types/turmaDisciplinaProfessor";
import type { CampoStatus } from "@/lib/camposConfigUtils";
import { COLECAO_TURMA_DISCIPLINA_PROFESSOR, TIPO_PROFESSOR_OPTIONS, rotuloTipoProfessor } from "@/lib/turmaDisciplinaProfessorUtils";
import { applyDateMask, formatDate, parseDateInput } from "@/lib/pessoaFisicaUtils";
import {
  atualizarProfessorTurmaDisciplina,
  criarProfessorTurmaDisciplina,
  excluirProfessorTurmaDisciplina,
  observarProfessoresDaTurmaDisciplina,
} from "@/services/turmaDisciplinaProfessorService";
import Select from "@/components/ui/Select";
import LoadingModal from "@/components/ui/LoadingModal";
import RotuloCampo from "@/components/ui/RotuloCampo";
import RequiredAsterisk from "@/components/ui/RequiredAsterisk";
import BotaoSalvarEAdicionar from "@/components/ui/BotaoSalvarEAdicionar";
import NavegacaoRegistros from "@/components/ui/NavegacaoRegistros";
import AbasRegistros, { type Aba } from "@/components/ui/AbasRegistros";
import CampoLookupReferencia from "@/components/ui/CampoLookupReferencia";
import LookupModal, { type ConfigLookup } from "@/components/ui/LookupModal";
import ResizableTable, { proximaOrdenacao, type ConfigColunasTabela, type ResizableTableColumn } from "@/components/ui/ResizableTable";
import PaginationFooter, { usePagination } from "@/components/ui/PaginationFooter";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";
import { useRegistroAbertoPersistido } from "@/lib/registroAbertoPersistido";
import { elementoVisivel } from "@/lib/visibilidade";
import { manterNaTela } from "@/lib/posicaoNaTela";
import { setasDoDetalhe } from "@/lib/setasDetalhe";

/** Abas da tela aberta pelo duplo clique em Turmas x Disciplinas. */
export type TurmaDisciplinaDetalheAba = "professores" | "planosAula";

type CampoProfessor = "nr_seq_professor" | "ie_tipo" | "dt_inicial" | "dt_final";
const CAMPOS: CampoProfessor[] = ["nr_seq_professor", "ie_tipo", "dt_inicial", "dt_final"];

interface FormProfessor {
  /** Registro em edição; ausente = novo professor. */
  id?: string;
  nr_seq_professor: string;
  ie_tipo: string;
  dt_inicial: string;
  dt_final: string;
}

const FORM_VAZIO: FormProfessor = { nr_seq_professor: "", ie_tipo: "", dt_inicial: "", dt_final: "" };

const CLASSE_LINK = "inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2 disabled:cursor-default disabled:opacity-40 disabled:active:outline-none";
const CLASSE_ITEM_MENU = "w-full text-[0.8rem] text-[#222] hover:bg-[#eee] text-left bg-transparent cursor-pointer";
const ESTILO_ITEM_MENU = { padding: "0.2rem 0.4rem" };

/** Data DD/MM/AAAA (ou ISO) → número AAAAMMDD, para ordenar (0 se vazia). */
function chaveData(valor?: string): number {
  const texto = String(valor ?? "");
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return Number(iso[1]) * 10000 + Number(iso[2]) * 100 + Number(iso[3]);
  return parseDateInput(texto) ?? 0;
}

interface Props {
  /** Turma x Disciplina aberta (breadcrumb). */
  nrSequencia: number;
  descricao: string;
  /** Abas permitidas (Professores, Planos de Aula) e troca de aba. */
  abas: Aba<TurmaDisciplinaDetalheAba>[];
  onTrocarAba: (aba: TurmaDisciplinaDetalheAba) => void;
  selectOptions: { value: string; label: string }[];
  manageSelection: string;
  onManageSelectionChange: (v: string) => void;
  allowedSubmodulos?: string[];
  /** Navegação entre as Turmas x Disciplinas (setas). */
  onPrevRecord: () => void;
  onNextRecord: () => void;
  hasPrevRecord: boolean;
  hasNextRecord: boolean;
  /** Volta para a lista de Turmas x Disciplinas (breadcrumb). */
  onVoltar: () => void;
  /** Nome do colaborador (professor) pela sequência ("" se não existe). */
  nomeProfessor: (nr?: number) => string;
  /** O colaborador está marcado como Professor (e pode ser escolhido)? */
  ehProfessor: (nr: number) => boolean;
  /** Lookup de Professor: só os colaboradores marcados como Professor. */
  configLookup: ConfigLookup<{ nr_sequencia: number }>;
  /** Regras de campos do perfil ativo (coleção turma_disciplina_professor). */
  campoRegras?: Record<string, CampoStatus>;
  onOpenAudit: (colecao: string, id: string) => void;
  resolverNomeAutor?: (nome: string) => string;
  onMessage: (mensagem: string) => void;
  onSavingChange?: (salvando: boolean) => void;
  confirmar: (titulo: string, mensagem: string, acao: () => void) => void;
  colunas?: ConfigColunasTabela;
}

/**
 * Professores de uma Turma x Disciplina (duplo clique na lista de Turmas x Disciplinas, aba
 * padrão), no mesmo molde dos Membros de uma equipe: dropdown pai, setas, breadcrumb, abas,
 * lista e formulário (Sequência, Professor por lookup, Tipo, Data inicial e Data final).
 */
export default function TurmaDisciplinaProfessoresView({
  nrSequencia,
  descricao,
  abas,
  onTrocarAba,
  selectOptions,
  manageSelection,
  onManageSelectionChange,
  allowedSubmodulos = [],
  onPrevRecord,
  onNextRecord,
  hasPrevRecord,
  hasNextRecord,
  onVoltar,
  nomeProfessor,
  ehProfessor,
  configLookup,
  campoRegras = {},
  onOpenAudit,
  resolverNomeAutor = (nome) => nome,
  onMessage,
  onSavingChange,
  confirmar,
  colunas,
}: Props) {
  const [professores, setProfessores] = useState<TurmaDisciplinaProfessor[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; noVer?: boolean } | null>(null);
  // Três cliques: crescente → decrescente → padrão (coluna null = mais recente primeiro).
  const [sortColumn, setSortColumn] = useOrdenacaoPersistida<string | null>("turmaDisciplina.professores.coluna", null);
  const [sortAsc, setSortAsc] = useOrdenacaoPersistida<boolean>("turmaDisciplina.professores.asc", true);
  /** Formulário aberto (null = lista). */
  const [form, setForm] = useState<FormProfessor | null>(null);
  const [erros, setErros] = useState<CampoProfessor[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [lookupAberto, setLookupAberto] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  /** "Salvar e adicionar": depois de gravar, abre um professor novo. */
  const novoAposSalvarRef = useRef(false);
  /** Ctrl+Shift+S: grava e continua no formulário do registro (lido e zerado a cada envio). */
  const continuarAposSalvarRef = useRef(false);

  // F5: o formulário aberto é reaberto depois da recarga, com o registro atualizado.
  useRegistroAbertoPersistido<TurmaDisciplinaProfessor>({
    chave: "turmaDisciplina.professor.aberto",
    secao: "estruturaAcademica",
    escopo: String(nrSequencia),
    paiFixo: true,
    abertoId: form ? (form.id ?? null) : undefined,
    registros: professores,
    pronto: !carregando,
    reabrir: (p) => (p ? abrirProfessor(p) : novoProfessor()),
  });

  // Professores da Turma x Disciplina em tempo real.
  useEffect(() => {
    return observarProfessoresDaTurmaDisciplina(
      nrSequencia,
      (lista) => { setProfessores(lista); setCarregando(false); },
      () => { setCarregando(false); onMessage("Erro ao carregar registros."); }
    );
    // onMessage é estável o suficiente; recarrega só ao trocar de Turma x Disciplina.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nrSequencia]);

  useEffect(() => { onSavingChange?.(salvando); }, [salvando, onSavingChange]);

  // Ctrl+S salva o professor aberto (só o que está visível na tela); Ctrl+Shift+S continua no formulário.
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

  // Professor é sempre obrigatório; os demais, conforme Campos x Formulários.
  const statusDe = (campo: CampoProfessor): CampoStatus => (campo === "nr_seq_professor" ? "O" : campoRegras[campo] ?? "N");
  const asterisco = (campo: CampoProfessor) => (statusDe(campo) === "O" ? <RequiredAsterisk /> : undefined);
  const classeCampo = (campo: CampoProfessor) =>
    `w-full rounded-[3px] border ${erros.includes(campo) ? "border-red-500" : "border-slate-300"} bg-white px-2 py-1.5 text-sm transition focus:border-[#003056] focus:outline-none placeholder:text-[#aaa] disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`;

  const professorAberto = form?.id ? professores.find((p) => p.id === form.id) : undefined;

  const ordenados = useMemo(() => {
    const coluna = sortColumn ?? "nr_sequencia";
    const asc = sortColumn ? sortAsc : false; // padrão: mais recente primeiro
    const valor = (p: TurmaDisciplinaProfessor): number | string => {
      if (coluna === "nr_sequencia") return p.nr_sequencia ?? 0;
      if (coluna === "nr_seq_professor") return nomeProfessor(p.nr_seq_professor).toLowerCase();
      if (coluna === "ie_tipo") return rotuloTipoProfessor(p.ie_tipo).toLowerCase();
      if (coluna === "dt_inicial" || coluna === "dt_final") return chaveData(p[coluna]);
      return String(p[coluna as keyof TurmaDisciplinaProfessor] ?? "").toLowerCase();
    };
    return [...professores].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return asc ? cmp : -cmp;
    });
  }, [professores, sortColumn, sortAsc, nomeProfessor]);

  const paginacao = usePagination(ordenados.length, `turmaDisciplinaProfessores:${nrSequencia}`);

  const columns: ResizableTableColumn<TurmaDisciplinaProfessor>[] = useMemo(() => [
    { key: "nr_sequencia", label: "#", cellClassName: "text-right", render: (p) => <span className="text-sm">{p.nr_sequencia}</span> },
    { key: "nr_seq_professor", label: "Professor", width: 260, render: (p) => <span className="text-sm text-black">{nomeProfessor(p.nr_seq_professor)}</span> },
    { key: "ie_tipo", label: "Tipo", render: (p) => <span className="text-sm">{rotuloTipoProfessor(p.ie_tipo)}</span> },
    { key: "dt_inicial", label: "Data inicial", render: (p) => <span className="text-sm">{p.dt_inicial ?? ""}</span> },
    { key: "dt_final", label: "Data final", render: (p) => <span className="text-sm">{p.dt_final ?? ""}</span> },
    { key: "dt_criacao", label: "Criação", render: (p) => <span className="text-sm">{formatDate(String(p.dt_criacao ?? ""))}</span> },
    { key: "dt_alteracao", label: "Alteração", render: (p) => <span className="text-sm">{formatDate(String(p.dt_alteracao ?? ""))}</span> },
    { key: "ds_usuario_criacao", label: "Usuário criação", render: (p) => <span className="text-sm">{p.ds_usuario_criacao ?? ""}</span> },
    { key: "ds_usuario_alteracao", label: "Usuário alteração", render: (p) => <span className="text-sm">{p.ds_usuario_alteracao ?? ""}</span> },
  ], [nomeProfessor]);

  function abrirProfessor(p: TurmaDisciplinaProfessor) {
    setSelecionadoId(p.id ?? null);
    setErros([]);
    setForm({
      id: p.id,
      nr_seq_professor: p.nr_seq_professor ? String(p.nr_seq_professor) : "",
      ie_tipo: p.ie_tipo ?? "",
      dt_inicial: p.dt_inicial ?? "",
      dt_final: p.dt_final ?? "",
    });
  }

  function novoProfessor() {
    setErros([]);
    setForm({ ...FORM_VAZIO });
  }

  function fecharFormulario() {
    setErros([]);
    setForm(null);
  }

  function pedirExclusao(p: TurmaDisciplinaProfessor) {
    confirmar("Excluir registro", `Deseja mesmo excluir o professor ${p.nr_sequencia ?? ""}?`, async () => {
      if (!p.id) return;
      try {
        await excluirProfessorTurmaDisciplina(p.id);
        if (form?.id === p.id) fecharFormulario();
        onMessage("Excluído com sucesso!");
      } catch (err) {
        onMessage(err instanceof Error && err.message ? err.message : "Erro ao excluir.");
      }
    });
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Lido e zerado já no início: se a validação barrar, o próximo Salvar não abre um novo.
    const novoAposSalvar = novoAposSalvarRef.current;
    novoAposSalvarRef.current = false;
    const continuar = continuarAposSalvarRef.current;
    continuarAposSalvarRef.current = false;
    if (!form || salvando) return;
    const faltando = CAMPOS.filter((c) => statusDe(c) === "O" && !String(form[c] ?? "").trim());
    setErros(faltando);
    if (faltando.length > 0) {
      onMessage("Preencha os campos obrigatórios.");
      return;
    }
    const nr = Number(form.nr_seq_professor);
    if (!nomeProfessor(nr)) {
      setErros(["nr_seq_professor"]);
      onMessage("Professor não encontrado.");
      return;
    }
    // Só colaboradores marcados como Professor (o já gravado pode continuar, se não for trocado).
    const mesmoDeAntes = professorAberto?.nr_seq_professor === nr;
    if (!ehProfessor(nr) && !mesmoDeAntes) {
      setErros(["nr_seq_professor"]);
      onMessage("O colaborador não está marcado como Professor.");
      return;
    }
    const invalidas = (["dt_inicial", "dt_final"] as const).filter((c) => form[c] && parseDateInput(form[c]) === null);
    if (invalidas.length > 0) {
      setErros(invalidas);
      onMessage("Informe uma data válida (DD/MM/AAAA).");
      return;
    }
    if (form.dt_inicial && form.dt_final && chaveData(form.dt_final) < chaveData(form.dt_inicial)) {
      setErros(["dt_final"]);
      onMessage("A data final deve ser igual ou posterior à data inicial.");
      return;
    }
    setSalvando(true);
    try {
      const dados = { nr_seq_professor: nr, ie_tipo: form.ie_tipo, dt_inicial: form.dt_inicial, dt_final: form.dt_final };
      if (form.id) {
        await atualizarProfessorTurmaDisciplina(form.id, dados);
        onMessage("Registro alterado com sucesso!");
      } else {
        const criado = await criarProfessorTurmaDisciplina({ ...dados, nr_seq_turma_disciplina: nrSequencia });
        setSelecionadoId(criado.id ?? null);
        if (continuar) setForm((f) => (f ? { ...f, id: criado.id } : f));
        onMessage("Registro criado com sucesso!");
      }
      if (novoAposSalvar) novoProfessor();
      else if (!continuar) fecharFormulario();
    } catch (err) {
      onMessage(err instanceof Error && err.message ? `Erro ao salvar: ${err.message}` : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  // Setas: na lista, entre as Turmas x Disciplinas; no "Ver" de um professor, entre os professores.
  const setas = setasDoDetalhe({ ordenados, emFormulario: !!form, abertoId: form?.id, abrir: abrirProfessor, pai: { anterior: onPrevRecord, proxima: onNextRecord, temAnterior: hasPrevRecord, temProxima: hasNextRecord } });

  const classeSeta = (ativo: boolean) =>
    `inline-flex items-center justify-center rounded-[3px] border border-slate-300 bg-[#ddd] px-[5px] py-[5px] text-sm text-black cursor-pointer ${ativo ? "hover:bg-slate-300" : "opacity-40"}`;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* ── Barra superior: dropdown pai, setas, breadcrumb, abas e Adicionar ── */}
      <div className="flex items-center justify-between gap-3 min-h-[42px]">
        <div className="flex items-center gap-2 min-w-0">
          <Select
            value={manageSelection}
            onChange={onManageSelectionChange}
            options={selectOptions.filter((o) => allowedSubmodulos.includes(o.value))}
            disabled
            showPlaceholder={false}
            className="!w-[220px]"
          />
          <div className="flex items-center gap-1">
            <button type="button" onClick={setas.anterior} disabled={!setas.temAnterior} className={classeSeta(setas.temAnterior)} style={{ borderBottomColor: "#000" }} aria-label="Registro anterior">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18 9 12l6-6" /></svg>
            </button>
            <button type="button" onClick={setas.proxima} disabled={!setas.temProxima} className={classeSeta(setas.temProxima)} style={{ borderBottomColor: "#000" }} aria-label="Próximo registro">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18 15 12 9 6" /></svg>
            </button>
          </div>
          <NavegacaoRegistros
            className="ml-2"
            itens={[
              { chave: "turmaDisciplina", texto: `Turma x Disciplina: ${nrSequencia} ${descricao}`, onClick: onVoltar },
              ...(professorAberto
                ? [{ chave: "professor", texto: `Professor: ${professorAberto.nr_sequencia ?? ""} ${nomeProfessor(professorAberto.nr_seq_professor)}`, onClick: fecharFormulario }]
                : []),
            ]}
          />
        </div>
        <div className="flex items-center gap-3">
          {!form && <AbasRegistros abas={abas} ativa="professores" onChange={onTrocarAba} />}
          {!form && <button type="button" onClick={novoProfessor} className={CLASSE_LINK}>Adicionar</button>}
          {form && <button type="button" onClick={fecharFormulario} className={CLASSE_LINK}>Fechar</button>}
        </div>
      </div>

      {form ? (
        /* ── Formulário do professor ── */
        <form
          ref={formRef}
          onSubmit={salvar}
          className="mt-6 flex-1 flex flex-col min-h-0"
          // "Ver" do professor: o menu dele (não o da Turma x Disciplina).
          onContextMenu={(e) => {
            if (!professorAberto?.id) return;
            e.preventDefault();
            e.stopPropagation();
            setMenu({ id: professorAberto.id, x: e.clientX, y: e.clientY, noVer: true });
          }}
        >
          <div className="grid gap-[15px] sm:grid-cols-12 pt-2">
            <div className="sm:col-span-1">
              <RotuloCampo texto="Sequência" colecao={COLECAO_TURMA_DISCIPLINA_PROFESSOR} campo="nr_sequencia" />
              <input disabled value={String(professorAberto?.nr_sequencia ?? "")} className="w-full rounded-[3px] border border-slate-300 px-2 py-1.5 text-sm transition focus:outline-none" />
            </div>
            <CampoLookupReferencia
              className="sm:col-span-5"
              rotulo={<RotuloCampo texto="Professor" colecao={COLECAO_TURMA_DISCIPLINA_PROFESSOR} campo="nr_seq_professor" prefixo={asterisco("nr_seq_professor")} />}
              ariaLocalizar="Localizar professor"
              inputClass={classeCampo("nr_seq_professor")}
              valor={form.nr_seq_professor}
              descricao={form.nr_seq_professor ? nomeProfessor(Number(form.nr_seq_professor)) : ""}
              desabilitado={statusDe("nr_seq_professor") === "D"}
              onChange={(v) => setForm({ ...form, nr_seq_professor: v })}
              onLocalizar={() => setLookupAberto(true)}
            />
            <div className="sm:col-span-2">
              <RotuloCampo texto="Tipo" colecao={COLECAO_TURMA_DISCIPLINA_PROFESSOR} campo="ie_tipo" prefixo={asterisco("ie_tipo")} />
              <Select
                disabled={statusDe("ie_tipo") === "D"}
                error={erros.includes("ie_tipo")}
                value={form.ie_tipo}
                onChange={(v) => setForm({ ...form, ie_tipo: v })}
                options={TIPO_PROFESSOR_OPTIONS}
                showPlaceholder
              />
            </div>
            {(["dt_inicial", "dt_final"] as const).map((campo) => (
              <div key={campo} className="sm:col-span-2">
                <RotuloCampo texto={campo === "dt_inicial" ? "Data inicial" : "Data final"} colecao={COLECAO_TURMA_DISCIPLINA_PROFESSOR} campo={campo} prefixo={asterisco(campo)} />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="DD/MM/AAAA"
                  disabled={statusDe(campo) === "D"}
                  className={classeCampo(campo)}
                  value={form[campo]}
                  onChange={(e) => setForm({ ...form, [campo]: applyDateMask(e.target.value) })}
                />
              </div>
            ))}
          </div>

          <div className="mt-auto pt-4">
            <div className="flex items-center justify-between gap-3">
              {professorAberto && (
                <div className="text-[13px] text-slate-500">
                  {([
                    ["Criado", professorAberto.ds_usuario_criacao, professorAberto.dt_criacao],
                    ["Alterado", professorAberto.ds_usuario_alteracao, professorAberto.dt_alteracao],
                  ] as const).map(([acao, autor, data], i) => (
                    <div key={acao} className={`relative group flex items-center gap-2 ${i > 0 ? "mt-1" : ""}`}>
                      <span>{acao} por {resolverNomeAutor(autor ?? "") || "-"} em {data ? formatDate(data) : "-"}</span>
                      <button
                        type="button"
                        aria-hidden="true"
                        onClick={() => professorAberto.id && onOpenAudit(COLECAO_TURMA_DISCIPLINA_PROFESSOR, professorAberto.id)}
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
                  onClick={fecharFormulario}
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
        /* ── Lista dos professores ── */
        <div className="mt-6 flex-1 flex flex-col min-h-0">
          {carregando && <LoadingModal open message="Carregando..." />}
          {!carregando && professores.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
              <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">Clique em &quot;Adicionar&quot; para cadastrar um professor.</p>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <ResizableTable
                  columns={columns}
                  rows={paginacao.slice(ordenados)}
                  rowKey={(p) => p.id ?? String(p.nr_sequencia)}
                  sortColumn={sortColumn}
                  sortAsc={sortAsc}
                  onSortChange={(key) => {
                    const proxima = proximaOrdenacao({ coluna: sortColumn, asc: sortAsc }, key);
                    setSortColumn(proxima.coluna);
                    setSortAsc(proxima.asc);
                  }}
                  onRowClick={(p) => setSelecionadoId((atual) => (atual === p.id ? null : p.id ?? null))}
                  onRowDoubleClick={abrirProfessor}
                  onRowContextMenu={(p, e) => {
                    e.preventDefault();
                    setSelecionadoId(p.id ?? null);
                    setMenu({ id: p.id ?? "", x: e.clientX, y: e.clientY });
                  }}
                  rowClassName={(p) => (selecionadoId === p.id ? "row-selected" : "")}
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
        const alvo = professores.find((p) => p.id === menu.id);
        if (!alvo) return null;
        return (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
            <div
              ref={(el) => manterNaTela(el)} className="fixed z-50 min-w-[120px] border border-slate-200 bg-white p-[3px] flex flex-col gap-[3px]"
              style={{ left: menu.x, top: menu.y, boxShadow: "0 4px 10px rgba(0,0,0,0.18)" }}
            >
              {!menu.noVer && (
                <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); abrirProfessor(alvo); }}>Ver</button>
              )}
              <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); pedirExclusao(alvo); }}>Excluir</button>
            </div>
          </>
        );
      })()}

      {lookupAberto && (
        <LookupModal
          {...configLookup}
          onClose={() => setLookupAberto(false)}
          onSelect={(item) => {
            setForm((f) => (f ? { ...f, nr_seq_professor: String(item.nr_sequencia) } : f));
            setLookupAberto(false);
          }}
        />
      )}
    </div>
  );
}
