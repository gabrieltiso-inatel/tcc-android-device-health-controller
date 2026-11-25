# Arquitetura do controlador

## Papel no sistema

O controlador mantém o estado conhecido dos dispositivos, recebe observações, cria ações explícitas e conserva o histórico auditável. O agent Android inicia todas as conexões HTTP.

## Componentes atuais

A interface usa renderização HTML no servidor (`src/web/dashboard-page.ts` e `src/web/device-page.ts`), estilos em `src/web/styles.ts` e comportamento de apresentação em `src/web/client.ts`. A página consulta novamente o HTML a cada 5 segundos enquanto visível, preservando filtros e página selecionada; isso não cria ações nem atualiza o último contato do dispositivo. Listas exibem 20 registros por página no cliente; a API de histórico continua retornando a lista completa.

`GET /api/devices/:deviceId/state` exige token do próprio dispositivo e retorna os snapshots atuais `storage`, `apps` e `files` (ou `null` quando ausentes), com `Cache-Control: no-store`. A consulta não coleta dados, não cria histórico nem registra contato. O agent usa esse endpoint para apresentar a mesma informação do dashboard.

- `src/server.ts` cria o Fastify, registra rotas e encerra a persistência no fechamento. `src/dependencies.ts` abre a conexão e compõe services e repositories, sem repassar seus métodos.
- `src/api/routes.ts`, `schemas.ts` e `auth.ts` recebem e validam chamadas HTTP e aplicam autenticação.
- `src/domain/device.ts`, `action.ts` e `inventory.ts` definem os tipos e as validações de consistência, incluindo os snapshots.
- `src/application/action-service.ts` coordena capabilities, criação, entrega, retry, expiração e finalização idempotente das ações, com atualização dos snapshots após resultados.
- `src/persistence/database.ts` abre o SQLite e executa a criação do schema e as migrações existentes.
- `src/application/device-service.ts` valida as coletas recebidas, define o instante de recebimento e coordena a gravação dos snapshots e do contato.
- `src/application/pairing-service.ts` gera códigos e tokens, define a validade dos códigos e verifica a autenticação com hashes.
- `src/persistence/device-repository.ts` persiste telemetria e contato dos dispositivos e atende consultas.
- `src/persistence/action-repository.ts` persiste ações, entrega e resultados e converte suas linhas SQLite.
- `src/persistence/inventory-repository.ts` lê e grava os snapshots de armazenamento, aplicativos e arquivos.
- `src/persistence/pairing-repository.ts` grava códigos e hashes de credenciais. O consumo de um código ainda válido e a gravação da credencial são atômicos.
- `src/web/routes.ts` atende as páginas HTML. `layout.ts` define a página comum, `dashboard-page.ts` e `device-page.ts` renderizam as páginas, e `components.ts` reúne componentes de apresentação compartilhados.
- `data/controller.db` é o banco local padrão.

Os repositories executam SQL e mapeiam linhas para os tipos da aplicação. Os services coordenam operações com regras. As rotas chamam os services diretamente; consultas simples chamam os repositories. As dependências são explícitas, sem a fachada `DeviceStore`. Os pontos de entrada `src/server.ts` e `dist/server.js` e as configurações de relógio, identificadores, tokens e entrega são preservados.

O estado atual de armazenamento fica em `device_storage`, separado do histórico de ações. O registro é substituído pelo último resumo recebido, enquanto ações explícitas continuam sendo registradas em `actions`.

O inventário atual fica em `device_app_inventories` e `device_apps`. A lista de aplicações é substituída atomicamente quando uma coleta completa mais nova chega.
Cada aplicação também informa `canRemove`; o controlador usa esse valor somente para apresentar ou ocultar a ação de remoção.

O inventário atual de arquivos fica em `device_file_inventories` e `device_files`. O controller armazena somente metadados, fontes e referências opacas; URIs e caminhos físicos permanecem no agent.

`canRemove` inclui operações que o agent pode executar mediante consentimento. A remoção de mídia usa o mesmo `removeFile` e os estados existentes; confirmação oficial, URI e retomada são responsabilidades internas do agent.

Extraia novos módulos quando uma responsabilidade crescer; não mova lógica de negócio para handlers ou HTML.

## Roteiro de leitura

Comece por um único pedido, seguindo a chamada até o banco:

```text
Criar solicitação:
POST /api/devices/:deviceId/actions
→ api/routes.ts
→ ActionService.createAction
→ ActionService.supportsAction consulta DeviceRepository.getDevice
→ ActionRepository.insert grava a solicitação

Receber resultado:
POST /api/actions/:actionId/result
→ PairingService.authenticateAction verifica o token
→ ActionService.completeAction verifica o estado final
→ ActionRepository.updateResult
→ InventoryRepository atualiza o snapshot, quando aplicável

Receber inventário automático:
POST /api/devices/:deviceId/apps
→ DeviceService.receiveAppInventory valida os dados
→ InventoryRepository.upsertAppInventory
→ DeviceRepository.recordDeviceContact

Exibir o dispositivo:
GET /devices/:deviceId
→ web/routes.ts consulta dispositivo, snapshots e histórico
→ device-page.ts renderiza o HTML
```

Depois leia `dependencies.ts` para ver como as dependências são construídas. Não é necessário ler os schemas e todo o HTML antes de acompanhar esses fluxos. `api/auth.ts` adapta o cabeçalho HTTP; a verificação do token fica em `PairingService`.

