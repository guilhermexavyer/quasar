import { jsPDF } from "jspdf";
import { desenharBordaPagina } from "@/lib/relatorioPdf";
import type { Relatorio } from "@/types/relatorio";
import type { FormatoPapel } from "@/types/formatoPapel";
import type { Imagem } from "@/types/imagem";
import { bandasQueSaem, compararOrdemBanda, elementosPorOrdem, itemAtivo, nomeDoParametro } from "@/lib/relatorioSql";
import {
  bandaEhDetalhe,
  obterParametrosSql,
  obterBandasSql,
  obterDadosPdf,
  obterElementosDaBanda,
  type BandaSql,
  type DadosRelatorio,
  type ElementoBanda,
} from "@/services/relatorioSqlService";

/**
 * PDF dos relatórios do Gerenciador de Relatórios (Formato PDF).
 *
 * Folha:
 *   - tamanho: Largura x Altura (mm) do Formato do papel do relatório (A4 se não houver);
 *   - Orientação 'I' (Invertido) troca largura e altura (o A4 retrato vira paisagem);
 *   - margens em centímetros (vazia = 0): a borda é desenhada na área entre as margens.
 * Bandas (layoutDaFolha):
 *   - Cabeçalho: no topo (abaixo da margem superior); Rodapé: no pé (acima da margem
 *     inferior), crescendo para cima. Os dois se repetem em todas as páginas;
 *   - Detalhe: no espaço entre o Cabeçalho e o Rodapé, pela Ordem (empate ou sem Ordem, pela Sequência), uma vez
 *     para cada linha do SQL (com quebra de página quando não cabe). A banda dependente
 *     (Banda superior) sai logo depois de cada registro da superior, com o SQL rodado
 *     para aquele registro. Opções: Exibir labels, Quebrar página por registro e
 *     Imprimir sem registros (ver desenharDetalhe).
 *   - SQL vazio na banda: vale o SQL do relatório (capa).
 * Elementos (medidas em px; 96 px = 1 polegada):
 *   - Esquerda: distância da margem esquerda; Topo: distância do topo da banda (no Detalhe,
 *     o menor Topo é o espaço antes da 1ª linha da banda em cada página, e os registros
 *     ficam colados — ver desenharDetalhe); Tamanho (largura) e Altura: a caixa do elemento (Background a preenche);
 *   - SQL: valor da coluna do Alias (Cabeçalho e Rodapé: a 1ª linha do SQL da banda;
 *     Detalhe: a linha do registro; com Exibir labels, o Label é o cabeçalho da coluna);
 *   - Conteúdo: o texto do campo Conteúdo;
 *   - Parâmetro: o valor do parâmetro (Atributo = nome) informado ao gerar (ou o Valor padrão);
 *   - Página: "Página X de Y" (desenhado no fim, quando o total de páginas é conhecido);
 *   - Data/hora: data e hora da geração; Usuário: quem gerou;
 *   - Linha: linha reta no meio da caixa (horizontal se Tamanho >= Altura; senão vertical);
 *   - Máscara (SQL e Parâmetro): Data, Data e hora, Hora, Número, Moeda, Porcentagem;
 *   - Quebrar linha: o texto quebra em linhas no Tamanho (largura), a partir do topo da caixa;
 *     o Enter no texto (ex.: um campo de várias linhas) sempre quebra;
 *   - Altura vazia: a caixa cresce até caber todas as linhas do texto; com Altura, o texto fica
 *     dentro da caixa e o que passar dela é cortado (não invade outros elementos);
 *   - Padding (superior, inferior, esquerda, direita, em px): distância entre a borda da caixa
 *     e o texto (o Background e as bordas continuam na caixa inteira);
 *   - Detalhe com Exibir labels: Estilo, Cor e Background valem só para o label; os registros
 *     saem no estilo padrão. Registros (banda): todos os
 *     registros com a cor, na largura da banda; sem ela, Alternar background: registros
 *     pares com fundo #cccccc. Labels (banda): a linha dos labels inteira.
 *     Os fundos ficam do lado de dentro da Borda da página;
 *   - Imagem: a imagem de Administração do Sistema > Imagens, no tamanho Largura x Altura
 *     (sem um deles, mantém a proporção; sem os dois, o tamanho original em px).
 * Bordas (Borda superior, inferior, esquerda e direita da banda e do elemento): linha
 * igual à "Sólida fina" do campo Borda do relatório, nos lados marcados:
 *   - banda: a faixa entre as margens esquerda e direita, com a altura da banda (no
 *     Detalhe, cada ocorrência: a linha dos labels e cada registro);
 *   - elemento: a caixa dele (Largura x Altura; sem elas, o tamanho do texto/imagem).
 * Os elementos ficam dentro da banda: o que passar da altura da banda (ou das margens
 * esquerda e direita) é cortado.
 */

const A4 = { largura: 210, altura: 297 };
/** Tamanho da fonte (pt) do elemento sem Tamanho da fonte. */
const TAMANHO_FONTE = 10;
const PT_PARA_MM = 25.4 / 72;
/** Fundo dos registros pares da banda Detalhe com Alternar background. */
const COR_LINHA_ALTERNADA = "#cccccc";

