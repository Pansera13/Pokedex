## ADDED Requirements

### Requirement: Painel pessoal
A Home SHALL mostrar total com cópias, progresso por espécie, fichários pessoais, decks, últimas inclusões datadas e atalhos.

#### Scenario: Conta conectada
- **WHEN** a pessoa abre o início
- **THEN** vê somente os próprios dados e pode abrir Fichários, Decks, Excesso ou câmera

#### Scenario: Modo manual
- **WHEN** a URL contém mode=pc ou mode=mobile
- **THEN** a escolha prevalece sobre a largura até voltar ao modo automático
