-- Quasar: Alunos/Colaboradores > Documentos — Descrição e Arquivo deixam de ser obrigatórios
-- no banco: a obrigatoriedade passa a ser configurada por perfil em
-- Administração do Sistema > Campos x Formulários (aluno_documento.* e colaborador_documento.*).

alter table aluno_documento alter column ds_documento drop not null;
alter table aluno_documento alter column ie_arquivo drop not null;
alter table colaborador_documento alter column ds_documento drop not null;
alter table colaborador_documento alter column ie_arquivo drop not null;
