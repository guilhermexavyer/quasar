/**
 * Exportação da tela de registros (atalho Ctrl+E) para uma planilha Excel.
 *
 * A planilha sai igual à tabela da tela: as colunas na posição em que estão, a ordenação e o
 * filtro aplicados e o texto exibido em cada célula (descrições no lugar dos códigos, datas e
 * máscaras já formatadas). Para levar todos os registros, e não só a página atual, a
 * exportação liga o "mostrar todos" da paginação (ver definirMostrarTodosOsRegistros), lê a
 * tabela e desliga em seguida — a paginação do usuário não muda.
 *
 * Tabelas exportáveis: as marcadas com o atributo `data-lista-registros` (ResizableTable e as
 * listas das funções). As janelas de busca (lookups) ficam de fora.
 */
import * as XLSX from "xlsx";
import { elementoVisivel } from "@/lib/visibilidade";

const SELETOR_TABELA = "table[data-lista-registros]";

/** Tabela em que o usuário clicou por último (com mais de uma lista na tela, é a exportada). */
let ultimaTabelaClicada: HTMLTableElement | null = null;

export function lembrarTabelaClicada(alvo: EventTarget | null): void {
  if (!(alvo instanceof Element)) return;
  const tabela = alvo.closest<HTMLTableElement>(SELETOR_TABELA);
  if (tabela) ultimaTabelaClicada = tabela;
}

/** Camada de modal (fundo escuro sobre a tela) aberta? Com modal aberto, o Ctrl+E não age. */
export function modalAberto(): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>("div.fixed.inset-0")).some(
    (el) => elementoVisivel(el) && Number(getComputedStyle(el).zIndex) >= 50
  );
}

/** Tabela de registros da tela: a última clicada, se ainda estiver visível; senão, a primeira visível. */
export function encontrarTabelaDaTela(): HTMLTableElement | null {
  const visiveis = Array.from(document.querySelectorAll<HTMLTableElement>(SELETOR_TABELA)).filter(
    (t) => elementoVisivel(t) && !t.closest("div.fixed.inset-0")
  );
  if (ultimaTabelaClicada && visiveis.includes(ultimaTabelaClicada)) return ultimaTabelaClicada;
  return visiveis[0] ?? null;
}

/** Texto exibido na célula (sem o lápis sobreposto); bolinha de status = a legenda; caixa de seleção = Sim/Não. */
function textoDaCelula(celula: HTMLTableCellElement): string {
  const copia = celula.cloneNode(true) as HTMLElement;
  copia.querySelectorAll(".rt-sobreposto, [data-exportar-ignorar]").forEach((el) => el.remove());
  const texto = (copia.textContent ?? "").replace(/\s+/g, " ").trim();
  if (texto) return texto;
  const rotulado = copia.querySelector<HTMLElement>("[aria-label]:not(input), [title]");
  const rotulo = rotulado?.getAttribute("aria-label") || rotulado?.getAttribute("title");
  if (rotulo) return rotulo.trim();
  const caixa = celula.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (caixa) return caixa.checked ? "Sim" : "Não";
  return "";
}

/** Colunas da tabela (sem a coluna de seleção) e as linhas, como estão na tela. */
export function lerTabela(tabela: HTMLTableElement): { colunas: string[]; linhas: string[][] } {
  const cabecalhos = Array.from(tabela.tHead?.rows[0]?.cells ?? []);
  const indices: number[] = [];
  const colunas: string[] = [];
  cabecalhos.forEach((th, i) => {
    if (th.classList.contains("col-selecao")) return;
    const titulo = (th.textContent ?? "").replace(/\s+/g, " ").trim() || th.getAttribute("aria-label") || "";
    // Coluna só com a caixa "marcar todos" (seleção) também fica de fora.
    if (!titulo && th.querySelector('input[type="checkbox"]')) return;
    indices.push(i);
    colunas.push(titulo);
  });
  const linhas: string[][] = [];
  for (const corpo of Array.from(tabela.tBodies)) {
    for (const tr of Array.from(corpo.rows)) {
      if (tr.cells.length < cabecalhos.length) continue; // linha de aviso (ex.: "Nenhum registro")
      linhas.push(indices.map((i) => textoDaCelula(tr.cells[i])));
    }
  }
  return { colunas, linhas };
}

