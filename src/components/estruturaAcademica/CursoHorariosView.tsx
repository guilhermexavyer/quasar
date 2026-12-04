"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Curso } from "@/types/curso";
import type { Horario } from "@/types/horario";
import type { CampoStatus } from "@/lib/camposConfigUtils";
import { COLECAO_CURSO_HORARIO, horarioValido, ordemTurno, rotuloTurno } from "@/lib/horarioUtils";
import { ordemDiaSemana, rotuloDiaSemana } from "@/lib/diaSemanaUtils";
import { formatDate } from "@/lib/pessoaFisicaUtils";
import { atualizarHorario, criarHorario, excluirHorario, observarHorariosDoCurso } from "@/services/horarioService";
import Select from "@/components/ui/Select";
import LoadingModal from "@/components/ui/LoadingModal";
import RotuloCampo from "@/components/ui/RotuloCampo";
import RequiredAsterisk from "@/components/ui/RequiredAsterisk";
import BotaoSalvarEAdicionar from "@/components/ui/BotaoSalvarEAdicionar";
import NavegacaoRegistros from "@/components/ui/NavegacaoRegistros";
import AbasRegistros, { type Aba } from "@/components/ui/AbasRegistros";
import ResizableTable, { proximaOrdenacao, type ConfigColunasTabela, type ResizableTableColumn } from "@/components/ui/ResizableTable";
import PaginationFooter, { usePagination } from "@/components/ui/PaginationFooter";
import HorarioCamposForm, { HORARIO_CAMPOS_VAZIOS, type HorarioCamposValores } from "@/components/estruturaAcademica/HorarioCamposForm";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";
import { elementoVisivel } from "@/lib/visibilidade";
import { manterNaTela } from "@/lib/posicaoNaTela";
import { setasDoDetalhe } from "@/lib/setasDetalhe";

/** Abas da tela aberta pelo duplo clique em Cursos. */
export type CursoDetalheAba = "horarios";

/** Campos que podem ser obrigatórios (Campos x Formulários). */
const CAMPOS = ["ds_horario", "ie_dia_semana", "ie_turno", "hr_inicial", "hr_final"] as const;

interface FormHorario extends HorarioCamposValores {
  /** Horário em edição; ausente = novo horário. */
  id?: string;
  ds_horario: string;
}

const FORM_VAZIO: FormHorario = { ds_horario: "", ...HORARIO_CAMPOS_VAZIOS };

const CLASSE_LINK = "inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2 disabled:cursor-default disabled:opacity-40 disabled:active:outline-none";
const CLASSE_ITEM_MENU = "w-full text-[0.8rem] text-[#222] hover:bg-[#eee] text-left bg-transparent cursor-pointer";
const ESTILO_ITEM_MENU = { padding: "0.2rem 0.4rem" };

interface Props {
  curso: Curso;
  /** Abas permitidas (Horários) e troca de aba. */
  abas: Aba<CursoDetalheAba>[];
  onTrocarAba: (aba: CursoDetalheAba) => void;
  selectOptions: { value: string; label: string }[];
  manageSelection: string;
  onManageSelectionChange: (v: string) => void;
  allowedSubmodulos?: string[];
  /** Navegação entre os cursos (setas). */
  onPrevRecord: () => void;
  onNextRecord: () => void;
  hasPrevRecord: boolean;
  hasNextRecord: boolean;
  /** Volta para a lista de cursos (breadcrumb). */
  onVoltar: () => void;
  /** Regras de campos do perfil ativo (coleção curso_horario). */
  campoRegras?: Record<string, CampoStatus>;
  onOpenAudit: (colecao: string, id: string) => void;
  resolverNomeAutor?: (nome: string) => string;
  onMessage: (mensagem: string) => void;
  onSavingChange?: (salvando: boolean) => void;
  confirmar: (titulo: string, mensagem: string, acao: () => void) => void;
  colunas?: ConfigColunasTabela;
}

/**
 * Horários de um curso (duplo clique na lista de cursos, aba Horários), no mesmo molde das Etapas
 * do período letivo: dropdown pai, setas, breadcrumb, abas, lista e o formulário de horário
 * (Sequência, Descrição, Dia da semana, Turno, Horário inicial, Horário final e Status).
 */
