## ADDED Requirements

### Requirement: Dados da carta física
Cada carta ou espaço SHALL admitir estado, empresa e nota de gradeação, preço pago e data de compra opcionais.

#### Scenario: Gradeação
- **WHEN** uma carta recebe empresa e nota
- **THEN** a miniatura identifica ambas e remover a empresa limpa a nota

#### Scenario: Resultado por cópia
- **WHEN** o dono informa o preço pago e há valor manual ou de mercado
- **THEN** a tela mostra valor atual menos preço pago, inclusive quando o preço é zero

#### Scenario: Visitante
- **WHEN** outra pessoa consulta a coleção pública
- **THEN** a API omite preço pago e data de compra
