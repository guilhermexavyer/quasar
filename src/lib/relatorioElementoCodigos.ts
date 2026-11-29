/**
 * Códigos dos campos de lista do elemento (relatorio_banda_elemento) antes da migração 0053
 * → códigos atuais. Arquivo XML exportado antes dela vem com os antigos (na importação, viram
 * os atuais), e o histórico de auditoria antigo também os mostra.
 */
export const CODIGOS_ANTIGOS_ELEMENTO: Record<string, Record<string, string>> = {
  ie_tipo: { sql: "SQL", conteudo: "C", imagem: "I", parametro: "P", pagina: "PG", data_hora: "DH", usuario: "U", linha: "L" },
  ie_alinhamento: { centro: "C", direita: "D", esquerda: "E", justificado: "J" },
  ie_estilo: { italico: "I", italico_sublinhado: "IS", negrito: "N", negrito_italico: "NI", negrito_sublinhado: "NS", sublinhado: "S", negrito_italico_sublinhado: "T" },
  ie_mascara: { cep: "CEP", cnpj: "CNPJ", cpf: "CPF", data: "D", data_hora: "DH", hora: "H", moeda: "M", numero: "N", porcentagem: "P" },
  ie_fonte: { arial: "A", calibri: "C", courier_new: "CN", times_new_roman: "TNR", verdana: "V" },
};

/** Código atual do valor (o antigo é convertido; o atual, ou desconhecido, fica como está). */
export function codigoAtualDoElemento(campo: string, valor: string): string {
  return CODIGOS_ANTIGOS_ELEMENTO[campo]?.[valor] ?? valor;
}