export default function CursoHorariosView({
  curso,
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
  campoRegras = {},
  onOpenAudit,
  resolverNomeAutor = (nome) => nome,
  onMessage,
  onSavingChange,
  confirmar,
  colunas,
}: Props) {
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; noVer?: boolean } | null>(null);
  // Três cliques: crescente → decrescente → padrão (coluna null = # decrescente).
  const [sortColumn, setSortColumn] = useOrdenacaoPersistida<string | null>("cursoHorarios.coluna", null);
  const [sortAsc, setSortAsc] = useOrdenacaoPersistida<boolean>("cursoHorarios.asc", true);
  /** Formulário aberto (null = lista). */
  const [form, setForm] = useState<FormHorario | null>(null);
  const [erros, setErros] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  /** "Salvar e adicionar": depois de gravar, abre um horário novo. */
  const novoAposSalvarRef = useRef(false);
  /** Ctrl+Shift+S: grava e continua no formulário do registro (lido e zerado a cada envio). */
  const continuarAposSalvarRef = useRef(false);

  // Horários do curso em tempo real.
  useEffect(() => {
    return observarHorariosDoCurso(
      curso.nr_sequencia,
      (lista) => { setHorarios(lista); setCarregando(false); },
      () => { setCarregando(false); onMessage("Erro ao carregar registros."); }
    );
    // onMessage é estável o suficiente; recarrega só ao trocar de curso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curso.nr_sequencia]);

  useEffect(() => { onSavingChange?.(salvando); }, [salvando, onSavingChange]);

  // Ctrl+S salva o horário aberto (só o que está visível na tela); Ctrl+Shift+S continua no formulário.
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

  const statusDe = (campo: string): CampoStatus => campoRegras[campo] ?? "N";
  const asterisco = (campo: string) => (statusDe(campo) === "O" ? <RequiredAsterisk /> : undefined);
  const classeCampo = (campo: string) =>
    `w-full rounded-[3px] border ${erros.includes(campo) ? "border-red-500" : "border-slate-300"} bg-white px-2 py-1.5 text-sm transition focus:border-[#003056] focus:outline-none placeholder:text-[#aaa] disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`;
  const aux = {
    renderFieldLabel: (campo: string, rotulo: string) => <RotuloCampo texto={rotulo} colecao={COLECAO_CURSO_HORARIO} campo={campo} prefixo={asterisco(campo)} />,
    inputClass: classeCampo,
    statusDe,
  };

  const horarioAberto = form?.id ? horarios.find((h) => h.id === form.id) : undefined;

  const ordenados = useMemo(() => {
    const coluna = sortColumn ?? "nr_sequencia";
    const asc = sortColumn ? sortAsc : false; // padrão: mais recente primeiro (como nas demais listas)
    const valor = (h: Horario): number | string => {
      if (coluna === "nr_sequencia") return h.nr_sequencia ?? 0;
      if (coluna === "ie_dia_semana") return ordemDiaSemana(h.ie_dia_semana);
      if (coluna === "ie_turno") return ordemTurno(h.ie_turno);
      return String(h[coluna as keyof Horario] ?? "").toLowerCase();
    };
    return [...horarios].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return asc ? cmp : -cmp;
    });
  }, [horarios, sortColumn, sortAsc]);

  const paginacao = usePagination(ordenados.length, `cursoHorarios:${curso.id ?? ""}`);

  const columns: ResizableTableColumn<Horario>[] = useMemo(() => [
    { key: "nr_sequencia", label: "#", cellClassName: "text-right", render: (h) => <span className="text-sm">{h.nr_sequencia}</span> },
    { key: "ds_horario", label: "Descrição", width: 260, render: (h) => <span className="text-sm text-black">{h.ds_horario ?? ""}</span> },
    { key: "ie_dia_semana", label: "Dia da semana", render: (h) => <span className="text-sm">{rotuloDiaSemana(h.ie_dia_semana)}</span> },
    { key: "ie_turno", label: "Turno", render: (h) => <span className="text-sm">{rotuloTurno(h.ie_turno)}</span> },
    { key: "hr_inicial", label: "Horário inicial", render: (h) => <span className="text-sm">{h.hr_inicial ?? ""}</span> },
    { key: "hr_final", label: "Horário final", render: (h) => <span className="text-sm">{h.hr_final ?? ""}</span> },
    { key: "ie_status", label: "Status", render: (h) => <span className="text-sm">{h.ie_status === "I" ? "Inativo" : "Ativo"}</span> },
    { key: "dt_criacao", label: "Criação", render: (h) => <span className="text-sm">{formatDate(String(h.dt_criacao ?? ""))}</span> },
    { key: "dt_alteracao", label: "Alteração", render: (h) => <span className="text-sm">{formatDate(String(h.dt_alteracao ?? ""))}</span> },
    { key: "ds_usuario_criacao", label: "Usuário criação", render: (h) => <span className="text-sm">{h.ds_usuario_criacao ?? ""}</span> },
    { key: "ds_usuario_alteracao", label: "Usuário alteração", render: (h) => <span className="text-sm">{h.ds_usuario_alteracao ?? ""}</span> },
  ], []);

  function abrirHorario(h: Horario) {
    setSelecionadoId(h.id ?? null);
    setErros([]);
    setForm({
      id: h.id,
      ds_horario: h.ds_horario ?? "",
      ie_dia_semana: h.ie_dia_semana ?? "",
      ie_turno: h.ie_turno ?? "",
      hr_inicial: h.hr_inicial ?? "",
      hr_final: h.hr_final ?? "",
      ie_status: h.ie_status ?? "A",
    });
  }

  function novoHorario() {
    setErros([]);
    setForm({ ...FORM_VAZIO });
  }

  function fecharFormulario() {
    setErros([]);
    setForm(null);
  }

  function pedirExclusao(h: Horario) {
    confirmar("Excluir registro", `Deseja mesmo excluir o horário ${h.nr_sequencia ?? ""}?`, async () => {
      if (!h.id) return;
      try {
        await excluirHorario(h.id);
        if (form?.id === h.id) fecharFormulario();
        onMessage("Excluído com sucesso!");
      } catch (err) {
        onMessage(err instanceof Error && err.message ? err.message : "Erro ao excluir.");
      }
    });
  }

  /** Ativa ou inativa o horário (menu de contexto); com o formulário dele aberto, o Status acompanha. */
  async function alternarStatus(h: Horario) {
    if (!h.id) return;
    const novo = h.ie_status === "I" ? "A" : "I";
    try {
      await atualizarHorario(h.id, { ie_status: novo });
      if (form?.id === h.id) setForm((f) => (f ? { ...f, ie_status: novo } : f));
      onMessage(novo === "I" ? "Registro inativado com sucesso!" : "Registro ativado com sucesso!");
    } catch {
      onMessage(novo === "I" ? "Erro ao inativar o registro." : "Erro ao ativar o registro.");
    }
  }

  async function salvar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    // Lido e zerado já no início: se a validação barrar, o próximo Salvar não abre um novo.
    const novoAposSalvar = novoAposSalvarRef.current;
    novoAposSalvarRef.current = false;
    const continuar = continuarAposSalvarRef.current;
    continuarAposSalvarRef.current = false;
    if (!form || salvando) return;
    const faltando = CAMPOS.filter((c) => statusDe(c) === "O" && !String(form[c] ?? "").trim());
    setErros([...faltando]);
    if (faltando.length > 0) {
      onMessage("Preencha os campos obrigatórios.");
      return;
    }
    // Horários digitados precisam ser válidos (HH:MM) e o final, depois do inicial.
    const invalidos = (["hr_inicial", "hr_final"] as const).filter((c) => form[c] && !horarioValido(form[c]));
    if (invalidos.length > 0) {
      setErros([...invalidos]);
      onMessage("Horário inválido: informe no formato HH:MM (00:00 a 23:59).");
      return;
    }
    if (form.hr_inicial && form.hr_final && form.hr_final <= form.hr_inicial) {
      setErros(["hr_final"]);
      onMessage("O horário final deve ser depois do horário inicial.");
      return;
    }
    const dados = {
      ds_horario: form.ds_horario.trim(),
      ie_dia_semana: form.ie_dia_semana || null,
      ie_turno: form.ie_turno || null,
      hr_inicial: form.hr_inicial || null,
      hr_final: form.hr_final || null,
      ie_status: form.ie_status || "A",
    };
    if (horarioAberto) {
      const mudou = (Object.keys(dados) as (keyof typeof dados)[]).some((k) => String(horarioAberto[k] ?? (k === "ie_status" ? "A" : "")) !== String(dados[k] ?? ""));
      if (!mudou) {
        onMessage("Nenhuma alteração detectada.");
        if (novoAposSalvar) novoHorario();
        else if (!continuar) fecharFormulario();
        return;
      }
    }
    setSalvando(true);
    try {
      if (form.id) {
        await atualizarHorario(form.id, dados as Partial<Horario>);
        onMessage("Registro alterado com sucesso!");
      } else {
        const criado = await criarHorario({ ...(dados as Partial<Horario>), nr_seq_curso: curso.nr_sequencia });
        setSelecionadoId(criado.id ?? null);
        if (continuar) setForm((f) => (f ? { ...f, id: criado.id } : f));
        onMessage("Registro criado com sucesso!");
      }
      if (novoAposSalvar) novoHorario();
      else if (!continuar) fecharFormulario();
    } catch (err) {
      onMessage(err instanceof Error && err.message ? `Erro ao salvar: ${err.message}` : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  // Setas: na lista, entre os cursos; no "Ver" de um horário, entre os horários.
  const setas = setasDoDetalhe({ ordenados, emFormulario: !!form, abertoId: form?.id, abrir: abrirHorario, pai: { anterior: onPrevRecord, proxima: onNextRecord, temAnterior: hasPrevRecord, temProxima: hasNextRecord } });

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
              { chave: "curso", texto: `Curso: ${curso.nr_sequencia ?? ""} ${curso.ds_curso ?? ""}`, onClick: onVoltar },
              ...(horarioAberto ? [{ chave: "horario", texto: `Horário: ${horarioAberto.nr_sequencia ?? ""} ${horarioAberto.ds_horario ?? ""}`, onClick: fecharFormulario }] : []),
            ]}
          />
        </div>
        <div className="flex items-center gap-3">
          {!form && <AbasRegistros abas={abas} ativa="horarios" onChange={onTrocarAba} />}
          {!form && <button type="button" onClick={novoHorario} className={CLASSE_LINK}>Adicionar</button>}
          {form && <button type="button" onClick={fecharFormulario} className={CLASSE_LINK}>Fechar</button>}
        </div>
      </div>

      {form ? (
        /* ── Formulário do horário ── */
        <form
          ref={formRef}
          onSubmit={salvar}
          className="mt-6 flex-1 flex flex-col min-h-0"
          // "Ver" do horário: o menu dele (não o do curso).
          onContextMenu={(e) => {
            if (!horarioAberto?.id) return;
            e.preventDefault();
            e.stopPropagation();
            setMenu({ id: horarioAberto.id, x: e.clientX, y: e.clientY, noVer: true });
          }}
        >
          <div className="grid gap-[15px] sm:grid-cols-12 pt-2">
            <div className="sm:col-span-1">
              <RotuloCampo texto="Sequência" colecao={COLECAO_CURSO_HORARIO} campo="nr_sequencia" />
              <input disabled value={String(horarioAberto?.nr_sequencia ?? "")} className="w-full rounded-[3px] border border-slate-300 px-2 py-1.5 text-sm transition focus:outline-none" />
            </div>
            <div className="sm:col-span-3">
              <RotuloCampo texto="Descrição" colecao={COLECAO_CURSO_HORARIO} campo="ds_horario" prefixo={asterisco("ds_horario")} />
              <input
                disabled={statusDe("ds_horario") === "D"}
                className={classeCampo("ds_horario")}
                value={form.ds_horario}
                onChange={(e) => setForm({ ...form, ds_horario: e.target.value })}
              />
            </div>
            <HorarioCamposForm
              aux={aux}
              valores={form}
              campoErros={erros}
              onChange={(campo, valor) => setForm((f) => (f ? { ...f, [campo]: valor } : f))}
            />
          </div>

          <div className="mt-auto pt-4">
            <div className="flex items-center justify-between gap-3">
              {horarioAberto && (
                <div className="text-[13px] text-slate-500">
                  {([
                    ["Criado", horarioAberto.ds_usuario_criacao, horarioAberto.dt_criacao],
                    ["Alterado", horarioAberto.ds_usuario_alteracao, horarioAberto.dt_alteracao],
                  ] as const).map(([acao, autor, data], i) => (
                    <div key={acao} className={`relative group flex items-center gap-2 ${i > 0 ? "mt-1" : ""}`}>
                      <span>{acao} por {resolverNomeAutor(autor ?? "") || "-"} em {data ? formatDate(data) : "-"}</span>
                      <button
                        type="button"
                        aria-hidden="true"
                        onClick={() => horarioAberto.id && onOpenAudit(COLECAO_CURSO_HORARIO, horarioAberto.id)}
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
        /* ── Lista de horários ── */
        <div className="mt-6 flex-1 flex flex-col min-h-0">
          {carregando && <LoadingModal open message="Carregando..." />}
          {!carregando && horarios.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
              <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">Clique em &quot;Adicionar&quot; para cadastrar um horário.</p>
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
                  onRowDoubleClick={abrirHorario}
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
        const alvo = horarios.find((h) => h.id === menu.id);
        if (!alvo) return null;
        return (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
            <div
              ref={(el) => manterNaTela(el)} className="fixed z-50 min-w-[120px] border border-slate-200 bg-white p-[3px] flex flex-col gap-[3px]"
              style={{ left: menu.x, top: menu.y, boxShadow: "0 4px 10px rgba(0,0,0,0.18)" }}
            >
              {!menu.noVer && (
                <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); abrirHorario(alvo); }}>Ver</button>
              )}
              <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); void alternarStatus(alvo); }}>{alvo.ie_status === "I" ? "Ativar" : "Inativar"}</button>
              <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); pedirExclusao(alvo); }}>Excluir</button>
            </div>
          </>
        );
      })()}
    </div>
  );
}
