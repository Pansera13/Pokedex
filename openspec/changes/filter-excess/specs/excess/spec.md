## ADDED Requirements

### Requirement: Filtros do Excesso
O Excesso SHALL combinar nome, intervalo de números, região, coleção e presença de carta no PC e celular.

#### Scenario: Edição em resultados compactados
- **WHEN** o dono salva uma carta filtrada
- **THEN** somente o espaço de origem é atualizado, sem reorganizar as folhas

#### Scenario: Espaços vazios
- **WHEN** a pessoa seleciona Sem carta
- **THEN** a grade mostra os espaços livres e exclui posições cobertas por mesclas

#### Scenario: Acesso público
- **WHEN** um visitante filtra um Excesso público
- **THEN** pode ver detalhes e limpar filtros sem editar a coleção
