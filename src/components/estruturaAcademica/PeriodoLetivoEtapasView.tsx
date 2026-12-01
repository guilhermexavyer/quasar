"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PeriodoLetivo } from "@/types/periodoLetivo";
import type { PeriodoLetivoEtapa } from "@/types/periodoLetivoEtapa";
import type { CampoStatus } from "@/lib/camposConfigUtils";
import { COLECAO_PERIODO_LETIVO_ETAPA, TIPOS_ETAPA, dataDaEtapa } from "@/lib/periodoLetivoEtapaUtils";
import { diaMesValido, mascararDiaMes } from "@/lib/periodoLetivoFeriadoUtils";
import { formatDate, parseDateInput } from "@/lib/pessoaFisicaUtils";
import { atualizarEtapa, criarEtapa, excluirEtapa, observarEtapasDoPeriodo } from "@/services/periodoLetivoEtapaService";
import Select from "@/components/ui/Select";
import LoadingModal from "@/components/ui/LoadingModal";
import RotuloCampo from "@/components/ui/RotuloCampo";
import RequiredAsterisk from "@/components/ui/RequiredAsterisk";
import BotaoSalvarEAdicionar from "@/components/ui/BotaoSalvarEAdicionar";
import NavegacaoRegistros from "@/components/ui/NavegacaoRegistros";
import AbasRegistros, { type Aba } from "@/components/ui/AbasRegistros";
import ResizableTable, { proximaOrdenacao, type ConfigColunasTabela, type ResizableTableColumn } from "@/components/ui/ResizableTable";
import PaginationFooter, { usePagination } from "@/components/ui/PaginationFooter";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";
import { elementoVisivel } from "@/lib/visibilidade";
import { manterNaTela } from "@/lib/posicaoNaTela";
import { setasDoDetalhe } from "@/lib/setasDetalhe";

/** Abas da tela aberta pelo duplo clique em Período letivo. */
export type PeriodoLetivoDetalheAba = "feriados" | "etapas";

type CampoEtapa = "ds_etapa" | "dt_inicial" | "dt_final" | "ie_frequencia" | "ie_notas";
/** Campos que podem ser obrigatórios (Campos x Formulários); os checkboxes não. */
const CAMPOS: CampoEtapa[] = ["ds_etapa", "dt_inicial", "dt_final"];

interface FormEtapa {
  /** Etapa em edição; ausente = nova etapa. */
  id?: string;
  ds_etapa: string;
  /** DD/MM. */
  dt_inicial: string;
  dt_final: string;
  /** 'S' / 'N'. */
  ie_frequencia: string;
  ie_notas: string;
}

const FORM_VAZIO: FormEtapa = { ds_etapa: "", dt_inicial: "", dt_final: "", ie_frequencia: "N", ie_notas: "N" };

const CLASSE_LINK = "inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2 disabled:cursor-default disabled:opacity-40 disabled:active:outline-none";
const CLASSE_ITEM_MENU = "w-full text-[0.8rem] text-[#222] hover:bg-[#eee] text-left bg-transparent cursor-pointer";
const ESTILO_ITEM_MENU = { padding: "0.2rem 0.4rem" };

/** Data DD/MM/AAAA (ou ISO) → número AAAAMMDD, para ordenar e comparar (0 se vazia). */
function chaveData(valor?: string | null): number {
  const texto = String(valor ?? "");
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return Number(iso[1]) * 10000 + Number(iso[2]) * 100 + Number(iso[3]);
  return parseDateInput(texto) ?? 0;
}

