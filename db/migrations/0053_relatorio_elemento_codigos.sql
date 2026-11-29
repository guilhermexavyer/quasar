-- Quasar: Gerenciador de Relatórios > Bandas > Elementos — códigos curtos nos campos de lista:
--
--   ie_tipo         SQL = SQL, C = Conteúdo, I = Imagem, P = Parâmetro, PG = Página,
--                   DH = Data/hora, U = Usuário, L = Linha
--   ie_alinhamento  C = Centro, D = Direita, E = Esquerda, J = Justificado
--   ie_estilo       I = Itálico, IS = Itálico + Sublinhado, N = Negrito, NI = Negrito + Itálico,
--                   NS = Negrito + Sublinhado, S = Sublinhado, T = Todos
--   ie_mascara      CEP, CNPJ, CPF, D = Data, DH = Data e hora, H = Hora, M = Moeda,
--                   N = Número, P = Porcentagem
--   ie_fonte        A = Arial, C = Calibri, CN = Courier New, TNR = Times New Roman, V = Verdana
--
-- Os valores gravados são convertidos, inclusive nos elementos guardados em Exclusões.

alter table relatorio_banda_elemento drop constraint if exists relatorio_banda_elemento_ie_tipo_check;
alter table relatorio_banda_elemento drop constraint if exists relatorio_banda_elemento_ie_mascara_check;
alter table relatorio_banda_elemento drop constraint if exists relatorio_banda_elemento_ie_alinhamento_check;
alter table relatorio_banda_elemento drop constraint if exists relatorio_banda_elemento_ie_estilo_check;
alter table relatorio_banda_elemento drop constraint if exists relatorio_banda_elemento_ie_fonte_check;

create temporary table conversao_elemento (campo text, antigo text, novo text) on commit drop;
insert into conversao_elemento (campo, antigo, novo) values
  ('ie_tipo', 'sql', 'SQL'), ('ie_tipo', 'conteudo', 'C'), ('ie_tipo', 'imagem', 'I'), ('ie_tipo', 'parametro', 'P'),
  ('ie_tipo', 'pagina', 'PG'), ('ie_tipo', 'data_hora', 'DH'), ('ie_tipo', 'usuario', 'U'), ('ie_tipo', 'linha', 'L'),
  ('ie_alinhamento', 'centro', 'C'), ('ie_alinhamento', 'direita', 'D'), ('ie_alinhamento', 'esquerda', 'E'), ('ie_alinhamento', 'justificado', 'J'),
  ('ie_estilo', 'italico', 'I'), ('ie_estilo', 'italico_sublinhado', 'IS'), ('ie_estilo', 'negrito', 'N'), ('ie_estilo', 'negrito_italico', 'NI'),
  ('ie_estilo', 'negrito_sublinhado', 'NS'), ('ie_estilo', 'sublinhado', 'S'), ('ie_estilo', 'negrito_italico_sublinhado', 'T'),
  ('ie_mascara', 'cep', 'CEP'), ('ie_mascara', 'cnpj', 'CNPJ'), ('ie_mascara', 'cpf', 'CPF'), ('ie_mascara', 'data', 'D'),
  ('ie_mascara', 'data_hora', 'DH'), ('ie_mascara', 'hora', 'H'), ('ie_mascara', 'moeda', 'M'), ('ie_mascara', 'numero', 'N'),
  ('ie_mascara', 'porcentagem', 'P'),
  ('ie_fonte', 'arial', 'A'), ('ie_fonte', 'calibri', 'C'), ('ie_fonte', 'courier_new', 'CN'), ('ie_fonte', 'times_new_roman', 'TNR'),
  ('ie_fonte', 'verdana', 'V');

update relatorio_banda_elemento e set ie_tipo = c.novo from conversao_elemento c where c.campo = 'ie_tipo' and e.ie_tipo = c.antigo;
update relatorio_banda_elemento e set ie_alinhamento = c.novo from conversao_elemento c where c.campo = 'ie_alinhamento' and e.ie_alinhamento = c.antigo;
update relatorio_banda_elemento e set ie_estilo = c.novo from conversao_elemento c where c.campo = 'ie_estilo' and e.ie_estilo = c.antigo;
update relatorio_banda_elemento e set ie_mascara = c.novo from conversao_elemento c where c.campo = 'ie_mascara' and e.ie_mascara = c.antigo;
update relatorio_banda_elemento e set ie_fonte = c.novo from conversao_elemento c where c.campo = 'ie_fonte' and e.ie_fonte = c.antigo;

-- Valor fora das listas (não deveria existir): vazio, para as novas restrições valerem.
update relatorio_banda_elemento set ie_estilo = null where ie_estilo is not null and ie_estilo not in ('I', 'IS', 'N', 'NI', 'NS', 'S', 'T');
update relatorio_banda_elemento set ie_alinhamento = 'E' where ie_alinhamento is not null and ie_alinhamento not in ('C', 'D', 'E', 'J');
update relatorio_banda_elemento set ie_fonte = 'A' where ie_fonte is not null and ie_fonte not in ('A', 'C', 'CN', 'TNR', 'V');

alter table relatorio_banda_elemento
  add constraint relatorio_banda_elemento_ie_tipo_check check (ie_tipo in ('SQL', 'C', 'I', 'P', 'PG', 'DH', 'U', 'L')),
  add constraint relatorio_banda_elemento_ie_alinhamento_check check (ie_alinhamento in ('C', 'D', 'E', 'J')),
  add constraint relatorio_banda_elemento_ie_estilo_check check (ie_estilo in ('I', 'IS', 'N', 'NI', 'NS', 'S', 'T')),
  add constraint relatorio_banda_elemento_ie_mascara_check check (ie_mascara in ('CEP', 'CNPJ', 'CPF', 'D', 'DH', 'H', 'M', 'N', 'P')),
  add constraint relatorio_banda_elemento_ie_fonte_check check (ie_fonte in ('A', 'C', 'CN', 'TNR', 'V'));

comment on column relatorio_banda_elemento.ie_tipo is 'SQL = coluna do SQL da banda; C = Conteúdo; I = Imagem; P = Parâmetro; PG = Página; DH = Data/hora; U = Usuário; L = Linha.';
comment on column relatorio_banda_elemento.ie_alinhamento is 'C = Centro; D = Direita; E = Esquerda; J = Justificado.';
comment on column relatorio_banda_elemento.ie_estilo is 'I = Itálico; IS = Itálico + Sublinhado; N = Negrito; NI = Negrito + Itálico; NS = Negrito + Sublinhado; S = Sublinhado; T = Todos.';
comment on column relatorio_banda_elemento.ie_mascara is 'CEP; CNPJ; CPF; D = Data; DH = Data e hora; H = Hora; M = Moeda; N = Número; P = Porcentagem.';
comment on column relatorio_banda_elemento.ie_fonte is 'A = Arial; C = Calibri; CN = Courier New; TNR = Times New Roman; V = Verdana.';

-- Elementos excluídos (Administração do Sistema > Exclusões): um campo por vez (no UPDATE ... FROM,
-- cada registro é alterado uma vez só por comando).
do $$
declare
  nome text;
begin
  foreach nome in array array['ie_tipo', 'ie_alinhamento', 'ie_estilo', 'ie_mascara', 'ie_fonte'] loop
    update log_exclusao x
       set dados = x.dados || jsonb_build_object(c.campo, c.novo)
      from conversao_elemento c
     where c.campo = nome
       and x.ds_tabela = 'relatorio_banda_elemento'
       and jsonb_typeof(x.dados) = 'object'
       and x.dados ->> c.campo = c.antigo;
  end loop;
end $$;