Na interface, `dashboard-page.ts` mostra a lista e `device-page.ts` mostra o dispositivo. As páginas usam `layout.ts` e `components.ts`, com estilos em `styles.ts` e atualização da visualização em `client.ts`. Consultar o histórico passa pelo `ActionService`, pois também aplica a expiração das ações.

## Vocabulário

- **Action** representa uma solicitação explícita, iniciada pelo controlador ou pelo dispositivo, com tipo, origem, estado, tentativas e resultado. Seu ciclo de vida fica registrado no histórico auditável.
- **Inventory** representa uma coleta de metadados de aplicativos ou arquivos. `AppInventory` contém aplicativos e o horário de captura. `FileInventory` contém fontes autorizadas, referências de arquivos e o horário de captura.
- **Snapshot** representa o estado atual conhecido de uma coleta, com o horário de captura e o horário de recebimento pelo controlador. `StorageSnapshot`, `AppInventorySnapshot` e `FileInventorySnapshot` preservam esse conceito e nome. Uma nova observação aceita substitui o snapshot correspondente. Observações automáticas atualizam snapshots sem criar ações, e resultados de ações explícitas também podem atualizá-los.

## Fluxos principais

### Observação automática

```text
agent coleta estado
→ envia telemetria autenticada
→ controlador atualiza o estado atual
→ nenhum histórico de ação é criado
```

O resumo de armazenamento segue o mesmo fluxo de observação automática, em um endpoint autenticado próprio, e substitui o snapshot atual em `device_storage` sem criar uma ação.

O inventário de aplicativos segue o mesmo fluxo em um endpoint próprio e atualiza os snapshots sem criar uma ação.

O inventário de arquivos é coletado por `collectFileInventory`, uma ação explícita, e também é sincronizado pelo agent após uma remoção. As coletas atualizam o snapshot de arquivos. As fontes disponíveis podem exigir autorização do usuário; isso é representado nos dados do inventário e não por uma permissão Android no contrato.

### Ação do controlador

```text
controller cria Action(origin=controller, status=pending)
→ agent recebe por polling
→ agent executa e envia resultado
→ controlador registra aprovação pendente ou resultado final
```

### Ação do dispositivo

```text
agent registra Action(origin=device, status=delivered)
→ agent executa pelo mesmo ActionExecutor
→ agent envia resultado
→ controlador atualiza o histórico compartilhado
```

## Invariantes

- apenas ações explícitas entram no histórico;
- toda ação possui origem `controller` ou `device`;
- ações só podem ser criadas quando o dispositivo anuncia a capability correspondente;
- capabilities representam capacidades do agent no contrato da aplicação, não permissões ou APIs Android;
- ações representam intenções de negócio; estratégias de consentimento e administração ficam fora do controlador;
- uma ação pode permanecer em `awaiting_approval` sem voltar para a fila de entrega;
- referências de arquivos não são autoridade para ações destrutivas; o agent deve resolver e validar novamente o arquivo;
- `removeFile` usa `fileId` e `expectedRevision` e não interpreta caminhos no controller;
- tokens são armazenados como hash e nunca devem aparecer em logs;
- resultados de erro não expõem detalhes internos;
- ações do controlador suportam retry e expiração;
- o mesmo identificador de ação não deve executar o efeito duas vezes;
- o primeiro resultado final prevalece; o mesmo estado reenviado é aceito sem alteração e um estado diferente é rejeitado com conflito;
- uma remoção concluída retira a referência correspondente do inventário atual.

## Persistência

- `devices`: estado atual e último contato;
- `actions`: solicitação, origem, entrega, resultado e estado final;
- `pairing_codes`: códigos temporários e utilização;
- `device_credentials`: identidade pareada e hash do token;
- `device_storage`: último resumo de armazenamento por dispositivo;
- `device_app_inventories`: metadados da última coleta de aplicativos;
- `device_apps`: aplicativos do inventário atual;
- `device_file_inventories`: última coleta de arquivos por device;
- `device_files`: metadados do último inventário de arquivos por device.

A persistência utiliza `node:sqlite`, com banco local em `data/controller.db` por padrão. Todos os repositórios compartilham a mesma conexão, fechada pelo callback `close` retornado pela composição e registrado no encerramento do Fastify.

O pareamento, a migração do inventário legado e a substituição dos inventários de aplicativos e arquivos mantêm seus blocos `BEGIN IMMEDIATE`, `COMMIT` e `ROLLBACK`. Snapshots antigos continuam sendo ignorados conforme o horário de captura. A gravação do resultado de uma ação precede a atualização do snapshot, e o contato é gravado após o recebimento do snapshot, preservando a ordem e os limites transacionais existentes.

## Acesso e distribuição

O painel e os endpoints de gerenciamento permitem operar o controlador sem login. A autenticação por token protege as chamadas do agent, conforme a rota e a origem da ação. O servidor escuta em `0.0.0.0`, na porta definida por `PORT` ou 3000, e o uso atual pressupõe uma rede confiável. Uma instalação pública exige proteção de acesso e HTTPS.

O CI executa build e testes e gera um pacote `.tgz` com a aplicação compilada, incluindo as subpastas de `dist/`, e o lockfile. O build limpa os arquivos compilados anteriores para não distribuir módulos removidos. A execução do pacote requer Node.js 24 ou superior e instalação das dependências. O fluxo está definido em [ci.yml](../.github/workflows/ci.yml).
