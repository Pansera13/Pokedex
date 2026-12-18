# Guia da Pokédex TCG

Comece pelas [instruções de trabalho](../AGENTS.md) e pelo [estado atual](../task.md). A raiz do repositório é a pasta que contém `package.json`.

## Como usar a entrega de 18/12/2026

1. Leia [AGENTS.md](../AGENTS.md) e depois [task.md](../task.md) inteiro. “Agora” indica o ponto de retomada e “Passagens” conserva o histórico.
2. Para localizar uma tela ou campo, consulte os mapas abaixo. Para trabalhar nas deckboxes, confira o [inventário com os arquivos originais](../assets/README.md).
3. Para executar a aplicação, use o repositório completo. O pacote de continuidade inclui as instruções, os guias, os scripts SQL e as referências visuais. O código-fonte, as credenciais e os dados das contas ficam fora do pacote.
4. Antes de testar alterações no banco, identifique o ambiente e confira o esquema. Os scripts em `sql/` são referências individuais. As migrações `physical_cards` e `deck_card_sources` já foram aplicadas em produção.

## Rodar localmente

1. Em uma instalação nova, execute `npm ci`.
2. Confira no `.env` local as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Use um ambiente de teste para gravar dados. Nunca coloque a chave de serviço no frontend.
3. Execute `npm run dev` e abra o endereço informado pelo Vite. Compare as rotas `/pc` e `/mobile`.
4. Execute `npm run build` e, para conferir o resultado localmente, `npm run preview`.

## Onde procurar

- [Arquitetura](CODEMAPS/architecture.md) e [frontend](CODEMAPS/frontend.md) para entender as telas, componentes e fluxo de dados.
- [Dados](CODEMAPS/data.md) e [dependências](CODEMAPS/dependencies.md) para consultar tabelas, armazenamento e integrações.
- [Scripts SQL](sql/) para revisar mudanças de banco. Confira o banco de destino e as políticas de acesso antes de aplicar qualquer alteração.
- [Modelos e imagens](../assets/README.md) para localizar os arquivos de referência.

<a id="validacao"></a>
## Validar a atualização automática

| Ação com dados de teste | Resultado esperado |
| --- | --- |
| Abrir a galeria em dois dispositivos com a mesma conta e alterar uma carta em um deles | A outra galeria visível reflete a alteração no próximo ciclo de 15 s, mais o tempo da consulta |
| Abrir um espaço do Excesso, editar sem salvar e esperar 20 s | O texto digitado permanece. Ao fechar o espaço, a tela volta a consultar os dados |
| Salvar um espaço com o mesmo fichário aberto em outra aba visível do navegador | A segunda aba recebe o aviso e relê os dados sem esperar o próximo ciclo |
| Ocultar uma aba por mais de 15 s e voltar | As consultas periódicas param enquanto a aba está oculta e retomam na volta |
| Alternar entre duas contas com cartas diferentes, uma com perfil público | A galeria e a página de cada Pokémon respeitam a conta ativa |

Confira as requisições na aba Rede do navegador. Registre em [Passagens](../task.md#passagens) a versão testada, o resultado e o que ficou pendente.

## Validação das entregas de dezembro

Execute `node --test tests/*.test.js` com Node 24 e `npm run build`. Se o carregador do Vite falhar ao iniciar no Windows, use `npm run build -- --configLoader runner`. Consulte [o registro das validações](../task.md#passagens) para distinguir os testes já executados dos cenários abaixo.

1. Em uma conta de teste, peça quatro cópias da mesma edição no deck. Coloque duas no Excesso, uma em outro fichário e uma na Pokédex. O deck deve contar duas.
2. Em “Ajustar cópias”, informe uma solta. Deve faltar uma. Marque o outro fichário para completar quatro. Desmarque e confira se volta a faltar uma. Confira também um deck sem nenhum fichário, usando apenas cópias soltas.
3. Reabra em outro dispositivo. Confira as escolhas, o total e os desejos sem movimentação do estoque. Em outra conta no mesmo deck público, confira se as escolhas são independentes.
4. Registre compra e gradeação. Reabra como dono e confira preço, data e diferença por cópia. Confira como visitante que a compra não aparece na resposta de rede.
5. Confira os atalhos e as últimas cartas na Home, force os dois modos e combine tipo secundário, nome, geração, idioma e raridade nas duas galerias.
