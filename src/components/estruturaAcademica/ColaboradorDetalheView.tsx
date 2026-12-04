"use client";

import type { ReactNode } from "react";
import type { Colaborador } from "@/types/colaborador";
import Select from "@/components/ui/Select";
import type { ConfigColunasTabela } from "@/components/ui/ResizableTable";
import NavegacaoRegistros, { type ItemNavegacao } from "@/components/ui/NavegacaoRegistros";
import AbasRegistros from "@/components/ui/AbasRegistros";
import DocumentosPessoa from "@/components/pessoasRelacionamentos/DocumentosPessoa";
import ColaboradorCoordenadorView from "@/components/pessoasRelacionamentos/ColaboradorCoordenadorView";
import { useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";
import type { SetasDetalhe } from "@/lib/setasDetalhe";
import type { CampoStatus } from "@/lib/camposConfigUtils";

export type ColaboradorDetalheAba = "documentos" | "coordenador";

interface ColaboradorDetalheViewProps {
  colaborador: Colaborador;
  /** Nome do colaborador (pessoa física vinculada), exibido na navegação. */
  nomeColaborador: string;
  selectOptions: { value: string; label: string }[];
  manageSelection: string;
  onManageSelectionChange: (v: string) => void;
  allowedSubmodulos?: string[];
  /** Navegação entre os colaboradores (setas). */
  onPrevRecord: () => void;
  onNextRecord: () => void;
  hasPrevRecord: boolean;
  hasNextRecord: boolean;
  /** Volta para a lista de colaboradores (navegação). */
  onVoltar: () => void;
  onOpenAudit?: (colecao: string, id: string) => void;
  resolverNomeAutor?: (nome: string) => string;
  onMessage: (mensagem: string) => void;
  onSavingChange?: (saving: boolean) => void;
  confirmar: (titulo: string, mensagem: string, acao: () => void) => void;
  colunasDocumentos?: ConfigColunasTabela;
  /** Regras de campos do perfil ativo (coleção colaborador_anexo). */
  campoRegras?: Record<string, CampoStatus>;
  /** Permissão da aba Anexos. */
  podeAnexos?: boolean;
  /** Aba Coordenador: só com "Coordenador" marcado no colaborador e a permissão. */
  podeCoordenador?: boolean;
  colunasCoordenador?: ConfigColunasTabela;
  /** Regras de campos do perfil ativo (coleção colaborador_coordenador). */
  campoRegrasCoordenador?: Record<string, CampoStatus>;
  descricaoCurso: (nr: unknown) => string;
  descricaoEquipe: (nr: unknown) => string;
  abrirLookup: (entidade: "curso" | "equipe", aoSelecionar: (nr: number) => void) => void;
}

/**
 * Duplo clique no colaborador: mesmo molde dos responsáveis de um aluno (dropdown pai,
 * setas entre os colaboradores, navegação "Colaborador: N ..." e abas), com as abas Anexos e
 * Coordenador (só para o colaborador com "Coordenador" marcado).
 */
export default function ColaboradorDetalheView({
  colaborador,
  nomeColaborador,
  selectOptions,
  manageSelection,
  onManageSelectionChange,
  allowedSubmodulos = ["colaboradores"],
  onPrevRecord,
  onNextRecord,
  hasPrevRecord,
  hasNextRecord,
  onVoltar,
  onOpenAudit,
  resolverNomeAutor,
  onMessage,
  onSavingChange,
  confirmar,
  colunasDocumentos,
  campoRegras,
  podeAnexos = true,
  podeCoordenador = false,
  colunasCoordenador,
  campoRegrasCoordenador,
  descricaoCurso,
  descricaoEquipe,
  abrirLookup,
}: ColaboradorDetalheViewProps) {
  const abas = [
    ...(podeAnexos ? [{ valor: "documentos" as ColaboradorDetalheAba, rotulo: "Anexos" }] : []),
    ...(podeCoordenador ? [{ valor: "coordenador" as ColaboradorDetalheAba, rotulo: "Coordenador" }] : []),
  ];
  // Aba escolhida (mantida ao trocar de colaborador pelas setas); sem ela permitida, a primeira.
  const [abaEscolhida, setAbaEscolhida] = useOrdenacaoPersistida<ColaboradorDetalheAba>("detalhe.colaborador.aba", "documentos", "pessoaFisica");
  const aba: ColaboradorDetalheAba = abas.find((a) => a.valor === abaEscolhida)?.valor ?? abas[0]?.valor ?? "documentos";

  const classeSeta = (ativa: boolean) =>
    `inline-flex items-center justify-center rounded-[3px] border border-slate-300 bg-[#ddd] px-[5px] py-[5px] text-sm text-black cursor-pointer ${ativa ? "hover:bg-slate-300" : "opacity-40"}`;

  /** Barra com as setas: as do registro aberto na aba (filho) ou, sem ele, as do registro pai. */
  function barraSuperior(navegacao: ItemNavegacao[], acoes: ReactNode, emFormulario: boolean, setasFilho?: SetasDetalhe) {
    const setas = setasFilho ?? { anterior: onPrevRecord, proxima: onNextRecord, temAnterior: hasPrevRecord, temProxima: hasNextRecord };
    return (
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
            itens={[{ chave: "colaborador", texto: `Colaborador: ${colaborador.nr_sequencia ?? ""} ${nomeColaborador ?? ""}`, onClick: onVoltar }, ...navegacao]}
          />
        </div>
        <div className="flex items-center gap-3">
          {!emFormulario && abas.length > 0 && <AbasRegistros abas={abas} ativa={aba} onChange={setAbaEscolhida} />}
          {acoes}
        </div>
      </div>
    );
  }

  if (aba === "coordenador") {
    return (
      <ColaboradorCoordenadorView
        key={`coordenador-${colaborador.nr_sequencia}`}
        nrColaborador={colaborador.nr_sequencia}
        barra={({ navegacao, acoes, emFormulario, setas }) => barraSuperior(navegacao, acoes, emFormulario, setas)}
        descricaoCurso={descricaoCurso}
        descricaoEquipe={descricaoEquipe}
        abrirLookup={abrirLookup}
        campoRegras={campoRegrasCoordenador}
        onOpenAudit={onOpenAudit}
        resolverNomeAutor={resolverNomeAutor}
        onMessage={onMessage}
        onSavingChange={onSavingChange}
        confirmar={confirmar}
        colunas={colunasCoordenador}
      />
    );
  }

  return (
    <DocumentosPessoa
      tipo="colaborador"
      nrDono={colaborador.nr_sequencia}
      barra={({ navegacao, acoes, emFormulario, setas }) => barraSuperior(navegacao, acoes, emFormulario, setas)}
      onOpenAudit={onOpenAudit}
      resolverNomeAutor={resolverNomeAutor}
      onMessage={onMessage}
      onSavingChange={onSavingChange}
      confirmar={confirmar}
      colunas={colunasDocumentos}
      campoRegras={campoRegras}
    />
  );
}