/**
 * Nome da tela: o texto do dropdown PAI acima da tabela (ex.: "Cor/Raça"); senão, "Lista".
 * Só conta dropdown antes da tabela (o de registros por página, no rodapé, fica de fora).
 */
export function nomeDaTela(tabela: HTMLTableElement): string {
  for (let el = tabela.parentElement; el; el = el.parentElement) {
    const antes = Array.from(el.querySelectorAll<HTMLElement>(".cg-select-trigger")).filter(
      (g) => !tabela.contains(g) && !!(g.compareDocumentPosition(tabela) & Node.DOCUMENT_POSITION_FOLLOWING)
    );
    const gatilho = antes[antes.length - 1];
    if (gatilho) {
      const texto = (gatilho.textContent ?? "").trim();
      return texto && texto !== "---" ? texto : "Lista";
    }
  }
  return "Lista";
}

/** Data serial do Excel (dias desde 30/12/1899), sem fuso: a data/hora exatamente como exibida. */
function serialExcel(ano: number, mes: number, dia: number, h = 0, mi = 0, s = 0): number {
  return (Date.UTC(ano, mes - 1, dia, h, mi, s) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

/** Valor da célula na planilha: números e datas como números do Excel; o resto, texto. */
function celulaPlanilha(texto: string): XLSX.CellObject {
  if (texto === "") return { t: "z" };
  // Inteiro sem zero à esquerda (o "0001" do código externo continua texto).
  if (/^-?(0|[1-9]\d{0,14})$/.test(texto)) return { t: "n", v: Number(texto) };
  // Decimal no formato brasileiro (1.234,56).
  if (/^-?\d{1,3}(\.\d{3})*,\d+$/.test(texto) || /^-?\d+,\d+$/.test(texto)) {
    return { t: "n", v: Number(texto.replace(/\./g, "").replace(",", ".")) };
  }
  const data = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(texto);
  if (data) {
    const [, d, m, a, h, mi, s] = data;
    const comHora = h !== undefined;
    return {
      t: "n",
      v: serialExcel(Number(a), Number(m), Number(d), Number(h ?? 0), Number(mi ?? 0), Number(s ?? 0)),
      z: comHora ? (s !== undefined ? "dd/mm/yyyy hh:mm:ss" : "dd/mm/yyyy hh:mm") : "dd/mm/yyyy",
    };
  }
  return { t: "s", v: texto };
}

function dataHoraArquivo(agora = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(agora.getDate())}-${p(agora.getMonth() + 1)}-${agora.getFullYear()}_${p(agora.getHours())}-${p(agora.getMinutes())}-${p(agora.getSeconds())}`;
}

function nomeDeArquivo(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "Lista";
}

/** Baixa a planilha com as colunas e linhas lidas da tela. */
export function baixarPlanilhaDaLista(nome: string, colunas: string[], linhas: string[][]): void {
  const planilha: XLSX.WorkSheet = {};
  colunas.forEach((titulo, c) => {
    planilha[XLSX.utils.encode_cell({ r: 0, c })] = { t: "s", v: titulo };
  });
  linhas.forEach((linha, r) => {
    linha.forEach((texto, c) => {
      const celula = celulaPlanilha(texto);
      if (celula.t !== "z") planilha[XLSX.utils.encode_cell({ r: r + 1, c })] = celula;
    });
  });
  planilha["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(linhas.length, 1), c: Math.max(colunas.length - 1, 0) } });
  // Largura das colunas pelo maior texto (até 60 caracteres).
  planilha["!cols"] = colunas.map((titulo, c) => {
    let largura = titulo.length;
    for (const linha of linhas.slice(0, 1000)) largura = Math.max(largura, (linha[c] ?? "").length);
    return { wch: Math.min(60, largura + 2) };
  });
  const pasta = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(pasta, planilha, nome.slice(0, 31).replace(/[\\/?*[\]:]/g, "-") || "Lista");
  XLSX.writeFile(pasta, `${nomeDeArquivo(nome)}_${dataHoraArquivo()}.xlsx`, { compression: true });
}