function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined || String(valor).trim() === "") return null;
  const n = Number(String(valor).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Medidas da folha em mm, já com a orientação aplicada. */
export function medidasDaFolha(relatorio: Relatorio, formato: FormatoPapel | undefined): { largura: number; altura: number } {
  const largura = numero(formato?.qt_largura);
  const altura = numero(formato?.qt_altura);
  const base = largura && largura > 0 && altura && altura > 0 ? { largura, altura } : A4;
  return relatorio.ie_orientacao === "I" ? { largura: base.altura, altura: base.largura } : base;
}

/** Nome de arquivo seguro (sem caracteres proibidos no Windows). */
function nomeDeArquivo(nome: string): string {
  const limpo = nome.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return limpo || "relatorio";
}

/** px → mm (96 DPI, como no navegador). */
export const pxParaMm = (px: number) => (px * 25.4) / 96;

/** Retângulo na folha, em mm. */
export interface AreaMm { x: number; y: number; largura: number; altura: number }

/** Banda posicionada na folha. */
export interface BandaNaFolha { banda: BandaSql; area: AreaMm }

type Margens = { superior: number; inferior: number; esquerda: number; direita: number };

/**
 * Posição do Cabeçalho (grudado no topo, crescendo para baixo) e do Rodapé (grudado no
 * pé, crescendo para cima) e o espaço que sobra entre eles (conteudo).
 */
export function layoutDaFolha(
  margens: Margens,
  folha: { largura: number; altura: number },
  bandas: BandaSql[],
): { cabecalho: BandaNaFolha | null; rodape: BandaNaFolha | null; conteudo: AreaMm } {
  const x = margens.esquerda;
  const largura = Math.max(0, folha.largura - margens.esquerda - margens.direita);
  const alturaMm = (b: BandaSql) => pxParaMm(Math.max(0, Number(b.qt_altura ?? 0)));
  const bandaCabecalho = bandas.find((b) => b.ie_tipo === "cabecalho");
  const bandaRodape = bandas.find((b) => b.ie_tipo === "rodape");

  const cabecalho = bandaCabecalho ? { banda: bandaCabecalho, area: { x, y: margens.superior, largura, altura: alturaMm(bandaCabecalho) } } : null;
  const topo = margens.superior + (cabecalho?.area.altura ?? 0);
  const alturaRodape = bandaRodape ? alturaMm(bandaRodape) : 0;
  const pe = folha.altura - margens.inferior - alturaRodape;
  const rodape = bandaRodape ? { banda: bandaRodape, area: { x, y: pe, largura, altura: alturaRodape } } : null;

  return { cabecalho, rodape, conteudo: { x, y: topo, largura, altura: Math.max(0, pe - topo) } };
}

/* ── Elementos ── */

const FONTES_PDF: Record<string, string> = {
  A: "helvetica", C: "helvetica", V: "helvetica", TNR: "times", CN: "courier",
};

function estiloDaFonte(estilo: string | null | undefined): { fontStyle: string; sublinhado: boolean } {
  // N = Negrito, I = Itálico, S = Sublinhado (NI, NS, IS); T = Todos.
  const e = estilo === "T" ? "NIS" : estilo ?? "";
  const negrito = e.includes("N");
  const italico = e.includes("I");
  return {
    fontStyle: negrito && italico ? "bolditalic" : negrito ? "bold" : italico ? "italic" : "normal",
    sublinhado: e.includes("S"),
  };
}

/** Valor de uma célula do SQL como texto do relatório. */
function textoDoValor(valor: unknown, tipo: DadosRelatorio["colunas"][number]["tipo"] | undefined): string {
  if (valor === null || valor === undefined) return "";
  if (tipo === "booleano") return valor === true ? "Sim" : valor === false ? "Não" : String(valor);
  if ((tipo === "data" || tipo === "datahora") && typeof valor === "string") {
    const soData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
    if (soData) return `${soData[3]}/${soData[2]}/${soData[1]}`;
    const d = new Date(valor);
    if (!Number.isNaN(d.getTime())) return tipo === "data" ? d.toLocaleDateString("pt-BR") : d.toLocaleString("pt-BR");
  }
  if (tipo === "numero" && valor !== "") {
    const n = Number(valor);
    if (Number.isFinite(n)) return n.toLocaleString("pt-BR", { maximumFractionDigits: 10, useGrouping: false });
  }
  return String(valor);
}

/** Data de um valor do banco ou digitado: Date, ISO, 'AAAA-MM-DD' ou 'DD/MM/AAAA'. */
function paraData(valor: unknown): Date | null {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;
  const texto = String(valor ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(texto);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  if (!/^\d{4}-\d{2}-\d{2}T/.test(texto)) return null;
  const d = new Date(texto);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Número de um valor do banco ou digitado ("1234.5", "1.234,5"). */
function paraNumero(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const n = Number(texto.includes(",") ? texto.replace(/\./g, "").replace(",", ".") : texto);
  return Number.isFinite(n) ? n : null;
}

/**
 * Valor com a Máscara do elemento: Data (dd/mm/aaaa), Data e hora, Hora (hh:mm), Número
 * (separador de milhar e as Casas decimais; vazio = 2), Moeda (R$) e Porcentagem (valor + %).
 * Sem máscara (ou valor que não combina com ela), como o banco devolve.
 */
export function formatarValor(valor: unknown, tipo: DadosRelatorio["colunas"][number]["tipo"] | undefined, elemento: Pick<ElementoBanda, "ie_mascara" | "qt_casas_decimais">): string {
  if (valor === null || valor === undefined || valor === "") return "";
  const mascara = elemento.ie_mascara ?? "";
  if (mascara === "D" || mascara === "DH" || mascara === "H") {
    const d = paraData(valor);
    if (d) {
      if (mascara === "D") return d.toLocaleDateString("pt-BR");
      const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      return mascara === "H" ? hora : `${d.toLocaleDateString("pt-BR")} ${hora}`;
    }
  } else if (mascara === "CEP" || mascara === "CPF" || mascara === "CNPJ") {
    // Só os dígitos (zeros à esquerda completados, para colunas numéricas). Com mais
    // dígitos do que o documento tem, o valor sai como o banco devolve.
    const formatos = {
      CEP: [8, /^(\d{5})(\d{3})$/, "$1-$2"],
      CPF: [11, /^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"],
      CNPJ: [14, /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5"],
    } as const;
    const [tamanho, padrao, troca] = formatos[mascara];
    const digitos = String(valor).replace(/\D/g, "");
    if (digitos && digitos.length <= tamanho) return digitos.padStart(tamanho, "0").replace(padrao, troca);
  } else if (mascara === "N" || mascara === "M" || mascara === "P") {
    const n = paraNumero(valor);
    if (n !== null) {
      const casas = Math.min(10, Math.max(0, numero(elemento.qt_casas_decimais) ?? 2));
      const opcoes = { minimumFractionDigits: casas, maximumFractionDigits: casas };
      if (mascara === "M") return n.toLocaleString("pt-BR", { ...opcoes, style: "currency", currency: "BRL" });
      const texto = n.toLocaleString("pt-BR", opcoes);
      return mascara === "P" ? `${texto}%` : texto;
    }
  }
  return textoDoValor(valor, tipo);
}

/** Valor do Atributo numa linha do SQL (nome da coluna sem diferenciar maiúsculas), com a Máscara. */
function valorDoAlias(dados: DadosRelatorio | undefined, linha: unknown[] | undefined, elemento: ElementoBanda): string {
  const alias = elemento.cd_alias;
  if (!dados || !linha || !alias) return "";
  const alvo = alias.trim().toLowerCase();
  const i = dados.colunas.findIndex((c) => c.nome.toLowerCase() === alvo);
  return i < 0 ? "" : formatarValor(linha[i], dados.colunas[i].tipo, elemento);
}

/** Tamanho da fonte do elemento em pt (Tamanho da fonte; vazio = 10). */
function tamanhoDaFonte(elemento: ElementoBanda): number {
  const tamanho = numero(elemento.qt_fonte);
  return tamanho && tamanho > 0 ? tamanho : TAMANHO_FONTE;
}

/** Altura (px) que os elementos ocupam: o maior Topo + Altura (sem altura, uma linha de texto). */
function alturaDosElementosPx(elementos: ElementoBanda[]): number {
  // Sem Altura: uma linha de texto mais o padding de cima e de baixo.
  const linhaPx = (e: ElementoBanda) => (tamanhoDaFonte(e) * PT_PARA_MM * 1.4 * 96) / 25.4 + (numero(e.qt_padding_superior) ?? 0) + (numero(e.qt_padding_inferior) ?? 0);
  return elementos.reduce((max, e) => Math.max(max, (numero(e.qt_topo) ?? 0) + (numero(e.qt_altura) ?? linhaPx(e))), 0);
}

/** Lados marcados (Borda superior, inferior, esquerda e direita) da banda ou do elemento. */
type ComBordas = Partial<Record<"ie_borda_superior" | "ie_borda_inferior" | "ie_borda_esquerda" | "ie_borda_direita", string | null>>;

/** Desenha as bordas marcadas em volta da caixa, com a linha da "Sólida fina" (0,3 mm, preta, contínua). */
function desenharBordas(doc: jsPDF, lados: ComBordas, x: number, y: number, largura: number, altura: number): void {
  const superior = lados.ie_borda_superior === "S";
  const inferior = lados.ie_borda_inferior === "S";
  const esquerda = lados.ie_borda_esquerda === "S";
  const direita = lados.ie_borda_direita === "S";
  if (!(superior || inferior || esquerda || direita) || largura <= 0 || altura <= 0) return;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([], 0);
  if (superior && inferior && esquerda && direita) {
    doc.rect(x, y, largura, altura, "S");
    return;
  }
  if (superior) doc.line(x, y, x + largura, y);
  if (inferior) doc.line(x, y + altura, x + largura, y + altura);
  if (esquerda) doc.line(x, y, x, y + altura);
  if (direita) doc.line(x + largura, y, x + largura, y + altura);
}

/**
 * Quanto a Borda da página ocupa para dentro da área entre as margens (mm): metade da
 * espessura da linha; na Dupla, até a linha de dentro (relatorioPdf.desenharBordaPagina).
 */
function recuoDaBordaPagina(estilo: string | null): number {
  switch (estilo) {
    case "solid_grossa": return 0.4;
    case "dupla": return 1.2 + 0.15;
    case "solid_fina": case "tracejada": case "pontilhada": return 0.15;
    default: return 0;
  }
}

/** Padding do elemento em mm (vazio = 0): distância entre a borda da caixa e o texto. */
function paddingDe(elemento: ElementoBanda): { superior: number; inferior: number; esquerda: number; direita: number } {
  const px = (v: unknown) => pxParaMm(Math.max(0, numero(v) ?? 0));
  return {
    superior: px(elemento.qt_padding_superior), inferior: px(elemento.qt_padding_inferior),
    esquerda: px(elemento.qt_padding_esquerda), direita: px(elemento.qt_padding_direita),
  };
}

/**
 * Elemento no estilo padrão (registros da banda Detalhe com Exibir labels): Estilo, Cor e
 * Background valem só para o label (o nome da coluna).
 */
const semEstilo = (elemento: ElementoBanda): ElementoBanda => ({ ...elemento, ie_estilo: null, cd_cor: null, cd_background: null });

/**
 * Desenha um elemento: caixa em (margem esquerda + Esquerda, topo + Topo), Background, texto
 * com fonte, estilo, cor e alinhamento dentro da caixa menos o padding de cada lado.
 */
function desenharElemento(doc: jsPDF, elemento: ElementoBanda, xBase: number, yBase: number, texto: string): void {
  const { padding, largura, altura, linhas, fimDeParagrafo } = medidasDoElemento(doc, elemento, texto);
  const x = xBase + pxParaMm(numero(elemento.qt_esquerda) ?? 0);
  const y = yBase + pxParaMm(numero(elemento.qt_topo) ?? 0);

  if (elemento.cd_background) {
    doc.setFillColor(elemento.cd_background);
    doc.rect(x, y, largura, altura, "F");
  }
  if (linhas.length > 0) {
    const desenhar = () => desenharTexto(
      doc, elemento, linhas, fimDeParagrafo,
      x + padding.esquerda, Math.max(0, largura - padding.esquerda - padding.direita),
      y + padding.superior, Math.max(0, altura - padding.superior - padding.inferior),
    );
    if (numero(elemento.qt_altura)) {
      // Com Altura, o texto fica na caixa do elemento: o que passar é cortado.
      doc.saveGraphicsState();
      doc.rect(x, y, largura, altura, null);
      doc.clip();
      doc.discardPath();
      try {
        desenhar();
      } finally {
        doc.restoreGraphicsState();
      }
    } else {
      desenhar();
    }
  }
  desenharBordas(doc, elemento, x, y, largura, altura);
}

/** Fonte, estilo e tamanho do elemento (antes de medir ou desenhar o texto). */
function aplicarFonte(doc: jsPDF, elemento: ElementoBanda): void {
  doc.setFont(FONTES_PDF[elemento.ie_fonte ?? ""] ?? "helvetica", estiloDaFonte(elemento.ie_estilo).fontStyle);
  doc.setFontSize(tamanhoDaFonte(elemento));
}

/**
 * Caixa (mm) e linhas do texto do elemento. Linhas: Quebrar linha (e o alinhamento Justificado)
 * quebra no Tamanho (largura); o Enter sempre quebra. `fimDeParagrafo`: a linha termina um
 * parágrafo (antes de um Enter ou no fim do texto) — no Justificado, ela não é esticada. Sem Tamanho, a largura da maior linha; sem Altura, a altura de todas
 * as linhas (vazio = uma linha), mais o padding.
 */
function medidasDoElemento(doc: jsPDF, elemento: ElementoBanda, texto: string) {
  aplicarFonte(doc, elemento);
  const linhaMm = tamanhoDaFonte(elemento) * PT_PARA_MM * 1.4;
  const padding = paddingDe(elemento);
  const larguraPx = numero(elemento.qt_largura);
  const largura = larguraPx
    ? pxParaMm(larguraPx)
    : Math.max(0, ...texto.split(/\r?\n/).map((l) => doc.getTextWidth(l))) + padding.esquerda + padding.direita;
  const larguraTexto = Math.max(0, largura - padding.esquerda - padding.direita);
  const quebrar = (elemento.ie_quebrar_linha === "S" || elemento.ie_alinhamento === "J") && larguraTexto > 0;
  const linhas: string[] = [];
  const fimDeParagrafo: boolean[] = [];
  if (texto) {
    for (const paragrafo of texto.split(/\r\n?|\n/)) {
      const partes: string[] = quebrar && paragrafo ? doc.splitTextToSize(paragrafo, larguraTexto) : [paragrafo];
      partes.forEach((parte, i) => {
        linhas.push(parte);
        fimDeParagrafo.push(i === partes.length - 1);
      });
    }
  }
  const alturaPx = numero(elemento.qt_altura);
  const altura = alturaPx ? pxParaMm(alturaPx) : Math.max(1, linhas.length) * linhaMm + padding.superior + padding.inferior;
  return { padding, largura, altura, linhas, fimDeParagrafo };
}

/** Até onde (mm, a partir do topo da banda) o elemento desce com o texto dado: Topo + altura da caixa. */
function fundoDoElementoMm(doc: jsPDF, elemento: ElementoBanda, texto: string): number {
  if (elemento.ie_tipo === "I" || elemento.ie_tipo === "L") return pxParaMm(alturaDosElementosPx([elemento]));
  return pxParaMm(numero(elemento.qt_topo) ?? 0) + medidasDoElemento(doc, elemento, texto).altura;
}

/**
 * Linhas do texto na caixa. Uma linha: centralizada na Altura. Várias linhas: uma embaixo da
 * outra, a partir do topo da caixa. Justificado: as linhas quebradas no Tamanho ocupam toda a
 * largura (o espaço que sobra é dividido entre as palavras); a última de cada parágrafo fica à
 * esquerda.
 */
function desenharTexto(doc: jsPDF, elemento: ElementoBanda, linhas: string[], fimDeParagrafo: boolean[], x: number, largura: number, y: number, altura: number): void {
  const justificado = elemento.ie_alinhamento === "J";
  const alinhamento = elemento.ie_alinhamento === "C" ? "center" : elemento.ie_alinhamento === "D" ? "right" : "left";
  const xTexto = alinhamento === "center" ? x + largura / 2 : alinhamento === "right" ? x + largura : x;
  const linhaMm = tamanhoDaFonte(elemento) * PT_PARA_MM * 1.4;
  const cor = elemento.cd_cor || "#000000";
  doc.setTextColor(cor);
  linhas.forEach((linha, i) => {
    const yTexto = linhas.length === 1 ? y + altura / 2 : y + linhaMm * (i + 0.5);
    const palavras = linha.trim().split(/\s+/);
    const larguraPalavras = palavras.reduce((soma, p) => soma + doc.getTextWidth(p), 0);
    const esticar = justificado && !fimDeParagrafo[i] && palavras.length > 1 && larguraPalavras < largura;
    if (esticar) {
      const espaco = (largura - larguraPalavras) / (palavras.length - 1);
      let xPalavra = x;
      for (const palavra of palavras) {
        doc.text(palavra, xPalavra, yTexto, { baseline: "middle" });
        xPalavra += doc.getTextWidth(palavra) + espaco;
      }
    } else {
      doc.text(linha, xTexto, yTexto, { align: alinhamento, baseline: "middle" });
    }
    if (estiloDaFonte(elemento.ie_estilo).sublinhado && linha) {
      const larguraTexto = esticar ? largura : doc.getTextWidth(linha);
      const inicio = alinhamento === "center" ? xTexto - larguraTexto / 2 : alinhamento === "right" ? xTexto - larguraTexto : xTexto;
      const yLinha = yTexto + (tamanhoDaFonte(elemento) * PT_PARA_MM) / 2;
      doc.setDrawColor(cor);
      doc.setLineWidth(0.2);
      doc.line(inicio, yLinha, inicio + larguraTexto, yLinha);
    }
  });
}

/** Elemento Linha: horizontal no meio da caixa (Tamanho >= Altura) ou vertical, na Cor do elemento. */
function desenharLinha(doc: jsPDF, elemento: ElementoBanda, xBase: number, yBase: number): void {
  const x = xBase + pxParaMm(numero(elemento.qt_esquerda) ?? 0);
  const y = yBase + pxParaMm(numero(elemento.qt_topo) ?? 0);
  const largura = pxParaMm(numero(elemento.qt_largura) ?? 0);
  const altura = pxParaMm(numero(elemento.qt_altura) ?? 0);
  if (largura <= 0 && altura <= 0) return;
  doc.setDrawColor(elemento.cd_cor || "#000000");
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([], 0);
  if (largura >= altura) doc.line(x, y + altura / 2, x + largura, y + altura / 2);
  else doc.line(x + largura / 2, y, x + largura / 2, y + altura);
}

/** Imagem carregada (convertida para PNG) com o tamanho original em px. */
export interface ImagemCarregada { dataUrl: string; largura: number; altura: number }

/** Baixa a imagem (com a sessão do usuário) e converte para PNG pelo canvas (aceita PNG, JPEG, WEBP, SVG...). */
async function carregarImagem(url: string): Promise<ImagemCarregada | null> {
  try {
    const resposta = await fetch(url, { credentials: "same-origin" });
    if (!resposta.ok) return null;
    const objeto = URL.createObjectURL(await resposta.blob());
    try {
      const img = await new Promise<HTMLImageElement>((ok, falha) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = falha;
        i.src = objeto;
      });
      const largura = img.naturalWidth || 1;
      const altura = img.naturalHeight || 1;
      const canvas = document.createElement("canvas");
      canvas.width = largura;
      canvas.height = altura;
      canvas.getContext("2d")?.drawImage(img, 0, 0);
      return { dataUrl: canvas.toDataURL("image/png"), largura, altura };
    } finally {
      URL.revokeObjectURL(objeto);
    }
  } catch {
    return null;
  }
}

/** Elemento do tipo Imagem: em (margem esquerda + Esquerda, topo + Topo), no tamanho Largura x Altura. */
function desenharImagem(doc: jsPDF, elemento: ElementoBanda, xBase: number, yBase: number, imagem: ImagemCarregada | undefined): void {
  if (!imagem) return;
  const larguraPx = numero(elemento.qt_largura);
  const alturaPx = numero(elemento.qt_altura);
  const largura = larguraPx ?? (alturaPx ? (alturaPx * imagem.largura) / imagem.altura : imagem.largura);
  const altura = alturaPx ?? (larguraPx ? (larguraPx * imagem.altura) / imagem.largura : imagem.altura);
  const x = xBase + pxParaMm(numero(elemento.qt_esquerda) ?? 0);
  const y = yBase + pxParaMm(numero(elemento.qt_topo) ?? 0);
  doc.addImage(imagem.dataUrl, "PNG", x, y, pxParaMm(largura), pxParaMm(altura));
  desenharBordas(doc, elemento, x, y, pxParaMm(largura), pxParaMm(altura));
}

/* ── Geração ── */

interface BandaCompleta { banda: BandaSql; elementos: ElementoBanda[] }

/**
 * Gera e baixa o PDF do relatório. Busca as bandas, os elementos e os dados de todas as
 * bandas numa chamada só (com os valores dos parâmetros; as dependentes dentro da superior).
 */
export async function gerarPdfRelatorio(
  relatorio: Relatorio, formato: FormatoPapel | undefined, valores: Record<string, string>, nome: string, imagens: Imagem[] = [],
  usuario = "",
): Promise<void> {
  const [todasBandas, dados, parametros] = await Promise.all([
    obterBandasSql(relatorio.nr_sequencia), obterDadosPdf(relatorio.nr_sequencia, valores), obterParametrosSql(relatorio.nr_sequencia),
  ]);
  // Inativos não saem: a banda inativa leva junto as dependentes; elemento e parâmetro inativos ficam de fora.
  const bandas = bandasQueSaem(todasBandas, (b) => b.nr_sequencia, (b) => b.nr_seq_banda_superior);
  // Valor de cada parâmetro (para o elemento Parâmetro): o informado ao gerar ou o Valor padrão.
  const valoresParametros: Record<string, string> = {};
  for (const p of parametros.filter(itemAtivo)) {
    const nomeParametro = nomeDoParametro(p.cd_atributo);
    if (!nomeParametro) continue;
    const perguntado = p.ie_perguntar === "S" && Object.prototype.hasOwnProperty.call(valores, nomeParametro);
    valoresParametros[nomeParametro.toLowerCase()] = String((perguntado ? valores[nomeParametro] : p.vl_padrao) ?? "");
  }
  const completas: BandaCompleta[] = await Promise.all(
    bandas.map(async (banda) => ({
      banda,
      elementos: banda.nr_sequencia == null ? [] : (await obterElementosDaBanda(Number(banda.nr_sequencia))).filter(itemAtivo),
    }))
  );
  // Imagens usadas pelos elementos (cada uma baixada uma vez).
  const usadas = new Set(completas.flatMap((b) => b.elementos).filter((e) => e.ie_tipo === "I" && e.nr_seq_imagem != null).map((e) => String(e.nr_seq_imagem)));
  const carregadas = new Map<string, ImagemCarregada>();
  await Promise.all([...usadas].map(async (nr) => {
    const arquivo = imagens.find((i) => String(i.nr_sequencia) === nr)?.ie_arquivo;
    const carregada = arquivo ? await carregarImagem(arquivo) : null;
    if (carregada) carregadas.set(nr, carregada);
  }));
  const doc = montarPdf(relatorio, formato, completas, dados, carregadas, { parametros: valoresParametros, usuario, geradoEm: new Date() });
  doc.save(`${nomeDeArquivo(nome)}.pdf`);
}

/** Informações da geração usadas pelos elementos Parâmetro, Data/hora e Usuário. */
export interface ContextoGeracao {
  /** Valor de cada parâmetro (nome em minúsculas). */
  parametros: Record<string, string>;
  usuario: string;
  geradoEm: Date;
}

/**
 * Monta o PDF. `dados`: resultado do SQL por nr da banda (Cabeçalho, Rodapé e Detalhe sem
 * banda superior); as dependentes vêm em `filhas` da superior.
 */
export function montarPdf(
  relatorio: Relatorio, formato: FormatoPapel | undefined, bandas: BandaCompleta[], dados: Record<string, DadosRelatorio>,
  imagens: Map<string, ImagemCarregada> = new Map(),
  contexto: ContextoGeracao = { parametros: {}, usuario: "", geradoEm: new Date() },
): jsPDF {
  const folha = medidasDaFolha(relatorio, formato);
  const orientacao = folha.largura > folha.altura ? "landscape" : "portrait";
  // Orientação do jsPDF conforme as medidas finais, para ele não trocar largura e altura.
  const doc = new jsPDF({ unit: "mm", format: [folha.largura, folha.altura], orientation: orientacao });
  const margemMm = (v: unknown) => Math.max(0, (numero(v) ?? 0) * 10);
  const margens: Margens = {
    superior: margemMm(relatorio.nr_margem_superior),
    inferior: margemMm(relatorio.nr_margem_inferior),
    esquerda: margemMm(relatorio.nr_margem_esquerda),
    direita: margemMm(relatorio.nr_margem_direita),
  };
  // Ordem das bandas: menor Ordem primeiro; empate ou sem Ordem, pela Sequência.
  const ordenadas = [...bandas].sort((a, b) => compararOrdemBanda(a.banda, b.banda));
  const layout = layoutDaFolha(margens, folha, ordenadas.map((b) => b.banda));
  const porNr = new Map(ordenadas.map((b) => [b.banda.nr_sequencia, b]));

  /** Bordas da banda: a faixa entre as margens esquerda e direita, com a altura dada. */
  const bordasDaBanda = (b: BandaCompleta, y: number, altura: number) =>
    desenharBordas(doc, b.banda, layout.conteudo.x, y, layout.conteudo.largura, altura);
  /**
   * Fundo de uma linha na largura da banda (Alternar background e linha dos labels), sem
   * cobrir a Borda da página: fica do lado de dentro da linha da borda.
   */
  const recuo = recuoDaBordaPagina(relatorio.ie_borda ?? null);
  const preencherLinha = (y: number, altura: number, cor: string) => {
    doc.setFillColor(cor);
    doc.rect(layout.conteudo.x + recuo, y, Math.max(0, layout.conteudo.largura - recuo * 2), altura, "F");
  };
  /** Desenha só dentro da banda (entre as margens, com a altura dada): o que passar é cortado. */
  const dentroDaBanda = (y: number, altura: number, desenhar: () => void) => {
    if (altura <= 0) { desenhar(); return; }
    doc.saveGraphicsState();
    doc.rect(layout.conteudo.x, y, layout.conteudo.largura, altura, null);
    doc.clip();
    doc.discardPath();
    try {
      desenhar();
    } finally {
      doc.restoreGraphicsState();
    }
  };
  /** Texto dos elementos SQL, Conteúdo, Parâmetro, Data/hora e Usuário. */
  const textoDoElemento = (el: ElementoBanda, dadosBanda: DadosRelatorio | undefined, linha: unknown[] | undefined): string => {
    switch (el.ie_tipo) {
      case "C": return el.ds_conteudo ?? "";
      case "P": return formatarValor(contexto.parametros[(el.cd_alias ?? "").trim().replace(/^:+/, "").toLowerCase()], "texto", el);
      case "DH": return formatarValor(contexto.geradoEm, "datahora", { ie_mascara: el.ie_mascara || "DH" });
      case "U": return contexto.usuario;
      default: return valorDoAlias(dadosBanda, linha, el);
    }
  };
  /** Elementos Página: "Página X de Y", desenhados no fim (quando o total é conhecido). */
  const paginasPendentes: { pagina: number; elemento: ElementoBanda; y: number; altura: number; yElementos: number }[] = [];
  /**
   * Uma ocorrência da banda (Cabeçalho e Rodapé: a 1ª linha do SQL; Detalhe: a linha do
   * registro; sem linha, os elementos SQL ficam vazios). `deslocamento` (mm): quanto os
   * elementos sobem em relação ao Topo deles (no Detalhe, o menor Topo da banda).
   */
  const desenharBandaFixa = (
    b: BandaCompleta, y: number, altura: number, dadosBanda: DadosRelatorio | undefined, linha: unknown[] | undefined,
    deslocamento = 0, opcoes: { estiloPadrao?: boolean; fundo?: string } = {},
  ) => {
    const yElementos = y - deslocamento;
    dentroDaBanda(y, altura, () => {
      // Alternar background: o fundo do registro, na largura da banda, antes dos elementos.
      if (opcoes.fundo) preencherLinha(y, altura, opcoes.fundo);
      // Ordem: de baixo para cima (o de menor Ordem, ou de menor Sequência, por último = visível).
      for (const original of elementosPorOrdem(b.elementos)) {
        const el = opcoes.estiloPadrao ? semEstilo(original) : original;
        if (el.ie_tipo === "I") {
          desenharImagem(doc, el, margens.esquerda, yElementos, imagens.get(String(el.nr_seq_imagem ?? "")));
          continue;
        }
        if (el.ie_tipo === "L") {
          desenharLinha(doc, el, margens.esquerda, yElementos);
          continue;
        }
        if (el.ie_tipo === "PG") {
          // O total de páginas só é conhecido no fim: desenhado depois (paginasPendentes).
          paginasPendentes.push({ pagina: doc.getCurrentPageInfo().pageNumber, elemento: el, y, altura, yElementos });
          continue;
        }
        desenharElemento(doc, el, margens.esquerda, yElementos, textoDoElemento(el, dadosBanda, linha));
      }
    });
    // Por último, para o Background dos elementos não cobrir a borda.
    bordasDaBanda(b, y, altura);
  };
  const desenharFixa = (area: BandaNaFolha | null) => {
    const b = area ? porNr.get(area.banda.nr_sequencia) : undefined;
    if (!area || !b) return;
    const dadosBanda = dados[String(b.banda.nr_sequencia)];
    desenharBandaFixa(b, area.area.y, area.area.altura, dadosBanda, dadosBanda?.linhas[0]);
  };
  const prepararPagina = () => {
    desenharBordaPagina(doc, relatorio.ie_borda ?? null, margens.superior, margens.inferior, margens.esquerda, margens.direita);
    desenharFixa(layout.cabecalho);
    desenharFixa(layout.rodape);
  };
  const fimDoConteudo = layout.conteudo.y + layout.conteudo.altura;
  let y = layout.conteudo.y;
  const novaPagina = () => {
    doc.addPage([folha.largura, folha.altura], orientacao);
    prepararPagina();
    y = layout.conteudo.y;
  };
  /** Quebra a página se `altura` não couber (e a página já tiver algo). */
  const garantirEspaco = (altura: number) => {
    if (y + altura > fimDoConteudo + 0.01 && y > layout.conteudo.y + 0.01) novaPagina();
  };

  // Bandas Detalhe (ou sem tipo): as sem banda superior saem pela Ordem (empate ou sem Ordem, pela Sequência); cada
  // dependente sai logo depois de cada registro da superior (também pela Ordem).
  const detalhes = ordenadas.filter((b) => bandaEhDetalhe(b.banda));
  const nrsDetalhe = new Set(detalhes.map((b) => String(b.banda.nr_sequencia)));
  const superiorDe = (b: BandaCompleta) => {
    const sup = b.banda.nr_seq_banda_superior;
    return sup != null && sup !== "" && nrsDetalhe.has(String(sup)) ? String(sup) : null;
  };
  const dependentesDe = (b: BandaCompleta) => detalhes.filter((d) => superiorDe(d) === String(b.banda.nr_sequencia));

  /**
   * Banda Detalhe: uma ocorrência para cada linha do SQL, seguida das bandas dependentes
   * daquela linha.
   *   - Topo: posiciona a banda uma vez por página. O menor Topo dos elementos é o espaço
   *     antes da 1ª linha da banda na página (a dos labels ou o 1º registro); as linhas
   *     seguintes ficam coladas. Dentro do registro vale a diferença entre os Topos (ex.:
   *     nome no Topo 0 e CPF no Topo 20 = CPF 20 px abaixo do nome);
   *   - altura de cada linha: a Altura da banda; sem ela, o espaço que os elementos ocupam
   *     naquela linha (do menor Topo até o maior Topo + Altura; elemento sem Altura cresce
   *     com as linhas do texto, então cada registro pode ter uma altura);
   *   - Exibir labels: antes dos registros (e no topo de cada página nova da banda), uma
   *     linha com o Label de cada elemento;
   *   - Quebrar página por registro: cada registro começa numa página nova;
   *   - Imprimir sem registros: sem linhas, a banda sai uma vez (elementos SQL vazios).
   */
  const desenharDetalhe = (b: BandaCompleta, dadosBanda: DadosRelatorio | undefined, nivel: number) => {
    const menorTopoPx = b.elementos.length === 0 ? 0 : Math.max(0, Math.min(...b.elementos.map((e) => numero(e.qt_topo) ?? 0)));
    const deslocamento = pxParaMm(menorTopoPx);
    const alturaFixaPx = numero(b.banda.qt_altura);
    if (alturaFixaPx !== null && alturaFixaPx <= 0) return;
    /** Altura (mm) de uma linha da banda: a Altura dela ou o espaço que os elementos ocupam com esses textos. */
    const alturaDaLinha = (textoDe: (el: ElementoBanda) => string, estiloPadrao = false) => {
      if (alturaFixaPx !== null) return pxParaMm(alturaFixaPx);
      const fundo = b.elementos.reduce((max, original) => {
        const el = estiloPadrao ? semEstilo(original) : original;
        return Math.max(max, fundoDoElementoMm(doc, el, textoDe(original)));
      }, 0);
      return Math.max(0, fundo - deslocamento);
    };
    /** Página em que a banda já recebeu o espaço do Topo. */
    let paginaComTopo = -1;
    const precisaTopo = () => doc.getCurrentPageInfo().pageNumber !== paginaComTopo;
    /** Antes da 1ª linha da banda na página: o espaço do menor Topo. */
    const aplicarTopo = () => {
      if (!precisaTopo()) return;
      y += deslocamento;
      paginaComTopo = doc.getCurrentPageInfo().pageNumber;
    };
    const linhas = dadosBanda?.linhas ?? [];
    const semRegistros = linhas.length === 0;
    if (semRegistros && b.banda.ie_imprimir_vazio !== "S") return;
    const comLabels = b.banda.ie_exibir_label === "S";
    const novaPaginaPorRegistro = b.banda.ie_nova_pagina === "S";
    // Linha dos labels: o campo Labels da banda preenche a linha toda; o Background
    // do elemento fica só na caixa do label dele.
    const fundoDosLabels = b.banda.cd_background_label || undefined;
    // Registros (cor da banda): todos com a cor; sem ela, o Alternar background.
    const fundoDosRegistros = b.banda.cd_background_registro || undefined;
    const alturaDosLabels = alturaDaLinha((el) => (el.ie_tipo === "I" || el.ie_tipo === "L" ? "" : el.ds_label ?? ""));
    const alturaDoRegistro = (linha: unknown[] | undefined) =>
      alturaDaLinha((el) => (el.ie_tipo === "PG" ? "Página 0 de 0" : textoDoElemento(el, dadosBanda, linha)), comLabels);
    const desenharLabels = () => {
      const altura = alturaDosLabels;
      aplicarTopo();
      dentroDaBanda(y, altura, () => {
        if (fundoDosLabels) preencherLinha(y, altura, fundoDosLabels);
        for (const el of elementosPorOrdem(b.elementos)) {
          if (el.ie_tipo === "I" || el.ie_tipo === "L") continue;
          desenharElemento(doc, el, margens.esquerda, y - deslocamento, el.ds_label ?? "");
        }
      });
      bordasDaBanda(b, y, altura);
      y += altura;
    };
    /** Quebra a página (se preciso) antes de um registro; na página nova, repete os labels. */
    const quebrar = (forcar: boolean, altura: number) => {
      const naoCabe = y + altura + (precisaTopo() ? deslocamento : 0) > fimDoConteudo + 0.01 && y > layout.conteudo.y + 0.01;
      if (!forcar && !naoCabe) return;
      if (y > layout.conteudo.y + 0.01) novaPagina();
      if (comLabels) desenharLabels();
    };

    // A banda começa numa página nova quando cada registro tem a sua.
    if (novaPaginaPorRegistro && y > layout.conteudo.y + 0.01) novaPagina();
    if (comLabels) { garantirEspaco(deslocamento + alturaDosLabels + alturaDoRegistro(linhas[0])); desenharLabels(); }
    const dependentes = nivel < 10 ? dependentesDe(b) : [];
    const total = semRegistros ? 1 : linhas.length;
    for (let i = 0; i < total; i++) {
      const altura = alturaDoRegistro(linhas[i]);
      quebrar(novaPaginaPorRegistro && i > 0, altura);
      aplicarTopo();
      desenharBandaFixa(b, y, altura, dadosBanda, linhas[i], deslocamento, {
        // Com labels, Estilo, Cor e Background são só do label; os registros ficam no padrão.
        estiloPadrao: comLabels,
        // Registros (cor da banda); sem ela, Alternar background: 1º transparente, 2º cinza...
        fundo: fundoDosRegistros ?? (b.banda.ie_alternar_background === "S" && i % 2 === 1 ? COR_LINHA_ALTERNADA : undefined),
      });
      y += altura;
      for (const dependente of dependentes) {
        desenharDetalhe(dependente, dadosBanda?.filhas?.[i]?.[String(dependente.banda.nr_sequencia)], nivel + 1);
      }
    }
  };

  prepararPagina();
  for (const b of detalhes) {
    if (superiorDe(b) !== null) continue;
    desenharDetalhe(b, dados[String(b.banda.nr_sequencia)], 0);
  }
  const total = doc.getNumberOfPages();
  for (const { pagina, elemento, y: yBanda, altura, yElementos } of paginasPendentes) {
    doc.setPage(pagina);
    dentroDaBanda(yBanda, altura, () => desenharElemento(doc, elemento, margens.esquerda, yElementos, `Página ${pagina} de ${total}`));
  }
  return doc;
}
