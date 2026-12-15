## ADDED Requirements

### Requirement: Leitura da Pokédex pelo link existente
O link SHALL apresentar as espécies em ordem numérica, com a imagem em destaque do dono ou a imagem padrão, seguidas das folhas extras.

#### Scenario: Visitante em outra conta ou sem login
- **WHEN** o visitante abre uma Pokédex pública sem folhas extras
- **THEN** vê os 1.025 espaços em modo de leitura mesmo se o perfil do dono for privado

#### Scenario: Acesso negado
- **WHEN** um visitante consulta uma Pokédex privada ou usa o ID de outro tipo de fichário na função
- **THEN** a função não retorna cartas
