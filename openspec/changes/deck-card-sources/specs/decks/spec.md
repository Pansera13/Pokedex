## ADDED Requirements

### Requirement: Cópias disponíveis para o deck
O detalhe SHALL contar cópias soltas e espaços selecionados da edição, sem consultar a Pokédex.

#### Scenario: Carta em fichário reservado
- **WHEN** a edição aparece no Excesso e em outro fichário
- **THEN** ambos mostram nome, folha e espaço, e apenas o Excesso vem marcado por padrão

#### Scenario: Seleção pessoal
- **WHEN** uma pessoa salva cópias soltas ou desmarca um espaço
- **THEN** a disponibilidade e os desejos faltantes são recalculados só para essa conta e esse deck sem alterar a coleção

#### Scenario: Edição em mais de um idioma
- **WHEN** duas linhas do deck usam a mesma edição
- **THEN** cada cópia disponível só é usada uma vez