interface Props {
  periodo: PeriodoLetivo;
  /** Abas permitidas (Feriados, Etapas) e troca de aba. */
  abas: Aba<PeriodoLetivoDetalheAba>[];
  onTrocarAba: (aba: PeriodoLetivoDetalheAba) => void;
  selectOptions: { value: string; label: string }[];
  manageSelection: string;
  onManageSelectionChange: (v: string) => void;
  allowedSubmodulos?: string[];
  /** Navegação entre os períodos letivos (setas). */
  onPrevRecord: () => void;
  onNextRecord: () => void;
  hasPrevRecord: boolean;
  hasNextRecord: boolean;
  /** Volta para a lista de períodos letivos (breadcrumb). */
  onVoltar: () => void;
  /** Regras de campos do perfil ativo (coleção periodo_letivo_etapa). */
  campoRegras?: Record<string, CampoStatus>;
  onOpenAudit: (colecao: string, id: string) => void;
  resolverNomeAutor?: (nome: string) => string;
  onMessage: (mensagem: string) => void;
  onSavingChange?: (salvando: boolean) => void;
  confirmar: (titulo: string, mensagem: string, acao: () => void) => void;
  colunas?: ConfigColunasTabela;
}

/**
 * Etapas de um período letivo (duplo clique na lista de períodos letivos, aba Etapas), no mesmo
 * molde dos Feriados: dropdown pai, setas, breadcrumb, abas, lista e formulário (Sequência,
 * Descrição, Data inicial, Data final e Tipo). As datas da etapa ficam dentro do período letivo.
 */
