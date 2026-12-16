## ADDED Requirements

### Requirement: Conferência do deck
A página SHALL comparar por ID TCGdex as cópias do deck somente com os fichários e o Excesso da pessoa conectada.

#### Scenario: Cópias parciais
- **WHEN** há três cópias de uma edição e o deck pede quatro, inclusive em idiomas diferentes
- **THEN** falta uma cópia e cada cópia disponível conta uma única vez

#### Scenario: Lista de desejos
- **WHEN** a pessoa envia as faltantes
- **THEN** cada edição identificada em falta é enviada uma vez, preservando desejos existentes

#### Scenario: Deck público
- **WHEN** alguém abre um deck de outra pessoa
- **THEN** a comparação usa a própria coleção de quem visita e fica oculta sem login

#### Scenario: Carta exclusiva da Pokédex
- **WHEN** uma carta está apenas na Pokédex ou em suas folhas extras
- **THEN** ela continua faltando no deck e entra no envio para a Lista de desejos
