# Spec Delta

## ADDED Requirements

### Requirement: Pokédex extra pode ter visibilidade pública ou privada
O fichário oculto `__pokedex_extra__` que armazena as folhas extras da Pokédex padrão SHALL suportar alternância entre público e privado pelo dono, da mesma forma que fichários customizados. O padrão é privado. Quando público, qualquer usuário autenticado com o link pode acessá-lo em modo somente leitura.

#### Scenario: Usuário altera visibilidade da Pokédex extra para pública
- **WHEN** o usuário clica no botão de visibilidade no cabeçalho da galeria principal
- **THEN** o fichário `__pokedex_extra__` é atualizado para `is_public = true` no Supabase
- **AND** o botão exibe o novo estado (🌐 Público)

#### Scenario: Usuário altera visibilidade da Pokédex extra para privada
- **WHEN** o usuário clica no botão de visibilidade quando o fichário está público
- **THEN** o fichário `__pokedex_extra__` é atualizado para `is_public = false` no Supabase
- **AND** o botão exibe o novo estado (🔒 Privado)

#### Scenario: Link de compartilhamento disponível quando público
- **WHEN** o fichário extra está público
- **THEN** o cabeçalho exibe um botão para copiar o link direto (`/ficharios/:id`)
- **AND** ao clicar, o link é copiado para a área de transferência com feedback visual

#### Scenario: Botão de compartilhamento oculto quando privado
- **WHEN** o fichário extra está privado
- **THEN** o botão de copiar link NÃO é exibido no cabeçalho

#### Scenario: Estado de visibilidade refletido corretamente ao carregar a página
- **WHEN** o usuário carrega o `GalleryPage` ou `MobileGalleryPage`
- **THEN** o botão de visibilidade exibe o estado atual (`is_public`) lido do Supabase