export default function PeriodoLetivoEtapasView({
  periodo,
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
  const [etapas, setEtapas] = useState<PeriodoLetivoEtapa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; noVer?: boolean } | null>(null);
  // Três cliques: crescente → decrescente → padrão (coluna null = pela data inicial).
  const [sortColumn, setSortColumn] = useOrdenacaoPersistida<string | null>("etapas.coluna", null);
  const [sortAsc, setSortAsc] = useOrdenacaoPersistida<boolean>("etapas.asc", true);
  /** Formulário aberto (null = lista). */
  const [form, setForm] = useState<FormEtapa | null>(null);
  const [erros, setErros] = useState<CampoEtapa[]>([]);
  const [salvando, setSalvando] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  /** "Salvar e adicionar": depois de gravar, abre uma etapa nova. */
  const novoAposSalvarRef = useRef(false);
  /** Ctrl+Shift+S: grava e continua no formulário do registro (lido e zerado a cada envio). */
  const continuarAposSalvarRef = useRef(false);

  // Etapas do período em tempo real.
  useEffect(() => {
    return observarEtapasDoPeriodo(
      periodo.nr_sequencia,
      (lista) => { setEtapas(lista); setCarregando(false); },
      () => { setCarregando(false); onMessage("Erro ao carregar registros."); }
    );
    // onMessage é estável o suficiente; recarrega só ao trocar de período.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo.nr_sequencia]);

  useEffect(() => { onSavingChange?.(salvando); }, [salvando, onSavingChange]);

  // Ctrl+S salva a etapa aberta (só o que está visível na tela); Ctrl+Shift+S continua no formulário.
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

  const statusDe = (campo: CampoEtapa): CampoStatus => campoRegras[campo] ?? "N";
  const asterisco = (campo: CampoEtapa) => (statusDe(campo) === "O" ? <RequiredAsterisk /> : undefined);
  const classeCampo = (campo: CampoEtapa) =>
    `w-full rounded-[3px] border ${erros.includes(campo) ? "border-red-500" : "border-slate-300"} bg-white px-2 py-1.5 text-sm transition focus:border-[#003056] focus:outline-none placeholder:text-[#aaa] disabled:cursor-default disabled:bg-slate-100 disabled:text-slate-500`;

  const etapaAberta = form?.id ? etapas.find((e) => e.id === form.id) : undefined;
  /** Dia e mês → data completa (o ano é o do período letivo), como número AAAAMMDD. */
  const chaveDiaMesDoPeriodo = (diaMes?: string) => chaveData(dataDaEtapa(diaMes, periodo));

  const ordenados = useMemo(() => {
    const coluna = sortColumn ?? "nr_sequencia";
    const asc = sortColumn ? sortAsc : false; // padrão: mais recente primeiro (como nas demais listas)
    const valor = (e: PeriodoLetivoEtapa): number | string => {
      if (coluna === "nr_sequencia") return e.nr_sequencia ?? 0;
      if (coluna === "dt_inicial" || coluna === "dt_final") return chaveDiaMesDoPeriodo(e[coluna]);
      return String(e[coluna as keyof PeriodoLetivoEtapa] ?? "").toLowerCase();
    };
    return [...etapas].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return asc ? cmp : -cmp;
    });
    // chaveDiaMesDoPeriodo depende só do período (a tela monta de novo ao trocar de período).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapas, sortColumn, sortAsc]);

  const paginacao = usePagination(ordenados.length, `etapas:${periodo.id ?? ""}`);

  const columns: ResizableTableColumn<PeriodoLetivoEtapa>[] = useMemo(() => [
    { key: "nr_sequencia", label: "#", cellClassName: "text-right", render: (e) => <span className="text-sm">{e.nr_sequencia}</span> },
    { key: "ds_etapa", label: "Descrição", width: 260, render: (e) => <span className="text-sm text-black">{e.ds_etapa ?? ""}</span> },
    { key: "dt_inicial", label: "Data inicial", render: (e) => <span className="text-sm">{e.dt_inicial ?? ""}</span> },
    { key: "dt_final", label: "Data final", render: (e) => <span className="text-sm">{e.dt_final ?? ""}</span> },
    ...TIPOS_ETAPA.map(({ campo, rotulo }) => ({
      key: campo,
      label: rotulo,
      render: (e: PeriodoLetivoEtapa) => <span className="text-sm">{e[campo] === "S" ? "Sim" : "Não"}</span>,
    })),
    { key: "dt_criacao", label: "Criação", render: (e) => <span className="text-sm">{formatDate(String(e.dt_criacao ?? ""))}</span> },
    { key: "dt_alteracao", label: "Alteração", render: (e) => <span className="text-sm">{formatDate(String(e.dt_alteracao ?? ""))}</span> },
    { key: "ds_usuario_criacao", label: "Usuário criação", render: (e) => <span className="text-sm">{e.ds_usuario_criacao ?? ""}</span> },
    { key: "ds_usuario_alteracao", label: "Usuário alteração", render: (e) => <span className="text-sm">{e.ds_usuario_alteracao ?? ""}</span> },
  ], []);

  function abrirEtapa(e: PeriodoLetivoEtapa) {
    setSelecionadoId(e.id ?? null);
    setErros([]);
    setForm({ id: e.id, ds_etapa: e.ds_etapa ?? "", dt_inicial: e.dt_inicial ?? "", dt_final: e.dt_final ?? "", ie_frequencia: e.ie_frequencia === "S" ? "S" : "N", ie_notas: e.ie_notas === "S" ? "S" : "N" });
  }

  function novaEtapa() {
    setErros([]);
    setForm({ ...FORM_VAZIO });
  }

  function fecharFormulario() {
    setErros([]);
    setForm(null);
  }

  function pedirExclusao(e: PeriodoLetivoEtapa) {
    confirmar("Excluir registro", `Deseja mesmo excluir a etapa ${e.nr_sequencia ?? ""}?`, async () => {
      if (!e.id) return;
      try {
        await excluirEtapa(e.id);
        if (form?.id === e.id) fecharFormulario();
        onMessage("Excluído com sucesso!");
      } catch (err) {
        onMessage(err instanceof Error && err.message ? err.message : "Erro ao excluir.");
      }
    });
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
    setErros(faltando);
    if (faltando.length > 0) {
      onMessage("Preencha os campos obrigatórios.");
      return;
    }
    const invalidas = (["dt_inicial", "dt_final"] as const).filter((c) => form[c] && !diaMesValido(form[c]));
    if (invalidas.length > 0) {
      setErros(invalidas);
      onMessage("Informe um dia e mês válidos (DD/MM).");
      return;
    }
    // O ano é o do período letivo: a etapa fica dentro dele (início até o término, ou a previsão de término).
    const inicioPeriodo = chaveData(periodo.dt_inicio);
    const fimPeriodo = chaveData(periodo.dt_termino || periodo.dt_previsao_termino);
    const foraDoPeriodo = (["dt_inicial", "dt_final"] as const).filter((c) => {
      const d = chaveDiaMesDoPeriodo(form[c]);
      return !!form[c] && (d === 0 || (inicioPeriodo > 0 && d < inicioPeriodo) || (fimPeriodo > 0 && d > fimPeriodo));
    });
    if (foraDoPeriodo.length > 0) {
      setErros(foraDoPeriodo);
      onMessage(`As datas da etapa devem estar dentro do período letivo (${periodo.dt_inicio || "..."} a ${periodo.dt_termino || periodo.dt_previsao_termino || "..."}).`);
      return;
    }
    if (form.dt_inicial && form.dt_final && chaveDiaMesDoPeriodo(form.dt_final) < chaveDiaMesDoPeriodo(form.dt_inicial)) {
      setErros(["dt_final"]);
      onMessage("A data final deve ser igual ou posterior à data inicial.");
      return;
    }
    setSalvando(true);
    try {
      const dados = { ds_etapa: form.ds_etapa.trim(), dt_inicial: form.dt_inicial || null, dt_final: form.dt_final || null, ie_frequencia: form.ie_frequencia, ie_notas: form.ie_notas };
      if (form.id) {
        await atualizarEtapa(form.id, dados as Partial<PeriodoLetivoEtapa>);
        onMessage("Registro alterado com sucesso!");
      } else {
        const criado = await criarEtapa({ ...(dados as Partial<PeriodoLetivoEtapa>), nr_seq_periodo_letivo: periodo.nr_sequencia });
        setSelecionadoId(criado.id ?? null);
        if (continuar) setForm((f) => (f ? { ...f, id: criado.id } : f));
        onMessage("Registro criado com sucesso!");
      }
      if (novoAposSalvar) novaEtapa();
      else if (!continuar) fecharFormulario();
    } catch (err) {
      onMessage(err instanceof Error && err.message ? `Erro ao salvar: ${err.message}` : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  // Setas: na lista, entre os períodos letivos; no "Ver" de uma etapa, entre as etapas.
  const setas = setasDoDetalhe({ ordenados, emFormulario: !!form, abertoId: form?.id, abrir: abrirEtapa, pai: { anterior: onPrevRecord, proxima: onNextRecord, temAnterior: hasPrevRecord, temProxima: hasNextRecord } });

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
              { chave: "periodo", texto: `Período letivo: ${periodo.nr_sequencia ?? ""} ${periodo.ds_periodo_letivo ?? ""}`, onClick: onVoltar },
              ...(etapaAberta ? [{ chave: "etapa", texto: `Etapa: ${etapaAberta.nr_sequencia ?? ""} ${etapaAberta.ds_etapa ?? ""}`, onClick: fecharFormulario }] : []),
            ]}
          />
        </div>
        <div className="flex items-center gap-3">
          {!form && <AbasRegistros abas={abas} ativa="etapas" onChange={onTrocarAba} />}
          {!form && <button type="button" onClick={novaEtapa} className={CLASSE_LINK}>Adicionar</button>}
          {form && <button type="button" onClick={fecharFormulario} className={CLASSE_LINK}>Fechar</button>}
        </div>
      </div>

      {form ? (
        /* ── Formulário da etapa ── */
        <form
          ref={formRef}
          onSubmit={salvar}
          className="mt-6 flex-1 flex flex-col min-h-0"
          // "Ver" da etapa: o menu dela (não o do período letivo).
          onContextMenu={(e) => {
            if (!etapaAberta?.id) return;
            e.preventDefault();
            e.stopPropagation();
            setMenu({ id: etapaAberta.id, x: e.clientX, y: e.clientY, noVer: true });
          }}
        >
          <div className="grid gap-[15px] sm:grid-cols-12 pt-2">
            <div className="sm:col-span-1">
              <RotuloCampo texto="Sequência" colecao={COLECAO_PERIODO_LETIVO_ETAPA} campo="nr_sequencia" />
              <input disabled value={String(etapaAberta?.nr_sequencia ?? "")} className="w-full rounded-[3px] border border-slate-300 px-2 py-1.5 text-sm transition focus:outline-none" />
            </div>
            <div className="sm:col-span-4">
              <RotuloCampo texto="Descrição" colecao={COLECAO_PERIODO_LETIVO_ETAPA} campo="ds_etapa" prefixo={asterisco("ds_etapa")} />
              <input
                disabled={statusDe("ds_etapa") === "D"}
                className={classeCampo("ds_etapa")}
                value={form.ds_etapa}
                onChange={(e) => setForm({ ...form, ds_etapa: e.target.value })}
              />
            </div>
            {(["dt_inicial", "dt_final"] as const).map((campo) => (
              <div key={campo} className="sm:col-span-2">
                <RotuloCampo texto={campo === "dt_inicial" ? "Data inicial" : "Data final"} colecao={COLECAO_PERIODO_LETIVO_ETAPA} campo={campo} prefixo={asterisco(campo)} />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="DD/MM"
                  disabled={statusDe(campo) === "D"}
                  className={classeCampo(campo)}
                  value={form[campo]}
                  onChange={(e) => setForm({ ...form, [campo]: mascararDiaMes(e.target.value) })}
                />
              </div>
            ))}
            {/* Tipo da etapa: um checkbox por coluna (Frequência, Notas); podem ser os dois. */}
            <div className="sm:col-span-3 flex gap-8">
            {TIPOS_ETAPA.map(({ campo, rotulo }) => (
              <div key={campo}>
                <RotuloCampo texto={rotulo} colecao={COLECAO_PERIODO_LETIVO_ETAPA} campo={campo} />
                <label className="inline-flex items-center gap-2 text-sm cursor-pointer min-h-[34px]">
                  <input
                    type="checkbox"
                    className="cg-checkbox"
                    aria-label={rotulo}
                    disabled={statusDe(campo) === "D"}
                    checked={form[campo] === "S"}
                    onChange={(e) => setForm({ ...form, [campo]: e.target.checked ? "S" : "N" })}
                  />
                  <span>Sim</span>
                </label>
              </div>
            ))}
            </div>
          </div>

          <div className="mt-auto pt-4">
            <div className="flex items-center justify-between gap-3">
              {etapaAberta && (
                <div className="text-[13px] text-slate-500">
                  {([
                    ["Criado", etapaAberta.ds_usuario_criacao, etapaAberta.dt_criacao],
                    ["Alterado", etapaAberta.ds_usuario_alteracao, etapaAberta.dt_alteracao],
                  ] as const).map(([acao, autor, data], i) => (
                    <div key={acao} className={`relative group flex items-center gap-2 ${i > 0 ? "mt-1" : ""}`}>
                      <span>{acao} por {resolverNomeAutor(autor ?? "") || "-"} em {data ? formatDate(data) : "-"}</span>
                      <button
                        type="button"
                        aria-hidden="true"
                        onClick={() => etapaAberta.id && onOpenAudit(COLECAO_PERIODO_LETIVO_ETAPA, etapaAberta.id)}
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
        /* ── Lista de etapas ── */
        <div className="mt-6 flex-1 flex flex-col min-h-0">
          {carregando && <LoadingModal open message="Carregando..." />}
          {!carregando && etapas.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
              <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">Clique em &quot;Adicionar&quot; para cadastrar uma etapa.</p>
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
                  onRowDoubleClick={abrirEtapa}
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
        const alvo = etapas.find((e) => e.id === menu.id);
        if (!alvo) return null;
        return (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
            <div
              ref={(el) => manterNaTela(el)} className="fixed z-50 min-w-[120px] border border-slate-200 bg-white p-[3px] flex flex-col gap-[3px]"
              style={{ left: menu.x, top: menu.y, boxShadow: "0 4px 10px rgba(0,0,0,0.18)" }}
            >
              {!menu.noVer && (
                <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); abrirEtapa(alvo); }}>Ver</button>
              )}
              <button type="button" className={CLASSE_ITEM_MENU} style={ESTILO_ITEM_MENU} onClick={() => { setMenu(null); pedirExclusao(alvo); }}>Excluir</button>
            </div>
          </>
        );
      })()}
    </div>
  );
}
