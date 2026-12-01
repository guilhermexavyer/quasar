"use client";

import { useMemo, useState } from "react";
import type { PlanoAula } from "@/types/planoAula";
import { formatDate } from "@/lib/pessoaFisicaUtils";
import { rotuloDiaSemana, ordemDiaSemana } from "@/lib/diaSemanaUtils";
import { numeroDaData } from "@/lib/planoAulaUtils";
import Select from "@/components/ui/Select";
import ResizableTable, { proximaOrdenacao, type ConfigColunasTabela, type ResizableTableColumn } from "@/components/ui/ResizableTable";
import PaginationFooter, { usePagination } from "@/components/ui/PaginationFooter";
import NavegacaoRegistros from "@/components/ui/NavegacaoRegistros";
import AbasRegistros, { type Aba } from "@/components/ui/AbasRegistros";
import type { TurmaDisciplinaDetalheAba } from "@/components/estruturaAcademica/TurmaDisciplinaProfessoresView";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";

interface Props {
  /** Turma x Disciplina aberta (breadcrumb). */
  nrSequencia: number;
  descricao: string;
  /** Abas permitidas (Professores, Planos de Aula) e troca de aba. */
  abas: Aba<TurmaDisciplinaDetalheAba>[];
  onTrocarAba: (aba: TurmaDisciplinaDetalheAba) => void;
  /** Planos de aula da Turma x Disciplina, já com Horário inicial e Horário final do horário vinculado. */
  planos: PlanoAula[];
  /** Descrição do horário (coluna "Descrição horário"). */
  descricaoHorario: (nrSeqHorario: unknown) => string;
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
  colunas?: ConfigColunasTabela;
}

/**
 * Planos de aula de uma Turma x Disciplina (duplo clique na lista de Turmas x Disciplinas),
 * no mesmo molde dos Feriados de um período letivo: dropdown pai, setas, breadcrumb e o menu
 * de abas. Só consulta: os planos são gerados pelo menu de contexto "Gerar plano de aula",
 * então o "Adicionar" aparece, mas desabilitado.
 */
export default function TurmaDisciplinaPlanosAulaView({
  nrSequencia,
  descricao,
  abas,
  onTrocarAba,
  planos,
  descricaoHorario,
  selectOptions,
  manageSelection,
  onManageSelectionChange,
  allowedSubmodulos = [],
  onPrevRecord,
  onNextRecord,
  hasPrevRecord,
  hasNextRecord,
  onVoltar,
  colunas,
}: Props) {
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  // Três cliques: crescente → decrescente → padrão (coluna null = pela data da aula).
  const [sortColumn, setSortColumn] = useOrdenacaoPersistida<string | null>("turmaDisciplina.planosAula.coluna", null);
  const [sortAsc, setSortAsc] = useOrdenacaoPersistida<boolean>("turmaDisciplina.planosAula.asc", true);

  const ordenados = useMemo(() => {
    const coluna = sortColumn ?? 'dt_aula';
    const asc = sortColumn ? sortAsc : true; // padrão: a primeira aula primeiro
    const valor = (p: PlanoAula): number | string => {
      if (coluna === 'dt_aula') return numeroDaData(p.dt_aula) * 10000 + Number(String(p.hr_inicial ?? '').replace(':', '') || 0);
      if (coluna === 'nr_sequencia') return p.nr_sequencia ?? 0;
      if (coluna === 'ie_dia_semana') return ordemDiaSemana(p.ie_dia_semana);
      if (coluna === 'nr_seq_horario') return descricaoHorario(p.nr_seq_horario).toLowerCase();
      return String(p[coluna as keyof PlanoAula] ?? '').toLowerCase();
    };
    return [...planos].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR');
      return asc ? cmp : -cmp;
    });
  }, [planos, sortColumn, sortAsc, descricaoHorario]);

  const paginacao = usePagination(ordenados.length, `planosAula:${nrSequencia}`);

  const columns: ResizableTableColumn<PlanoAula>[] = useMemo(() => [
    { key: 'nr_sequencia', label: '#', cellClassName: 'text-right', render: (p) => <span className="text-sm">{p.nr_sequencia}</span> },
    { key: 'dt_aula', label: 'Data da aula', render: (p) => <span className="text-sm">{p.dt_aula ?? ''}</span> },
    { key: 'ie_dia_semana', label: 'Dia da semana', render: (p) => <span className="text-sm">{rotuloDiaSemana(p.ie_dia_semana)}</span> },
    { key: 'nr_seq_horario', label: 'Descrição horário', render: (p) => <span className="text-sm">{descricaoHorario(p.nr_seq_horario)}</span> },
    { key: 'hr_inicial', label: 'Horário inicial', render: (p) => <span className="text-sm">{p.hr_inicial ?? ''}</span> },
    { key: 'hr_final', label: 'Horário final', render: (p) => <span className="text-sm">{p.hr_final ?? ''}</span> },
    { key: 'dt_criacao', label: 'Criação', render: (p) => <span className="text-sm">{formatDate(String(p.dt_criacao ?? ''))}</span> },
    { key: 'dt_alteracao', label: 'Alteração', render: (p) => <span className="text-sm">{formatDate(String(p.dt_alteracao ?? ''))}</span> },
    { key: 'ds_usuario_criacao', label: 'Usuário criação', render: (p) => <span className="text-sm">{p.ds_usuario_criacao ?? ''}</span> },
    { key: 'ds_usuario_alteracao', label: 'Usuário alteração', render: (p) => <span className="text-sm">{p.ds_usuario_alteracao ?? ''}</span> },
  ], [descricaoHorario]);

  const classeSeta = (ativo: boolean) =>
    `inline-flex items-center justify-center rounded-[3px] border border-slate-300 bg-[#ddd] px-[5px] py-[5px] text-sm text-black cursor-pointer ${ativo ? 'hover:bg-slate-300' : 'opacity-40'}`;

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
            <button type="button" onClick={onPrevRecord} disabled={!hasPrevRecord} className={classeSeta(hasPrevRecord)} style={{ borderBottomColor: '#000' }} aria-label="Registro anterior">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18 9 12l6-6" /></svg>
            </button>
            <button type="button" onClick={onNextRecord} disabled={!hasNextRecord} className={classeSeta(hasNextRecord)} style={{ borderBottomColor: '#000' }} aria-label="Próximo registro">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18 15 12 9 6" /></svg>
            </button>
          </div>
          <NavegacaoRegistros
            className="ml-2"
            itens={[{ chave: 'turmaDisciplina', texto: `Turma x Disciplina: ${nrSequencia} ${descricao}`, onClick: onVoltar }]}
          />
        </div>
        <div className="flex items-center gap-3">
          <AbasRegistros abas={abas} ativa="planosAula" onChange={onTrocarAba} />
          <button
            type="button"
            disabled
            className="inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer disabled:cursor-default disabled:opacity-40"
          >
            Adicionar
          </button>
        </div>
      </div>

      {/* ── Lista dos planos de aula ── */}
      <div className="mt-6 flex-1 flex flex-col min-h-0">
        {planos.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 py-16 text-center">
            <p className="mt-4 font-medium text-slate-500">Nenhum registro encontrado.</p>
            <p className="mt-1 text-sm text-slate-500">Os planos de aula são gerados pelo menu de contexto &quot;Gerar plano de aula&quot;.</p>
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
                rowClassName={(p) => (selecionadoId === p.id ? 'row-selected' : '')}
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
    </div>
  );
}
